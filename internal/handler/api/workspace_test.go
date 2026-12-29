package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
)

// Objetivo: exponer un árbol contenido en el workspace y guardar texto solo frente a la revisión leída.
// Flujo: listar carpeta → leer hash → guardar con hash actual; un hash obsoleto se rechaza sin perder datos.
func TestWorkspaceTreeAndConditionalTextEditing(t *testing.T) {
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "src"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "src", "main.go"), []byte("package main\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/workspace/tree?path=src", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("tree status=%d body=%s", response.Code, response.Body.String())
	}
	var tree struct {
		Entries []struct {
			Path      string `json:"path"`
			Directory bool   `json:"directory"`
		} `json:"entries"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &tree); err != nil {
		t.Fatal(err)
	}
	if len(tree.Entries) != 1 || tree.Entries[0].Path != "src/main.go" || tree.Entries[0].Directory {
		t.Fatalf("tree entries=%+v", tree.Entries)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/file?path=src/main.go", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("read status=%d body=%s", response.Code, response.Body.String())
	}
	var file struct {
		Content  string `json:"content"`
		Revision string `json:"revision"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &file); err != nil {
		t.Fatal(err)
	}
	if file.Content != "package main\n" || file.Revision == "" {
		t.Fatalf("file=%+v", file)
	}
	body, _ := json.Marshal(map[string]string{"content": "package main\nfunc main() {}\n", "revision": file.Revision})
	request = httptest.NewRequest(http.MethodPut, "/api/workspace/file?path=src/main.go", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("save status=%d body=%s", response.Code, response.Body.String())
	}
	body, _ = json.Marshal(map[string]string{"content": "stale write", "revision": file.Revision})
	request = httptest.NewRequest(http.MethodPut, "/api/workspace/file?path=src/main.go", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusConflict {
		t.Fatalf("stale save status=%d body=%s", response.Code, response.Body.String())
	}
	stored, err := os.ReadFile(filepath.Join(root, "src", "main.go"))
	if err != nil {
		t.Fatal(err)
	}
	if string(stored) != "package main\nfunc main() {}\n" {
		t.Fatalf("stale save overwrote file: %q", stored)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/tree?path=../", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden && response.Code != http.StatusBadRequest {
		t.Fatalf("outside tree status=%d", response.Code)
	}
	outside := filepath.Join(t.TempDir(), "outside.txt")
	if err := os.WriteFile(outside, []byte("private"), 0o600); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(root, "src", "outside.txt")
	if err := os.Symlink(outside, link); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/file?path=src/outside.txt", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusForbidden {
		t.Fatalf("symlink file status=%d", response.Code)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/preview?path=src/main.go", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.HasPrefix(response.Header().Get("Content-Disposition"), "inline;") {
		t.Fatalf("text preview status=%d headers=%v", response.Code, response.Header())
	}
}

// Objetivo: resolver una ubicación de línea sin confundirla con un archivo real que contiene dos puntos.
// Flujo: ruta con línea → archivo base; nombre literal existente → conservar nombre literal.
func TestWorkspaceFileLocationSuffix(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "file.py"), []byte("base"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/workspace/file?path=file.py:24:3", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "base") {
		t.Fatalf("line location status=%d body=%s", response.Code, response.Body.String())
	}
	if err := os.WriteFile(filepath.Join(root, "file.py:24"), []byte("literal"), 0o600); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/file?path=file.py:24", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "literal") {
		t.Fatalf("literal path status=%d body=%s", response.Code, response.Body.String())
	}
}

