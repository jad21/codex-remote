package api

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	protocolstream "github.com/jad21/codex-remote/internal/protocol/stream"
	"google.golang.org/protobuf/proto"
)

type searchClient struct {
	responses map[string][]json.RawMessage
	calls     []string
	closed    bool
}

func (c *searchClient) Call(_ context.Context, method string, params json.RawMessage) (json.RawMessage, error) {
	var request map[string]json.RawMessage
	_ = json.Unmarshal(params, &request)
	var id string
	if method == "thread/read" {
		_ = json.Unmarshal(request["threadId"], &id)
	} else if method == "thread/list" {
		id = "page"
	}
	c.calls = append(c.calls, method+":"+id)
	queue := c.responses[method+":"+id]
	if len(queue) == 0 {
		return nil, errors.New("unexpected RPC")
	}
	c.responses[method+":"+id] = queue[1:]
	return queue[0], nil
}
func (c *searchClient) Close() error { c.closed = true; return nil }

type searchConnector struct {
	client *searchClient
	err    error
}

func (c searchConnector) Open(context.Context, models.AppServerEndpoint, string, string) (models.AppServerClient, string, error) {
	return c.client, "test", c.err
}

// Objetivo: validar límites y campos tipados antes de abrir el daemon.
// ```mermaid
// flowchart LR
//
//	Request --> Validate -->|invalid| 400
//	Validate -->|valid| OpenDaemon
//
// ```
func TestSearchRequestValidation(t *testing.T) {
	settings := config.Settings{MaxMessageBytes: 1 << 20}
	client := &searchClient{}
	mux := http.NewServeMux()
	if err := RegisterSearch(mux, settings, searchConnector{client: client}); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name    string
		request *protocol.SearchRequest
		want    string
	}{
		{"empty query", &protocol.SearchRequest{Q: "  "}, "q is required"},
		{"limit", &protocol.SearchRequest{Q: "x", Limit: proto.Uint32(201)}, "limit must be between 1 and 200"},
		{"date", &protocol.SearchRequest{Q: "x", From: proto.String("2026-02-30")}, "from must be a valid date"},
		{"timezone", &protocol.SearchRequest{Q: "x", Timezone: "No/Such_Zone"}, "timezone must be a valid IANA time zone"},
		{"range", &protocol.SearchRequest{Q: "x", From: proto.String("2026-02-02"), To: proto.String("2026-02-01")}, "from must not be after to"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := newProtoTestRequest(t, http.MethodPost, "/api/search", tc.request)
			res := httptest.NewRecorder()
			mux.ServeHTTP(res, req)
			var response protocol.ApiError
			if err := proto.Unmarshal(res.Body.Bytes(), &response); err != nil || res.Code != 400 || !strings.Contains(response.GetMessage(), tc.want) {
				t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
			}
		})
	}
	if len(client.calls) != 0 {
		t.Fatalf("invalid request reached daemon: %v", client.calls)
	}
}

