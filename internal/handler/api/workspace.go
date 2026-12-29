package api

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/jad21/codex-remote/internal/config"
)

const maxEditableWorkspaceFile = 2 << 20
const maxWorkspaceRequest = maxEditableWorkspaceFile + 64<<10

// RegisterWorkspace limita navegación, edición y Git al workspace configurado.
func RegisterWorkspace(mux *http.ServeMux, settings config.Settings) {
	mux.HandleFunc("GET /api/workspace/tree", func(w http.ResponseWriter, r *http.Request) { workspaceTree(w, r, settings) })
	mux.HandleFunc("GET /api/workspace/file", func(w http.ResponseWriter, r *http.Request) { workspaceFile(w, r, settings) })
	mux.HandleFunc("GET /api/workspace/preview", func(w http.ResponseWriter, r *http.Request) { workspacePreview(w, r, settings) })
	mux.HandleFunc("PUT /api/workspace/file", func(w http.ResponseWriter, r *http.Request) { saveWorkspaceFile(w, r, settings) })
	mux.HandleFunc("GET /api/git/status", func(w http.ResponseWriter, r *http.Request) { gitStatus(w, r, settings) })
	mux.HandleFunc("GET /api/git/diff", func(w http.ResponseWriter, r *http.Request) { gitDiff(w, r, settings) })
	mux.HandleFunc("POST /api/git/stage", func(w http.ResponseWriter, r *http.Request) { gitPathAction(w, r, settings, "add") })
	mux.HandleFunc("POST /api/git/unstage", func(w http.ResponseWriter, r *http.Request) { gitPathAction(w, r, settings, "reset") })
	mux.HandleFunc("POST /api/git/commit", func(w http.ResponseWriter, r *http.Request) { gitCommit(w, r, settings) })
}

type workspaceEntry struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	Directory bool   `json:"directory"`
	Symlink   bool   `json:"symlink,omitempty"`
	Staged    string `json:"staged,omitempty"`
	Worktree  string `json:"worktree,omitempty"`
}

type gitFileState struct {
	Path     string `json:"path"`
	Staged   string `json:"staged"`
	Worktree string `json:"worktree"`
}

func workspaceTree(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	directory, status, message := resolveWorkspaceTarget(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	states, repo, gitErr := readGitStatus(root, directory)
	// Solo la apertura inicial se ancla a la raíz; expandir respeta la carpeta solicitada.
	if gitErr == nil && queryTrue(r.URL.Query().Get("repository")) {
		directory = repo
	}
	repoRelative := mustRel(root, repo)
	byPath := make(map[string]gitFileState, len(states))
	for _, state := range states {
		workspaceRelative := filepath.ToSlash(filepath.Join(repoRelative, filepath.FromSlash(state.Path)))
		if repoRelative == "." {
			workspaceRelative = state.Path
		}
		state.Path = workspaceRelative
		byPath[workspaceRelative] = state
	}
	info, err := os.Stat(directory)
	if err != nil || !info.IsDir() {
		fileError(w, http.StatusBadRequest, "Requested path is not a directory")
		return
	}
	entries, err := os.ReadDir(directory)
	if err != nil {
		fileError(w, http.StatusForbidden, "Workspace directory cannot be read")
		return
	}
	out := make([]workspaceEntry, 0, len(entries))
	for _, entry := range entries {
		name := entry.Name()
		if name == ".git" {
			continue
		}
		absolute := filepath.Join(directory, name)
		relative, relErr := filepath.Rel(root, absolute)
		if relErr != nil {
			continue
		}
		node := workspaceEntry{Name: name, Path: filepath.ToSlash(relative), Directory: entry.IsDir(), Symlink: entry.Type()&os.ModeSymlink != 0}
		if state, ok := byPath[node.Path]; ok {
			node.Staged, node.Worktree = state.Staged, state.Worktree
		}
		out = append(out, node)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Directory != out[j].Directory {
			return out[i].Directory
		}
		return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name)
	})
	result := map[string]any{"root": root, "treeRoot": directory, "path": filepath.ToSlash(mustRel(root, directory)), "entries": out, "gitAvailable": gitErr == nil}
	if gitErr != nil {
		result["gitError"] = "Git status unavailable for this session directory"
	}
	writeWorkspaceJSON(w, http.StatusOK, result)
}

