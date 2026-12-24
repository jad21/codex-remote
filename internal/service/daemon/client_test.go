package daemon

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
)

// Objetivo: conectar al app-server realista mediante un socket Unix y transmitir mensajes.
// Flujo: socket Unix → handshake WebSocket → intercambio de frames.
func TestConnectUnixSocketPreservesFrames(t *testing.T) {
	socket := filepath.Join(t.TempDir(), "app.sock")
	listener, err := net.Listen("unix", socket)
	if err != nil {
		t.Fatal(err)
	}
	server := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&websocket.Upgrader{}).Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		kind, payload, err := conn.ReadMessage()
		if err == nil {
			_ = conn.WriteMessage(kind, payload)
		}
	})}
	go func() { _ = server.Serve(listener) }()
	t.Cleanup(func() { _ = server.Close() })
	conn, transport, err := Connect(context.Background(), Endpoint{Socket: socket})
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if transport != "unix" {
		t.Fatalf("transport = %q", transport)
	}
	if err := conn.WriteMessage(websocket.TextMessage, []byte(`{"id":1}`)); err != nil {
		t.Fatal(err)
	}
	_, response, err := conn.ReadMessage()
	if err != nil || string(response) != `{"id":1}` {
		t.Fatalf("echo = %q, err = %v", response, err)
	}
}

// Objetivo: mantener transporte remoto, autenticación y mensajes WebSocket.
// Flujo: endpoint ws válido → bearer autorizado → frame de ida y vuelta.
func TestConnectRemoteWebSocketPreservesFramesAndBearer(t *testing.T) {
	upgrader := websocket.Upgrader{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer fixture-token" {
			t.Errorf("unexpected auth header")
		}
		conn, err := upgrader.Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		kind, payload, err := conn.ReadMessage()
		if err == nil {
			_ = conn.WriteMessage(kind, payload)
		}
	}))
	defer server.Close()
	endpoint := Endpoint{URL: "ws" + strings.TrimPrefix(server.URL, "http"), Token: "fixture-token"}
	conn, transport, err := Connect(context.Background(), endpoint)
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	if transport != "websocket" {
		t.Fatalf("transport = %q", transport)
	}
	if err := conn.WriteMessage(websocket.TextMessage, []byte(`{"id":1}`)); err != nil {
		t.Fatal(err)
	}
	_, response, err := conn.ReadMessage()
	if err != nil || string(response) != `{"id":1}` {
		t.Fatalf("echo = %q, err = %v", response, err)
	}
}

// Objetivo: rechazar URL remotas mal formadas sin exponer credenciales.
// Flujo: esquema no ws/wss → error de configuración → no intenta conexión.
func TestConnectRejectsInvalidRemoteScheme(t *testing.T) {
	_, _, err := Connect(context.Background(), Endpoint{URL: "http://example.invalid", Token: "secret-fixture"})
	if err == nil {
		t.Fatal("invalid scheme accepted")
	}
	if strings.Contains(err.Error(), "secret-fixture") {
		t.Fatal("error exposed bearer token")
	}
}
