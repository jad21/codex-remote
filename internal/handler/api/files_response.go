package api

import (
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

func serveFile(w http.ResponseWriter, r *http.Request, path, filename, disposition string, contentTypes ...string) {
	file, err := os.Open(path)
	if err != nil {
		responseError(w, http.StatusNotFound, "File not found")
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		responseError(w, http.StatusNotFound, "File not found")
		return
	}
	contentType := ""
	contentEncoding := ""
	if len(contentTypes) > 0 {
		contentType = contentTypes[0]
	}
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	if filepath.Ext(path) == ".gz" {
		compressedName := strings.TrimSuffix(path, ".gz")
		if inferred := mime.TypeByExtension(filepath.Ext(compressedName)); inferred != "" {
			contentType = inferred
			contentEncoding = "gzip"
		}
	}
	if contentType != "" {
		if parsed, _, err := mime.ParseMediaType(contentType); err == nil {
			contentType = parsed
			if strings.HasPrefix(parsed, "text/") && disposition == "inline" {
				contentType += "; charset=utf-8"
			}
		}
		w.Header().Set("Content-Type", contentType)
	}
	w.Header().Set("Content-Disposition", contentDisposition(disposition, filename))
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if contentEncoding != "" {
		w.Header().Set("Content-Encoding", contentEncoding)
	}
	http.ServeContent(w, r, filename, info.ModTime(), file)
}

func fileError(w http.ResponseWriter, status int, message string) {
	http.Error(w, message, status)
}

func contentDisposition(disposition, filename string) string {
	formatted := mime.FormatMediaType(disposition, map[string]string{"filename": filename})
	if formatted == "" {
		return disposition
	}
	if index := strings.Index(formatted, "filename="); index >= 0 {
		value := strings.ReplaceAll(formatted[index+len("filename="):], " ", "%20")
		if !strings.HasPrefix(value, `"`) {
			value = `"` + value + `"`
		}
		formatted = formatted[:index+len("filename=")] + value
	}
	return formatted
}