// resolveWorkspaceFileLocation conserva nombres literales y solo retira ubicaciones si no existe el nombre completo.
func resolveWorkspaceFileLocation(raw, root string) (string, int, string) {
	path, status, message := resolveWorkspaceTarget(raw, root)
	if status != http.StatusNotFound {
		return path, status, message
	}
	if match := sourceLocationSuffix.FindStringSubmatch(raw); len(match) == 2 {
		return resolveWorkspaceTarget(match[1], root)
	}
	return path, status, message
}

func workspaceFile(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	path, status, message := resolveWorkspaceFileLocation(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		fileError(w, http.StatusBadRequest, "Only regular files can be edited")
		return
	}
	data, err := readEditable(path)
	if err != nil {
		fileError(w, http.StatusUnsupportedMediaType, "File cannot be edited as bounded UTF-8 text")
		return
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]any{"path": filepath.ToSlash(mustRel(root, path)), "content": string(data), "revision": revision(data)})
}

func workspacePreview(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	path, status, message := resolveWorkspaceFileLocation(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		fileError(w, http.StatusBadRequest, "Only regular files can be previewed")
		return
	}
	disposition := workspaceDisposition(path, queryTrue(r.URL.Query().Get("download")))
	serveFile(w, r, path, filepath.Base(path), disposition, workspaceMIME(path))
}

func saveWorkspaceFile(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	if !isJSONRequest(r) {
		fileError(w, http.StatusUnsupportedMediaType, "A JSON request is required")
		return
	}
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	path, status, message := resolveWorkspaceFileLocation(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	var input struct {
		Content  string `json:"content"`
		Revision string `json:"revision"`
	}
	if err := decodeWorkspaceJSON(w, r, &input); err != nil {
		fileError(w, http.StatusBadRequest, "Invalid or oversized save request")
		return
	}
	if input.Revision == "" || !utf8.ValidString(input.Content) || len(input.Content) > maxEditableWorkspaceFile {
		fileError(w, http.StatusBadRequest, "Text content and a current revision are required")
		return
	}
	current, err := readEditable(path)
	if err != nil {
		fileError(w, http.StatusUnsupportedMediaType, "File cannot be edited as bounded UTF-8 text")
		return
	}
	if revision(current) != input.Revision {
		fileError(w, http.StatusConflict, "File changed since it was opened")
		return
	}
	info, err := os.Stat(path)
	if err != nil {
		fileError(w, http.StatusNotFound, "Workspace file not found")
		return
	}
	if err := atomicWorkspaceWrite(path, []byte(input.Content), info.Mode().Perm(), input.Revision); err != nil {
		if errors.Is(err, errWorkspaceRevision) {
			fileError(w, http.StatusConflict, "File changed since it was opened")
			return
		}
		fileError(w, http.StatusInternalServerError, "File could not be saved")
		return
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]string{"revision": revision([]byte(input.Content))})
}

