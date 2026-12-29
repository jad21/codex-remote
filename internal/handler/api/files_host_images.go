package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"mime"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/service/daemon"
)

const maxHostImageBytes int64 = 10 << 20

func serveHostImage(w http.ResponseWriter, r *http.Request, settings config.Settings, connector models.AppServerConnector) {
	path := r.URL.Query().Get("path")
	if path == "" || strings.ContainsRune(path, '\x00') {
		fileError(w, http.StatusBadRequest, "A host image path is required")
		return
	}
	if strings.HasPrefix(path, "//") || !filepath.IsAbs(path) || filepath.Clean(path) != path {
		fileError(w, http.StatusBadRequest, "Host image paths must be normalized absolute local paths")
		return
	}
	switch strings.ToLower(filepath.Ext(path)) {
	case ".gif", ".jpeg", ".jpg", ".png", ".webp":
	default:
		fileError(w, http.StatusUnsupportedMediaType, "Unsupported host image type")
		return
	}
	if connector == nil {
		fileError(w, http.StatusServiceUnavailable, "Codex app-server is unavailable")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	client, _, err := connector.Open(ctx, models.AppServerEndpoint{URL: settings.AppServerURL, Token: settings.AppServerToken, Socket: settings.AppServerSocket}, "codex_web_host_image", "0.9.3")
	if err != nil || client == nil {
		fileError(w, http.StatusServiceUnavailable, "Codex app-server is unavailable")
		return
	}
	defer client.Close()
	params, _ := json.Marshal(map[string]string{"path": path})
	result, err := client.Call(ctx, "fs/readFile", params)
	if err != nil {
		var rpcErr *daemon.RPCError
		if errors.As(err, &rpcErr) && rpcErr.Code == -32601 {
			fileError(w, http.StatusNotImplemented, "The Codex app-server does not support host image reads")
		} else if errors.Is(err, context.DeadlineExceeded) {
			fileError(w, http.StatusGatewayTimeout, "Host image read timed out")
		} else {
			fileError(w, http.StatusNotFound, "Host image unavailable")
		}
		return
	}
	var value struct {
		DataBase64 string `json:"dataBase64"`
	}
	if json.Unmarshal(result, &value) != nil || value.DataBase64 == "" {
		fileError(w, http.StatusBadGateway, "Codex returned an invalid host image")
		return
	}
	if int64(len(value.DataBase64)) > 4*((maxHostImageBytes+2)/3) {
		fileError(w, http.StatusRequestEntityTooLarge, "Host image is too large")
		return
	}
	data, err := base64.StdEncoding.DecodeString(value.DataBase64)
	if err != nil {
		fileError(w, http.StatusBadGateway, "Codex returned an invalid host image")
		return
	}
	if int64(len(data)) > maxHostImageBytes {
		fileError(w, http.StatusRequestEntityTooLarge, "Host image is too large")
		return
	}
	imageType := imageMIME(data[:min(len(data), 16)])
	if imageType == "" {
		fileError(w, http.StatusUnsupportedMediaType, "Unsupported host image type")
		return
	}
	w.Header().Set("Content-Type", mime.TypeByExtension(filepath.Ext(path)))
	if imageType != "" {
		w.Header().Set("Content-Type", imageType)
	}
	w.Header().Set("Content-Disposition", contentDisposition("inline", filepath.Base(path)))
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}
