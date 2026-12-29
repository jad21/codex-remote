// Package config owns typed runtime settings and rejects malformed limits.
package config

import (
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	DefaultMaxUploadBytes      int64 = 50 << 20
	DefaultMaxUploadTotalBytes int64 = 200 << 20
	DefaultMaxUploadFiles            = 12
	DefaultMaxMessageBytes     int64 = 16 << 20
	DefaultHistoryChunkBytes   int64 = 1_000_000
)

// Settings contains only runtime configuration consumed by Codex Web.
type Settings struct {
	StaticDir, CustomAssetDir, DefaultCWD, WorkspaceRoot                    string
	InstructionsPath                                                        string
	AppServerURL, AppServerToken, AppServerSocket                           string
	FCMProjectID, FCMServiceAccountFile                                     string
	UploadDir, UploadHostDir, StateDir                                      string
	Host, Port                                                              string
	AccessCode                                                              string
	MaxUploadBytes, MaxUploadTotalBytes, MaxMessageBytes, HistoryChunkBytes int64
	MaxUploadFiles                                                          int
	ChatDefaults                                                            map[string]string
	ShowToolActivity                                                        bool
}

// defaultChatSettings centralizes browser-visible per-session defaults.
func defaultChatSettings(get func(string, string) string) map[string]string {
	return map[string]string{
		// El app-server es la fuente de verdad para modelo y razonamiento por defecto.
		"model":          "",
		"effort":         "",
		"serviceTier":    get("CODEX_DEFAULT_SERVICE_TIER", ""),
		"personality":    get("CODEX_DEFAULT_PERSONALITY", "none"),
		"summary":        get("CODEX_DEFAULT_REASONING_SUMMARY", "auto"),
		"approvalPolicy": get("CODEX_DEFAULT_APPROVAL_POLICY", "on-request"),
		"permissions":    get("CODEX_DEFAULT_PERMISSION_PROFILE", ":workspace"),
	}
}

