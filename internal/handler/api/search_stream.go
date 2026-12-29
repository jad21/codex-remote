// Objetivo: emitir progreso de búsqueda como registros Protobuf delimitados sin almacenar el stream.
package api

import (
	"errors"
	"net/http"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	protocolstream "github.com/jad21/codex-remote/internal/protocol/stream"
	"google.golang.org/protobuf/proto"
)

type searchStream struct {
	w                http.ResponseWriter
	enabled, started bool
	maxRecordBytes   int64
}

func (s *searchStream) progress(progress searchProgress) error {
	if !s.enabled {
		return nil
	}
	record := &protocol.SearchProgress{
		Results: wireSearchMatches(progress.Results), Total: uint32(progress.Total),
		Truncated: progress.Truncated, Partial: progress.Partial,
		SkippedThreads: uint32(progress.SkippedThreads), ScannedThreads: uint32(progress.ScannedThreads),
		TotalThreads: uint32(progress.TotalThreads), Done: progress.Done,
	}
	return s.write(&protocol.SearchStreamRecord{Record: &protocol.SearchStreamRecord_Progress{Progress: record}})
}

func (s *searchStream) finish(response *protocol.SearchResponse) error {
	if !s.enabled && !s.started {
		return nil
	}
	return s.write(&protocol.SearchStreamRecord{Record: &protocol.SearchStreamRecord_Response{Response: response}})
}

func (s *searchStream) finishError(message string) error {
	return s.write(&protocol.SearchStreamRecord{Record: &protocol.SearchStreamRecord_Error{Error: &protocol.ApiError{Code: "internal", Message: message}}})
}

func (s *searchStream) write(record *protocol.SearchStreamRecord) error {
	maxRecordBytes := s.maxRecordBytes
	if maxRecordBytes <= 0 {
		maxRecordBytes = 16 << 20
	}
	if int64(proto.Size(record)) > maxRecordBytes {
		return errors.New("search Protobuf record exceeds configured limit")
	}
	if !s.started {
		s.w.Header().Set("Content-Type", protoStreamMediaType)
		s.w.Header().Set("X-Accel-Buffering", "no")
		s.w.Header().Set("Cache-Control", "no-store")
		s.w.WriteHeader(http.StatusOK)
		s.started = true
	}
	if err := protocolstream.WriteDelimitedLimit(s.w, record, maxRecordBytes); err != nil {
		return err
	}
	if flusher, ok := s.w.(http.Flusher); ok {
		flusher.Flush()
	}
	return nil
}
