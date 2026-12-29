package api

import (
	"net/http"

	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/service/themes"
)

// RegisterThemePreferences exposes the shared preference without changing the catalog contract.
func RegisterThemePreferences(mux *http.ServeMux, store models.ThemePreferenceStore, directory string) {
	mux.HandleFunc("GET /api/preferences/theme", func(w http.ResponseWriter, _ *http.Request) {
		if store == nil {
			responseError(w, http.StatusServiceUnavailable, "Theme preference unavailable")
			return
		}
		value, err := store.GetTheme()
		if err != nil {
			responseError(w, http.StatusServiceUnavailable, "Theme preference unavailable")
			return
		}
		_ = writeProtoResponse(w, http.StatusOK, themePreferenceMessage(value))
	})
	save := func(migrate bool) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			request := new(protocol.ThemePreference)
			if err := readProtoRequest(r, request, 1<<20); err != nil {
				writeProtoRequestError(w, err, "Invalid theme preference request")
				return
			}
			id := request.GetThemeId()
			if id == "" {
				responseError(w, http.StatusBadRequest, "Expected a theme ID")
				return
			}
			valid := id == "system" || id == "light" || id == "dark"
			if !valid {
				catalog, err := themes.Discover(directory)
				if err != nil {
					responseError(w, http.StatusServiceUnavailable, "Theme catalog unavailable")
					return
				}
				for _, item := range catalog.Themes {
					if item.ID == id {
						valid = true
						break
					}
				}
			}
			if !valid {
				responseError(w, http.StatusBadRequest, "Theme is not available")
				return
			}
			if store == nil {
				responseError(w, http.StatusServiceUnavailable, "Theme preference could not be saved")
				return
			}
			saved, err := store.SetTheme(id, migrate)
			if err != nil {
				responseError(w, http.StatusServiceUnavailable, "Theme preference could not be saved")
				return
			}
			_ = writeProtoResponse(w, http.StatusOK, themePreferenceMessage(saved))
		}
	}
	mux.HandleFunc("PUT /api/preferences/theme", save(false))
	mux.HandleFunc("POST /api/preferences/theme/migrate", save(true))
}

func themePreferenceMessage(value models.ThemePreference) *protocol.ThemePreference {
	message := new(protocol.ThemePreference)
	if value.Theme == nil {
		message.Theme = &protocol.ThemePreference_Unset{Unset: &protocol.Empty{}}
	} else {
		message.Theme = &protocol.ThemePreference_ThemeId{ThemeId: *value.Theme}
	}
	return message
}