// Objetivo: conservar filtrado por zona horaria, orden, progreso y resultado en stream Protobuf.
// ```mermaid
// flowchart LR
//
//	ListThreads --> ReadHistory --> Match --> ProtobufProgress --> ProtobufFinal
//
// ```
func TestSearchStreamsSortedConversationMatches(t *testing.T) {
	client := &searchClient{responses: map[string][]json.RawMessage{
		"thread/list:page": {json.RawMessage(`{"data":[{"id":"a","name":"A"},{"id":"b","name":"B"}],"nextCursor":null}`)},
		"thread/read:a":    {json.RawMessage(`{"thread":{"id":"a","createdAt":1769900000,"turns":[{"id":"ta","startedAt":1770000000,"completedAt":1770000001,"items":[{"id":"ua","type":"userMessage","content":[{"type":"text","text":"Straße query"}]},{"id":"aa","type":"agentMessage","text":"later query"}]}]}}`)},
		"thread/read:b":    {json.RawMessage(`{"thread":{"id":"b","createdAt":1770100000,"turns":[{"id":"tb","startedAt":1770100000,"items":[{"id":"ub","type":"userMessage","content":[{"type":"text","text":"QUERY from user"}]}]}]}}`)},
	}}
	mux := http.NewServeMux()
	if err := RegisterSearch(mux, config.Settings{}, searchConnector{client: client}); err != nil {
		t.Fatal(err)
	}
	req := newProtoTestRequest(t, http.MethodPost, "/api/search", &protocol.SearchRequest{Q: "query", Sort: "oldest", Timezone: "UTC", Limit: proto.Uint32(10)})
	req.Header.Set("Accept", protoStreamMediaType)
	res := httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	if res.Code != 200 || res.Header().Get("Content-Type") != protoStreamMediaType {
		t.Fatalf("status=%d headers=%v body=%s", res.Code, res.Header(), res.Body.String())
	}
	reader := bufio.NewReader(bytes.NewReader(res.Body.Bytes()))
	var records []*protocol.SearchStreamRecord
	for {
		record := new(protocol.SearchStreamRecord)
		err := protocolstream.ReadDelimited(reader, record, 1<<20)
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		records = append(records, record)
	}
	if len(records) < 2 {
		t.Fatalf("expected progress and final records: %s", res.Body.String())
	}
	progress := records[0].GetProgress()
	if progress == nil || len(progress.GetResults()) != 0 {
		t.Fatalf("progress=%#v", progress)
	}
	final := records[len(records)-1].GetResponse()
	if final == nil || final.GetTotal() != 2 || len(final.GetResults()) != 2 || final.GetResults()[0].GetThreadId() != "a" || final.GetResults()[0].GetRole() != "user" || final.GetResults()[0].GetMatchedText() != "query" || final.GetTimezone() != "UTC" {
		t.Fatalf("unexpected final result: %+v", final)
	}
	if !client.closed {
		t.Fatal("search client was not closed")
	}
}

// Objetivo: preservar expansiones Unicode de casefold y ordenar por timestamp con secuencia estable.
// ```mermaid
// flowchart LR
//
//	Text --> CaseFold --> MatchRange
//	EqualTimestamp --> SequenceOrder
//
// ```
func TestSearchUnicodeCaseFoldAndStableOrder(t *testing.T) {
	start, end, ok := caseFoldMatch("Straße and ẞeta", "STRASSE")
	if !ok || string([]rune("Straße and ẞeta")[start:end]) != "Straße" {
		t.Fatalf("case-fold match = %d:%d, %v", start, end, ok)
	}
	a := searchMatch{timestamp: 5, sequence: 0}
	b := searchMatch{timestamp: 5, sequence: 1}
	if !searchLess(a, b, "asc") || searchLess(b, a, "asc") {
		t.Fatal("equal timestamps must retain source order")
	}
}

// Objetivo: validar paginación completa, deduplicación y rechazo de cursor repetido.
// ```mermaid
// flowchart LR
//
//	Page1 --> Cursor --> Page2 --> Deduplicate --> Results
//	RepeatedCursor --> ProtocolError
//
// ```
func TestSearchThreadPaginationAndRepeatedCursor(t *testing.T) {
	calls := 0
	call := func(_ context.Context, method string, params any) (json.RawMessage, error) {
		if method != "thread/list" {
			t.Fatalf("unexpected method %s", method)
		}
		page := calls
		calls++
		if page == 0 {
			return json.RawMessage(`{"data":[{"id":"a"}],"nextCursor":"next"}`), nil
		}
		if page == 1 {
			p := params.(map[string]any)
			if p["cursor"] != "next" {
				t.Fatalf("cursor=%v", p["cursor"])
			}
			return json.RawMessage(`{"data":[{"id":"a"},{"id":"b"}],"nextCursor":null}`), nil
		}
		return nil, errors.New("extra page request")
	}
	threads, err := listSearchThreads(context.Background(), call)
	if err != nil || len(threads) != 2 || calls != 2 || rawStringField(threads[1], "id") != "b" {
		t.Fatalf("threads=%v calls=%d err=%v", threads, calls, err)
	}
	calls = 0
	repeated := func(context.Context, string, any) (json.RawMessage, error) {
		calls++
		return json.RawMessage(`{"data":[{"id":"a"}],"nextCursor":"same"}`), nil
	}
	if _, err := listSearchThreads(context.Background(), repeated); err == nil {
		t.Fatal("repeated cursor was accepted")
	}
}

