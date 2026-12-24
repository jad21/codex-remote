package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gorilla/websocket"
	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/repository/pins"
)

// Objetivo: conservar la codificación NDJSON byte a byte compatible con json.dumps de Python.
// Criterio: los caracteres HTML quedan literales, Unicode va escapado y cada registro termina en LF.
func TestMarshalHistoryRecordMatchesPythonJSONEncoding(t *testing.T) {
	got, err := marshalHistoryRecord(historyItemRecord{TurnID: "turn-1", Item: json.RawMessage(`{"text":"<&> 🦜"}`)})
	if err != nil {
		t.Fatal(err)
	}
	want := []byte("{\"turnId\":\"turn-1\",\"item\":{\"text\":\"<&> \\ud83e\\udd9c\"}}\n")
	if !bytes.Equal(got, want) {
		t.Fatalf("record=%q want=%q", got, want)
	}
}

// Objetivo: igualar el wire NDJSON de Python para items Unicode con orden de daemon estable.
// Criterio: el orden de claves y escapes por registro coincide byte a byte con json.dumps.
func TestHistoryItemBytesMatchPythonDumpsOrdering(t *testing.T) {
	record := historyItemRecord{TurnID: "turn-1", Item: json.RawMessage(`{"id":"item-1","type":"agentMessage","text":"café 🦜 <&>"}`)}
	got, err := marshalHistoryRecord(record)
	if err != nil {
		t.Fatal(err)
	}
	want := []byte("{\"turnId\":\"turn-1\",\"item\":{\"id\":\"item-1\",\"type\":\"agentMessage\",\"text\":\"caf\\u00e9 \\ud83e\\udd9c <&>\"}}\n")
	if !bytes.Equal(got, want) {
		t.Fatalf("got=%q want=%q", got, want)
	}
}

// Objetivo: mantener el metadata opcional de cada turno en la vista de historial.
// Criterio: campos ausentes se omiten y valores presentes, incluso null, se conservan.
func TestParseHistoryTurnPreservesOptionalMetadata(t *testing.T) {
	turn, err := parseHistoryTurn(json.RawMessage(`{"id":"t","status":"completed","model":null,"startedAt":123}`))
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(turn)
	if err != nil {
		t.Fatal(err)
	}
	var values map[string]json.RawMessage
	if err := json.Unmarshal(encoded, &values); err != nil {
		t.Fatal(err)
	}
	if string(values["startedAt"]) != "123" || string(values["model"]) != "null" || len(values["completedAt"]) != 0 {
		t.Fatalf("turn metadata=%s", encoded)
	}
}

// Objetivo: impedir que un cursor de otro hilo o malformado altere la lectura histórica.
// Criterio: únicamente cursores completos y ligados al thread solicitado se aceptan.
func TestDecodeHistoryCursorRejectsWrongThreadAndInvalidState(t *testing.T) {
	cursor := &historyCursor{ThreadID: "thread-a", Stage: "items", Turn: &historyTurn{ID: "turn-a", Status: "inProgress"}, Offset: 5, Digest: "abc"}
	encoded := encodeHistoryCursor(cursor)
	if _, err := decodeHistoryCursor(encoded, "thread-b"); err == nil {
		t.Fatal("cross-thread cursor was accepted")
	}
	for _, value := range []string{"not-base64", "", "e30="} {
		if value == "" {
			continue
		}
		if decoded, err := decodeHistoryCursor(value, "thread-a"); err == nil && decoded != nil {
			t.Fatalf("invalid cursor %q was accepted: %#v", value, decoded)
		}
	}
}

// Objetivo: mantener el cursor fragmentado interoperable entre Python y Go.
// Criterio: base64 decodifica al mismo json.dumps compacto y ASCII para Unicode/HTML.
func TestHistoryCursorBytesMatchPythonDumps(t *testing.T) {
	model := json.RawMessage(`"café <&>"`)
	cursor := &historyCursor{
		ThreadID: "thread-<&🦜", Turn: &historyTurn{ID: "turn-1", Status: "completed", Model: model},
		TurnCursor: stringPointer("cur/🦜"), Stage: "items", Offset: 12, Digest: "abc",
	}
	want := "eyJ0aHJlYWRJZCI6InRocmVhZC08Jlx1ZDgzZVx1ZGQ5YyIsInR1cm4iOnsiaWQiOiJ0dXJuLTEiLCJzdGF0dXMiOiJjb21wbGV0ZWQiLCJtb2RlbCI6ImNhZlx1MDBlOSA8Jj4ifSwidHVybkN1cnNvciI6ImN1ci9cdWQ4M2VcdWRkOWMiLCJzdGFnZSI6Iml0ZW1zIiwiaXRlbUN1cnNvciI6bnVsbCwib2Zmc2V0IjoxMiwiZGlnZXN0IjoiYWJjIn0="
	if got := encodeHistoryCursor(cursor); got != want {
		t.Fatalf("cursor=%q want=%q", got, want)
	}
}

