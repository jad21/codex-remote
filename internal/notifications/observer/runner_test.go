package observer

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	apiHandler "github.com/jad21/codex-remote/internal/handler/api"
	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/notifications/registrations"
	"google.golang.org/protobuf/encoding/protowire"
)

func TestObserverCallReturnsWhenReadLoopDiesWithoutResponse(t *testing.T) {
	// Objetivo: evitar RPC colgado si el socket cae antes de responder y permitir reconexión.
	// Mermaid: flowchart LR; Call[pending RPC] --> SocketClose; SocketClose --> Done[closed signal] --> Error[return promptly]
	upgrader := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var request map[string]any
		_ = conn.ReadJSON(&request)
	}))
	defer server.Close()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	client := &observerClient{conn: conn, pending: make(map[int64]chan rpcResponse), events: make(chan serverEvent, 1), done: make(chan struct{})}
	go client.readLoop()
	result := make(chan error, 1)
	go func() {
		_, callErr := client.Call(context.Background(), "thread/read", map[string]string{"threadId": "root"})
		result <- callErr
	}()
	select {
	case callErr := <-result:
		if callErr == nil || errors.Is(callErr, context.Canceled) {
			t.Fatalf("call error=%v", callErr)
		}
	case <-time.After(time.Second):
		t.Fatal("observer RPC remained blocked after connection close")
	}
}

type testSender struct{ sent chan models.PushNotification }

func (s testSender) Send(_ context.Context, _ string, notification models.PushNotification) error {
	s.sent <- notification
	return nil
}

func TestObserverUsesReadOnlyEvidenceAndSendsConfirmedRootCompletion(t *testing.T) {
	// Objetivo: probar el registro HTTP y lectura por observador desde la misma instancia en una ejecución activa.
	// Mermaid: flowchart LR; API[POST Protobuf] --> SharedStore; SharedStore --> Observer[Tokens sin reinicio]; Event[readState] --> ReadOnlyReconcile --> Push[threadId genérico]
	store, err := registrations.NewFileStore(filepath.Join(t.TempDir(), "push", "tokens.json"))
	if err != nil {
		t.Fatal(err)
	}
	api := http.NewServeMux()
	if err := apiHandler.RegisterPushRegistrations(api, store); err != nil {
		t.Fatal(err)
	}
	registration := protowire.AppendTag(nil, 1, protowire.BytesType)
	registration = protowire.AppendString(registration, "fcm-test-token-0123456789")
	sent := make(chan models.PushNotification, 1)
	upgrader := websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var init map[string]any
		if conn.ReadJSON(&init) != nil || init["method"] != "initialize" {
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": init["id"], "result": map[string]any{}})
		var initialized map[string]any
		if conn.ReadJSON(&initialized) != nil || initialized["method"] != "initialized" {
			return
		}
		var list map[string]any
		if conn.ReadJSON(&list) != nil || list["method"] != "thread/list" {
			return
		}
		writeRPCResult(conn, list["id"], map[string]any{"data": []any{map[string]any{"id": "root", "parentThreadId": nil}}, "nextCursor": nil, "readStates": map[string]any{"root": map[string]any{"revision": "r1", "firstUnread": nil}}})
		var baseline map[string]any
		if conn.ReadJSON(&baseline) != nil || baseline["method"] != "thread/turns/list" {
			return
		}
		writeRPCResult(conn, baseline["id"], map[string]any{"data": []any{map[string]any{"id": "turn-1", "status": "inProgress"}}, "nextCursor": nil})
		registerRequest := httptest.NewRequest(http.MethodPost, "/api/push/registrations", bytes.NewReader(registration))
		registerRequest.Header.Set("Content-Type", "application/protobuf")
		registerResponse := httptest.NewRecorder()
		api.ServeHTTP(registerResponse, registerRequest)
		if registerResponse.Code != http.StatusNoContent {
			t.Errorf("register status=%d", registerResponse.Code)
			return
		}
		_ = conn.WriteJSON(map[string]any{"method": "thread/readState/changed", "params": map[string]any{"threadId": "root", "readState": map[string]any{"revision": "r2", "firstUnread": map[string]any{"type": "turn", "turnId": "turn-1"}}}})
		var read map[string]any
		if conn.ReadJSON(&read) != nil || read["method"] != "thread/read" {
			return
		}
		writeRPCResult(conn, read["id"], map[string]any{"thread": map[string]any{"id": "root", "parentThreadId": nil, "name": "Build remoto", "cwd": "/workspace/remoto"}, "readState": map[string]any{"revision": "r2", "firstUnread": map[string]any{"type": "turn", "turnId": "turn-1"}}})
		var turns map[string]any
		if conn.ReadJSON(&turns) != nil || turns["method"] != "thread/turns/list" {
			return
		}
		writeRPCResult(conn, turns["id"], map[string]any{"data": []any{map[string]any{"id": "turn-1", "status": "completed"}}, "nextCursor": nil})
	}))
	defer server.Close()
	sender := testSender{sent: sent}
	observer, err := New(models.AppServerEndpoint{URL: "ws" + strings.TrimPrefix(server.URL, "http")}, store, sender)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- observer.runSession(ctx) }()
	select {
	case notification := <-sent:
		if notification.ThreadID != "root" || notification.EventType != models.PushEventTurnCompleted || notification.Title != "Build remoto" || notification.Body != "Proceso finalizado." || notification.CWD != "/workspace/remoto" {
			t.Fatalf("push metadata=%+v", notification)
		}
		cancel()
	case err := <-done:
		select {
		case notification := <-sent:
			if notification.ThreadID != "root" || notification.EventType != models.PushEventTurnCompleted || notification.Title != "Build remoto" || notification.Body != "Proceso finalizado." || notification.CWD != "/workspace/remoto" {
				t.Fatalf("push metadata=%+v", notification)
			}
		default:
			t.Fatalf("observer stopped before notification: %v", err)
		}
	case <-time.After(3 * time.Second):
		t.Fatal("observer did not reconcile the completed turn")
	}
}

func TestThreadReadMetadataUsesOnlyTitleAndCWDAndAllowsMissingValues(t *testing.T) {
	// Objetivo: extraer solo metadatos de presentación del thread/read y no inventar valores ausentes.
	raw := json.RawMessage(`{"thread":{"id":"t","parentThreadId":null,"name":"Session title","cwd":"/workspace/project","items":[{"text":"secret message"}]},"readState":{"revision":"r1","firstUnread":null}}`)
	_, _, metadata, err := parseThreadReadDetails(raw)
	if err != nil || metadata.Title != "Session title" || metadata.CWD != "/workspace/project" {
		t.Fatalf("metadata=%+v err=%v", metadata, err)
	}
	missing := json.RawMessage(`{"thread":{"id":"t","parentThreadId":null},"readState":{"revision":"r1","firstUnread":null}}`)
	_, _, metadata, err = parseThreadReadDetails(missing)
	if err != nil || metadata.Title != "" || metadata.CWD != "" {
		t.Fatalf("missing metadata should remain empty: %+v err=%v", metadata, err)
	}
}

func writeRPCResult(conn *websocket.Conn, id any, result any) {
	raw, _ := json.Marshal(id)
	_ = conn.WriteJSON(map[string]any{"id": json.RawMessage(raw), "result": result})
}
