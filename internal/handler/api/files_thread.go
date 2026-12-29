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
	"unicode"
	"unicode/utf8"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
)

var threadFileID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,256}$`)

// threadFileReferenced exige límites de palabra para evitar autorizar prefijos o URLs.
func threadFileReferenced(text, path, home, cwd string) bool {
	candidates := []string{path}
	if home != "" && withinRoot(home, path) {
		if rel, err := filepath.Rel(home, path); err == nil {
			candidates = append(candidates, "~/"+filepath.ToSlash(rel), "$HOME/"+filepath.ToSlash(rel))
		}
	}
	if cwd != "" && filepath.IsAbs(cwd) && withinRoot(cwd, path) {
		if rel, err := filepath.Rel(cwd, path); err == nil {
			candidates = append(candidates, filepath.ToSlash(rel), "./"+filepath.ToSlash(rel))
		}
	}
	boundary := func(r rune) bool { return unicode.IsSpace(r) || strings.ContainsRune("()[]{}<>\"'` ,:;!?", r) }
	for _, candidate := range candidates {
		for offset := 0; offset < len(text); {
			i := strings.Index(text[offset:], candidate)
			if i < 0 {
				break
			}
			i += offset
			before := i == 0
			if !before {
				r, _ := utf8.DecodeLastRuneInString(text[:i])
				before = boundary(r)
			}
			end := i + len(candidate)
			after := end == len(text)
			if !after {
				r, _ := utf8.DecodeRuneInString(text[end:])
				after = boundary(r) || (r == '.' && (end+1 == len(text) || unicode.IsSpace(rune(text[end+1]))))
			}
			if before && after {
				return true
			}
			offset = i + 1
		}
	}
	return false
}

// threadFileRoot limita las raíces y excluye rutas sensibles incluso si aparecen en la sesión.
func threadFileRoot(path, home, temp string) string {
	if !filepath.IsAbs(path) || filepath.Clean(path) != path || strings.ContainsRune(path, '\x00') {
		return ""
	}
	var root string
	for _, candidate := range []string{home, temp} {
		if candidate != "" && path != candidate && withinRoot(candidate, path) {
			root = candidate
			break
		}
	}
	if root == "" {
		return ""
	}
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return ""
	}
	components := strings.Split(filepath.ToSlash(rel), "/")
	for index, component := range components {
		name := strings.ToLower(component)
		if name == ".env" || strings.HasPrefix(name, ".env.") {
			return ""
		}
		if name == ".codex" && (index+1 >= len(components) || strings.ToLower(components[index+1]) != "skills") {
			return ""
		}
		switch name {
		case ".ssh", ".gnupg", ".aws", ".kube", ".docker", ".config", ".pki", "keyrings":
			return ""
		}
	}
	return root
}

// serveThreadFile limita la lectura a enlaces explícitos de mensajes del agente.
func serveThreadFile(w http.ResponseWriter, r *http.Request, settings config.Settings, connector models.AppServerConnector) {
	path, threadID := r.URL.Query().Get("path"), r.URL.Query().Get("threadId")
	tempRoot := filepath.Clean(os.TempDir())
	home, homeErr := os.UserHomeDir()
	if homeErr != nil || !filepath.IsAbs(home) {
		home = ""
	} else {
		home = filepath.Clean(home)
	}
	if !threadFileID.MatchString(threadID) || path == "" || strings.ContainsRune(path, '\x00') {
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
			Cwd   string `json:"cwd"`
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
	if strings.HasPrefix(path, "~/") {
		path = filepath.Join(home, path[2:])
	} else if strings.HasPrefix(path, "$HOME/") {
		path = filepath.Join(home, path[6:])
	} else if !filepath.IsAbs(path) {
		path = filepath.Join(envelope.Thread.Cwd, path)
	}
	allowedRoot := threadFileRoot(path, home, tempRoot)
	if allowedRoot == "" {
		fileError(w, http.StatusBadRequest, "Invalid thread file path or session")
		return
	}
	referenced := false
	for _, turn := range envelope.Thread.Turns {
		for _, item := range turn.Items {
			if item.Type == "agentMessage" && threadFileReferenced(item.Text, path, home, envelope.Thread.Cwd) {
				referenced = true
			}
		}
	}
	if !referenced {
		fileError(w, http.StatusForbidden, "File is not linked by this session")
		return
	}
	// Resolver y revisar otra vez impide que un enlace simbólico apunte a rutas excluidas.
	resolved, err := filepath.EvalSymlinks(path)
	if err != nil {
		fileError(w, http.StatusNotFound, "Thread file unavailable")
		return
	}
	if threadFileRoot(resolved, home, tempRoot) != allowedRoot {
		fileError(w, http.StatusForbidden, "Thread file path is not permitted")
		return
	}
	root, err := os.OpenRoot(allowedRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, "Temporary storage unavailable")
		return
	}
	defer root.Close()
	rel, _ := filepath.Rel(allowedRoot, resolved)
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