func stringPointer(value string) *string { return &value }

// Objetivo: conservar Vary solo en el historial, cuya respuesta upstream es comprimible.
// Criterio: una descarga NDJSON exitosa conserva Cache-Control y Vary: Accept-Encoding.
func TestHistoryResponseVariesByAcceptEncoding(t *testing.T) {
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := (&websocket.Upgrader{}).Upgrade(w, r, nil)
		if err != nil {
			return
		}
		defer conn.Close()
		var message map[string]any
		if conn.ReadJSON(&message) != nil {
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": message["id"], "result": map[string]any{}})
		if conn.ReadJSON(&message) != nil || message["method"] != "initialized" {
			return
		}
		if conn.ReadJSON(&message) != nil || message["method"] != "thread/turns/list" {
			return
		}
		_ = conn.WriteJSON(map[string]any{"id": message["id"], "result": map[string]any{"data": []any{}, "nextCursor": nil}})
	}))
	defer backend.Close()
	store, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http")}, store, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "/api/history", strings.NewReader(`{"threadId":"thread-1"}`))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatalf("status=%d Vary=%q body=%s", response.Code, response.Header().Get("Vary"), response.Body)
	}
}

// Objetivo: no convertir respuestas incompletas del backend en estados de preguntas inventados.
// Criterio: un turno sin estado no está pendiente; filas con item nulo son errores explícitos.
func TestQuestionStatusMatchesUpstreamValidation(t *testing.T) {
	turnWithoutStatus := func(string, any) (json.RawMessage, error) {
		return json.RawMessage(`{"data":[{"id":"turn-1"}],"nextCursor":null}`), nil
	}
	status, err := readPendingQuestions(context.Background(), turnWithoutStatus, "thread-1")
	if err != nil || status["pending"] != false || status["turnId"] != "turn-1" {
		t.Fatalf("status=%v err=%v", status, err)
	}

	responses := []json.RawMessage{
		json.RawMessage(`{"data":[{"turnId":"turn-1","item":null}],"nextCursor":null}`),
	}
	call := 0
	rpc := func(method string, _ any) (json.RawMessage, error) {
		if method == "thread/turns/list" {
			return json.RawMessage(`{"data":[{"id":"turn-1","status":"inProgress"}],"nextCursor":null}`), nil
		}
		if call >= len(responses) {
			return nil, errors.New("unexpected RPC")
		}
		result := responses[call]
		call++
		return result, nil
	}
	if _, err := readPendingQuestions(context.Background(), rpc, "thread-1"); !errors.Is(err, errInvalidPage) {
		t.Fatalf("null item should be rejected explicitly; err=%v", err)
	}
}

// Objetivo: evitar perder historial cuando el backend entrega una fila estructuralmente inválida.
// Criterio: item nulo se rechaza antes de construir o emitir un registro NDJSON.
func TestHistoryRejectsNullItem(t *testing.T) {
	client := historyRPCFunc(func(_ context.Context, method string, _ json.RawMessage) (json.RawMessage, error) {
		if method == "thread/turns/list" {
			return json.RawMessage(`{"data":[{"id":"turn-1","status":"completed"}],"nextCursor":null}`), nil
		}
		return json.RawMessage(`{"data":[{"turnId":"turn-1","item":null}],"nextCursor":null}`), nil
	})
	cursor := &historyCursor{ThreadID: "thread-1", Stage: "items", Turn: &historyTurn{ID: "turn-1", Status: "completed"}}
	if _, _, _, err := readHistoryChunk(context.Background(), client, cursor, 1024); !errors.Is(err, errInvalidPage) {
		t.Fatalf("null history item should fail; err=%v", err)
	}
}