// Objetivo: aplicar límites de fecha en la zona elegida y escoger el extremo temporal según orden.
// ```mermaid
// flowchart LR
//
//	TurnTimes --> TimezoneDate --> DateFilter --> OldestOrNewestMatch
//
// ```
func TestSearchTimezoneDateAndPerThreadOrder(t *testing.T) {
	instant := time.Date(2026, 1, 1, 1, 0, 0, 0, time.UTC).Unix()
	raw := json.RawMessage(`{"id":"thread","name":"Title","turns":[{"id":"turn","startedAt":` + strconv.FormatInt(instant, 10) + `,"completedAt":` + strconv.FormatInt(instant+60, 10) + `,"items":[{"id":"u","type":"userMessage","content":[{"type":"text","text":"query first"}]},{"id":"a","type":"agentMessage","text":"query latest"}]}]}`)
	location, err := time.LoadLocation("America/Los_Angeles")
	if err != nil {
		t.Fatal(err)
	}
	from, _ := time.Parse("2006-01-02", "2025-12-31")
	oldest := searchRequest{query: "query", sortDirection: "asc", location: location, from: &from}
	match, ok := findThreadMatch(raw, oldest)
	if !ok || match.ItemID != "u" || match.TimestampSource != "turn" {
		t.Fatalf("oldest match = %+v, %v", match, ok)
	}
	newest := oldest
	newest.sortDirection = "desc"
	match, ok = findThreadMatch(raw, newest)
	if !ok || match.ItemID != "a" {
		t.Fatalf("newest match = %+v, %v", match, ok)
	}
	wrongDate, _ := time.Parse("2006-01-02", "2026-01-01")
	oldest.from, oldest.to = &wrongDate, &wrongDate
	if _, ok := findThreadMatch(raw, oldest); ok {
		t.Fatal("UTC date was used instead of requested timezone")
	}
}

// Objetivo: mantener el tamaño del snippet y señalar recortes a ambos lados del match.
// ```mermaid
// flowchart LR
//
//	LongText --> CenterOnMatch --> Ellipses --> BoundedSnippet
//
// ```
func TestSearchMatchedExcerptBounds(t *testing.T) {
	text := strings.Repeat("a", 300) + "needle" + strings.Repeat("b", 300)
	snippet := matchedExcerpt(text, 300, 306, maxSearchSnippetChars)
	if utf8.RuneCountInString(snippet) > maxSearchSnippetChars+2 || !strings.HasPrefix(snippet, "…") || !strings.HasSuffix(snippet, "…") || !strings.Contains(snippet, "needle") {
		t.Fatalf("snippet length=%d value=%q", utf8.RuneCountInString(snippet), snippet)
	}
}

// Objetivo: reconectar tras un historial inaccesible y continuar marcando resultados parciales.
// ```mermaid
// flowchart LR
//
//	ReadAError --> SkipA --> Reconnect --> ReadB --> PartialResults
//
// ```
func TestSearchReconnectsAfterThreadReadFailure(t *testing.T) {
	first := &searchClient{responses: map[string][]json.RawMessage{"thread/list:page": {json.RawMessage(`{"data":[{"id":"a"},{"id":"b"}],"nextCursor":null}`)}}}
	second := &searchClient{responses: map[string][]json.RawMessage{"thread/read:b": {json.RawMessage(`{"thread":{"id":"b","turns":[{"id":"tb","startedAt":1770000000,"items":[{"id":"ib","type":"userMessage","content":[{"type":"text","text":"needle"}]}]}]}}`)}}}
	connector := &rotatingSearchConnector{clients: []*searchClient{first, second}}
	request, err := parseSearchRequest(map[string]json.RawMessage{"q": json.RawMessage(`"needle"`)})
	if err != nil {
		t.Fatal(err)
	}
	results, total, skipped, timedOut, err := runSearch(context.Background(), config.Settings{}, connector, request, nil)
	if err != nil || total != 1 || skipped != 1 || timedOut || len(results) != 1 || results[0].ThreadID != "b" || connector.opens != 2 {
		t.Fatalf("results=%+v total=%d skipped=%d timedOut=%v opens=%d err=%v", results, total, skipped, timedOut, connector.opens, err)
	}
}

