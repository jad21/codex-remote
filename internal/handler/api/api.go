// Objetivo: registrar los contratos HTTP de Codex Web por subdominio.
package api

import (
	"errors"
	"net/http"
	"path/filepath"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/protocol/httpcompress"
	"github.com/jad21/codex-remote/internal/service/daemon"
)

// New exposes APIs backed by per-request RPC sessions and shared pin storage.
func New(settings config.Settings, store models.PinStore, hub models.PinBroadcaster, soundPreferences models.SoundPreferenceStore, pushStores ...models.PushRegistrationStore) (http.Handler, error) {
	return NewWithTags(settings, store, hub, soundPreferences, nil, pushStores...)
}

// NewWithTags composes the API with optional server-shared conversation tags.
func NewWithTags(settings config.Settings, store models.PinStore, hub models.PinBroadcaster, soundPreferences models.SoundPreferenceStore, tags models.TagStore, pushStores ...models.PushRegistrationStore) (http.Handler, error) {
	if store == nil {
		return nil, errors.New("pin store is required")
	}
	mux := http.NewServeMux()
	api := service{settings: settings, pins: store, tags: tags, hub: hub, connector: daemon.Connector{}}
	mux.HandleFunc("POST /api/threads", api.threadList)
	mux.HandleFunc("POST /api/thread-questions", api.threadQuestions)
	mux.HandleFunc("POST /api/history", api.history)
	mux.HandleFunc("GET /api/pins", api.getPins)
	mux.HandleFunc("PUT /api/pins", api.updatePin)
	mux.HandleFunc("POST /api/pins/migrate", api.migratePins)
	if tags != nil {
		mux.HandleFunc("GET /api/tags", api.getTags)
		mux.HandleFunc("POST /api/tags", api.createTag)
		mux.HandleFunc("PUT /api/tags", api.updateTag)
		mux.HandleFunc("DELETE /api/tags", api.deleteTag)
		mux.HandleFunc("PUT /api/tags/assign", api.assignTags)
	}
	RegisterSoundPreferences(mux, soundPreferences)
	if len(pushStores) > 0 {
		if err := RegisterPushRegistrations(mux, pushStores[0]); err != nil {
			return nil, err
		}
	}
	registerThemeCatalog(mux, settings.CustomAssetDir)
	themePreferences, _ := soundPreferences.(models.ThemePreferenceStore)
	RegisterThemePreferences(mux, themePreferences, filepath.Join(settings.CustomAssetDir, "themes"))
	// Exponer todos los subdominios mediante el mismo punto de composición.
	if err := RegisterFiles(mux, settings, api.connector); err != nil {
		return nil, err
	}
	if err := RegisterSearch(mux, settings, api.connector); err != nil {
		return nil, err
	}
	return httpcompress.Wrap(mux), nil
}
