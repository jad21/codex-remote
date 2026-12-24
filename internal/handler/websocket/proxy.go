// Objetivo: relay WebSocket bidireccional con el daemon compartido y reglas Codex Web.
package websocket

import (
	"context"
	"encoding/json"
	"log"
	"math"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	gorilla "github.com/gorilla/websocket"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/service/daemon"
)

const interruptMethod = "turn/interrupt"

// Proxy owns one connection boundary; it never starts, restarts or sends requests on its own.
type Proxy struct {
	Endpoint        daemon.Endpoint
	Instructions    string
	MaxMessageBytes int64
	upgrader        gorilla.Upgrader
	Hub             *Hub
	PinStore        models.PinStore
}

// NewProxy creates a proxy with origin behavior matching the existing same-origin UI.
func NewProxy(endpoint daemon.Endpoint, instructions string, maxMessageBytes int64, hubs ...*Hub) *Proxy {
	if maxMessageBytes <= 0 {
		maxMessageBytes = 16 << 20
	}
	hub := NewHub()
	if len(hubs) > 0 && hubs[0] != nil {
		hub = hubs[0]
	}
	return &Proxy{Endpoint: endpoint, Instructions: instructions, MaxMessageBytes: maxMessageBytes, Hub: hub, upgrader: gorilla.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}}
}

// ServeHTTP upgrades one browser connection, then relays until either side closes.
func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	browser, err := p.upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	client := &BrowserConn{conn: browser}
	defer client.Close()
	client.SetReadLimit(p.MaxMessageBytes)
	p.Hub.Add(client)
	defer p.Hub.Remove(client)
	upstream, transport, err := daemon.Connect(r.Context(), p.Endpoint)
	if err != nil {
		_ = client.WriteJSON(map[string]any{"method": "codex-web/error", "params": map[string]string{"message": err.Error()}})
		_ = client.WriteControl(gorilla.CloseMessage, gorilla.FormatCloseMessage(gorilla.CloseInternalServerErr, "Codex backend unavailable"), time.Now().Add(time.Second))
		return
	}
	defer upstream.Close()
	upstream.SetReadLimit(p.MaxMessageBytes)
	if err := client.WriteJSON(map[string]any{"method": "codex-web/connected", "params": map[string]string{"transport": transport}}); err != nil {
		return
	}
	heartbeatCtx, stopHeartbeats := context.WithCancel(r.Context())
	browserHeartbeat := startHeartbeat(heartbeatCtx, client.WriteControl, client.SetReadDeadline, client.SetPongHandler, client.Close)
	backendHeartbeat := startHeartbeat(heartbeatCtx, upstream.WriteControl, upstream.SetReadDeadline, upstream.SetPongHandler, upstream.Close)

	pending := make(map[string]InterruptAudit)
	started := make(map[string]time.Time)
	var mu sync.Mutex
	results := make(chan error, 2)
	go func() { results <- p.browserToBackend(r.Context(), client, upstream, pending, started, &mu) }()
	go func() { results <- p.backendToBrowser(r.Context(), client, upstream, pending, started, &mu) }()
	first := <-results
	stopHeartbeats()
	<-browserHeartbeat
	<-backendHeartbeat
	_ = client.WriteControl(gorilla.CloseMessage, gorilla.FormatCloseMessage(gorilla.CloseNormalClosure, ""), time.Now().Add(time.Second))
	_ = upstream.WriteControl(gorilla.CloseMessage, gorilla.FormatCloseMessage(gorilla.CloseNormalClosure, ""), time.Now().Add(time.Second))
	_ = browser.Close()
	_ = upstream.Close()
	<-results
	mu.Lock()
	for _, record := range pending {
		logInterrupt(record, "connection_closed", time.Since(started[record.RequestKey]))
	}
	mu.Unlock()
	if first != nil && !gorilla.IsCloseError(first, gorilla.CloseNormalClosure, gorilla.CloseGoingAway) {
		log.Printf("Codex Web WebSocket relay ended: %v", first)
	}
}

