// Objetivo: registrar los contratos HTTP de Codex Web por subdominio.
package api

import (
	"errors"
	"net/http"
	"path/filepath"

	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/protocol/httpcompress"
	"github.com/jad21/remoto/internal/service/daemon"
)

// New exposes APIs backed by per-request RPC sessions and shared pin storage.
func New(settings config.Settings, store models.PinStore, hub models.PinBroadcaster, soundPreferences models.SoundPreferenceStore) (http.Handler, error) {
	if store == nil {
		return nil, errors.New("pin store is required")
	}
	mux := http.NewServeMux()
	api := service{settings: settings, pins: store, hub: hub, connector: daemon.Connector{}}
	mux.HandleFunc("POST /api/threads", api.threadList)
	mux.HandleFunc("POST /api/thread-questions", api.threadQuestions)
	mux.HandleFunc("POST /api/history", api.history)
	mux.HandleFunc("GET /api/pins", api.getPins)
	mux.HandleFunc("PUT /api/pins", api.updatePin)
	mux.HandleFunc("POST /api/pins/migrate", api.migratePins)
	RegisterSoundPreferences(mux, soundPreferences)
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
