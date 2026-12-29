// Objetivo: observar readState en una conexión aislada y reconciliar solo finalizaciones raíz confirmadas.
package observer

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/service/daemon"
)

type Observer struct {
	endpoint      models.AppServerEndpoint
	registrations models.PushRegistrationStore
	sender        models.PushSender
	onError       func(error)
}

var errPushDestinations = errors.New("load push destinations")

func New(endpoint models.AppServerEndpoint, registrations models.PushRegistrationStore, sender models.PushSender) (*Observer, error) {
	if registrations == nil || sender == nil {
		return nil, errors.New("push observer dependencies are required")
	}
	return &Observer{endpoint: endpoint, registrations: registrations, sender: sender}, nil
}

// SetErrorHandler reports sanitized operational failures without exposing event payloads.
func (o *Observer) SetErrorHandler(handler func(error)) { o.onError = handler }

// Run reconnects with bounded backoff; every reconnect creates a silent baseline to avoid historical alerts.
func (o *Observer) Run(ctx context.Context) {
	backoff := time.Second
	for ctx.Err() == nil {
		err := o.runSession(ctx)
		if ctx.Err() != nil {
			return
		}
		if err != nil && o.onError != nil {
			o.onError(err)
		}
		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			return
		case <-timer.C:
		}
		if backoff < 30*time.Second {
			backoff *= 2
			if backoff > 30*time.Second {
				backoff = 30 * time.Second
			}
		}
	}
}

func (o *Observer) runSession(ctx context.Context) error {
	client, err := openObserverClient(ctx, o.endpoint)
	if err != nil {
		return err
	}
	defer client.Close()
	tracker := NewTracker()
	if err := o.baseline(ctx, client, tracker); err != nil {
		return err
	}
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-client.done:
			return client.connectionError()
		case event := <-client.events:
			if event.Method != "thread/readState/changed" {
				continue
			}
			if err := o.handleReadState(ctx, client, tracker, event); err != nil {
				return err
			}
		}
	}
}

func (o *Observer) baseline(ctx context.Context, client *observerClient, tracker *Tracker) error {
	var cursor any
	for pageCount := 0; pageCount < 10000; pageCount++ {
		params := map[string]any{"limit": 100, "sourceKinds": []string{"cli", "vscode", "appServer"}, "sortKey": "recency_at", "sortDirection": "desc", "cursor": cursor}
		raw, err := observerCall(ctx, client, "thread/list", params)
		if err != nil {
			return err
		}
		var page struct {
			Data       []json.RawMessage     `json:"data"`
			NextCursor *string               `json:"nextCursor"`
			ReadStates map[string]*ReadState `json:"readStates"`
		}
		if json.Unmarshal(raw, &page) != nil || page.Data == nil || page.ReadStates == nil {
			return errors.New("app-server does not provide readable thread state")
		}
		for _, row := range page.Data {
			var thread struct {
				ID             string          `json:"id"`
				ParentThreadID json.RawMessage `json:"parentThreadId"`
			}
			if json.Unmarshal(row, &thread) != nil || thread.ID == "" {
				return errors.New("app-server returned invalid thread metadata")
			}
			state, eligible := page.ReadStates[thread.ID]
			if !eligible || state == nil || state.Revision == "" {
				continue
			}
			turns, err := listRecentTurns(ctx, client, thread.ID)
			if err != nil {
				return err
			}
			tracker.Seed(thread.ID, *state, turns)
		}
		if page.NextCursor == nil {
			return nil
		}
		if *page.NextCursor == "" || (cursor != nil && cursor == *page.NextCursor) {
			return errors.New("app-server repeated thread-list cursor")
		}
		cursor = *page.NextCursor
	}
	return errors.New("app-server thread list exceeded observer page limit")
}

func (o *Observer) handleReadState(ctx context.Context, client *observerClient, tracker *Tracker, event serverEvent) error {
	var params struct {
		ThreadID  string    `json:"threadId"`
		ReadState ReadState `json:"readState"`
	}
	if json.Unmarshal(event.Params, &params) != nil || params.ThreadID == "" || params.ReadState.Revision == "" {
		return errors.New("app-server sent invalid read-state event")
	}
	raw, err := observerCall(ctx, client, "thread/read", map[string]any{"threadId": params.ThreadID})
	if err != nil {
		return err
	}
	lineage, state, metadata, err := parseThreadReadDetails(raw)
	if err != nil {
		return err
	}
	turns, err := listRecentTurns(ctx, client, params.ThreadID)
	if err != nil {
		return err
	}
	next, turnIDs, err := tracker.Reconcile(params.ThreadID, lineage, params.ReadState.Revision, state, turns)
	if err != nil {
		return err
	}
	if len(turnIDs) == 0 {
		tracker.Commit(params.ThreadID, next)
		return nil
	}
	tokens, err := o.registrations.Tokens()
	if err != nil {
		return errPushDestinations
	}
	for _, token := range tokens {
		notification := models.PushNotification{
			ThreadID: params.ThreadID, EventType: models.PushEventTurnCompleted,
			Title: metadata.Title, Body: "Proceso finalizado.", CWD: metadata.CWD,
		}
		if err := sendWithRetry(ctx, o.sender, token, notification); err != nil {
			return err
		}
	}
	tracker.Commit(params.ThreadID, next)
	return nil
}

