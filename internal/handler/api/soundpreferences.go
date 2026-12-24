package api

import (
	"encoding/json"
	"net/http"

	"github.com/jad21/remoto/internal/models"
)

// RegisterSoundPreferences exposes the instance-wide opt-in through a strict JSON contract.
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
	writeJSON(w, http.StatusOK, volumes)
}

// setVolume validates one independent percentage before saving it atomically.
func (h soundPreferenceHandler) setVolume(w http.ResponseWriter, r *http.Request) {
	body, err := readObject(w, r)
	if err != nil {
		writeBodyError(w, err, "Expected application/json", "Invalid JSON")
		return
	}
	var kind models.SoundKind
	var volume int
	if len(body) != 2 || len(body["kind"]) == 0 || len(body["volume"]) == 0 || string(body["volume"]) == "null" ||
		json.Unmarshal(body["kind"], &kind) != nil || json.Unmarshal(body["volume"], &volume) != nil ||
		(kind != models.SoundCompleted && kind != models.SoundQuestion) || volume < 0 || volume > 100 {
		responseError(w, http.StatusBadRequest, "Expected a sound kind and volume from 0 to 100")
		return
	}
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be saved")
		return
	}
	volumes, err := h.store.SetVolume(kind, volume)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound volumes could not be saved")
		return
	}
	writeJSON(w, http.StatusOK, volumes)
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
	writeJSON(w, http.StatusOK, preference)
}

func (h soundPreferenceHandler) set(w http.ResponseWriter, r *http.Request) {
	body, err := readObject(w, r)
	if err != nil {
		writeBodyError(w, err, "Expected application/json", "Invalid JSON")
		return
	}
	raw, exists := body["enabled"]
	if !exists || len(body) != 1 || string(raw) != "true" && string(raw) != "false" {
		responseError(w, http.StatusBadRequest, "Expected only an enabled boolean")
		return
	}
	var preference models.SoundPreference
	if err := json.Unmarshal(raw, &preference.Enabled); err != nil {
		responseError(w, http.StatusBadRequest, "Expected only an enabled boolean")
		return
	}
	if h.store == nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be saved")
		return
	}
	saved, err := h.store.Set(preference)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Sound preference could not be saved")
		return
	}
	writeJSON(w, http.StatusOK, saved)
}
