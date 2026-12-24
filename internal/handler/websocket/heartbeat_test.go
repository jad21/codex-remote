package websocket

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	gorilla "github.com/gorilla/websocket"
)

// Objetivo: verificar ping/pong periódico y cierre controlado del keepalive con un peer real.
// Criterio: el fake browser responde a dos pings, el backend los observa y el heartbeat se detiene.
func TestHeartbeatPingsPeerAndStopsCleanly(t *testing.T) {
	pings := make(chan struct{}, 4)
	serverDone := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&gorilla.Upgrader{}).Upgrade(w, r, nil)
		if err != nil {
			close(serverDone)
			return
		}
		defer conn.Close()
		pongs := make(chan struct{}, 4)
		ctx, cancel := context.WithCancel(context.Background())
		done := startHeartbeatAt(ctx, conn.WriteControl, conn.SetReadDeadline,
			func(handler func(string) error) {
				conn.SetPongHandler(func(data string) error {
					pongs <- struct{}{}
					return handler(data)
				})
			}, conn.Close, 20*time.Millisecond, 200*time.Millisecond, time.Second)
		readerDone := make(chan struct{})
		go func() {
			defer close(readerDone)
			for {
				if _, _, readErr := conn.ReadMessage(); readErr != nil {
					return
				}
			}
		}()
		for index := 0; index < 2; index++ {
			select {
			case <-pongs:
			case <-time.After(time.Second):
				t.Error("backend did not observe peer pong")
				cancel()
				<-done
				close(serverDone)
				return
			}
		}
		cancel()
		select {
		case <-done:
		case <-time.After(time.Second):
			t.Error("heartbeat did not stop after cancellation")
		}
		_ = conn.WriteControl(gorilla.CloseMessage, gorilla.FormatCloseMessage(gorilla.CloseNormalClosure, ""), time.Now().Add(time.Second))
		select {
		case <-readerDone:
		case <-time.After(time.Second):
			t.Error("WebSocket reader did not close cleanly")
		}
		close(serverDone)
	}))
	defer server.Close()
	client, _, err := gorilla.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	client.SetPingHandler(func(data string) error {
		pings <- struct{}{}
		return client.WriteControl(gorilla.PongMessage, []byte(data), time.Now().Add(time.Second))
	})
	clientReaderDone := make(chan struct{})
	go func() {
		defer close(clientReaderDone)
		for {
			if _, _, readErr := client.ReadMessage(); readErr != nil {
				return
			}
		}
	}()
	for index := 0; index < 2; index++ {
		select {
		case <-pings:
		case <-time.After(time.Second):
			t.Fatal("client did not receive heartbeat ping")
		}
	}
	select {
	case <-serverDone:
	case <-time.After(2 * time.Second):
		t.Fatal("fake peer did not stop")
	}
	select {
	case <-clientReaderDone:
	case <-time.After(time.Second):
		t.Fatal("client reader did not observe close")
	}
}

// Objetivo: cerrar una conexión cuando su peer no responde a los pings.
// Criterio: se alcanza el pong timeout, se detiene el ticker y el cierre no deja goroutines vivas.
func TestHeartbeatClosesUnresponsivePeer(t *testing.T) {
	readFailed := make(chan struct{})
	serverDone := make(chan struct{})
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&gorilla.Upgrader{}).Upgrade(w, r, nil)
		if err != nil {
			close(serverDone)
			return
		}
		ctx, cancel := context.WithCancel(context.Background())
		done := startHeartbeatAt(ctx, conn.WriteControl, conn.SetReadDeadline, conn.SetPongHandler, conn.Close,
			20*time.Millisecond, 100*time.Millisecond, time.Second)
		_, _, err = conn.ReadMessage()
		if err != nil {
			close(readFailed)
		}
		cancel()
		<-done
		_ = conn.Close()
		close(serverDone)
	}))
	defer server.Close()
	client, _, err := gorilla.DefaultDialer.Dial("ws"+strings.TrimPrefix(server.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	select {
	case <-readFailed:
	case <-time.After(time.Second):
		t.Fatal("unresponsive peer did not time out")
	}
	select {
	case <-serverDone:
	case <-time.After(time.Second):
		t.Fatal("heartbeat goroutine did not stop")
	}
}
