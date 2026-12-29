package websocket

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	wirews "github.com/jad21/codex-remote/internal/protocol/websocket"
	"github.com/jad21/codex-remote/internal/service/daemon"
	"google.golang.org/protobuf/proto"
)

// Objetivo: impedir upgrades de WebSocket iniciados desde otro origen.
func TestWebSocketOriginMustMatchRequestHost(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "http://codex.test/ws", nil)
	request.Host = "codex.test"
	request.Header.Set("Origin", "https://attacker.test")
	if sameOrigin(request) {
		t.Fatal("accepted a cross-origin WebSocket")
	}
	request.Header.Set("Origin", "http://codex.test")
	if !sameOrigin(request) {
		t.Fatal("rejected a same-origin WebSocket")
	}
	request.Header.Del("Origin")
	if sameOrigin(request) {
		t.Fatal("strict origin validation accepted a missing browser Origin")
	}
}

// Objetivo: conservar ida/vuelta JSON-RPC y la inyección de instrucciones en /ws.
// Flujo: navegador conecta → notice → start con instrucciones → respuesta backend al mismo ID.
func TestProxyRelaysAndInjectsInstructions(t *testing.T) {
	upgrader := websocket.Upgrader{}
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		_, payload, err := conn.ReadMessage()
		if err != nil {
			return
		}
		message := string(payload)
		if !strings.Contains(message, "local instruction") {
			t.Errorf("instructions missing: %s", message)
		}
		_ = conn.WriteMessage(websocket.TextMessage, []byte(`{"id":7,"result":{"thread":{"id":"t1"}}}`))
		_, _, _ = conn.ReadMessage()
	}))
	defer backend.Close()
	proxy := NewProxy(daemon.Endpoint{URL: "ws" + strings.TrimPrefix(backend.URL, "http")}, "local instruction", 1024*1024)
	server := httptest.NewServer(http.HandlerFunc(proxy.ServeHTTP))
	defer server.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	dialer := *websocket.DefaultDialer
	dialer.Subprotocols = []string{browserSubprotocol}
	requestHeaders := http.Header{"Origin": []string{server.URL}}
	conn, _, err := dialer.DialContext(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), requestHeaders)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if conn.Subprotocol() != browserSubprotocol {
		t.Fatalf("subprotocol=%q", conn.Subprotocol())
	}
	_, notice, err := conn.ReadMessage()
	if err != nil {
		t.Fatal(err)
	}
	if got := decodeFrameJSON(t, notice); !strings.Contains(string(got), "codex-web/connected") {
		t.Fatalf("notice=%s", got)
	}
	request, err := wirews.FromJSON([]byte(`{"id":7,"method":"thread/start","params":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	frame, err := proto.Marshal(request)
	if err != nil {
		t.Fatal(err)
	}
	if err := conn.WriteMessage(websocket.BinaryMessage, frame); err != nil {
		t.Fatal(err)
	}
	_, response, err := conn.ReadMessage()
	if err != nil || string(decodeFrameJSON(t, response)) != `{"id":7,"result":{"thread":{"id":"t1"}}}` {
		t.Fatalf("response=%x err=%v", response, err)
	}
}

// Objetivo: serializar relay, pins y snapshots de tags desde productores concurrentes.
// Criterio: tres escritores conservan todos los frames tipados sin corrupción ni carrera.
func TestBrowserConnSerializesConcurrentRelayAndHubWrites(t *testing.T) {
	ready := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upgrader := websocket.Upgrader{}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		browser := &BrowserConn{conn: conn}
		hub := NewHub()
		hub.Add(browser)
		close(ready)
		var writers sync.WaitGroup
		writers.Add(3)
		go func() {
			defer writers.Done()
			for index := 0; index < 100; index++ {
				if err := browser.WriteJSON(map[string]any{"method": "backend/result", "id": index}); err != nil {
					return
				}
			}
		}()
		go func() {
			defer writers.Done()
			for index := 0; index < 100; index++ {
				hub.PublishPins(models.PinSnapshot{StoreID: "fixture", Revision: int64(index), ThreadIDs: []string{}})
			}
		}()
		go func() {
			defer writers.Done()
			for index := 0; index < 100; index++ {
				hub.PublishTags(models.TagsSnapshot{StoreID: "fixture", Revision: int64(index), Tags: []models.Tag{}, Assignments: map[string][]string{}})
			}
		}()
		writers.Wait()
		_, _, _ = conn.ReadMessage()
		_ = browser.Close()
	}))
	defer server.Close()
	requestHeaders := http.Header{"Origin": []string{server.URL}}
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), requestHeaders)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	select {
	case <-ready:
	case <-time.After(3 * time.Second):
		t.Fatal("WebSocket writer did not start")
	}
	_ = conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	backendFrames, pinFrames, tagFrames := 0, 0, 0
	for count := 0; count < 300; count++ {
		kind, raw, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("frame %d: %v", count, err)
		}
		if kind != websocket.BinaryMessage {
			t.Fatalf("frame %d type=%d, want binary", count, kind)
		}
		var frame map[string]any
		if err := json.Unmarshal(decodeFrameJSON(t, raw), &frame); err != nil {
			t.Fatalf("frame %d JSON: %v", count, err)
		}
		switch frame["method"] {
		case "backend/result":
			backendFrames++
		case "codex-web/pins/updated":
			pinFrames++
		case "codex-web/tags/updated":
			tagFrames++
		default:
			t.Fatalf("unexpected frame: %#v", frame)
		}
	}
	if backendFrames != 100 || pinFrames != 100 || tagFrames != 100 {
		t.Fatalf("backend=%d pins=%d tags=%d", backendFrames, pinFrames, tagFrames)
	}
	if err := conn.WriteMessage(websocket.BinaryMessage, []byte("received")); err != nil {
		t.Fatal(err)
	}
}

func decodeFrameJSON(t *testing.T, raw []byte) []byte {
	t.Helper()
	envelope := new(protocol.WebSocketEnvelope)
	if err := proto.Unmarshal(raw, envelope); err != nil {
		t.Fatalf("decode Protobuf frame: %v", err)
	}
	decoded, err := wirews.ToJSON(envelope)
	if err != nil {
		t.Fatalf("decode JSON-RPC frame: %v", err)
	}
	return decoded
}