type rotatingSearchConnector struct {
	clients []*searchClient
	opens   int
}

func (c *rotatingSearchConnector) Open(context.Context, models.AppServerEndpoint, string, string) (models.AppServerClient, string, error) {
	index := c.opens
	c.opens++
	if index >= len(c.clients) {
		return nil, "", errors.New("no test client")
	}
	return c.clients[index], "test", nil
}

// Objetivo: cubrir expansiones Unicode de casefold ajenas a las ligaduras latinas.
// ```mermaid
// flowchart LR
//
//	ArmenianLigature --> FullUnicodeFold --> OriginalRuneRange
//
// ```
func TestSearchFullUnicodeCaseFoldExpansion(t *testing.T) {
	start, end, ok := caseFoldMatch("prefix և suffix", "ԵՒ")
	if !ok || string([]rune("prefix և suffix")[start:end]) != "և" {
		t.Fatalf("expanded fold range = %d:%d, %v", start, end, ok)
	}
}

// Objetivo: conservar respuesta JSON heredada y mapear el fallo de conexión inicial.
// ```mermaid
// flowchart LR
//
//	Request --> Open -->|ok| JSONResponse
//	Open -->|unavailable| 503
//
// ```
func TestSearchProtobufResponseAndUnavailableBackend(t *testing.T) {
	client := &searchClient{responses: map[string][]json.RawMessage{"thread/list:page": {json.RawMessage(`{"data":[],"nextCursor":null}`)}}}
	mux := http.NewServeMux()
	if err := RegisterSearch(mux, config.Settings{}, searchConnector{client: client}); err != nil {
		t.Fatal(err)
	}
	req := newProtoTestRequest(t, http.MethodPost, "/api/search", &protocol.SearchRequest{Q: "needle"})
	res := httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	var searchResponse protocol.SearchResponse
	if err := proto.Unmarshal(res.Body.Bytes(), &searchResponse); err != nil || res.Code != http.StatusOK || res.Header().Get("Content-Type") != protoMediaType || searchResponse.GetTimezone() != "UTC" {
		t.Fatalf("status=%d headers=%v body=%s", res.Code, res.Header(), res.Body.String())
	}

	mux = http.NewServeMux()
	if err := RegisterSearch(mux, config.Settings{}, searchConnector{err: errors.New("offline")}); err != nil {
		t.Fatal(err)
	}
	req = newProtoTestRequest(t, http.MethodPost, "/api/search", &protocol.SearchRequest{Q: "needle"})
	res = httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	var errorResponse protocol.ApiError
	if err := proto.Unmarshal(res.Body.Bytes(), &errorResponse); err != nil || res.Code != http.StatusBadGateway || !strings.Contains(errorResponse.GetMessage(), "Could not search chat history") {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}

	mux = http.NewServeMux()
	if err := RegisterSearch(mux, config.Settings{}, searchConnector{err: errors.New("CODEX_APP_SERVER_URL must begin with ws:// or wss://")}); err != nil {
		t.Fatal(err)
	}
	req = newProtoTestRequest(t, http.MethodPost, "/api/search", &protocol.SearchRequest{Q: "needle"})
	res = httptest.NewRecorder()
	mux.ServeHTTP(res, req)
	errorResponse.Reset()
	if err := proto.Unmarshal(res.Body.Bytes(), &errorResponse); err != nil || res.Code != http.StatusServiceUnavailable || !strings.Contains(errorResponse.GetMessage(), "Codex backend is unavailable") {
		t.Fatalf("status=%d body=%s", res.Code, res.Body.String())
	}
}
