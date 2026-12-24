// Objetivo: emitir progreso de búsqueda sin almacenar el stream completo.
package api

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
)

// readSearchObject mirrors JSON request decoding without requiring a content-type header.
func readSearchObject(w http.ResponseWriter, r *http.Request) (map[string]json.RawMessage, error) {
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
	if err != nil {
		return nil, errors.New("invalid JSON")
	}
	var value any
	if err := json.Unmarshal(data, &value); err != nil {
		return nil, errors.New("invalid JSON")
	}
	object, ok := value.(map[string]any)
	if !ok || object == nil {
		return nil, errors.New("search request must be an object")
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil || raw == nil {
		return nil, errors.New("invalid JSON")
	}
	return raw, nil
}

type searchStream struct {
	w                http.ResponseWriter
	enabled, started bool
}

func (s *searchStream) progress(p searchProgress) error {
	if !s.enabled {
		return nil
	}
	return s.write(p)
}
func (s *searchStream) finish(payload map[string]any) error {
	if !s.enabled && !s.started {
		return nil
	}
	payload["done"] = true
	return s.write(payload)
}
func (s *searchStream) write(value any) error {
	if !s.started {
		s.w.Header().Set("Content-Type", "application/x-ndjson; charset=utf-8")
		s.w.Header().Set("X-Accel-Buffering", "no")
		s.w.Header().Set("Cache-Control", "no-store")
		s.w.WriteHeader(http.StatusOK)
		s.started = true
	}
	if err := json.NewEncoder(s.w).Encode(value); err != nil {
		return err
	}
	if flusher, ok := s.w.(http.Flusher); ok {
		flusher.Flush()
	}
	return nil
}
