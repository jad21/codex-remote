package api

import (
	"errors"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/jad21/codex-remote/internal/config"
)

var sourceLocationSuffix = regexp.MustCompile(`^(.+?)(?::[0-9]+){1,2}$`)

func serveWorkspaceFile(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	path, status, message := resolveWorkspaceFile(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	forceDownload := queryTrue(r.URL.Query().Get("download"))
	disposition := workspaceDisposition(path, forceDownload)
	serveFile(w, r, path, filepath.Base(path), disposition, workspaceMIME(path))
}

func workspaceRoot(raw string) (string, error) {
	if raw == "" || !filepath.IsAbs(raw) {
		return "", errors.New("CODEX_WORKSPACE_ROOT must be absolute")
	}
	root, err := filepath.EvalSymlinks(raw)
	if err != nil {
		return "", errors.New("workspace root is unavailable")
	}
	info, err := os.Stat(root)
	if err != nil || !info.IsDir() {
		return "", errors.New("workspace root is not a directory")
	}
	return root, nil
}

func resolveWorkspaceFile(raw, root string) (string, int, string) {
	if raw == "" || strings.ContainsRune(raw, '\x00') {
		return "", http.StatusBadRequest, "A workspace file path is required"
	}
	if !filepath.IsAbs(raw) {
		return "", http.StatusBadRequest, "Workspace file paths must be absolute"
	}
	candidates := []string{raw}
	if match := sourceLocationSuffix.FindStringSubmatch(raw); len(match) == 2 {
		candidates = append(candidates, match[1])
	}
	for _, candidate := range candidates {
		resolved, err := filepath.EvalSymlinks(candidate)
		if err != nil {
			continue
		}
		if !withinRoot(root, resolved) {
			return "", http.StatusForbidden, "The requested file is outside the workspace"
		}
		info, err := os.Stat(resolved)
		if err != nil {
			return "", http.StatusNotFound, "Workspace file not found"
		}
		if !info.Mode().IsRegular() {
			return "", http.StatusBadRequest, "Only regular workspace files can be opened"
		}
		return resolved, 0, ""
	}
	return "", http.StatusNotFound, "Workspace file not found"
}

func workspaceDisposition(path string, forceDownload bool) string {
	typeName := workspaceMIME(path)
	mediaType, _, _ := mime.ParseMediaType(typeName)
	safeInline := strings.HasPrefix(mediaType, "audio/") || strings.HasPrefix(mediaType, "image/") || strings.HasPrefix(mediaType, "text/") || strings.HasPrefix(mediaType, "video/") || mediaType == "application/json" || mediaType == "application/pdf"
	if mediaType == "application/xhtml+xml" || mediaType == "application/xml" || mediaType == "image/svg+xml" || mediaType == "text/html" || mediaType == "text/xml" {
		safeInline = false
	}
	if safeInline && !forceDownload {
		return "inline"
	}
	return "attachment"
}

func workspaceMIME(path string) string {
	name := strings.ToLower(path)
	if strings.HasSuffix(name, ".gz") {
		path = strings.TrimSuffix(path, filepath.Ext(path))
	}
	ext := strings.ToLower(filepath.Ext(path))
	if ext == ".md" || ext == ".markdown" {
		return "text/markdown"
	}
	return mime.TypeByExtension(ext)
}

func withinRoot(root, path string) bool {
	rel, err := filepath.Rel(root, path)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator)) && !filepath.IsAbs(rel)
}

func queryTrue(value string) bool {
	switch strings.ToLower(value) {
	case "1", "true", "yes":
		return true
	default:
		return false
	}
}

func safeDisplayName(raw string) string {
	decoded, err := url.PathUnescape(raw)
	if err == nil {
		raw = decoded
	}
	raw = strings.ReplaceAll(raw, "\\", "/")
	if index := strings.LastIndex(raw, "/"); index >= 0 {
		raw = raw[index+1:]
	}
	var b strings.Builder
	for _, r := range raw {
		if r < 0x20 || r == 0x7f {
			b.WriteByte('_')
		} else {
			b.WriteRune(r)
		}
		if b.Len() >= 200 {
			break
		}
	}
	return b.String()
}

func safeStoredName(raw string) string {
	display := safeDisplayName(raw)
	ext := filepath.Ext(display)
	if len(ext) > 16 {
		ext = ext[:16]
	}
	var suffix strings.Builder
	for _, r := range ext {
		if r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '.' {
			suffix.WriteRune(r)
		}
	}
	stem := strings.TrimSuffix(display, filepath.Ext(display))
	var name strings.Builder
	lastDot := false
	for _, r := range stem {
		allowed := r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || strings.ContainsRune("._-", r)
		if allowed {
			if r == '.' && lastDot {
				name.WriteByte('_')
			} else {
				name.WriteRune(r)
			}
			lastDot = r == '.'
		} else {
			name.WriteByte('_')
			lastDot = false
		}
		if name.Len() >= 100 {
			break
		}
	}
	clean := strings.Trim(name.String(), "._-")
	if clean == "" {
		clean = "upload"
	}
	return clean + suffix.String()
}
