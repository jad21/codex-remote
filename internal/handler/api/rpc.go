// Objetivo: centralizar validación HTTP y ciclo breve de RPC por endpoint.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"time"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
)

type service struct {
	settings  config.Settings
	pins      models.PinStore
	tags      models.TagStore
	hub       models.PinBroadcaster
	connector models.AppServerConnector
}

var (
	errInvalidPage = errors.New("invalid history page from Codex backend")
	errContentType = errors.New("content type")
	errInvalidJSON = errors.New("json")
)

func (s service) open(ctx context.Context, client string) (models.AppServerClient, error) {
	c, _, err := s.connector.Open(ctx, models.AppServerEndpoint{URL: s.settings.AppServerURL, Token: s.settings.AppServerToken, Socket: s.settings.AppServerSocket}, client, "0.9.3")
	return c, err
}

func (s service) call(ctx context.Context, client, method string, params any) (json.RawMessage, error) {
	c, err := s.open(ctx, client)
	if err != nil {
		return nil, err
	}
	defer c.Close()
	encoded, err := json.Marshal(params)
	if err != nil {
		return nil, err
	}
	return c.Call(ctx, method, encoded)
}

func readObject(w http.ResponseWriter, r *http.Request) (map[string]json.RawMessage, error) {
	mediaType, _, mediaErr := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mediaErr != nil || mediaType != "application/json" {
		return nil, errContentType
	}
	reader := http.MaxBytesReader(w, r.Body, 1024*1024)
	decoder := json.NewDecoder(reader)
	var value map[string]json.RawMessage
	if err := decoder.Decode(&value); err != nil || value == nil {
		return nil, errInvalidJSON
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return nil, errInvalidJSON
	}
	return value, nil
}

func responseError(w http.ResponseWriter, status int, message string) {
	code := "internal"
	if status >= 400 && status < 500 {
		code = "invalid_argument"
	}
	switch status {
	case http.StatusNotFound:
		code = "not_found"
	case http.StatusUnauthorized:
		code = "unauthenticated"
	case http.StatusForbidden:
		code = "permission_denied"
	case http.StatusRequestEntityTooLarge, http.StatusTooManyRequests:
		code = "resource_exhausted"
	case http.StatusUnsupportedMediaType:
		code = "unsupported_media_type"
	case http.StatusGatewayTimeout, http.StatusRequestTimeout:
		code = "deadline_exceeded"
	case http.StatusServiceUnavailable:
		code = "unavailable"
	}
	_ = writeProtoResponse(w, status, &protocol.ApiError{Code: code, Message: message, Retryable: status >= 500})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func requestContext(r *http.Request, timeout time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeout(r.Context(), timeout)
}
