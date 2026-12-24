package websocket

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/service/daemon"
)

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
	conn, _, err := websocket.DefaultDialer.DialContext(ctx, "ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, notice, err := conn.ReadMessage()
	if err != nil || !strings.Contains(string(notice), "codex-web/connected") {
		t.Fatalf("notice=%s err=%v", notice, err)
	}
	if err := conn.WriteMessage(websocket.TextMessage, []byte(`{"id":7,"method":"thread/start","params":{}}`)); err != nil {
		t.Fatal(err)
	}
	_, response, err := conn.ReadMessage()
	if err != nil || string(response) != `{"id":7,"result":{"thread":{"id":"t1"}}}` {
		t.Fatalf("response=%s err=%v", response, err)
	}
}

// Objetivo: serializar mensajes de relay y pins que llegan por productores distintos.
// Criterio: dos escrituras concurrentes conservan todos sus frames JSON sin corrupción ni carrera.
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
		writers.Add(2)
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
		writers.Wait()
		_, _, _ = conn.ReadMessage()
		_ = browser.Close()
	}))
	defer server.Close()
	conn, _, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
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
	backendFrames, pinFrames := 0, 0
	for count := 0; count < 200; count++ {
		var frame map[string]any
		if err := conn.ReadJSON(&frame); err != nil {
			t.Fatalf("frame %d: %v", count, err)
		}
		switch frame["method"] {
		case "backend/result":
			backendFrames++
		case "codex-web/pins/updated":
			pinFrames++
		default:
			t.Fatalf("unexpected frame: %#v", frame)
		}
	}
	if backendFrames != 100 || pinFrames != 100 {
		t.Fatalf("backend=%d pins=%d", backendFrames, pinFrames)
	}
	if err := conn.WriteMessage(websocket.TextMessage, []byte("received")); err != nil {
		t.Fatal(err)
	}
}