func (p *Proxy) browserToBackend(ctx context.Context, browser *BrowserConn, upstream *gorilla.Conn, pending map[string]InterruptAudit, started map[string]time.Time, mu *sync.Mutex) error {
	for {
		kind, raw, err := browser.ReadMessage()
		if err != nil {
			return err
		}
		if kind != gorilla.TextMessage {
			continue
		}
		rewritten, audit, changed, err := RewriteClientPayload(raw, p.Instructions)
		if err != nil {
			message := "Client sent invalid JSON"
			if strings.Contains(err.Error(), "must be an object") {
				message = "Client message must be an object"
			}
			if writeErr := browser.WriteJSON(map[string]any{"method": "codex-web/error", "params": map[string]string{"message": message}}); writeErr != nil {
				return writeErr
			}
			continue
		}
		if audit != nil {
			mu.Lock()
			if audit.RequestKey != "" {
				if previous, ok := pending[audit.RequestKey]; ok {
					logInterrupt(previous, "request_id_reused", time.Since(started[audit.RequestKey]))
				}
				pending[audit.RequestKey] = *audit
				started[audit.RequestKey] = time.Now()
			}
			mu.Unlock()
			logInterrupt(*audit, "received", 0)
		}
		if !changed {
			rewritten = raw
		}
		if err := upstream.WriteMessage(gorilla.TextMessage, rewritten); err != nil {
			return err
		}
	}
}

func (p *Proxy) backendToBrowser(ctx context.Context, browser *BrowserConn, upstream *gorilla.Conn, pending map[string]InterruptAudit, started map[string]time.Time, mu *sync.Mutex) error {
	for {
		kind, raw, err := upstream.ReadMessage()
		if err != nil {
			return err
		}
		if kind == gorilla.TextMessage {
			var payload map[string]json.RawMessage
			if json.Unmarshal(raw, &payload) == nil {
				var method string
				_ = json.Unmarshal(payload["method"], &method)
				if (method == "thread/archived" || method == "thread/deleted") && p.PinStore != nil {
					var params map[string]json.RawMessage
					_ = json.Unmarshal(payload["params"], &params)
					var threadID string
					_ = json.Unmarshal(params["threadId"], &threadID)
					if validAuditString(threadID) {
						if snapshot, storeErr := p.PinStore.Snapshot(nil, map[string]bool{threadID: false}); storeErr == nil {
							p.Hub.PublishPins(snapshot)
						} else {
							log.Printf("could not clear pin after thread lifecycle event: %v", storeErr)
						}
					}
				}
				if _, hasMethod := payload["method"]; !hasMethod {
					if id, ok := payload["id"]; ok {
						key := interruptResponseKey(id)
						if key != "" {
							mu.Lock()
							if record, ok := pending[key]; ok {
								outcome := "succeeded"
								if _, hasError := payload["error"]; hasError {
									outcome = "backend_error"
								}
								logInterrupt(record, outcome, time.Since(started[key]))
								delete(pending, key)
								delete(started, key)
							}
							mu.Unlock()
						}
					}
				}
			}
		}
		if err := browser.WriteMessage(kind, raw); err != nil {
			return err
		}
	}
}

func logInterrupt(record InterruptAudit, outcome string, duration time.Duration) {
	phase := "completed"
	if outcome == "received" {
		phase = "received"
	}
	entry := map[string]any{"timestamp": time.Now().UTC().Format("2006-01-02T15:04:05.000Z"), "event": "turn_interrupt", "phase": phase, "outcome": outcome, "threadId": record.ThreadID, "turnId": record.TurnID, "source": record.Source}
	if record.RequestID != nil {
		entry["requestId"] = record.RequestID
	}
	if outcome != "received" {
		elapsed := durationMilliseconds(duration)
		if elapsed < 0 {
			elapsed = 0
		}
		entry["durationMs"] = elapsed
	}
	encoded, err := json.Marshal(entry)
	if err == nil {
		log.Printf("audit_event=%s", encoded)
	}
}

func validAuditString(value string) bool {
	if value == "" || utf8.RuneCountInString(value) > 256 || strings.TrimSpace(value) != value {
		return false
	}
	for _, r := range value {
		if r < 0x20 {
			return false
		}
	}
	return true
}

func durationMilliseconds(duration time.Duration) int64 {
	if duration < 0 {
		return 0
	}
	return int64(math.RoundToEven(float64(duration) / float64(time.Millisecond)))
}