func resolveWorkspaceTarget(raw, root string) (string, int, string) {
	if raw == "" || strings.ContainsRune(raw, '\x00') {
		return "", http.StatusBadRequest, "A workspace path is required"
	}
	candidate := raw
	if !filepath.IsAbs(candidate) {
		if filepath.Clean(candidate) != candidate || candidate == ".." || strings.HasPrefix(candidate, ".."+string(filepath.Separator)) {
			return "", http.StatusForbidden, "Requested path is outside the workspace"
		}
		candidate = filepath.Join(root, candidate)
	}
	clean := filepath.Clean(candidate)
	if !withinRoot(root, clean) {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	rel, err := filepath.Rel(root, clean)
	if err != nil {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	current := root
	if rel != "." {
		for _, part := range strings.Split(rel, string(filepath.Separator)) {
			current = filepath.Join(current, part)
			info, statErr := os.Lstat(current)
			if statErr != nil {
				if os.IsNotExist(statErr) {
					return "", http.StatusNotFound, "Workspace path not found"
				}
				return "", http.StatusForbidden, "Workspace path cannot be inspected"
			}
			if info.Mode()&os.ModeSymlink != 0 {
				return "", http.StatusForbidden, "Workspace symbolic links are not available"
			}
		}
	}
	resolved, err := filepath.EvalSymlinks(clean)
	if err != nil {
		return "", http.StatusNotFound, "Workspace path not found"
	}
	if !withinRoot(root, resolved) {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	return resolved, 0, ""
}

var errWorkspaceRevision = errors.New("workspace revision changed")

func atomicWorkspaceWrite(path string, data []byte, mode os.FileMode, expected string) error {
	dir := filepath.Dir(path)
	temp, err := os.CreateTemp(dir, ".codex-web-save-*")
	if err != nil {
		return err
	}
	tempPath := temp.Name()
	defer os.Remove(tempPath)
	if err = temp.Chmod(mode); err == nil {
		_, err = temp.Write(data)
	}
	if closeErr := temp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	current, err := readEditable(path)
	if err != nil {
		return err
	}
	if revision(current) != expected {
		return errWorkspaceRevision
	}
	return os.Rename(tempPath, path)
}

func readEditable(path string) ([]byte, error) {
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxEditableWorkspaceFile {
		return nil, errors.New("unsupported file")
	}
	data, err := os.ReadFile(path)
	if err != nil || len(data) > maxEditableWorkspaceFile || !utf8.Valid(data) || strings.ContainsRune(string(data), '\x00') {
		return nil, errors.New("unsupported text")
	}
	return data, nil
}
func revision(data []byte) string { sum := sha256.Sum256(data); return hex.EncodeToString(sum[:]) }

func resolveWorkspaceDirectory(raw, root string) (string, int, string) {
	if raw == "" || raw == "." {
		return root, 0, ""
	}
	candidate := raw
	if !filepath.IsAbs(candidate) {
		if filepath.IsAbs(candidate) || filepath.Clean(candidate) != candidate {
			return "", http.StatusBadRequest, "Workspace path is not normalized"
		}
		candidate = filepath.Join(root, candidate)
	}
	resolved, err := filepath.EvalSymlinks(candidate)
	if err != nil {
		return "", http.StatusNotFound, "Workspace directory not found"
	}
	if !withinRoot(root, resolved) {
		return "", http.StatusForbidden, "Requested directory is outside the workspace"
	}
	info, err := os.Stat(resolved)
	if err != nil || !info.IsDir() {
		return "", http.StatusBadRequest, "Requested path is not a directory"
	}
	return resolved, 0, ""
}

func workspacePath(raw, root string) (string, int, string) {
	if raw == "" || strings.ContainsRune(raw, '\x00') {
		return "", http.StatusBadRequest, "A workspace path is required"
	}
	candidate := raw
	if !filepath.IsAbs(candidate) {
		if filepath.Clean(candidate) != candidate || candidate == ".." || strings.HasPrefix(candidate, ".."+string(filepath.Separator)) {
			return "", http.StatusForbidden, "Requested path is outside the workspace"
		}
		candidate = filepath.Join(root, candidate)
	}
	resolved, err := filepath.EvalSymlinks(candidate)
	if err != nil {
		return "", http.StatusNotFound, "Workspace path not found"
	}
	if !withinRoot(root, resolved) {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	return resolved, 0, ""
}

func gitRoot(root, candidate string) (string, int, string) {
	folder := candidate
	info, err := os.Stat(folder)
	if err != nil || !info.IsDir() {
		folder = filepath.Dir(folder)
	}
	output, err := gitCommand(folder, "rev-parse", "--show-toplevel").Output()
	if err != nil {
		return "", http.StatusConflict, "Workspace path is not inside a Git repository"
	}
	repo, err := filepath.EvalSymlinks(strings.TrimSpace(string(output)))
	if err != nil || !withinRoot(root, repo) {
		return "", http.StatusForbidden, "Git repository is outside the workspace"
	}
	return repo, 0, ""
}

func readGitStatus(root, candidate string) ([]gitFileState, string, error) {
	repo, status, _ := gitRoot(root, candidate)
	if status != 0 {
		return nil, "", errGitRepositoryUnavailable
	}
	out, err := gitCommand(repo, "status", "--porcelain=v1", "-z", "--untracked-files=all").Output()
	if err != nil {
		return nil, repo, err
	}
	parts := strings.Split(string(out), "\x00")
	states := make([]gitFileState, 0, len(parts))
	for i := 0; i < len(parts); i++ {
		record := parts[i]
		if len(record) < 4 {
			continue
		}
		x, y := record[0], record[1]
		name := record[3:]
		if x == '?' && y == '?' {
			x = ' '
		}
		if x == 'R' || x == 'C' || y == 'R' || y == 'C' {
			i++
		}
		state := gitFileState{Path: filepath.ToSlash(name), Staged: gitState(x), Worktree: gitState(y)}
		states = append(states, state)
	}
	return states, repo, nil
}

var errGitRepositoryUnavailable = errors.New("repository unavailable")

func gitState(code byte) string {
	switch code {
	case ' ':
		return ""
	case '?':
		return "untracked"
	case 'A':
		return "added"
	case 'M':
		return "modified"
	case 'D':
		return "deleted"
	case 'R':
		return "renamed"
	case 'C':
		return "copied"
	case 'U':
		return "conflict"
	default:
		return "unknown"
	}
}

func gitStatus(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	candidate, status, message := resolveWorkspaceDirectory(r.URL.Query().Get("path"), root)
	if status != 0 {
		candidate, status, message = resolveWorkspaceFile(r.URL.Query().Get("path"), root)
	}
	if status != 0 {
		fileError(w, status, message)
		return
	}
	states, repo, err := readGitStatus(root, candidate)
	if err != nil {
		fileError(w, http.StatusConflict, "Git status is unavailable")
		return
	}
	repoRelative := mustRel(root, repo)
	for i := range states {
		if repoRelative != "." {
			states[i].Path = filepath.ToSlash(filepath.Join(repoRelative, filepath.FromSlash(states[i].Path)))
		}
	}
	indexRevision, err := gitIndexRevision(repo)
	if err != nil {
		fileError(w, http.StatusConflict, "Git staged state is unavailable")
		return
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]any{"repository": filepath.ToSlash(mustRel(root, repo)), "indexRevision": indexRevision, "files": states})
}

func gitDiff(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	candidate, status, message := workspaceGitPath(r.URL.Query().Get("path"), root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	repo, status, message := gitRoot(root, candidate)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	rel, err := filepath.Rel(repo, candidate)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		fileError(w, http.StatusForbidden, "File is outside the Git repository")
		return
	}
	args := []string{"--literal-pathspecs", "diff", "--no-ext-diff", "--no-color"}
	if queryTrue(r.URL.Query().Get("staged")) {
		args = append(args, "--cached")
	}
	args = append(args, "--", rel)
	args = append([]string{"--literal-pathspecs"}, args[1:]...)
	out, err := gitCommand(repo, args...).Output()
	if err != nil {
		fileError(w, http.StatusConflict, "Git diff is unavailable")
		return
	}
	if len(out) == 0 && !queryTrue(r.URL.Query().Get("staged")) {
		states, _, statusErr := readGitStatus(root, candidate)
		for _, state := range states {
			if state.Path == filepath.ToSlash(rel) && state.Worktree == "untracked" {
				diffOutput, diffErr := gitCommand(repo, "--literal-pathspecs", "diff", "--no-index", "--no-ext-diff", "--no-color", "--", "/dev/null", rel).Output()
				if diffErr != nil {
					if exit, ok := diffErr.(*exec.ExitError); !ok || exit.ExitCode() != 1 {
						fileError(w, http.StatusConflict, "Git untracked diff is unavailable")
						return
					}
				}
				out = diffOutput
				break
			}
		}
		if statusErr != nil {
			fileError(w, http.StatusConflict, "Git status is unavailable")
			return
		}
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]string{"diff": string(out)})
}

func gitPathAction(w http.ResponseWriter, r *http.Request, settings config.Settings, action string) {
	var input struct {
		Path string `json:"path"`
	}
	if !isJSONRequest(r) || decodeWorkspaceJSON(w, r, &input) != nil {
		fileError(w, http.StatusBadRequest, "A JSON path is required")
		return
	}
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	candidate, status, message := workspaceGitPath(input.Path, root)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	repo, status, message := gitRoot(root, candidate)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	rel, err := filepath.Rel(repo, candidate)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		fileError(w, http.StatusForbidden, "File is outside the Git repository")
		return
	}
	var command *exec.Cmd
	if action == "add" {
		command = gitCommand(repo, "--literal-pathspecs", "add", "--", rel)
	} else {
		if _, headErr := gitCommand(repo, "rev-parse", "--verify", "HEAD").Output(); headErr != nil {
			command = gitCommand(repo, "--literal-pathspecs", "rm", "--cached", "--ignore-unmatch", "--", rel)
		} else {
			command = gitCommand(repo, "--literal-pathspecs", "restore", "--staged", "--", rel)
		}
	}
	if out, err := command.CombinedOutput(); err != nil {
		fileError(w, http.StatusConflict, "Git could not update the index: "+strings.TrimSpace(string(out)))
		return
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]bool{"ok": true})
}

