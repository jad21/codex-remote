// Objetivo: exponer llamadas JSON-RPC correlacionadas sobre una sesión del app-server.
package daemon

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/models"
)

// Client owns one initialized app-server WebSocket and sequential request IDs.
type Client struct {
	conn   *websocket.Conn
	mu     sync.Mutex
	nextID int64
}

// RPCError preserves the app-server error contract for handler-level mapping.
type RPCError struct {
	Code    int
	Message string
}

func (e *RPCError) Error() string { return fmt.Sprintf("app-server RPC %d: %s", e.Code, e.Message) }

// Open establishes and initializes one read/write app-server client.
func Open(ctx context.Context, endpoint Endpoint, name, version string) (*Client, string, error) {
	conn, transport, err := Connect(ctx, endpoint)
	if err != nil {
		return nil, "", err
	}
	client := &Client{conn: conn}
	if _, err := client.call(ctx, "initialize", map[string]any{"clientInfo": map[string]string{"name": name, "version": version}, "capabilities": map[string]bool{"experimentalApi": true}}); err != nil {
		_ = conn.Close()
		return nil, "", err
	}
	if err := client.write(ctx, map[string]any{"method": "initialized", "params": map[string]any{}}); err != nil {
		_ = conn.Close()
		return nil, "", err
	}
	return client, transport, nil
}

// Call performs one request and returns the exact encoded result object.
func (c *Client) Call(ctx context.Context, method string, params json.RawMessage) (json.RawMessage, error) {
	return c.call(ctx, method, params)
}

func (c *Client) call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	stopContext, err := c.armContext(ctx)
	if err != nil {
		return nil, err
	}
	contextArmed := true
	defer func() {
		if contextArmed {
			stopContext()
		}
	}()
	c.nextID++
	id := c.nextID
	if err := c.setDeadline(ctx); err != nil {
		if ctx.Err() != nil {
			_ = c.conn.Close()
		}
		return nil, err
	}
	if err := c.conn.WriteJSON(map[string]any{"id": id, "method": method, "params": params}); err != nil {
		_ = c.conn.Close()
		return nil, errors.New("app-server request write failed")
	}
	for {
		if err := c.setDeadline(ctx); err != nil {
			return nil, err
		}
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			_ = c.conn.Close()
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			return nil, errors.New("app-server response read failed")
		}
		var response struct {
			ID     json.RawMessage `json:"id"`
			Result json.RawMessage `json:"result"`
			Error  *struct {
				Code    int    `json:"code"`
				Message string `json:"message"`
			} `json:"error"`
			Method string `json:"method"`
		}
		if err := json.Unmarshal(raw, &response); err != nil {
			return nil, errors.New("app-server returned invalid JSON-RPC")
		}
		if response.Method != "" {
			continue
		}
		if len(response.ID) == 0 {
			return nil, errors.New("app-server response omitted request ID")
		}
		var received int64
		if err := json.Unmarshal(response.ID, &received); err != nil || received != id {
			continue
		}
		stopContext()
		contextArmed = false
		if err := ctx.Err(); err != nil {
			_ = c.conn.Close()
			return nil, err
		}
		if response.Error != nil {
			return nil, &RPCError{Code: response.Error.Code, Message: response.Error.Message}
		}
		if len(response.Result) == 0 {
			return nil, errors.New("app-server response omitted result")
		}
		return response.Result, nil
	}
}

func (c *Client) write(ctx context.Context, value any) error {
	stopContext, err := c.armContext(ctx)
	if err != nil {
		return err
	}
	contextArmed := true
	defer func() {
		if contextArmed {
			stopContext()
		}
	}()
	if err := c.setDeadline(ctx); err != nil {
		return err
	}
	if err := c.conn.WriteJSON(value); err != nil {
		_ = c.conn.Close()
		return err
	}
	stopContext()
	contextArmed = false
	if err := ctx.Err(); err != nil {
		_ = c.conn.Close()
		return err
	}
	return nil
}

func (c *Client) setDeadline(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	deadline, ok := ctx.Deadline()
	if !ok {
		return c.setConnectionDeadline(time.Time{})
	}
	return c.setConnectionDeadline(deadline)
}

// armContext interrupts blocking WebSocket I/O on cancellation, even without a deadline.
func (c *Client) armContext(ctx context.Context) (func(), error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	cancelDone := make(chan struct{})
	stop := context.AfterFunc(ctx, func() {
		_ = c.setConnectionDeadline(time.Now())
		close(cancelDone)
	})
	return func() {
		if !stop() {
			<-cancelDone
		}
	}, nil
}

func (c *Client) setConnectionDeadline(deadline time.Time) error {
	if err := c.conn.SetReadDeadline(deadline); err != nil {
		return err
	}
	return c.conn.SetWriteDeadline(deadline)
}

// Close closes the underlying transport.
func (c *Client) Close() error { return c.conn.Close() }

var _ models.AppServerClient = (*Client)(nil)
