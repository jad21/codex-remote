// Objetivo: mantener pins SQLite compartidos con revisiones y propagación live.
package api

import (
	"net/http"
	"strings"
	"unicode/utf8"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/pins"
)

const maxPinImportIDs = 10000

func (s service) getPins(w http.ResponseWriter, _ *http.Request) {
	snapshot, err := s.pins.Snapshot(nil, nil)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Pinned conversations could not be saved or loaded")
		return
	}
	writePinSnapshot(w, snapshot)
}

func (s service) updatePin(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.PinUpdateRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid pinned conversation request")
		return
	}
	threadID := request.GetThreadId()
	if !validPinID(threadID) || request.Pinned == nil {
		responseError(w, http.StatusBadRequest, "Expected a conversation ID and pinned boolean")
		return
	}
	snapshot, err := s.pins.Snapshot(nil, map[string]bool{threadID: request.GetPinned()})
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Pinned conversations could not be saved or loaded")
		return
	}
	s.broadcastPins(snapshot)
	writePinSnapshot(w, snapshot)
}

func (s service) migratePins(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.PinMigrationRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid pinned conversation import")
		return
	}
	if len(request.GetThreadIds()) > maxPinImportIDs {
		responseError(w, http.StatusBadRequest, "Invalid pinned conversation IDs")
		return
	}
	ids := make([]string, 0, len(request.GetThreadIds()))
	for _, id := range request.GetThreadIds() {
		if !validPinID(id) {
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
	writePinSnapshot(w, snapshot)
}

func writePinSnapshot(w http.ResponseWriter, snapshot pins.Snapshot) {
	_ = writeProtoResponse(w, http.StatusOK, &protocol.PinsResponse{StoreId: snapshot.StoreID, Revision: snapshot.Revision, ThreadIds: snapshot.ThreadIDs})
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