func gitCommit(w http.ResponseWriter, r *http.Request, settings config.Settings) {
	var input struct {
		Message       string `json:"message"`
		Path          string `json:"path"`
		IndexRevision string `json:"indexRevision"`
	}
	if !isJSONRequest(r) || decodeWorkspaceJSON(w, r, &input) != nil {
		fileError(w, http.StatusBadRequest, "A JSON commit message is required")
		return
	}
	input.Message = strings.TrimSpace(input.Message)
	if input.Message == "" {
		fileError(w, http.StatusBadRequest, "Commit message is required")
		return
	}
	root, err := workspaceRoot(settings.WorkspaceRoot)
	if err != nil {
		fileError(w, http.StatusServiceUnavailable, err.Error())
		return
	}
	candidate := root
	if input.Path != "" {
		var status int
		var message string
		candidate, status, message = workspacePath(input.Path, root)
		if status != 0 {
			fileError(w, status, message)
			return
		}
	}
	repo, status, message := gitRoot(root, candidate)
	if status != 0 {
		fileError(w, status, message)
		return
	}
	indexFile, err := gitIndexSnapshot(root, repo, input.IndexRevision)
	if err != nil {
		fileError(w, http.StatusConflict, "Git index changed or cannot be snapshotted; review staged files before committing")
		return
	}
	defer os.Remove(indexFile)
	indexEnv := gitIndexEnvironment(indexFile)
	_, err = runGit(repo, indexEnv, "diff", "--cached", "--quiet", "--exit-code")
	if err == nil {
		fileError(w, http.StatusConflict, "Git index has no staged changes")
		return
	}
	var stagedDiffExit *exec.ExitError
	if !errors.As(err, &stagedDiffExit) || stagedDiffExit.ExitCode() != 1 {
		fileError(w, http.StatusConflict, "Git staged state is unavailable")
		return
	}
	cmd := gitCommand(repo, "commit", "-m", input.Message)
	cmd.Env = indexEnv
	output, err := cmd.CombinedOutput()
	if err != nil {
		fileError(w, http.StatusConflict, "Git commit failed: "+strings.TrimSpace(string(output)))
		return
	}
	writeWorkspaceJSON(w, http.StatusOK, map[string]string{"output": string(output)})
}

