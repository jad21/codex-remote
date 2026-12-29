package api

import (
	"net/http"

	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

// RegisterSoundPreferences exposes the instance-wide opt-in through strict Protobuf contracts.
func RegisterSoundPreferences(mux *http.ServeMux, store models.SoundPreferenceStore) {
	handler := soundPreferenceHandler{store: store}
	mux.HandleFunc("GET /api/preferences/sound", handler.get)
	mux.HandleFunc("PUT /api/preferences/sound", handler.set)
	mux.HandleFunc("GET /api/preferences/sound/volume", handler.getVolumes)
	mux.HandleFunc("PUT /api/preferences/sound/volume", handler.setVolume)
}

// getVolumes returns both persisted levels without changing the sound opt-in.
func (h soundPreferenceHandler) getVolumes(w http.ResponseWriter, _ *http.Request) {
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be loaded")
		return
	}
	volumes, err := h.store.Volumes()
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be loaded")
		return
	}
	_ = writeProtoResponse(w, http.StatusOK, &protocol.SoundVolumes{Completed: uint32(volumes.Completed), Question: uint32(volumes.Question)})
}

// setVolume validates one independent percentage before saving it atomically.
func (h soundPreferenceHandler) setVolume(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.SoundVolumeRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid sound volume request")
		return
	}
	kind := models.SoundKind(request.GetKind())
	if request.Volume == nil || (kind != models.SoundCompleted && kind != models.SoundQuestion) || request.GetVolume() > 100 {
		responseError(w, http.StatusBadRequest, "Expected a sound kind and volume from 0 to 100")
		return
	}
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be saved")
		return
	}
	volumes, err := h.store.SetVolume(kind, int(request.GetVolume()))
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be saved")
		return
	}
	_ = writeProtoResponse(w, http.StatusOK, &protocol.SoundVolumes{Completed: uint32(volumes.Completed), Question: uint32(volumes.Question)})
}

type soundPreferenceHandler struct{ store models.SoundPreferenceStore }

func (h soundPreferenceHandler) get(w http.ResponseWriter, _ *http.Request) {
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be loaded")
		return
	}
	preference, err := h.store.Get()
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be loaded")
		return
	}
	_ = writeProtoResponse(w, http.StatusOK, &protocol.SoundPreference{Enabled: &preference.Enabled})
}

func (h soundPreferenceHandler) set(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.SoundPreference)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid sound preference request")
		return
	}
	if request.Enabled == nil {
		responseError(w, http.StatusBadRequest, "Expected only an enabled boolean")
		return
	}
	preference := models.SoundPreference{Enabled: request.GetEnabled()}
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be saved")
		return
	}
	saved, err := h.store.Set(preference)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be saved")
		return
	}
	_ = writeProtoResponse(w, http.StatusOK, &protocol.SoundPreference{Enabled: &saved.Enabled})
}
