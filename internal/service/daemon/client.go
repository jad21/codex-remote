// Package daemon owns the lifecycle of the external Codex app-server transport.
package daemon

import (
	"context"
	"errors"
	"net"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gorilla/websocket"
	"github.com/jad21/codex-remote/internal/models"
)

// Endpoint aliases the shared app-server endpoint contract.
type Endpoint = models.AppServerEndpoint

// Connect dials the configured remote WebSocket or local Unix socket.
func Connect(ctx context.Context, endpoint Endpoint) (*websocket.Conn, string, error) {
	target := endpoint.URL
	transport := "websocket"
	dialer := websocket.Dialer{HandshakeTimeout: 10 * time.Second}
	if target == "" {
		transport = "unix"
		if endpoint.Socket == "" {
			return nil, "", errors.New("Codex app-server socket path is required")
		}
		info, err := os.Stat(endpoint.Socket)
		if err != nil || info.Mode()&os.ModeSocket == 0 {
			return nil, "", errors.New("Codex app-server socket is not ready")
		}
		socketPath := endpoint.Socket
		dialer.NetDialContext = func(ctx context.Context, _, _ string) (net.Conn, error) {
			return (&net.Dialer{Timeout: 10 * time.Second}).DialContext(ctx, "unix", socketPath)
		}
		// Gorilla exige un esquema WebSocket incluso cuando el transporte es Unix.
		target = "ws://codex-app-server/"
	} else {
		parsed, err := url.Parse(target)
		if err != nil || (parsed.Scheme != "ws" && parsed.Scheme != "wss") || parsed.Host == "" {
			return nil, "", errors.New("CODEX_APP_SERVER_URL must begin with ws:// or wss://")
		}
	}
	headers := http.Header{}
	if endpoint.Token != "" {
		headers.Set("Authorization", "Bearer "+endpoint.Token)
	}
	conn, response, err := dialer.DialContext(ctx, target, headers)
	if err != nil {
		if response != nil {
			return nil, "", errors.New("Codex app-server WebSocket handshake failed with status " + response.Status)
		}
		return nil, "", errors.New("Codex app-server WebSocket connection failed")
	}
	return conn, transport, nil
}

// NormalizeMethod trims a method while preserving its case-sensitive protocol name.
func NormalizeMethod(method string) string { return strings.TrimSpace(method) }

// Connector implements the shared initialized app-server connector contract.
type Connector struct{}

func (Connector) Open(ctx context.Context, endpoint models.AppServerEndpoint, name, version string) (models.AppServerClient, string, error) {
	return Open(ctx, Endpoint(endpoint), name, version)
}

var _ models.AppServerConnector = Connector{}
