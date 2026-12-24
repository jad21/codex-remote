// Objetivo: mantener pins SQLite compartidos con revisiones y propagación live.
package api

import (
	"encoding/json"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/jad21/remoto/internal/repository/pins"
)

const maxPinImportIDs = 10000

func (s service) getPins(w http.ResponseWriter, _ *http.Request) {
	snapshot, err := s.pins.Snapshot(nil, nil)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Pinned conversations could not be saved or loaded")
		return
	}
	writeJSON(w, http.StatusOK, snapshot)
}

func (s service) updatePin(w http.ResponseWriter, r *http.Request) {
	body, err := readObject(w, r)
	if err != nil {
		writeBodyError(w, err, "Expected application/json", "Invalid JSON")
		return
	}
	var threadID string
	var pinned bool
	if json.Unmarshal(body["threadId"], &threadID) != nil || !validPinID(threadID) || json.Unmarshal(body["pinned"], &pinned) != nil || string(body["pinned"]) != "true" && string(body["pinned"]) != "false" {
		responseError(w, http.StatusBadRequest, "Expected a conversation ID and pinned boolean")
		return
	}
	snapshot, err := s.pins.Snapshot(nil, map[string]bool{threadID: pinned})
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Pinned conversations could not be saved or loaded")
		return
	}
	s.broadcastPins(snapshot)
	writeJSON(w, http.StatusOK, snapshot)
}

func (s service) migratePins(w http.ResponseWriter, r *http.Request) {
	body, err := readObject(w, r)
	if err != nil {
		writeBodyError(w, err, "Expected application/json", "Invalid JSON")
		return
	}
	var rawIDs []json.RawMessage
	if json.Unmarshal(body["threadIds"], &rawIDs) != nil || len(rawIDs) > maxPinImportIDs {
		responseError(w, http.StatusBadRequest, "Invalid pinned conversation IDs")
		return
	}
	ids := make([]string, 0, len(rawIDs))
	for _, raw := range rawIDs {
		var id string
		if json.Unmarshal(raw, &id) != nil || !validPinID(id) {
			responseError(w, http.StatusBadRequest, "Invalid pinned conversation IDs")
			return
		}
		ids = append(ids, id)
	}
	snapshot, err := s.pins.Snapshot(ids, nil)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Pinned conversations could not be saved or loaded")
		return
	}
	s.broadcastPins(snapshot)
	writeJSON(w, http.StatusOK, snapshot)
}

func (s service) broadcastPins(snapshot pins.Snapshot) {
	if s.hub != nil {
		s.hub.PublishPins(snapshot)
	}
}

func validPinID(value string) bool {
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

func writeBodyError(w http.ResponseWriter, err error, contentTypeMessage, invalidMessage string) {
	if err == errContentType {
		responseError(w, http.StatusUnsupportedMediaType, contentTypeMessage)
		return
	}
	if strings.Contains(err.Error(), "request body too large") {
		responseError(w, http.StatusRequestEntityTooLarge, "Invalid JSON")
		return
	}
	responseError(w, http.StatusBadRequest, invalidMessage)
}
