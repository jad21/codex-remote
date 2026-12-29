package api

import (
	"net/http"
	"path/filepath"

	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/service/themes"
)

func registerThemeCatalog(mux *http.ServeMux, customAssetDir string) {
	mux.HandleFunc("GET /api/themes", func(w http.ResponseWriter, _ *http.Request) {
		catalog, err := themes.Discover(filepath.Join(customAssetDir, "themes"))
		if err != nil {
			responseError(w, http.StatusServiceUnavailable, "Theme catalog unavailable; using the built-in dark theme")
			return
		}
		response := &protocol.ThemesResponse{InvalidCount: uint32(catalog.InvalidCount), Fallback: catalog.Fallback, Themes: make([]*protocol.ThemeInfo, 0, len(catalog.Themes))}
		for _, theme := range catalog.Themes {
			response.Themes = append(response.Themes, &protocol.ThemeInfo{Id: theme.ID, Name: theme.Name, Mode: theme.Mode, Colors: theme.Colors})
		}
		_ = writeProtoResponse(w, http.StatusOK, response)
	})
}
