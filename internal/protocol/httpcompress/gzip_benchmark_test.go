package httpcompress

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

// Objetivo: comparar bytes, CPU y allocations de una página sintética representativa en ambos wires.
func BenchmarkListWireFormats(b *testing.B) {
	rows := make([]map[string]any, 25)
	protoRows := make([]*protocol.JsonValue, 25)
	for index := range rows {
		row := map[string]any{
			"id": fmt.Sprintf("thread-%02d", index), "name": fmt.Sprintf("Synthetic conversation %02d", index),
			"cwd": "/workspace/remoto/project", "createdAt": int64(1_766_225_600 + index),
			"updatedAt": int64(1_766_225_900 + index), "recencyAt": int64(1_766_225_900 + index),
			"preview": strings.Repeat("conversation preview text ", 6),
		}
		rows[index] = row
		encoded, err := json.Marshal(row)
		if err != nil {
			b.Fatal(err)
		}
		protoRows[index], err = dynamic.FromJSON(encoded)
		if err != nil {
			b.Fatal(err)
		}
	}
	jsonValue := map[string]any{"data": rows, "nextCursor": nil}
	jsonPayload, err := json.Marshal(jsonValue)
	if err != nil {
		b.Fatal(err)
	}
	protoValue := &protocol.ThreadListResponse{Data: protoRows}
	protoPayload, err := proto.Marshal(protoValue)
	if err != nil {
		b.Fatal(err)
	}
	b.ReportMetric(float64(len(jsonPayload)), "json-bytes/op")
	b.ReportMetric(float64(len(protoPayload)), "protobuf-bytes/op")

	for _, benchmark := range []struct {
		name   string
		encode func() ([]byte, error)
		gzip   bool
	}{
		{"json", func() ([]byte, error) { return json.Marshal(jsonValue) }, false},
		{"protobuf", func() ([]byte, error) { return proto.Marshal(protoValue) }, false},
		{"json+gzip", func() ([]byte, error) { return json.Marshal(jsonValue) }, true},
		{"protobuf+gzip", func() ([]byte, error) { return proto.Marshal(protoValue) }, true},
	} {
		b.Run(benchmark.name, func(b *testing.B) {
			b.ReportAllocs()
			var output bytes.Buffer
			for range b.N {
				output.Reset()
				data, err := benchmark.encode()
				if err != nil {
					b.Fatal(err)
				}
				if benchmark.gzip {
					writer := gzip.NewWriter(&output)
					if _, err := writer.Write(data); err != nil {
						b.Fatal(err)
					}
					if err := writer.Close(); err != nil {
						b.Fatal(err)
					}
				} else {
					_, _ = output.Write(data)
				}
			}
			b.ReportMetric(float64(output.Len()), "wire-bytes/op")
		})
	}
}

// Objetivo: estimar tiempo de primer flush del stream y conservar accesibilidad del primer record.
func BenchmarkDelimitedFirstFlush(b *testing.B) {
	payload := bytes.Repeat([]byte("small-protobuf-record-"), 5)
	var firstFlushTotal time.Duration
	for range b.N {
		var started time.Time
		var currentFirstFlush time.Duration
		response := &flushRecorder{ResponseRecorder: httptest.NewRecorder()}
		response.onFlush = func() {
			if currentFirstFlush == 0 {
				currentFirstFlush = time.Since(started)
			}
		}
		handler := Wrap(http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
			writer.Header().Set("Content-Type", "application/protobuf-delimited")
			started = time.Now()
			_, _ = writer.Write(payload)
			writer.(http.Flusher).Flush()
		}))
		request := httptest.NewRequest(http.MethodGet, "/", nil)
		request.Header.Set("Accept-Encoding", "gzip")
		handler.ServeHTTP(response, request)
		firstFlushTotal += currentFirstFlush
	}
	if b.N > 0 {
		b.ReportMetric(float64(firstFlushTotal.Nanoseconds())/float64(b.N), "first-flush-ns/op")
	}
}
