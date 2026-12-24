package daemon

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// Objetivo: mantener initialize, initialized y correlación JSON-RPC por conexión.
// Flujo: conexión nueva → initialize 1/respuesta → notification → método 2/respuesta.
func TestClientInitializesAndCorrelatesRequests(t *testing.T) {
	upgrader := websocket.Upgrader{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var initialize map[string]any
		if err := conn.ReadJSON(&initialize); err != nil {
			t.Error(err)
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": initialize["id"], "result": map[string]any{"userAgent": "codex"}})
		var initialized map[string]any
		if err := conn.ReadJSON(&initialized); err != nil {
			t.Error(err)
			return
		}
		if initialized["method"] != "initialized" {
			t.Errorf("notification=%#v", initialized)
		}
		var call map[string]any
		if err := conn.ReadJSON(&call); err != nil {
			t.Error(err)
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": call["id"], "result": map[string]any{"count": 2}})
	}))
	defer server.Close()
	client, _, err := Open(context.Background(), Endpoint{URL: "ws" + strings.TrimPrefix(server.URL, "http")}, "fixture", "1.0")
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	result, err := client.Call(context.Background(), "thread/list", json.RawMessage(`{"limit":2}`))
	if err != nil {
		t.Fatal(err)
	}
	var body map[string]any
	if err := json.Unmarshal(result, &body); err != nil || body["count"] != float64(2) {
		t.Fatalf("result=%s err=%v", result, err)
	}
}

// Objetivo: cancelar una RPC aunque no tenga deadline y la lectura WebSocket esté bloqueada.
// Criterio: cancelación del request context desbloquea Call en menos de medio segundo.
func TestClientCallStopsWhenContextIsCanceled(t *testing.T) {
	requestReceived := make(chan struct{})
	releaseLateResponse := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		upgrader := websocket.Upgrader{}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var initialize map[string]any
		if conn.ReadJSON(&initialize) != nil {
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": initialize["id"], "result": map[string]any{}})
		var initialized map[string]any
		if conn.ReadJSON(&initialized) != nil {
			return
		}
		var call map[string]any
		if conn.ReadJSON(&call) != nil {
			return
		}
		close(requestReceived)
		<-releaseLateResponse
		_ = conn.WriteJSON(map[string]any{"id": call["id"], "result": map[string]any{"stale": true}})
		_, _, _ = conn.ReadMessage()
	}))
	defer server.Close()
	client, _, err := Open(context.Background(), Endpoint{URL: "ws" + strings.TrimPrefix(server.URL, "http")}, "fixture", "1.0")
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	ctx, cancel := context.WithCancel(context.Background())
	finished := make(chan error, 1)
	go func() {
		_, callErr := client.Call(ctx, "thread/list", json.RawMessage(`{}`))
		finished <- callErr
	}()
	select {
	case <-requestReceived:
	case <-time.After(time.Second):
		t.Fatal("server did not receive call")
	}
	started := time.Now()
	cancel()
	select {
	case err := <-finished:
		if err == nil {
			t.Fatal("Call succeeded after its context was canceled")
		}
	case <-time.After(500 * time.Millisecond):
		t.Fatal("Call remained blocked after context cancellation")
	}
	if time.Since(started) > 500*time.Millisecond {
		t.Fatal("Call cancellation exceeded the bound")
	}
	close(releaseLateResponse)
	secondContext, stopSecond := context.WithTimeout(context.Background(), 300*time.Millisecond)
	defer stopSecond()
	if _, err := client.Call(secondContext, "thread/list", json.RawMessage(`{}`)); err == nil {
		t.Fatal("canceled WebSocket was reused after its read deadline expired")
	}
}
