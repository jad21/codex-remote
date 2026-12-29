package api

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/jad21/codex-remote/internal/config"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

const uploadManifestName = ".codex-web-upload.json"

var uploadPartPattern = regexp.MustCompile(`^[0-9a-f]{32}$`)
var uploadNamePattern = regexp.MustCompile(`^[0-9a-f]{12}-[A-Za-z0-9._-]+$`)

type uploadedFile struct {
	Image      bool   `json:"image"`
	MIME       string `json:"mime"`
	Name       string `json:"name"`
	Path       string `json:"path"`
	Size       int64  `json:"size"`
	StoredName string `json:"storedName"`
}

func uploadFiles(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	mediaType, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || !strings.HasPrefix(mediaType, "multipart/") {
		responseError(w, http.StatusUnsupportedMediaType, "Expected multipart form data")
		return
	}
	maxFile, maxTotal, maxCount := uploadLimits(settings)
	if maxFile <= 0 || maxTotal <= 0 || maxCount <= 0 {
		responseError(w, http.StatusServiceUnavailable, "Upload limits are invalid")
		return
	}
	storage, visible, err := uploadRoots(settings)
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Upload storage is unavailable")
		return
	}
	requestLimit := maxTotal
	if requestLimit < 16<<20 {
		requestLimit = 16 << 20
	}
	r.Body = http.MaxBytesReader(w, r.Body, requestLimit)
	reader, err := r.MultipartReader()
	if err != nil {
		responseError(w, http.StatusBadRequest, "Invalid multipart request")
		return
	}
	batchID, err := randomHex(16)
	if err != nil {
		responseError(w, http.StatusInternalServerError, "Could not create upload batch")
		return
	}
	batchDir := filepath.Join(storage, batchID)
	if err := os.Mkdir(batchDir, 0o700); err != nil {
		responseError(w, http.StatusServiceUnavailable, "Upload storage is unavailable")
		return
	}
	keep := false
	defer func() {
		if !keep {
			_ = os.RemoveAll(batchDir)
		}
	}()
	var uploaded []uploadedFile
	var total int64
	for {
		part, nextErr := reader.NextPart()
		if errors.Is(nextErr, io.EOF) {
			break
		}
		if nextErr != nil {
			if isBodyTooLarge(nextErr) {
				responseError(w, http.StatusRequestEntityTooLarge, "Upload request is too large")
			} else {
				responseError(w, http.StatusBadRequest, "Invalid multipart request")
			}
			return
		}
		if part.FormName() != "files" || part.FileName() == "" {
			_ = part.Close()
			continue
		}
		if len(uploaded) >= maxCount {
			_ = part.Close()
			responseError(w, http.StatusRequestEntityTooLarge, fmt.Sprintf("At most %d files are allowed", maxCount))
			return
		}
		item, bytesWritten, uploadErr := storeUploadPart(batchDir, visible, part, maxFile, maxTotal-total)
		_ = part.Close()
		if uploadErr != nil {
			status := http.StatusBadRequest
			message := "Could not store upload"
			if errors.Is(uploadErr, errFileLimit) {
				status = http.StatusRequestEntityTooLarge
				message = item.Name + " exceeds the per-file limit"
			} else if errors.Is(uploadErr, errTotalLimit) || isBodyTooLarge(uploadErr) {
				status = http.StatusRequestEntityTooLarge
				message = "Upload request is too large"
			}
			responseError(w, status, message)
			return
		}
		total += bytesWritten
		uploaded = append(uploaded, item)
	}
	if len(uploaded) == 0 {
		responseError(w, http.StatusBadRequest, "No files were uploaded")
		return
	}
	if err := writeUploadManifest(batchDir, uploaded); err != nil {
		responseError(w, http.StatusInternalServerError, "Could not save upload metadata")
		return
	}
	keep = true
	files := make([]*protocol.UploadedFile, 0, len(uploaded))
	for _, file := range uploaded { files = append(files, &protocol.UploadedFile{Image: file.Image, Mime: file.MIME, Name: file.Name, Path: file.Path, Size: file.Size, StoredName: file.StoredName}) }
	_ = writeProtoResponse(w, http.StatusCreated, &protocol.UploadResponse{Files: files})
}

var errFileLimit = errors.New("per-file limit exceeded")
var errTotalLimit = errors.New("total limit exceeded")

