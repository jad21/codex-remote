package websocket

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

// Objetivo: añadir instrucciones solo a métodos de ciclo de conversación.
// Flujo: método elegible + instrucciones existentes → concatenación estable; otro método → bytes intactos.
func TestRewriteClientPayloadAddsInstructionsOnlyToThreadLifecycle(t *testing.T) {
	input := []byte(`{"id":1,"method":"thread/start","params":{"developerInstructions":"existing"}}`)
	got, audit, changed, err := RewriteClientPayload(input, "local rules")
	if err != nil || audit != nil || !changed {
		t.Fatalf("rewrite result: changed=%v audit=%v err=%v", changed, audit, err)
	}
	var payload map[string]any
	if err := json.Unmarshal(got, &payload); err != nil {
		t.Fatal(err)
	}
	params := payload["params"].(map[string]any)
	if params["developerInstructions"] != "existing\n\nlocal rules" {
		t.Fatalf("instructions = %#v", params)
	}
	other := []byte(`{"id":2,"method":"thread/list","params":{}}`)
	got, _, changed, err = RewriteClientPayload(other, "local rules")
	if err != nil || changed || string(got) != string(other) {
		t.Fatalf("unrelated payload changed: %q %v", got, err)
	}
}

// Objetivo: quitar metadatos locales de interrupción antes de exponer JSON-RPC al daemon.
// Flujo: turn/interrupt con metadatos → solo protocolo estándar reenviado + atribución limitada.
func TestRewriteClientPayloadRemovesAndLimitsInterruptMetadata(t *testing.T) {
	input := []byte(`{"id":"stop-1","method":"turn/interrupt","params":{"threadId":"thread-1","turnId":"turn-1"},"_codexWebAudit":{"source":"composer_stop_button"}}`)
	got, audit, changed, err := RewriteClientPayload(input, "")
	if err != nil || !changed || audit == nil {
		t.Fatalf("interrupt result: changed=%v audit=%v err=%v", changed, audit, err)
	}
	var payload map[string]any
	if err := json.Unmarshal(got, &payload); err != nil {
		t.Fatal(err)
	}
	if _, ok := payload["_codexWebAudit"]; ok {
		t.Fatal("local audit field reached backend")
	}
	if audit.Source != "composer_stop_button" || audit.ThreadID != "thread-1" || audit.RequestID != "stop-1" {
		t.Fatalf("audit = %#v", audit)
	}
}

// Objetivo: fallar explícitamente con JSON inválido sin alterar el frame original.
// Flujo: bytes inválidos → error parseable → el proxy puede notificar y continuar.
func TestRewriteClientPayloadRejectsMalformedJSON(t *testing.T) {
	if _, _, _, err := RewriteClientPayload([]byte("{"), "rules"); err == nil {
		t.Fatal("malformed JSON accepted")
	}
}

// Objetivo: cerrar el frame al único objeto JSON para que basura posterior nunca llegue al daemon.
// Criterio: un objeto válido seguido de texto, otro objeto o whitespace inválido se rechaza.
func TestRewriteClientPayloadRejectsTrailingData(t *testing.T) {
	for _, input := range []string{
		`{"id":1,"method":"thread/list"} garbage`,
		`{"id":1,"method":"thread/list"} {}`,
	} {
		if _, _, _, err := RewriteClientPayload([]byte(input), "rules"); err == nil {
			t.Fatalf("trailing data accepted: %q", input)
		}
	}
	if _, _, changed, err := RewriteClientPayload([]byte(`{"id":1,"method":"thread/list"}   `), "rules"); err != nil || changed {
		t.Fatalf("valid trailing whitespace changed behavior: changed=%v err=%v", changed, err)
	}
}

// Objetivo: correlacionar identificadores enteros JSON sin truncar enteros arbitrarios de Python.
// Criterio: enteros grandes conservan su clave y los floats/bools no se toman como request IDs.
func TestInterruptAuditPreservesArbitraryIntegerIDs(t *testing.T) {
	large := []byte(`{"id":123456789012345678901234567890,"method":"turn/interrupt","params":{}}`)
	_, audit, _, err := RewriteClientPayload(large, "")
	if err != nil || audit == nil || audit.RequestKey != "number:123456789012345678901234567890" {
		t.Fatalf("large audit=%#v err=%v", audit, err)
	}
	for _, id := range []string{"1.0", "1e3", "true"} {
		input := []byte(`{"id":` + id + `,"method":"turn/interrupt","params":{}}`)
		_, audit, _, err := RewriteClientPayload(input, "")
		if err != nil || audit == nil || audit.RequestKey != "" || audit.RequestID != nil {
			t.Fatalf("id=%s audit=%#v err=%v", id, audit, err)
		}
	}
}

// Objetivo: medir duraciones como Python round() sin truncar ni redondear mitades hacia arriba.
// Criterio: el milisegundo más cercano usa ties-to-even y las duraciones negativas quedan en cero.
func TestDurationMillisecondsUsesPythonRounding(t *testing.T) {
	for _, item := range []struct {
		duration time.Duration
		want     int64
	}{
		{500 * time.Microsecond, 0},
		{1500 * time.Microsecond, 2},
		{2500 * time.Microsecond, 2},
		{-time.Millisecond, 0},
	} {
		if got := durationMilliseconds(item.duration); got != item.want {
			t.Errorf("duration=%s got=%d want=%d", item.duration, got, item.want)
		}
	}
}

// Objetivo: conservar el límite Unicode de los identificadores de auditoría.
// Criterio: se cuentan code points como Python len(), no el tamaño en bytes UTF-8.
func TestAuditIdentifiersCountUnicodeCharacters(t *testing.T) {
	if got := auditString(strings.Repeat("🦜", 200)); got == "" || !validAuditString(strings.Repeat("🦜", 200)) {
		t.Fatal("valid Unicode identifier was rejected by byte length")
	}
	if auditString(strings.Repeat("🦜", 257)) != "" || validAuditString(strings.Repeat("🦜", 257)) {
		t.Fatal("identifier beyond Python's character limit was accepted")
	}
}

// Objetivo: correlacionar las respuestas con el mismo tipo/normalización del ID recibido.
// Criterio: enteros arbitrarios y cadenas Unicode vuelven a la misma clave; floats no correlacionan.
func TestInterruptResponseKeyMatchesRequestID(t *testing.T) {
	for raw, want := range map[string]string{
		`123456789012345678901234567890`:     "number:123456789012345678901234567890",
		`-0`:                                 "number:0",
		`"` + strings.Repeat("🦜", 200) + `"`: "string:" + strings.Repeat("🦜", 200),
		`1.0`:                                "",
		`true`:                               "",
	} {
		if got := interruptResponseKey(json.RawMessage(raw)); got != want {
			t.Errorf("raw=%q got=%q want=%q", raw, got, want)
		}
	}
}
