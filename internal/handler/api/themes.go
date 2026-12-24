package api

import (
	"net/http"
	"path/filepath"

	"github.com/jad21/remoto/internal/service/themes"
)

func registerThemeCatalog(mux *http.ServeMux, customAssetDir string) {
	mux.HandleFunc("GET /api/themes", func(w http.ResponseWriter, _ *http.Request) {
		catalog, err := themes.Discover(filepath.Join(customAssetDir, "themes"))
		if err != nil {
			responseError(w, http.StatusServiceUnavailable, "Theme catalog unavailable; using the built-in dark theme")
			return
		}
		writeJSON(w, http.StatusOK, catalog)
	})
}
