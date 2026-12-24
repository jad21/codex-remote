// Objetivo: mantener vivas las dos conexiones del relay y detectar peers sin respuesta.
package websocket

import (
	"context"
	"time"

	gorilla "github.com/gorilla/websocket"
)

const (
	websocketPingInterval = 30 * time.Second
	websocketPongWait     = 65 * time.Second
	websocketWriteWait    = 10 * time.Second
)

type controlWriter func(int, []byte, time.Time) error
type readDeadlineSetter func(time.Time) error
type pongHandlerSetter func(func(string) error)

func startHeartbeat(ctx context.Context, write controlWriter, setReadDeadline readDeadlineSetter, setPongHandler pongHandlerSetter, closeConnection func() error) <-chan struct{} {
	return startHeartbeatAt(ctx, write, setReadDeadline, setPongHandler, closeConnection, websocketPingInterval, websocketPongWait, websocketWriteWait)
}

func startHeartbeatAt(ctx context.Context, write controlWriter, setReadDeadline readDeadlineSetter, setPongHandler pongHandlerSetter, closeConnection func() error, interval, pongWait, writeWait time.Duration) <-chan struct{} {
	done := make(chan struct{})
	if err := setReadDeadline(time.Now().Add(pongWait)); err != nil {
		_ = closeConnection()
		close(done)
		return done
	}
	setPongHandler(func(string) error { return setReadDeadline(time.Now().Add(pongWait)) })
	go func() {
		defer close(done)
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if err := write(gorilla.PingMessage, []byte("keepalive"), time.Now().Add(writeWait)); err != nil {
					_ = closeConnection()
					return
				}
			}
		}
	}()
	return done
}