func uploadLimits(settings config.Settings) (int64, int64, int) {
	maxFile, maxTotal, maxCount := settings.MaxUploadBytes, settings.MaxUploadTotalBytes, settings.MaxUploadFiles
	if maxFile == 0 {
		maxFile = config.DefaultMaxUploadBytes
	}
	if maxTotal == 0 {
		maxTotal = config.DefaultMaxUploadTotalBytes
	}
	if maxCount == 0 {
		maxCount = config.DefaultMaxUploadFiles
	}
	return maxFile, maxTotal, maxCount
}

func uploadRoots(settings config.Settings) (string, string, error) {
	if !filepath.IsAbs(settings.UploadDir) || !filepath.IsAbs(settings.UploadHostDir) {
		return "", "", errors.New("upload paths must be absolute")
	}
	if err := os.MkdirAll(settings.UploadDir, 0o700); err != nil {
		return "", "", err
	}
	root, err := filepath.EvalSymlinks(settings.UploadDir)
	if err != nil {
		return "", "", err
	}
	info, err := os.Stat(root)
	if err != nil || !info.IsDir() {
		return "", "", errors.New("upload storage is not a directory")
	}
	if err := os.Chmod(root, 0o700); err != nil {
		return "", "", err
	}
	return root, filepath.Clean(settings.UploadHostDir), nil
}

func storeUploadPart(batchDir, visible string, part *multipart.Part, maxFile, maxRemaining int64) (uploadedFile, int64, error) {
	display := safeDisplayName(part.FileName())
	if display == "" {
		display = "upload"
	}
	id, err := randomHex(6)
	if err != nil {
		return uploadedFile{Name: display}, 0, err
	}
	stored := id + "-" + safeStoredName(part.FileName())
	destination := filepath.Join(batchDir, stored)
	file, err := os.OpenFile(destination, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return uploadedFile{Name: display}, 0, err
	}
	var size int64
	header := make([]byte, 0, 16)
	buffer := make([]byte, 64*1024)
	for {
		count, readErr := part.Read(buffer)
		if count > 0 {
			size += int64(count)
			if size > maxFile {
				_ = file.Close()
				return uploadedFile{Name: display}, size, errFileLimit
			}
			if size > maxRemaining {
				_ = file.Close()
				return uploadedFile{Name: display}, size, errTotalLimit
			}
			if len(header) < 16 {
				need := 16 - len(header)
				if count < need {
					need = count
				}
				header = append(header, buffer[:need]...)
			}
			if _, err := file.Write(buffer[:count]); err != nil {
				_ = file.Close()
				return uploadedFile{Name: display}, size, err
			}
		}
		if errors.Is(readErr, io.EOF) {
			break
		}
		if readErr != nil {
			_ = file.Close()
			return uploadedFile{Name: display}, size, readErr
		}
	}
	if err := file.Close(); err != nil {
		return uploadedFile{Name: display}, size, err
	}
	imageType := imageMIME(header)
	contentType := part.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}
	if imageType != "" {
		contentType = imageType
	}
	return uploadedFile{Image: imageType != "", MIME: contentType, Name: display, Path: filepath.Join(visible, filepath.Base(batchDir), stored), Size: size, StoredName: stored}, size, nil
}

func writeUploadManifest(batchDir string, files []uploadedFile) error {
	entries := make(map[string]map[string]any, len(files))
	for _, file := range files {
		entries[file.StoredName] = map[string]any{"name": file.Name, "mime": file.MIME, "size": file.Size}
	}
	data, err := json.Marshal(map[string]any{"version": 1, "files": entries})
	if err != nil {
		return err
	}
	path := filepath.Join(batchDir, uploadManifestName)
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		return err
	}
	_, writeErr := file.Write(data)
	closeErr := file.Close()
	if writeErr != nil {
		return writeErr
	}
	return closeErr
}

func randomHex(size int) (string, error) {
	data := make([]byte, size)
	if _, err := rand.Read(data); err != nil {
		return "", err
	}
	return hex.EncodeToString(data), nil
}

func imageMIME(header []byte) string {
	switch {
	case len(header) >= 8 && bytes.Equal(header[:8], []byte("\x89PNG\r\n\x1a\n")):
		return "image/png"
	case len(header) >= 3 && header[0] == 0xff && header[1] == 0xd8 && header[2] == 0xff:
		return "image/jpeg"
	case len(header) >= 6 && (string(header[:6]) == "GIF87a" || string(header[:6]) == "GIF89a"):
		return "image/gif"
	case len(header) >= 12 && string(header[:4]) == "RIFF" && string(header[8:12]) == "WEBP":
		return "image/webp"
	default:
		return ""
	}
}

func isBodyTooLarge(err error) bool {
	var maxErr *http.MaxBytesError
	return errors.As(err, &maxErr)
}
