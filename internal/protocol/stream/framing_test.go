package stream

import (
	"bufio"
	"bytes"
	"io"
	"testing"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

type fragmentedReader struct {
	reader io.Reader
	chunk  int
}

func (reader fragmentedReader) Read(target []byte) (int, error) {
	if len(target) > reader.chunk {
		target = target[:reader.chunk]
	}
	return reader.reader.Read(target)
}

func TestDelimitedRecordsSurvivePartialReadsAndEOF(t *testing.T) {
	// Objetivo: leer registros Protobuf aunque cada lectura de red entregue fragmentos parciales.
	// Flujo: records → varint framing → one-byte reader → decoded records → EOF.
	// Mermaid: flowchart LR; A[Message] --> B[WriteDelimited]; B --> C[Byte stream]; C --> D[Partial reads]; D --> E[ReadDelimited]
	records := []*protocol.HistoryStreamRecord{
		{Record: &protocol.HistoryStreamRecord_Fragment{Fragment: &protocol.HistoryFragment{Data: []byte("first")}}},
		{Record: &protocol.HistoryStreamRecord_Reset_{Reset_: &protocol.HistoryReset{Cursor: "second"}}},
	}
	var body bytes.Buffer
	for _, record := range records {
		if err := WriteDelimited(&body, record); err != nil {
			t.Fatalf("WriteDelimited() error = %v", err)
		}
	}
	reader := bufio.NewReader(fragmentedReader{reader: bytes.NewReader(body.Bytes()), chunk: 1})
	for index, want := range records {
		var got protocol.HistoryStreamRecord
		if err := ReadDelimited(reader, &got, 1024); err != nil {
			t.Fatalf("ReadDelimited(%d) error = %v", index, err)
		}
		if !bytes.Equal(got.GetFragment().GetData(), want.GetFragment().GetData()) && index == 0 {
			t.Fatalf("first fragment = %q", got.GetFragment().GetData())
		}
		if got.GetReset_().GetCursor() != want.GetReset_().GetCursor() && index == 1 {
			t.Fatalf("reset cursor = %q", got.GetReset_().GetCursor())
		}
	}
	var extra protocol.HistoryStreamRecord
	if err := ReadDelimited(reader, &extra, 1024); err != io.EOF {
		t.Fatalf("terminal read error = %v, want EOF", err)
	}
}

func TestDelimitedReaderRejectsOversizedAndTruncatedRecords(t *testing.T) {
	// Objetivo: rechazar longitudes que exceden el límite y tramas incompletas.
	// Flujo: framed bytes → size validation → decode or explicit failure.
	// Mermaid: flowchart LR; A[Frame] --> B{Within max and complete?}; B -->|no| C[Error]; B -->|yes| D[Message]
	var oversized bytes.Buffer
	if err := WriteDelimited(&oversized, &protocol.HistoryStreamRecord{Record: &protocol.HistoryStreamRecord_Reset_{Reset_: &protocol.HistoryReset{Cursor: "too-long"}}}); err != nil {
		t.Fatal(err)
	}
	var got protocol.HistoryStreamRecord
	if err := ReadDelimited(bufio.NewReader(bytes.NewReader(oversized.Bytes())), &got, 1); err == nil {
		t.Fatal("oversized frame unexpectedly decoded")
	}
	if err := ReadDelimited(bufio.NewReader(bytes.NewReader([]byte{4, 8})), &got, 1024); err == nil {
		t.Fatal("truncated frame unexpectedly decoded")
	}
}

func TestDelimitedWriterRejectsOversizedRecordWithoutPartialFrame(t *testing.T) {
	// Objetivo: no emitir prefijos parciales para registros mayores que el límite configurado.
	// Flujo: mensaje → medidor protobuf oficial → rechazar antes de escribir.
	// Mermaid: flowchart LR; A[Message] --> B{proto.Size <= max?}; B -->|no| C[No bytes + error]; B -->|yes| D[Delimited frame]
	var body bytes.Buffer
	message := &protocol.HistoryStreamRecord{Record: &protocol.HistoryStreamRecord_Reset_{Reset_: &protocol.HistoryReset{Cursor: "too-long"}}}
	if err := WriteDelimitedLimit(&body, message, 1); err == nil || body.Len() != 0 {
		t.Fatalf("oversized write error=%v bytes=%d", err, body.Len())
	}
}

func TestDeterministicDelimitedMapStableForCursorOffsets(t *testing.T) {
	// Objetivo: mantener byte offsets de reanudación estables aunque el valor Protobuf tenga mapas.
	message := &protocol.HistoryRecord{Value: &protocol.JsonValue{Kind: &protocol.JsonValue_ObjectValue{ObjectValue: &protocol.JsonObject{Fields: map[string]*protocol.JsonValue{
		"z": {Kind: &protocol.JsonValue_StringValue{StringValue: "último"}},
		"a": {Kind: &protocol.JsonValue_StringValue{StringValue: "primero"}},
	}}}}}
	var first, second bytes.Buffer
	if err := WriteDelimitedDeterministic(&first, message); err != nil {
		t.Fatal(err)
	}
	if err := WriteDelimitedDeterministic(&second, message); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(first.Bytes(), second.Bytes()) {
		t.Fatalf("deterministic frames differ: %x vs %x", first.Bytes(), second.Bytes())
	}
}