func parseThreadRead(raw json.RawMessage) (ThreadLineage, ReadState, error) {
	lineage, state, _, err := parseThreadReadDetails(raw)
	return lineage, state, err
}

type threadDisplayMetadata struct {
	Title string
	CWD   string
}

func parseThreadReadDetails(raw json.RawMessage) (ThreadLineage, ReadState, threadDisplayMetadata, error) {
	var response struct {
		Thread    json.RawMessage `json:"thread"`
		ReadState *ReadState      `json:"readState"`
	}
	if json.Unmarshal(raw, &response) != nil || len(response.Thread) == 0 {
		return ThreadLineage{}, ReadState{}, threadDisplayMetadata{}, errors.New("app-server returned invalid thread/read result")
	}
	var thread map[string]json.RawMessage
	if json.Unmarshal(response.Thread, &thread) != nil {
		return ThreadLineage{}, ReadState{}, threadDisplayMetadata{}, errors.New("app-server returned invalid thread metadata")
	}
	metadata := threadDisplayMetadata{Title: readThreadString(thread["name"]), CWD: readThreadString(thread["cwd"])}
	parentRaw, known := thread["parentThreadId"]
	lineage := ThreadLineage{Known: known}
	if known && string(parentRaw) != "null" {
		if json.Unmarshal(parentRaw, &lineage.ParentID) != nil || lineage.ParentID == "" {
			lineage.Known = false
		}
	}
	state := ReadState{}
	if response.ReadState != nil {
		state = *response.ReadState
	}
	if state.Revision == "" {
		if nested, ok := thread["readState"]; ok {
			_ = json.Unmarshal(nested, &state)
		}
	}
	if state.Revision == "" {
		return lineage, state, metadata, errors.New("app-server omitted readState from thread/read")
	}
	return lineage, state, metadata, nil
}

func readThreadString(raw json.RawMessage) string {
	var value string
	if len(raw) == 0 || json.Unmarshal(raw, &value) != nil {
		return ""
	}
	return value
}

func listRecentTurns(ctx context.Context, client *observerClient, threadID string) ([]Turn, error) {
	raw, err := observerCall(ctx, client, "thread/turns/list", map[string]any{"threadId": threadID, "limit": 100, "itemsView": "notLoaded", "sortDirection": "desc", "cursor": nil})
	if err != nil {
		return nil, err
	}
	var response struct {
		Data []Turn `json:"data"`
	}
	if json.Unmarshal(raw, &response) != nil || response.Data == nil {
		return nil, errors.New("app-server returned invalid turn summaries")
	}
	return response.Data, nil
}

func observerCall(parent context.Context, client *observerClient, method string, params any) (json.RawMessage, error) {
	ctx, cancel := context.WithTimeout(parent, 20*time.Second)
	defer cancel()
	return client.Call(ctx, method, params)
}

func sendWithRetry(ctx context.Context, sender models.PushSender, token string, notification models.PushNotification) error {
	var last error
	for attempt := 0; attempt < 3; attempt++ {
		if err := sender.Send(ctx, token, notification); err == nil {
			return nil
		} else {
			last = err
		}
		if attempt < 2 {
			timer := time.NewTimer(time.Duration(attempt+1) * 250 * time.Millisecond)
			select {
			case <-ctx.Done():
				timer.Stop()
				return ctx.Err()
			case <-timer.C:
			}
		}
	}
	return last
}

type serverEvent struct {
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
}
type rpcResponse struct {
	ID     json.RawMessage `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  *struct {
		Code int `json:"code"`
	} `json:"error"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
}
type observerClient struct {
	conn      *websocket.Conn
	writeMu   sync.Mutex
	pendingMu sync.Mutex
	pending   map[int64]chan rpcResponse
	nextID    int64
	events    chan serverEvent
	done      chan struct{}
	doneErr   error
	closeOnce sync.Once
}

