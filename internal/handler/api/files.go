package api

import (
	"errors"
	"net/http"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
)

// RegisterFiles attaches workspace, attachment, upload, and host-image handlers.
func RegisterFiles(mux *http.ServeMux, settings config.Settings, connector models.AppServerConnector) error {
	if mux == nil {
		return errors.New("file routes require a mux")
	}
	mux.HandleFunc("GET /api/files", func(w http.ResponseWriter, r *http.Request) {
		serveWorkspaceFile(w, r, settings)
	})
	RegisterWorkspace(mux, settings)
	mux.HandleFunc("GET /api/thread-files", func(w http.ResponseWriter, r *http.Request) { serveThreadFile(w, r, settings, connector) })
	mux.HandleFunc("GET /api/attachments", func(w http.ResponseWriter, r *http.Request) {
		serveAttachment(w, r, settings)
	})
	mux.HandleFunc("POST /api/uploads", func(w http.ResponseWriter, r *http.Request) {
		uploadFiles(w, r, settings)
	})
	mux.HandleFunc("GET /api/host-images", func(w http.ResponseWriter, r *http.Request) {
		serveHostImage(w, r, settings, connector)
	})
	return nil
}
