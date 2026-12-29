package api

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"google.golang.org/protobuf/proto"
)

type fileConnector struct{ client models.AppServerClient }

func (c fileConnector) Open(context.Context, models.AppServerEndpoint, string, string) (models.AppServerClient, string, error) {
	return c.client, "test", nil
}

type fileClient struct {
	method string
	params map[string]any
	result json.RawMessage
}

func (c *fileClient) Call(_ context.Context, method string, raw json.RawMessage) (json.RawMessage, error) {
	c.method = method
	_ = json.Unmarshal(raw, &c.params)
	return c.result, nil
}
func (*fileClient) Close() error { return nil }

func filesHandler(t *testing.T, settings config.Settings, connector models.AppServerConnector) http.Handler {
	t.Helper()
	mux := http.NewServeMux()
	if err := RegisterFiles(mux, settings, connector); err != nil {
		t.Fatal(err)
	}
	return mux
}

// Objetivo: permitir leer solo archivos temporales enlazados explícitamente por la sesión solicitada.
// Flujo: enlace exacto en mensaje del agente → lectura; ruta distinta o traversal → rechazo.
func TestThreadReferencedTempFile(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "report.tsv")
	if err := os.WriteFile(file, []byte("columna\tvalor\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	result, _ := json.Marshal(map[string]any{"thread": map[string]any{"turns": []any{map[string]any{"items": []any{map[string]any{"type": "agentMessage", "text": "[detalle](" + file + ")"}}}}}})
	client := &fileClient{result: result}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: t.TempDir()}, fileConnector{client})
	request := httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(file), nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "columna") || client.method != "thread/read" {
		t.Fatalf("referenced file status=%d body=%s", response.Code, response.Body.String())
	}
	request = httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(filepath.Join(dir, "other.tsv")), nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("unreferenced file status=%d", response.Code)
	}
	link := filepath.Join(dir, "outside.txt")
	if err := os.Symlink("/etc/passwd", link); err != nil {
		t.Fatal(err)
	}
	client.result, _ = json.Marshal(map[string]any{"thread": map[string]any{"turns": []any{map[string]any{"items": []any{map[string]any{"type": "agentMessage", "text": "[detalle](" + link + ")"}}}}}})
	request = httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(link), nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code == http.StatusOK {
		t.Fatal("symlink escaped the temporary root")
	}
	client.result, _ = json.Marshal(map[string]any{"thread": map[string]any{"turns": []any{map[string]any{"items": []any{map[string]any{"type": "reasoning", "text": "[detalle](" + file + ")"}}}}}})
	request = httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(file), nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("non-agent message status=%d", response.Code)
	}
}

// Objetivo: admitir archivos del hogar sin ampliar el acceso a sistema o credenciales.
// Flujo: hogar o temporal permitido → raíz correspondiente; ruta sensible o externa → rechazo.
func TestThreadFileRootsAndSensitivePaths(t *testing.T) {
	home, temp := "/home/fixture", "/tmp"
	for _, tc := range []struct{ path, want string }{
		{"/home/fixture/docs/nota.md", home}, {"/tmp/report.tsv", temp},
		{"/etc/passwd", ""}, {"/home/other/nota.md", ""},
		{"/home/fixture/.ssh/id_rsa", ""}, {"/home/fixture/.config/key", ""},
		{"/home/fixture/.codex/auth.json", ""}, {"/home/fixture/.codex/skills/demo/SKILL.md", home},
		{"/home/fixture/proyecto/.env", ""}, {"/tmp/.env.local", ""},
	} {
		if got := threadFileRoot(tc.path, home, temp); got != tc.want {
			t.Errorf("%s: got %q want %q", tc.path, got, tc.want)
		}
	}
}

// Objetivo: reconocer referencias exactas sin autorizar prefijos de otros archivos.
// Flujo: rutas absolutas, relativas y del hogar → coincidencia delimitada; prefijos → rechazo.
func TestThreadFileReferences(t *testing.T) {
	for _, tc := range []struct {
		text, path string
		want       bool
	}{
		{"ver /home/fixture/docs/nota.md:12", "/home/fixture/docs/nota.md", true},
		{"archivo `~/docs/nota.md`", "/home/fixture/docs/nota.md", true},
		{"archivo $HOME/docs/nota.md", "/home/fixture/docs/nota.md", true},
		{"abrir docs/nota.md", "/home/fixture/docs/nota.md", true},
		{"abrir /home/fixture/docs/nota.md.secret", "/home/fixture/docs/nota.md", false},
		{"https://site.test/home/fixture/docs/nota.md", "/home/fixture/docs/nota.md", false},
	} {
		if got := threadFileReferenced(tc.text, tc.path, "/home/fixture", "/home/fixture"); got != tc.want {
			t.Errorf("%q: got %v", tc.text, got)
		}
	}
}