// Load creates settings without reading configuration files or exposing values.
func Load() (Settings, error) {
	get := func(name, fallback string) string {
		if value, ok := os.LookupEnv(name); ok {
			return strings.TrimSpace(value)
		}
		return fallback
	}
	cwd, err := os.Getwd()
	if err != nil || !filepath.IsAbs(cwd) {
		return Settings{}, errors.New("cannot resolve the current working directory")
	}
	defaultCWD := get("CODEX_DEFAULT_CWD", cwd)
	if !filepath.IsAbs(defaultCWD) {
		return Settings{}, errors.New("CODEX_DEFAULT_CWD must be absolute")
	}
	root := get("CODEX_WORKSPACE_ROOT", defaultCWD)
	if !filepath.IsAbs(root) {
		return Settings{}, errors.New("CODEX_WORKSPACE_ROOT must be absolute")
	}
	resolvedRoot, err := resolveWorkspaceRoot(root)
	if err != nil {
		return Settings{}, err
	}
	home, err := os.UserHomeDir()
	if err != nil || !filepath.IsAbs(home) {
		return Settings{}, errors.New("cannot resolve the home directory for user data")
	}
	userDataDir := filepath.Join(home, ".local", "share", "codex-remote")
	uploadDir := get("CODEX_UPLOAD_DIR", filepath.Join(userDataDir, "uploads"))
	uploadHostDir := get("CODEX_UPLOAD_HOST_DIR", uploadDir)
	if !filepath.IsAbs(uploadDir) || !filepath.IsAbs(uploadHostDir) {
		return Settings{}, errors.New("upload paths must be absolute")
	}
	limits := []struct {
		name     string
		fallback int64
	}{
		{"CODEX_UPLOAD_MAX_BYTES", DefaultMaxUploadBytes},
		{"CODEX_UPLOAD_TOTAL_BYTES", DefaultMaxUploadTotalBytes},
		{"CODEX_BACKEND_MAX_MESSAGE_BYTES", DefaultMaxMessageBytes},
		{"CODEX_WEB_HISTORY_CHUNK_BYTES", DefaultHistoryChunkBytes},
	}
	values := make([]int64, len(limits))
	for i, item := range limits {
		value := get(item.name, strconv.FormatInt(item.fallback, 10))
		if value == "" {
			value = strconv.FormatInt(item.fallback, 10)
		}
		parsed, err := strconv.ParseInt(value, 10, 64)
		if err != nil || parsed <= 0 {
			return Settings{}, errors.New(item.name + " must be a positive integer")
		}
		values[i] = parsed
	}
	maxFilesRaw := get("CODEX_UPLOAD_MAX_FILES", strconv.Itoa(DefaultMaxUploadFiles))
	if maxFilesRaw == "" {
		maxFilesRaw = strconv.Itoa(DefaultMaxUploadFiles)
	}
	maxFiles, err := strconv.Atoi(maxFilesRaw)
	if err != nil || maxFiles <= 0 {
		return Settings{}, errors.New("CODEX_UPLOAD_MAX_FILES must be a positive integer")
	}
	stateDir := get("CODEX_WEB_STATE_DIR", filepath.Join(uploadDir, ".codex-web"))
	if !filepath.IsAbs(stateDir) {
		return Settings{}, errors.New("CODEX_WEB_STATE_DIR must be absolute")
	}
	showToolActivity, err := parseBool(get("CODEX_WEB_SHOW_TOOL_ACTIVITY", "true"), "CODEX_WEB_SHOW_TOOL_ACTIVITY", true)
	if err != nil {
		return Settings{}, err
	}
	chatDefaults := defaultChatSettings(get)
	staticDir, err := resourceOverride("CODEX_WEB_STATIC_DIR")
	if err != nil {
		return Settings{}, err
	}
	customAssetDir, err := resourceOverride("CODEX_WEB_CUSTOM_ASSET_DIR")
	if err != nil {
		return Settings{}, err
	}
	instructionsPath, err := resourceOverride("CODEX_WEB_INSTRUCTIONS_PATH")
	if err != nil {
		return Settings{}, err
	}
	socket := get("CODEX_APP_SERVER_SOCKET", "")
	if socket == "" {
		// Compartir por defecto el daemon de Codex usado por la interfaz anterior.
		socket = filepath.Join(home, ".codex", "app-server-control", "app-server-control.sock")
	}
	fcmProjectID, fcmServiceAccountFile := get("REMOTO_FCM_PROJECT_ID", ""), get("REMOTO_FCM_SERVICE_ACCOUNT_FILE", "")
	if (fcmProjectID == "") != (fcmServiceAccountFile == "") {
		return Settings{}, errors.New("REMOTO_FCM_PROJECT_ID and REMOTO_FCM_SERVICE_ACCOUNT_FILE must be configured together")
	}
	if fcmServiceAccountFile != "" && !filepath.IsAbs(fcmServiceAccountFile) {
		return Settings{}, errors.New("REMOTO_FCM_SERVICE_ACCOUNT_FILE must be absolute")
	}
	return Settings{
		StaticDir:        staticDir,
		CustomAssetDir:   customAssetDir,
		InstructionsPath: instructionsPath,
		DefaultCWD:       defaultCWD, WorkspaceRoot: resolvedRoot,
		AppServerURL: get("CODEX_APP_SERVER_URL", ""), AppServerToken: get("CODEX_APP_SERVER_TOKEN", ""),
		AppServerSocket: socket,
		FCMProjectID:    fcmProjectID, FCMServiceAccountFile: fcmServiceAccountFile,
		UploadDir: filepath.Clean(uploadDir), UploadHostDir: filepath.Clean(uploadHostDir),
		StateDir: filepath.Clean(stateDir), Host: get("HOST", "0.0.0.0"), Port: get("PORT", "8000"),
		MaxUploadBytes: values[0], MaxUploadTotalBytes: values[1], MaxMessageBytes: values[2], HistoryChunkBytes: values[3], MaxUploadFiles: maxFiles,
		ChatDefaults: chatDefaults, ShowToolActivity: showToolActivity,
	}, nil
}

// resourceOverride distingue la ausencia de override de una configuración explícita vacía.
func resourceOverride(name string) (string, error) {
	value, configured := os.LookupEnv(name)
	if !configured {
		return "", nil
	}
	value = strings.TrimSpace(value)
	if value == "" {
		return "", errors.New(name + " must not be empty when explicitly configured")
	}
	return value, nil
}

// resolveWorkspaceRoot mirrors strict upstream path resolution and directory checks.
func resolveWorkspaceRoot(configured string) (string, error) {
	if !filepath.IsAbs(configured) {
		return "", errors.New("CODEX_WORKSPACE_ROOT must be absolute")
	}
	resolved, err := filepath.EvalSymlinks(configured)
	if err != nil {
		return "", errors.New("workspace root is unavailable")
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return "", errors.New("workspace root is unavailable")
	}
	if !info.IsDir() {
		return "", errors.New("workspace root is not a directory")
	}
	return filepath.Clean(resolved), nil
}

func parseBool(raw, name string, fallback bool) (bool, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "":
		return fallback, nil
	case "true", "1", "yes", "on":
		return true, nil
	case "false", "0", "no", "off":
		return false, nil
	default:
		return false, errors.New(name + " must be a boolean (true or false)")
	}
}