// Objetivo: distinguir la raíz inicial del repositorio de las carpetas hijas solicitadas.
// Flujo: cwd anidado → raíz Git; expansión → contenido inmediato de la carpeta.
func TestWorkspaceTreeRespectsNestedDirectory(t *testing.T) {
	root := t.TempDir()
	if output, err := exec.Command("git", "-C", root, "init", "-q").CombinedOutput(); err != nil {
		t.Fatalf("git init: %v: %s", err, output)
	}
	if err := os.MkdirAll(filepath.Join(root, "src", "nested"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "src", "nested", "child.go"), []byte("package child\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	for _, tc := range []struct{ query, expected string }{{"path=src&repository=1", "src"}, {"path=src", "src/nested"}, {"path=src/nested", "src/nested/child.go"}} {
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/workspace/tree?"+tc.query, nil))
		var body struct {
			Entries []workspaceEntry `json:"entries"`
		}
		if response.Code != http.StatusOK || json.Unmarshal(response.Body.Bytes(), &body) != nil || len(body.Entries) != 1 || body.Entries[0].Path != tc.expected {
			t.Fatalf("query=%s status=%d entries=%+v", tc.query, response.Code, body.Entries)
		}
	}
}

// Objetivo: mantener el stage y el diff limitado al repositorio confirmado del workspace.
// Flujo: cambio en archivo → status no preparado → stage por ruta → staged diff → commit solo del índice.
func TestGitStatusStageDiffAndCommit(t *testing.T) {
	root := t.TempDir()
	git := func(args ...string) {
		t.Helper()
		command := exec.Command("git", append([]string{"-C", root}, args...)...)
		if output, err := command.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v: %s", args, err, output)
		}
	}
	git("init", "-q")
	git("config", "user.name", "Fixture")
	git("config", "user.email", "fixture@example.invalid")
	path := filepath.Join(root, "tracked.txt")
	if err := os.WriteFile(path, []byte("old\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	git("add", "tracked.txt")
	git("commit", "-qm", "initial")
	if err := os.WriteFile(path, []byte("new\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/git/status?path=.", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	var status struct {
		IndexRevision string `json:"indexRevision"`
		Files         []struct {
			Path     string `json:"path"`
			Worktree string `json:"worktree"`
			Staged   string `json:"staged"`
		} `json:"files"`
	}
	if err := json.Unmarshal(response.Body.Bytes(), &status); err != nil {
		t.Fatal(err)
	}
	if len(status.Files) != 1 || status.Files[0].Path != "tracked.txt" || status.Files[0].Worktree != "modified" {
		t.Fatalf("status files=%+v", status.Files)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/diff?path=tracked.txt", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !bytes.Contains(response.Body.Bytes(), []byte("+new")) {
		t.Fatalf("diff status=%d body=%s", response.Code, response.Body.String())
	}
	body, _ := json.Marshal(map[string]string{"path": "tracked.txt"})
	request = httptest.NewRequest(http.MethodPost, "/api/git/stage", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("stage status=%d body=%s", response.Code, response.Body.String())
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/diff?path=tracked.txt&staged=true", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !bytes.Contains(response.Body.Bytes(), []byte("+new")) {
		t.Fatalf("staged diff status=%d body=%s", response.Code, response.Body.String())
	}
	staleBody, _ := json.Marshal(map[string]string{"message": "stale index", "indexRevision": "stale", "path": "."})
	request = httptest.NewRequest(http.MethodPost, "/api/git/commit", bytes.NewReader(staleBody))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusConflict {
		t.Fatalf("stale index commit status=%d body=%s", response.Code, response.Body.String())
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/status?path=.", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("refreshed status=%d body=%s", response.Code, response.Body.String())
	}
	if err := json.Unmarshal(response.Body.Bytes(), &status); err != nil {
		t.Fatal(err)
	}
	body, _ = json.Marshal(map[string]string{"message": "fixture commit", "indexRevision": status.IndexRevision, "path": "."})
	request = httptest.NewRequest(http.MethodPost, "/api/git/commit", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("commit status=%d body=%s", response.Code, response.Body.String())
	}
	git("status", "--porcelain")
	if err := os.WriteFile(filepath.Join(root, "untracked.txt"), []byte("outside stage\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	body, _ = json.Marshal(map[string]string{"message": "must not create empty commit"})
	request = httptest.NewRequest(http.MethodPost, "/api/git/commit", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code == http.StatusOK {
		t.Fatalf("empty index was committed: %s", response.Body.String())
	}
	deleted := filepath.Join(root, "deleted.txt")
	if err := os.WriteFile(deleted, []byte("remove me\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	git("add", "deleted.txt")
	git("commit", "-qm", "add deletion fixture")
	if err := os.Remove(deleted); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/diff?path=deleted.txt", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !bytes.Contains(response.Body.Bytes(), []byte("-remove me")) {
		t.Fatalf("deleted diff status=%d body=%s", response.Code, response.Body.String())
	}
	literal := filepath.Join(root, "*literal.txt")
	if err := os.WriteFile(literal, []byte("literal"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "other.txt"), []byte("other"), 0o600); err != nil {
		t.Fatal(err)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/diff?path=%2Aliteral.txt", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !bytes.Contains(response.Body.Bytes(), []byte("+literal")) {
		t.Fatalf("untracked diff status=%d body=%s", response.Code, response.Body.String())
	}
	body, _ = json.Marshal(map[string]string{"path": "*literal.txt"})
	request = httptest.NewRequest(http.MethodPost, "/api/git/stage", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("literal path stage status=%d body=%s", response.Code, response.Body.String())
	}
	for _, name := range []string{"[literal].txt", ":(glob)*.txt"} {
		if err := os.WriteFile(filepath.Join(root, name), []byte("literal"), 0o600); err != nil {
			t.Fatal(err)
		}
		pathBody, _ := json.Marshal(map[string]string{"path": name})
		pathRequest := httptest.NewRequest(http.MethodPost, "/api/git/stage", bytes.NewReader(pathBody))
		pathRequest.Header.Set("Content-Type", "application/json")
		pathResponse := httptest.NewRecorder()
		handler.ServeHTTP(pathResponse, pathRequest)
		if pathResponse.Code != http.StatusOK {
			t.Fatalf("special literal path %q status=%d body=%s", name, pathResponse.Code, pathResponse.Body.String())
		}
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/status?path=.", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("literal status=%d", response.Code)
	}
	if err := json.Unmarshal(response.Body.Bytes(), &status); err != nil {
		t.Fatal(err)
	}
	preparedLiteral, preparedOther := false, false
	preparedBracket, preparedMagic := false, false
	for _, file := range status.Files {
		if file.Path == "*literal.txt" && file.Staged != "" {
			preparedLiteral = true
		}
		if file.Path == "other.txt" && file.Staged != "" {
			preparedOther = true
		}
		if file.Path == "[literal].txt" && file.Staged != "" {
			preparedBracket = true
		}
		if file.Path == ":(glob)*.txt" && file.Staged != "" {
			preparedMagic = true
		}
	}
	if !preparedLiteral || !preparedBracket || !preparedMagic || preparedOther {
		t.Fatalf("literal pathspec staged wrong files: %+v", status.Files)
	}
}

// Objetivo: retirar del stage una adición inicial sin HEAD y mantener el archivo de trabajo.
// Flujo: repositorio sin commits → stage nuevo → unstage → archivo intacto y no preparado.
func TestUnstageAddedFileWithoutHead(t *testing.T) {
	root := t.TempDir()
	command := exec.Command("git", "-C", root, "init", "-q")
	if output, err := command.CombinedOutput(); err != nil {
		t.Fatalf("git init: %v %s", err, output)
	}
	file := filepath.Join(root, "new.txt")
	if err := os.WriteFile(file, []byte("keep"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	body, _ := json.Marshal(map[string]string{"path": "new.txt"})
	request := httptest.NewRequest(http.MethodPost, "/api/git/stage", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("stage status=%d body=%s", response.Code, response.Body.String())
	}
	request = httptest.NewRequest(http.MethodPost, "/api/git/unstage", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK {
		t.Fatalf("unstage status=%d body=%s", response.Code, response.Body.String())
	}
	stored, err := os.ReadFile(file)
	if err != nil || string(stored) != "keep" {
		t.Fatalf("worktree file after unstage=%q err=%v", stored, err)
	}
}

// Objetivo: propagar fallos de hooks de commit sin declarar éxito ni retirar archivos preparados.
// Flujo: staged file → pre-commit deniega → API informa fallo y el índice conserva el stage.
func TestGitCommitHookFailurePreservesStagedChanges(t *testing.T) {
	root := t.TempDir()
	run := func(args ...string) {
		t.Helper()
		command := exec.Command("git", append([]string{"-C", root}, args...)...)
		if output, err := command.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v: %s", args, err, output)
		}
	}
	run("init", "-q")
	run("config", "user.name", "Fixture")
	run("config", "user.email", "fixture@example.invalid")
	file := filepath.Join(root, "hook.txt")
	if err := os.WriteFile(file, []byte("before\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("add", "hook.txt")
	run("commit", "-qm", "initial")
	if err := os.WriteFile(file, []byte("after\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("add", "hook.txt")
	hooks := filepath.Join(root, ".fixture-hooks")
	if err := os.Mkdir(hooks, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(hooks, "pre-commit"), []byte("#!/bin/sh\necho fixture-hook-rejected >&2\nexit 1\n"), 0o700); err != nil {
		t.Fatal(err)
	}
	run("config", "core.hooksPath", ".fixture-hooks")
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	statusRequest := httptest.NewRequest(http.MethodGet, "/api/git/status?path=.", nil)
	statusResponse := httptest.NewRecorder()
	handler.ServeHTTP(statusResponse, statusRequest)
	var state struct {
		IndexRevision string `json:"indexRevision"`
	}
	if statusResponse.Code != http.StatusOK || json.Unmarshal(statusResponse.Body.Bytes(), &state) != nil {
		t.Fatalf("status=%d body=%s", statusResponse.Code, statusResponse.Body.String())
	}
	body, _ := json.Marshal(map[string]string{"message": "expected hook rejection", "indexRevision": state.IndexRevision, "path": "."})
	request := httptest.NewRequest(http.MethodPost, "/api/git/commit", bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "fixture-hook-rejected") {
		t.Fatalf("hook failure status=%d body=%s", response.Code, response.Body.String())
	}
	check := exec.Command("git", "-C", root, "status", "--porcelain")
	output, err := check.Output()
	if err != nil || !strings.HasPrefix(string(output), "M  hook.txt") {
		t.Fatalf("hook failure changed stage: %q err=%v", output, err)
	}
}

// Objetivo: conservar estados Git especiales como datos reales y no fabricar diff textual para binarios.
// Flujo: rename indexado + modificación binaria + conflicto de merge → status tipado y diff binario explícito.
func TestGitStatusRenameBinaryAndConflict(t *testing.T) {
	root := t.TempDir()
	run := func(args ...string) []byte {
		t.Helper()
		command := exec.Command("git", append([]string{"-C", root}, args...)...)
		output, err := command.CombinedOutput()
		if err != nil {
			t.Fatalf("git %v: %v: %s", args, err, output)
		}
		return output
	}
	run("init", "-q")
	run("config", "user.name", "Fixture")
	run("config", "user.email", "fixture@example.invalid")
	for name, data := range map[string][]byte{"rename.txt": []byte("same\n"), "binary.dat": {0, 0, 1}, "conflict.txt": []byte("base\n")} {
		if err := os.WriteFile(filepath.Join(root, name), data, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	run("add", "--", "rename.txt", "binary.dat", "conflict.txt")
	run("commit", "-qm", "initial")
	baseBranch := strings.TrimSpace(string(run("branch", "--show-current")))
	run("checkout", "-qb", "fixture-side")
	if err := os.WriteFile(filepath.Join(root, "conflict.txt"), []byte("side\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("commit", "-qam", "side")
	run("checkout", "-q", baseBranch)
	if err := os.WriteFile(filepath.Join(root, "conflict.txt"), []byte("main\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("commit", "-qam", "main")
	merge := exec.Command("git", "-C", root, "merge", "fixture-side")
	mergeOutput, mergeErr := merge.CombinedOutput()
	if mergeErr == nil {
		t.Fatalf("merge unexpectedly succeeded: %s", mergeOutput)
	}
	if err := os.Rename(filepath.Join(root, "rename.txt"), filepath.Join(root, "renamed.txt")); err != nil {
		t.Fatal(err)
	}
	run("add", "-A", "--", "rename.txt", "renamed.txt")
	if err := os.WriteFile(filepath.Join(root, "binary.dat"), []byte{0, 0, 2}, 0o600); err != nil {
		t.Fatal(err)
	}
	porcelain := exec.Command("git", "-C", root, "status", "--porcelain=v1", "-z")
	porcelainOutput, err := porcelain.Output()
	if err != nil || !bytes.Contains(porcelainOutput, []byte("UU conflict.txt")) {
		t.Fatalf("conflict fixture unavailable: merge=%q status=%q err=%v", mergeOutput, porcelainOutput, err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/git/status?path=.", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	var status struct {
		Files []gitFileState `json:"files"`
	}
	if response.Code != http.StatusOK || json.Unmarshal(response.Body.Bytes(), &status) != nil {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
	want := map[string]string{"renamed.txt": "renamed", "binary.dat": "modified", "conflict.txt": "conflict"}
	for _, file := range status.Files {
		if expected, ok := want[file.Path]; ok {
			actual := file.Worktree
			if file.Staged != "" {
				actual = file.Staged
			}
			if actual != expected {
				t.Errorf("%s state=%+v want %s", file.Path, file, expected)
			}
			delete(want, file.Path)
		}
	}
	if len(want) != 0 {
		t.Fatalf("missing Git states: %v; all=%+v", want, status.Files)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/git/diff?path=binary.dat", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), "Binary files") {
		t.Fatalf("binary diff status=%d body=%s", response.Code, response.Body.String())
	}
}

// Objetivo: mapear cambios de una raíz Git anidada en el árbol workspace sin exponer rutas fuera de su raíz.
// Flujo: subrepositorio dentro del workspace → status y árbol coinciden en la ruta workspace-relativa.
func TestNestedGitStatusUsesWorkspaceRelativePaths(t *testing.T) {
	root := t.TempDir()
	nested := filepath.Join(root, "projects", "nested")
	if err := os.MkdirAll(nested, 0o700); err != nil {
		t.Fatal(err)
	}
	run := func(dir string, args ...string) {
		t.Helper()
		cmd := exec.Command("git", append([]string{"-C", dir}, args...)...)
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v %s", args, err, out)
		}
	}
	run(nested, "init", "-q")
	run(nested, "config", "user.name", "Fixture")
	run(nested, "config", "user.email", "fixture@example.invalid")
	file := filepath.Join(nested, "one.txt")
	if err := os.WriteFile(file, []byte("one\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run(nested, "add", "one.txt")
	run(nested, "commit", "-qm", "initial")
	if err := os.WriteFile(file, []byte("two\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	handler := filesHandler(t, config.Settings{WorkspaceRoot: root}, nil)
	request := httptest.NewRequest(http.MethodGet, "/api/git/status?path=projects/nested", nil)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	var status struct {
		Files []gitFileState `json:"files"`
	}
	if response.Code != http.StatusOK {
		t.Fatalf("nested git status=%d body=%s", response.Code, response.Body.String())
	}
	if err := json.Unmarshal(response.Body.Bytes(), &status); err != nil {
		t.Fatal(err)
	}
	if len(status.Files) != 1 || status.Files[0].Path != "projects/nested/one.txt" {
		t.Fatalf("nested status paths=%+v", status.Files)
	}
	request = httptest.NewRequest(http.MethodGet, "/api/workspace/tree?path=projects/nested", nil)
	response = httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	var tree struct {
		Entries []workspaceEntry `json:"entries"`
	}
	if response.Code != http.StatusOK {
		t.Fatalf("nested tree=%d body=%s", response.Code, response.Body.String())
	}
	if err := json.Unmarshal(response.Body.Bytes(), &tree); err != nil {
		t.Fatal(err)
	}
	if len(tree.Entries) != 1 || tree.Entries[0].Path != "projects/nested/one.txt" || tree.Entries[0].Worktree != "modified" {
		t.Fatalf("nested tree status=%+v", tree.Entries)
	}
}

// Objetivo: un commit usa la selección revisada y no sobrescribe archivos preparados en el índice compartido después.
// Flujo: snapshot esperado → stage concurrente real → commit con snapshot → cambio concurrente sigue preparado.
func TestCommitSnapshotPreservesConcurrentSharedIndexChanges(t *testing.T) {
	root := t.TempDir()
	run := func(args ...string) {
		t.Helper()
		cmd := gitCommand(root, args...)
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("git %v: %v %s", args, err, out)
		}
	}
	run("init", "-q")
	run("config", "user.name", "Fixture")
	run("config", "user.email", "fixture@example.invalid")
	base := filepath.Join(root, "base.txt")
	if err := os.WriteFile(base, []byte("base\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("add", "base.txt")
	run("commit", "-qm", "initial")
	first := filepath.Join(root, "first.txt")
	if err := os.WriteFile(first, []byte("reviewed\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("add", "first.txt")
	revision, err := gitIndexRevision(root)
	if err != nil {
		t.Fatal(err)
	}
	snapshot, err := gitIndexSnapshot(root, root, revision)
	if err != nil {
		t.Fatal(err)
	}
	defer os.Remove(snapshot)
	second := filepath.Join(root, "second.txt")
	if err := os.WriteFile(second, []byte("concurrent\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	run("add", "second.txt")
	command := gitCommand(root, "commit", "-m", "reviewed snapshot")
	command.Env = gitIndexEnvironment(snapshot)
	if out, err := command.CombinedOutput(); err != nil {
		t.Fatalf("snapshot commit: %v %s", err, out)
	}
	if _, err := gitCommand(root, "cat-file", "-e", "HEAD:first.txt").Output(); err != nil {
		t.Fatal("reviewed staged file was not committed")
	}
	if _, err := gitCommand(root, "cat-file", "-e", "HEAD:second.txt").Output(); err == nil {
		t.Fatal("concurrent staged file leaked into the reviewed commit")
	}
	status, err := gitCommand(root, "status", "--porcelain=v1").Output()
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(status, []byte("A  second.txt")) {
		t.Fatalf("concurrent staged change was lost after commit: %q", status)
	}
}