// Objetivo: abrir archivos enlazados del hogar sin seguir enlaces hacia áreas sensibles.
// Flujo: archivo del hogar → lectura; alias a credenciales → rechazo.
func TestThreadReferencedHomeFile(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	file := filepath.Join(home, "doc.md")
	if err := os.WriteFile(file, []byte("texto de prueba"), 0o600); err != nil {
		t.Fatal(err)
	}
	client := &fileClient{}
	setLink := func(path string) {
		client.result, _ = json.Marshal(map[string]any{"thread": map[string]any{"turns": []any{map[string]any{"items": []any{map[string]any{"type": "agentMessage", "text": "[documento](" + path + ")"}}}}}})
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: t.TempDir()}, fileConnector{client})
	setLink(file)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(file), nil))
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "texto de prueba") {
		t.Fatalf("home status=%d", response.Code)
	}
	client.result, _ = json.Marshal(map[string]any{"thread": map[string]any{"cwd": home, "turns": []any{map[string]any{"items": []any{map[string]any{"type": "agentMessage", "text": "ver doc.md:3"}}}}}})
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path=doc.md", nil))
	if response.Code != http.StatusOK {
		t.Fatalf("relative home reference status=%d", response.Code)
	}
	if err := os.Mkdir(filepath.Join(home, ".ssh"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(home, ".ssh", "fixture"), []byte("fixture"), 0o600); err != nil {
		t.Fatal(err)
	}
	alias := filepath.Join(home, "alias.txt")
	if err := os.Symlink(filepath.Join(home, ".ssh", "fixture"), alias); err != nil {
		t.Fatal(err)
	}
	setLink(alias)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/thread-files?threadId=fixture&path="+url.QueryEscape(alias), nil))
	if response.Code == http.StatusOK {
		t.Fatal("symlink reached a sensitive directory")
	}
}

// Objetivo: servir solo archivos regulares contenidos en el workspace y conservar inline/download.
// Flujo: ruta permitida con sufijo de línea → contenido inline; ruta fuera de raíz → 403.
func TestWorkspaceFileBoundaryAndDisposition(t *testing.T) {
	root := t.TempDir()
	inside := filepath.Join(root, "readme.txt")
	if err := os.WriteFile(inside, []byte("safe"), 0o600); err != nil {
		t.Fatal(err)
	}
	outside := filepath.Join(t.TempDir(), "secret.txt")
	if err := os.WriteFile(outside, []byte("no"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root, UploadDir: filepath.Join(t.TempDir(), "uploads"), UploadHostDir: filepath.Join(t.TempDir(), "visible")}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/files?path="+inside+":12", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Body.String() != "safe" || !strings.HasPrefix(response.Header().Get("Content-Disposition"), "inline;") || !strings.Contains(response.Header().Get("Content-Disposition"), `filename="readme.txt"`) || strings.Contains(response.Header().Get("Content-Disposition"), root) {
		t.Fatalf("allowed response: status=%d headers=%v body=%q", response.Code, response.Header(), response.Body.String())
	}
	request = httptest.NewRequest(http.MethodGet, "/api/attachments?path="+inside+"&name=source%20file.txt", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Header().Get("Content-Disposition"), `filename="source%20file.txt"`) {
		t.Fatalf("named workspace attachment: status=%d disposition=%q", response.Code, response.Header().Get("Content-Disposition"))
	}
	request = httptest.NewRequest(http.MethodGet, "/api/files?path="+outside, nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("outside workspace status=%d body=%q", response.Code, response.Body.String())
	}
	link := filepath.Join(root, "escape.txt")
	if err := os.Symlink(outside, link); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/files?path="+link, nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("symlink outside workspace status=%d", response.Code)
	}
	html := filepath.Join(root, "page.html")
	if err := os.WriteFile(html, []byte("<p>active</p>"), 0o600); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/files?path="+html, nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.HasPrefix(response.Header().Get("Content-Disposition"), "attachment;") {
		t.Fatalf("active document must download: status=%d disposition=%q", response.Code, response.Header().Get("Content-Disposition"))
	}
	markdown := filepath.Join(root, "notes.md")
	if err := os.WriteFile(markdown, []byte("markdown\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/files?path="+markdown, nil)
	request.Header.Set("Range", "bytes=0-3")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusPartialContent || response.Header().Get("Content-Type") != "text/markdown; charset=utf-8" || response.Body.String() != "mark" {
		t.Fatalf("range/mime response status=%d headers=%v body=%q", response.Code, response.Header(), response.Body.String())
	}
}