func openObserverClient(ctx context.Context, endpoint models.AppServerEndpoint) (*observerClient, error) {
	conn, _, err := daemon.Connect(ctx, daemon.Endpoint(endpoint))
	if err != nil {
		return nil, err
	}
	stopOnCancel := context.AfterFunc(ctx, func() { _ = conn.Close() })
	defer stopOnCancel()
	if err := conn.SetReadDeadline(time.Now().Add(10 * time.Second)); err != nil {
		_ = conn.Close()
		return nil, errors.New("observer initialize deadline failed")
	}
	if err := conn.WriteJSON(map[string]any{"id": 1, "method": "initialize", "params": map[string]any{"clientInfo": map[string]string{"name": "remoto_fcm_observer", "version": "0.1.0"}, "capabilities": map[string]bool{"experimentalApi": true}}}); err != nil {
		_ = conn.Close()
		return nil, errors.New("observer initialize write failed")
	}
	for {
		_, raw, readErr := conn.ReadMessage()
		if readErr != nil {
			_ = conn.Close()
			return nil, errors.New("observer initialize response failed")
		}
		var response rpcResponse
		if json.Unmarshal(raw, &response) != nil {
			_ = conn.Close()
			return nil, errors.New("observer initialize response invalid")
		}
		if response.Method != "" {
			continue
		}
		var id int64
		if json.Unmarshal(response.ID, &id) == nil && id == 1 {
			if response.Error != nil {
				_ = conn.Close()
				return nil, errors.New("observer initialize was rejected")
			}
			break
		}
	}
	if err := conn.WriteJSON(map[string]any{"method": "initialized", "params": map[string]any{}}); err != nil {
		_ = conn.Close()
		return nil, errors.New("observer initialized notification failed")
	}
	if err := conn.SetReadDeadline(time.Time{}); err != nil {
		_ = conn.Close()
		return nil, errors.New("observer read deadline reset failed")
	}
	client := &observerClient{conn: conn, pending: make(map[int64]chan rpcResponse), events: make(chan serverEvent, 64), done: make(chan struct{})}
	go client.readLoop()
	go func() {
		select {
		case <-ctx.Done():
			client.Close()
		case <-client.done:
		}
	}()
	return client, nil
}

func (c *observerClient) Call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	c.pendingMu.Lock()
	c.nextID++
	id := c.nextID
	response := make(chan rpcResponse, 1)
	c.pending[id] = response
	c.pendingMu.Unlock()
	c.writeMu.Lock()
	err := c.conn.WriteJSON(map[string]any{"id": id, "method": method, "params": params})
	c.writeMu.Unlock()
	if err != nil {
		c.pendingMu.Lock()
		delete(c.pending, id)
		c.pendingMu.Unlock()
		return nil, errors.New("observer request write failed")
	}
	select {
	case <-ctx.Done():
		c.pendingMu.Lock()
		delete(c.pending, id)
		c.pendingMu.Unlock()
		return nil, ctx.Err()
	case <-c.done:
		c.pendingMu.Lock()
		delete(c.pending, id)
		c.pendingMu.Unlock()
		return nil, c.connectionError()
	case result := <-response:
		if result.Error != nil {
			return nil, fmt.Errorf("app-server rejected observer read (%d)", result.Error.Code)
		}
		if len(result.Result) == 0 {
			return nil, errors.New("observer RPC omitted result")
		}
		return result.Result, nil
	}
}

func (c *observerClient) readLoop() {
	var finalErr error
	defer func() { c.doneErr = finalErr; close(c.done) }()
	for {
		_, raw, err := c.conn.ReadMessage()
		if err != nil {
			finalErr = errors.New("observer connection closed")
			return
		}
		var message rpcResponse
		if json.Unmarshal(raw, &message) != nil {
			finalErr = errors.New("observer received malformed JSON-RPC")
			return
		}
		if message.Method != "" {
			if message.Method != "thread/readState/changed" {
				continue
			}
			select {
			case c.events <- serverEvent{Method: message.Method, Params: message.Params}:
			default:
				finalErr = errors.New("observer event queue overflow")
				return
			}
			continue
		}
		var id int64
		if json.Unmarshal(message.ID, &id) != nil {
			continue
		}
		c.pendingMu.Lock()
		pending := c.pending[id]
		delete(c.pending, id)
		c.pendingMu.Unlock()
		if pending != nil {
			pending <- message
		}
	}
}

func (c *observerClient) connectionError() error {
	if c.doneErr != nil {
		return c.doneErr
	}
	return errors.New("observer connection closed")
}

func (c *observerClient) Close() { c.closeOnce.Do(func() { _ = c.conn.Close() }) }
