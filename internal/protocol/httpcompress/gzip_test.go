package httpcompress

import (
	"bytes"
	"compress/gzip"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestLargeProtobufResponseCompressesAndVariesByEncoding(t *testing.T) {
	// Objetivo: reducir cuerpos binarios estructurados sin alterar sus bytes decodificados.
	payload := bytes.Repeat([]byte{0x22, 0x08, 0x01}, 1024)
	handler := Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/protobuf")
		_, _ = w.Write(payload)
	}))
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("Accept-Encoding", "br, gzip")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Header().Get("Content-Encoding") != "gzip" || response.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatalf("headers=%v", response.Header())
	}
	reader, err := gzip.NewReader(bytes.NewReader(response.Body.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(decoded, payload) {
		t.Fatal("compressed Protobuf payload changed")
	}
}

func TestSmallAndNonProtobufResponsesAvoidCompressionOverhead(t *testing.T) {
	// Objetivo: no aumentar payloads pequeños ni envolver recursos nativos.
	for _, contentType := range []string{"application/protobuf", "image/png"} {
		handler := Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", contentType)
			_, _ = w.Write([]byte("tiny"))
		}))
		request := httptest.NewRequest(http.MethodGet, "/", nil)
		request.Header.Set("Accept-Encoding", "gzip")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Header().Get("Content-Encoding") != "" || response.Body.String() != "tiny" {
			t.Fatalf("type=%s headers=%v body=%q", contentType, response.Header(), response.Body.String())
		}
	}
}

func TestDelimitedStreamFlushesGzipProgress(t *testing.T) {
	// Objetivo: conservar cada registro pequeño antes y después de cada flush comprimido.
	first := bytes.Repeat([]byte("first-record-"), 6)
	second := bytes.Repeat([]byte("second-record-"), 6)
	flushedBytes := []int{}
	flushErrors := []error{}
	base := &flushRecorder{ResponseRecorder: httptest.NewRecorder()}
	base.onFlush = func() {
		flushedBytes = append(flushedBytes, base.Body.Len())
		reader, err := gzip.NewReader(bytes.NewReader(base.Body.Bytes()))
		if err != nil {
			flushErrors = append(flushErrors, err)
			return
		}
		want := first
		if len(flushedBytes) == 2 {
			want = append(append([]byte(nil), first...), second...)
		}
		decoded := make([]byte, len(want))
		_, err = io.ReadFull(reader, decoded)
		if err == nil && !bytes.Equal(decoded, want) {
			err = fmt.Errorf("flush decompressed %q, want %q", decoded, want)
		}
		flushErrors = append(flushErrors, err)
		_ = reader.Close()
	}
	request := httptest.NewRequest(http.MethodGet, "/", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	handler := Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/protobuf-delimited")
		_, _ = w.Write(first)
		w.(http.Flusher).Flush()
		if base.Body.Len() == 0 {
			t.Error("gzip flush did not deliver its first small record")
		}
		_, _ = w.Write(second)
		w.(http.Flusher).Flush()
	}))
	handler.ServeHTTP(base, request)
	if len(flushedBytes) != 2 || flushedBytes[0] == 0 || flushedBytes[1] <= flushedBytes[0] {
		t.Fatalf("bytes at flushes=%v", flushedBytes)
	}
	if len(flushErrors) != 2 || flushErrors[0] != nil || flushErrors[1] != nil {
		t.Fatalf("incremental decompression errors=%v", flushErrors)
	}
	if base.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("headers=%v", base.Header())
	}
	reader, err := gzip.NewReader(bytes.NewReader(base.Body.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(decoded, append(first, second...)) {
		t.Fatalf("stream bytes changed or a pre-flush record was lost: got=%q", decoded)
	}
}

func TestGzipQualityZeroDisablesCompression(t *testing.T) {
	// Objetivo: respetar quality values decimales que prohíben gzip explícitamente.
	for _, accept := range []string{"gzip;q=0", "gzip;q=0.0", "gzip; q=0.00, br"} {
		if acceptsGzip(accept) {
			t.Errorf("acceptsGzip(%q) = true, want false", accept)
		}
	}
}

type flushRecorder struct {
	*httptest.ResponseRecorder
	onFlush func()
}

func (recorder *flushRecorder) Flush() {
	recorder.ResponseRecorder.Flush()
	if recorder.onFlush != nil {
		recorder.onFlush()
	}
}
