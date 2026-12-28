package api

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/models"
)

var threadFileID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,256}$`)

// serveThreadFile limita la lectura a enlaces temporales explícitos de mensajes del agente.
func serveThreadFile(w http.ResponseWriter, r *http.Request, settings config.Settings, connector models.AppServerConnector) {
	path, threadID := r.URL.Query().Get("path"), r.URL.Query().Get("threadId")
	tempRoot := filepath.Clean(os.TempDir())
	if !threadFileID.MatchString(threadID) || !filepath.IsAbs(path) || filepath.Clean(path) != path || !withinRoot(tempRoot, path) || path == tempRoot || strings.ContainsRune(path, '\x00') {
		fileError(w, http.StatusBadRequest, "Invalid thread file path or session")
		return
	}
	if connector == nil {
		fileError(w, http.StatusServiceUnavailable, "Codex app-server is unavailable")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
	defer cancel()
	client, _, err := connector.Open(ctx, models.AppServerEndpoint{URL: settings.AppServerURL, Token: settings.AppServerToken, Socket: settings.AppServerSocket}, "codex_web_thread_file", "1")
	if err != nil || client == nil {
		fileError(w, http.StatusServiceUnavailable, "Codex app-server is unavailable")
		return
	}
	defer client.Close()
	params, _ := json.Marshal(map[string]any{"threadId": threadID, "includeTurns": true})
	result, err := client.Call(ctx, "thread/read", params)
	if err != nil {
		fileError(w, http.StatusBadGateway, "Session history unavailable")
		return
	}
	var envelope struct {
		Thread struct {
			Turns []struct {
				Items []struct {
					Type string `json:"type"`
					Text string `json:"text"`
				} `json:"items"`
			} `json:"turns"`
		} `json:"thread"`
	}
	if json.Unmarshal(result, &envelope) != nil {
		fileError(w, http.StatusBadGateway, "Invalid session history")
		return
	}
	referenced := false
	for _, turn := range envelope.Thread.Turns {
		for _, item := range turn.Items {
			if item.Type == "agentMessage" && strings.Contains(item.Text, "]("+path+")") {
				referenced = true
			}
		}
	}
	if !referenced {
		fileError(w, http.StatusForbidden, "File is not linked by this session")
		return
	}
	root, err := os.OpenRoot(tempRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, "Temporary storage unavailable")
		return
	}
	defer root.Close()
	rel, _ := filepath.Rel(tempRoot, path)
	file, err := root.Open(rel)
	if err != nil {
		fileError(w, http.StatusNotFound, "Thread file unavailable")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxEditableWorkspaceFile {
		fileError(w, http.StatusUnsupportedMediaType, "Thread file is not supported")
		return
	}
	data, err := io.ReadAll(io.LimitReader(file, maxEditableWorkspaceFile+1))
	if err != nil || len(data) > maxEditableWorkspaceFile || !utf8.Valid(data) || strings.ContainsRune(string(data), '\x00') {
		fileError(w, http.StatusUnsupportedMediaType, "Thread file is not bounded UTF-8 text")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeWorkspaceJSON(w, http.StatusOK, map[string]any{"path": path, "content": string(data), "readOnly": true})
}