// Objetivo: persistir uploads de forma privada y devolver adjuntos descargables o previews de imagen.
// Flujo: multipart válido → almacenamiento/manifest → ruta visible → preview PNG validado.
func TestUploadAndAttachmentPreview(t *testing.T) {
	storage, visible := filepath.Join(t.TempDir(), "storage"), filepath.Join(t.TempDir(), "visible")
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("files", "folder\\photo.png")
	if err != nil {
		t.Fatal(err)
	}
	png := []byte("\x89PNG\r\n\x1a\nfixture-image")
	if _, err := part.Write(png); err != nil {
		t.Fatal(err)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	settings := config.Settings{UploadDir: storage, UploadHostDir: visible, MaxUploadBytes: 1024, MaxUploadTotalBytes: 2048, MaxUploadFiles: 2}
	handler := filesHandler(t, settings, nil)
	request := httptest.NewRequest(http.MethodPost, "/api/uploads", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("upload status=%d body=%s", response.Code, response.Body)
	}
	result := new(protocol.UploadResponse)
	if err := proto.Unmarshal(response.Body.Bytes(), result); err != nil {
		t.Fatal(err)
	}
	if len(result.Files) != 1 || result.Files[0].GetName() != "photo.png" || result.Files[0].GetMime() != "image/png" || !result.Files[0].GetImage() || result.Files[0].GetSize() != int64(len(png)) {
		t.Fatalf("upload metadata=%+v", result.Files)
	}
	filePath := filepath.Join(storage, filepath.Base(filepath.Dir(result.Files[0].GetPath())), filepath.Base(result.Files[0].GetPath()))
	info, err := os.Stat(filePath)
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("stored file permissions/info=%v err=%v", info, err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/attachments?path="+result.Files[0].GetPath()+"&name=wrong-name.bin", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Header().Get("Content-Disposition"), `filename="photo.png"`) {
		t.Fatalf("manifest display name: status=%d disposition=%q", response.Code, response.Header().Get("Content-Disposition"))
	}
	request = httptest.NewRequest(http.MethodHead, "/api/attachments?path="+result.Files[0].GetPath()+"&name=wrong-name.bin", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Header().Get("Content-Disposition"), `filename="photo.png"`) || response.Body.Len() != 0 {
		t.Fatalf("attachment availability probe: status=%d headers=%v body=%q", response.Code, response.Header(), response.Body.String())
	}
	request = httptest.NewRequest(http.MethodGet, "/api/attachments?path="+result.Files[0].GetPath()+"&preview=1", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Header().Get("Content-Type") != "image/png" || !strings.HasPrefix(response.Header().Get("Content-Disposition"), "inline;") || !bytes.Equal(response.Body.Bytes(), png) {
		t.Fatalf("preview status=%d headers=%v body=%q", response.Code, response.Header(), response.Body.Bytes())
	}
	if !strings.Contains(response.Header().Get("Content-Disposition"), "filename=\"photo.png\"") {
		t.Fatalf("preview disposition=%q", response.Header().Get("Content-Disposition"))
	}
}

// Objetivo: impedir uploads mayores al límite por archivo y limpiar el lote incompleto.
// Flujo: archivo excedido → 413 JSON → directorio temporal retirado.
func TestUploadLimitRejectsAndCleansBatch(t *testing.T) {
	storage := filepath.Join(t.TempDir(), "storage")
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, _ := writer.CreateFormFile("files", "large.bin")
	_, _ = io.WriteString(part, "four")
	_ = writer.Close()
	settings := config.Settings{UploadDir: storage, UploadHostDir: filepath.Join(t.TempDir(), "visible"), MaxUploadBytes: 3, MaxUploadTotalBytes: 20, MaxUploadFiles: 2}
	handler := filesHandler(t, settings, nil)
	request := httptest.NewRequest(http.MethodPost, "/api/uploads", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusRequestEntityTooLarge || !strings.Contains(response.Body.String(), "exceeds the per-file limit") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
	entries, err := os.ReadDir(storage)
	if err != nil || len(entries) != 0 {
		t.Fatalf("incomplete upload retained: entries=%v err=%v", entries, err)
	}
}

// Objetivo: limitar el número de partes de archivo y retirar el lote al excederlo.
// Flujo: máximo configurado de uno → segunda parte → 413 JSON → sin archivos parciales.
func TestUploadFileCountRejectsAndCleansBatch(t *testing.T) {
	storage := filepath.Join(t.TempDir(), "storage")
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	for _, name := range []string{"one.txt", "two.txt"} {
		part, err := writer.CreateFormFile("files", name)
		if err != nil {
			t.Fatal(err)
		}
		_, _ = io.WriteString(part, name)
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	settings := config.Settings{UploadDir: storage, UploadHostDir: filepath.Join(t.TempDir(), "visible"), MaxUploadBytes: 20, MaxUploadTotalBytes: 40, MaxUploadFiles: 1}
	handler := filesHandler(t, settings, nil)
	request := httptest.NewRequest(http.MethodPost, "/api/uploads", &body)
	request.Header.Set("Content-Type", writer.FormDataContentType())
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusRequestEntityTooLarge || !strings.Contains(response.Body.String(), "At most 1 files are allowed") {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
	entries, err := os.ReadDir(storage)
	if err != nil || len(entries) != 0 {
		t.Fatalf("incomplete upload retained: entries=%v err=%v", entries, err)
	}
}

// Objetivo: obtener imágenes anfitrionas por el contrato RPC y aceptar solo imágenes reales acotadas.
// Flujo: sufijo admitido → fs/readFile → base64 PNG válido → respuesta inline.
func TestHostImageReadsAndValidatesRPCResult(t *testing.T) {
	png := []byte("\x89PNG\r\n\x1a\nfixture-image")
	encoded, _ := json.Marshal(map[string]string{"dataBase64": base64.StdEncoding.EncodeToString(png)})
	client := &fileClient{result: encoded}
	handler := filesHandler(t, config.Settings{AppServerURL: "ws://fixture"}, fileConnector{client})
	request := httptest.NewRequest(http.MethodGet, "/api/host-images?path=%2Fwork%2Fphoto.png", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || response.Header().Get("Content-Type") != "image/png" || !strings.HasPrefix(response.Header().Get("Content-Disposition"), "inline;") || !bytes.Equal(response.Body.Bytes(), png) {
		t.Fatalf("status=%d headers=%v body=%q", response.Code, response.Header(), response.Body.Bytes())
	}
	if !strings.Contains(response.Header().Get("Content-Disposition"), `filename="photo.png"`) {
		t.Fatalf("host image disposition=%q", response.Header().Get("Content-Disposition"))
	}
	if client.method != "fs/readFile" || client.params["path"] != "/work/photo.png" {
		t.Fatalf("RPC method=%q params=%v", client.method, client.params)
	}
}

// Objetivo: reportar 413 cuando el daemon devuelve una imagen decodificada mayor a 10 MiB.
// Flujo: base64 válido sobredimensionado → tamaño decodificado excede máximo → HTTP 413.
func TestHostImageDecodedSizeLimitReturns413(t *testing.T) {
	data := append([]byte("\x89PNG\r\n\x1a\n"), bytes.Repeat([]byte{0}, int(maxHostImageBytes)+1-8)...)
	encoded, err := json.Marshal(map[string]string{"dataBase64": base64.StdEncoding.EncodeToString(data)})
	if err != nil {
		t.Fatal(err)
	}
	client := &fileClient{result: encoded}
	handler := filesHandler(t, config.Settings{AppServerURL: "ws://fixture"}, fileConnector{client})
	request := httptest.NewRequest(http.MethodGet, "/api/host-images?path=%2Fwork%2Flarge.png", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("decoded oversized image status=%d body=%q", response.Code, response.Body.String())
	}
}