func gitIndexSnapshot(root, repo, expectedRevision string) (string, error) {
	if expectedRevision == "" {
		return "", errors.New("missing index revision")
	}
	indexOutput, err := gitCommand(repo, "rev-parse", "--git-path", "index").Output()
	if err != nil {
		return "", err
	}
	indexPath := strings.TrimSpace(string(indexOutput))
	if !filepath.IsAbs(indexPath) {
		indexPath = filepath.Join(repo, indexPath)
	}
	linkInfo, err := os.Lstat(indexPath)
	if err != nil || !linkInfo.Mode().IsRegular() || linkInfo.Mode()&os.ModeSymlink != 0 {
		return "", errors.New("Git index path is not a regular file")
	}
	indexPath, err = filepath.EvalSymlinks(indexPath)
	if err != nil {
		return "", err
	}
	if !withinRoot(root, indexPath) {
		return "", errors.New("Git index outside workspace")
	}
	info, err := os.Lstat(indexPath)
	if err != nil || !info.Mode().IsRegular() || info.Mode()&os.ModeSymlink != 0 {
		return "", errors.New("Git index is not a regular in-workspace file")
	}
	currentRevision, err := gitIndexRevision(repo)
	if err != nil || currentRevision != expectedRevision {
		return "", errors.New("Git index revision changed")
	}
	data, err := os.ReadFile(indexPath)
	if err != nil {
		return "", err
	}
	temp, err := os.CreateTemp("", "remoto-git-index-*")
	if err != nil {
		return "", err
	}
	tempPath := temp.Name()
	if err = temp.Chmod(0o600); err == nil {
		_, err = temp.Write(data)
	}
	if closeErr := temp.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		_ = os.Remove(tempPath)
		return "", err
	}
	snapshotRevision, err := gitIndexRevisionWithFile(repo, tempPath)
	if err != nil || snapshotRevision != expectedRevision {
		_ = os.Remove(tempPath)
		return "", errors.New("Git index changed while snapshotting")
	}
	return tempPath, nil
}