// Objetivo: garantizar paginación newest-first sin partir ni perder datos Unicode.
// Criterio: cada respuesta respeta el límite incluso con presupuesto de un byte y los fragmentos se recomponen.
func TestHistoryChunkIsByteBoundedAcrossUnicodeFragments(t *testing.T) {
	client := historyRPCFunc(func(_ context.Context, method string, _ json.RawMessage) (json.RawMessage, error) {
		if method == "thread/turns/list" {
			return json.RawMessage(`{"data":[{"id":"turn-1","status":"completed","model":"m"}],"nextCursor":null}`), nil
		}
		return json.RawMessage(`{"data":[{"turnId":"turn-1","item":{"id":"item-1","type":"agentMessage","text":"🦜<&>"},"startedAtMs":123}],"nextCursor":null}`), nil
	})
	cursor := &historyCursor{ThreadID: "thread-1", Stage: "turn"}
	var output []byte
	for i := 0; i < 4096; i++ {
		chunk, next, reset, err := readHistoryChunk(context.Background(), client, cursor, 1)
		if err != nil {
			t.Fatal(err)
		}
		if len(chunk) > 1 || reset {
			t.Fatalf("chunk length=%d reset=%v", len(chunk), reset)
		}
		output = append(output, chunk...)
		if next == "" {
			break
		}
		cursor, err = decodeHistoryCursor(next, "thread-1")
		if err != nil {
			t.Fatal(err)
		}
		if i == 4095 {
			t.Fatal("pagination did not terminate")
		}
	}
	var records []json.RawMessage
	for _, line := range bytes.Split(bytes.TrimSuffix(output, []byte{'\n'}), []byte{'\n'}) {
		records = append(records, line)
	}
	if len(records) != 2 {
		t.Fatalf("records=%d body=%q", len(records), output)
	}
	var itemRecord struct {
		TurnID string `json:"turnId"`
		Item   struct {
			Text      string `json:"text"`
			StartedAt int    `json:"startedAtMs"`
		} `json:"item"`
	}
	if err := json.Unmarshal(records[1], &itemRecord); err != nil || itemRecord.TurnID != "turn-1" || itemRecord.Item.Text != "🦜<&>" || itemRecord.Item.StartedAt != 123 {
		t.Fatalf("item=%s err=%v", records[1], err)
	}
}

// Objetivo: reiniciar únicamente un fragmento si el backend muta el registro entre chunks.
// Criterio: se informa reset, y la recomposición final contiene la versión nueva sin mezclar bytes.
func TestHistoryChangedFragmentRestartsItsRecord(t *testing.T) {
	text := "before " + string(bytes.Repeat([]byte("x"), 500))
	client := historyRPCFunc(func(_ context.Context, method string, _ json.RawMessage) (json.RawMessage, error) {
		if method == "thread/turns/list" {
			return json.RawMessage(`{"data":[{"id":"turn-1","status":"completed"}],"nextCursor":null}`), nil
		}
		return json.RawMessage(`{"data":[{"turnId":"turn-1","item":{"id":"item-1","type":"agentMessage","text":"` + text + `"}}],"nextCursor":null}`), nil
	})
	cursor := &historyCursor{ThreadID: "thread-1", Stage: "turn"}
	first, next, _, err := readHistoryChunk(context.Background(), client, cursor, 128)
	if err != nil || next == "" {
		t.Fatalf("first chunk=%q cursor=%q err=%v", first, next, err)
	}
	cursor, err = decodeHistoryCursor(next, "thread-1")
	if err != nil {
		t.Fatalf("cursor=%#v err=%v", cursor, err)
	}
	partial, next, _, err := readHistoryChunk(context.Background(), client, cursor, 128)
	if err != nil || next == "" {
		t.Fatalf("partial chunk=%q cursor=%q err=%v", partial, next, err)
	}
	cursor, err = decodeHistoryCursor(next, "thread-1")
	if err != nil || cursor.Offset == 0 {
		t.Fatalf("cursor=%#v err=%v", cursor, err)
	}
	text = "changed " + string(bytes.Repeat([]byte("🐝"), 80))
	second, next, reset, err := readHistoryChunk(context.Background(), client, cursor, 128)
	if err != nil || !reset {
		t.Fatalf("reset=%v err=%v", reset, err)
	}
	completedBoundary := bytes.LastIndexByte(partial, '\n') + 1
	output := append(append([]byte{}, first...), partial[:completedBoundary]...)
	output = append(output, second...)
	for next != "" {
		cursor, err = decodeHistoryCursor(next, "thread-1")
		if err != nil {
			t.Fatal(err)
		}
		chunk, continuation, _, readErr := readHistoryChunk(context.Background(), client, cursor, 128)
		if readErr != nil {
			t.Fatal(readErr)
		}
		output = append(output, chunk...)
		next = continuation
	}
	var latest struct {
		Item struct {
			Text string `json:"text"`
		} `json:"item"`
	}
	lines := bytes.Split(bytes.TrimSpace(output), []byte{'\n'})
	if err := json.Unmarshal(lines[len(lines)-1], &latest); err != nil || latest.Item.Text != text {
		t.Fatalf("final item text=%q err=%v", latest.Item.Text, err)
	}
}

type historyRPCFunc func(context.Context, string, json.RawMessage) (json.RawMessage, error)

func (f historyRPCFunc) Call(ctx context.Context, method string, params json.RawMessage) (json.RawMessage, error) {
	return f(ctx, method, params)
}
