package api

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/jad21/codex-remote/internal/config"
)

var attachmentLocationPattern = regexp.MustCompile(`^[0-9a-f]{32}$`)
var attachmentNamePattern = regexp.MustCompile(`^[0-9a-f]{12}-[A-Za-z0-9._-]+$`)

func serveAttachment(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	raw := r.URL.Query().Get("path")
	storage, visible, err := uploadRoots(settings)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, "Upload storage is unavailable")
		return
	}
	path, status, message := resolveUploadedFile(raw, storage, visible)
	var manifest map[string]any
	var fallback string
	if status != 0 && (status != http.StatusNotFound || message != "") {
		fileError(w, status, message)
		return
	}
	if path != "" {
		manifest = readUploadManifest(path)
		fallback = strings.TrimPrefix(filepath.Base(path), uploadPrefix(path))
		if fallback == "" {
			fallback = "attachment"
		}
	} else {
		root, rootErr := workspaceRoot(settings.WorkspaceRoot)
		if rootErr != nil {
			fileError(w, http.StatusServiceUnavailable, rootErr.Error())
			return
		}
		path, status, message = resolveWorkspaceFile(raw, root)
		if status != 0 {
			fileError(w, status, message)
			return
		}
		fallback = filepath.Base(path)
	}
	filename := fallback
	if name, ok := manifest["name"].(string); ok && name != "" {
		filename = name
	} else if requested := safeDisplayName(r.URL.Query().Get("name")); requested != "" {
		filename = requested
	}
	if queryTrue(r.URL.Query().Get("preview")) {
		file, err := os.Open(path)
		if err != nil {
			fileError(w, http.StatusNotFound, "Attachment not found")
			return
		}
		header := make([]byte, 16)
		n, _ := file.Read(header)
		_ = file.Close()
		imageType := imageMIME(header[:n])
		if imageType == "" {
			fileError(w, http.StatusUnsupportedMediaType, "Attachment is not an image")
			return
		}
		serveFile(w, r, path, filename, "inline", imageType)
		return
	}
	typeName := workspaceMIME(filename)
	serveFile(w, r, path, filename, "attachment", typeName)
}

func resolveUploadedFile(raw, storage, visible string) (string, int, string) {
	if raw == "" || strings.ContainsRune(raw, '\x00') {
		return "", http.StatusBadRequest, "An attachment path is required"
	}
	if !filepath.IsAbs(raw) {
		return "", http.StatusBadRequest, "Attachment paths must be absolute"
	}
	if filepath.Clean(raw) != raw {
		return "", http.StatusBadRequest, "Attachment paths must be normalized"
	}
	root := filepath.Clean(visible)
	rel, err := filepath.Rel(root, raw)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) || filepath.IsAbs(rel) {
		return "", http.StatusNotFound, ""
	}
	parts := strings.Split(rel, string(filepath.Separator))
	if len(parts) != 2 || !attachmentLocationPattern.MatchString(parts[0]) || !attachmentNamePattern.MatchString(parts[1]) {
		return "", http.StatusNotFound, "Attachment not found"
	}
	resolvedRoot, err := filepath.EvalSymlinks(storage)
	if err != nil {
		return "", http.StatusNotFound, "Attachment not found"
	}
	resolved, err := filepath.EvalSymlinks(filepath.Join(storage, parts[0], parts[1]))
	if err != nil || !withinRoot(resolvedRoot, resolved) {
		return "", http.StatusNotFound, "Attachment not found"
	}
	info, err := os.Stat(resolved)
	if err != nil || !info.Mode().IsRegular() {
		return "", http.StatusNotFound, "Attachment not found"
	}
	return resolved, 0, ""
}

func readUploadManifest(path string) map[string]any {
	data, err := os.ReadFile(filepath.Join(filepath.Dir(path), uploadManifestName))
	if err != nil {
		return nil
	}
	var manifest struct {
		Files map[string]map[string]any `json:"files"`
	}
	if json.Unmarshal(data, &manifest) != nil {
		return nil
	}
	return manifest.Files[filepath.Base(path)]
}

func uploadPrefix(path string) string {
	base := filepath.Base(path)
	if len(base) >= 13 && base[12] == '-' {
		for _, char := range base[:12] {
			if char < '0' || char > '9' && char < 'a' || char > 'f' {
				return ""
			}
		}
		return base[:13]
	}
	return ""
}