func gitIndexRevisionWithFile(repo, indexFile string) (string, error) {
	output, err := runGit(repo, gitIndexEnvironment(indexFile), "ls-files", "--stage", "-z")
	if err != nil {
		return "", err
	}
	return revision(output), nil
}

func gitIndexEnvironment(indexFile string) []string {
	return append(cleanGitEnvironment(), "GIT_INDEX_FILE="+indexFile)
}

func cleanGitEnvironment() []string {
	base := os.Environ()
	clean := make([]string, 0, len(base))
	for _, entry := range base {
		key, _, _ := strings.Cut(entry, "=")
		if key == "GIT_DIR" || key == "GIT_WORK_TREE" || key == "GIT_COMMON_DIR" || key == "GIT_INDEX_FILE" || key == "GIT_OBJECT_DIRECTORY" || key == "GIT_ALTERNATE_OBJECT_DIRECTORIES" || key == "GIT_CEILING_DIRECTORIES" || key == "GIT_PREFIX" || key == "GIT_NAMESPACE" || key == "GIT_CONFIG" || key == "GIT_CONFIG_PARAMETERS" || key == "GIT_CONFIG_COUNT" || strings.HasPrefix(key, "GIT_CONFIG_") || strings.HasPrefix(key, "GIT_TRACE") {
			continue
		}
		clean = append(clean, entry)
	}
	return clean
}

func gitCommand(repo string, args ...string) *exec.Cmd {
	commandArgs := append([]string{"-C", repo}, args...)
	command := exec.Command("git", commandArgs...)
	command.Env = cleanGitEnvironment()
	return command
}

func runGit(repo string, environment []string, args ...string) ([]byte, error) {
	cmd := gitCommand(repo, args...)
	cmd.Env = environment
	output, err := cmd.Output()
	if err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			return output, fmt.Errorf("git exit %d: %w", exit.ExitCode(), err)
		}
		return output, err
	}
	return output, nil
}

func gitIndexRevision(repo string) (string, error) {
	output, err := gitCommand(repo, "ls-files", "--stage", "-z").Output()
	if err != nil {
		return "", err
	}
	return revision(output), nil
}

func workspaceGitPath(raw, root string) (string, int, string) {
	if raw == "" || strings.ContainsRune(raw, '\x00') {
		return "", http.StatusBadRequest, "A workspace path is required"
	}
	candidate := raw
	if !filepath.IsAbs(candidate) {
		if filepath.Clean(candidate) != candidate || candidate == ".." || strings.HasPrefix(candidate, ".."+string(filepath.Separator)) {
			return "", http.StatusForbidden, "Requested path is outside the workspace"
		}
		candidate = filepath.Join(root, candidate)
	}
	clean := filepath.Clean(candidate)
	if !withinRoot(root, clean) {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	parent, err := filepath.EvalSymlinks(filepath.Dir(clean))
	if err != nil || !withinRoot(root, parent) {
		return "", http.StatusForbidden, "Requested path is outside the workspace"
	}
	if filepath.Base(clean) == "." || filepath.Base(clean) == string(filepath.Separator) {
		return "", http.StatusBadRequest, "A file path is required"
	}
	return filepath.Join(parent, filepath.Base(clean)), 0, ""
}

func isJSONRequest(r *http.Request) bool {
	return strings.HasPrefix(strings.ToLower(r.Header.Get("Content-Type")), "application/json")
}
func decodeWorkspaceJSON(w http.ResponseWriter, r *http.Request, destination any) error {
	defer r.Body.Close()
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxWorkspaceRequest))
	if err := decoder.Decode(destination); err != nil {
		return err
	}
	var extra any
	if err := decoder.Decode(&extra); err != io.EOF {
		return errors.New("unexpected JSON content")
	}
	return nil
}
func writeWorkspaceJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func mustRel(root, path string) string {
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return "."
	}
	return rel
}
