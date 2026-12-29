// Objetivo: serializar escrituras WebSocket y difundir cambios compartidos de pins.
package websocket

import (
	"encoding/json"
	"sync"
	"time"

	wirews "github.com/jad21/codex-remote/internal/protocol/websocket"
	"google.golang.org/protobuf/proto"

	gorilla "github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/models"
)

// BrowserConn serializes writes because one connection serves relay and shared events.
type BrowserConn struct {
	conn    *gorilla.Conn
	writeMu sync.Mutex
}

func (c *BrowserConn) ReadMessage() (int, []byte, error) { return c.conn.ReadMessage() }
func (c *BrowserConn) WriteMessage(kind int, data []byte) error {
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	return c.conn.WriteMessage(kind, data)
}
func (c *BrowserConn) WriteJSON(value any) error {
	jsonValue, err := json.Marshal(value)
	if err != nil {
		return err
	}
	envelope, err := wirews.FromJSON(jsonValue)
	if err != nil {
		return err
	}
	frame, err := proto.Marshal(envelope)
	if err != nil {
		return err
	}
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	return c.conn.WriteMessage(gorilla.BinaryMessage, frame)
}
func (c *BrowserConn) WriteControl(kind int, data []byte, deadline time.Time) error {
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	return c.conn.WriteControl(kind, data, deadline)
}
func (c *BrowserConn) Close() error             { return c.conn.Close() }
func (c *BrowserConn) SetReadLimit(limit int64) { c.conn.SetReadLimit(limit) }
func (c *BrowserConn) SetReadDeadline(deadline time.Time) error {
	return c.conn.SetReadDeadline(deadline)
}
func (c *BrowserConn) SetPongHandler(handler func(string) error) { c.conn.SetPongHandler(handler) }

// Hub tracks live browser sockets for pin snapshots; a slow client cannot block peers.
type Hub struct {
	mu      sync.RWMutex
	clients map[*BrowserConn]struct{}
}

func NewHub() *Hub                        { return &Hub{clients: make(map[*BrowserConn]struct{})} }
func (h *Hub) Add(client *BrowserConn)    { h.mu.Lock(); h.clients[client] = struct{}{}; h.mu.Unlock() }
func (h *Hub) Remove(client *BrowserConn) { h.mu.Lock(); delete(h.clients, client); h.mu.Unlock() }
func (h *Hub) PublishPins(snapshot models.PinSnapshot) {
	value := map[string]any{"method": "codex-web/pins/updated", "params": snapshot}
	h.mu.RLock()
	clients := make([]*BrowserConn, 0, len(h.clients))
	for client := range h.clients {
		clients = append(clients, client)
	}
	h.mu.RUnlock()
	for _, client := range clients {
		_ = client.WriteControl(gorilla.PingMessage, nil, time.Now().Add(time.Second))
		_ = client.WriteJSON(value)
	}
}

// PublishTags sends only a fully committed, revisioned tag snapshot to connected clients.
func (h *Hub) PublishTags(snapshot models.TagsSnapshot) {
	value := map[string]any{"method": "codex-web/tags/updated", "params": snapshot}
	h.mu.RLock()
	clients := make([]*BrowserConn, 0, len(h.clients))
	for client := range h.clients {
		clients = append(clients, client)
	}
	h.mu.RUnlock()
	for _, client := range clients {
		_ = client.WriteControl(gorilla.PingMessage, nil, time.Now().Add(time.Second))
		_ = client.WriteJSON(value)
	}
}

var _ models.PinBroadcaster = (*Hub)(nil)
var _ models.TagBroadcaster = (*Hub)(nil)
