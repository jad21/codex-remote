// Objetivo: registrar y revocar destinos FCM compartidos usando un contrato Protobuf mínimo.
package api

import (
	"errors"
	"io"
	"mime"
	"net/http"

	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/notifications/registrations"
	"google.golang.org/protobuf/encoding/protowire"
)

const maxPushRegistrationBytes = 8192

// RegisterPushRegistrations installs authenticated API routes in the parent mux.
func RegisterPushRegistrations(mux *http.ServeMux, store models.PushRegistrationStore) error {
	if mux == nil {
		return errors.New("push registration mux is required")
	}
	if store == nil {
		return nil
	}
	register := func(w http.ResponseWriter, r *http.Request) {
		token, err := readPushToken(r)
		if err != nil {
			if errors.Is(err, errProtoContentType) {
				responseError(w, http.StatusUnsupportedMediaType, "Expected Protobuf push registration")
			} else {
				responseError(w, http.StatusBadRequest, "Invalid push registration")
			}
			return
		}
		if err := store.Register(token); err != nil {
			responseError(w, http.StatusServiceUnavailable, "Push registration could not be saved")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	}
	revoke := func(w http.ResponseWriter, r *http.Request) {
		token, err := readPushToken(r)
		if err != nil {
			if errors.Is(err, errProtoContentType) {
				responseError(w, http.StatusUnsupportedMediaType, "Expected Protobuf push registration")
			} else {
				responseError(w, http.StatusBadRequest, "Invalid push registration")
			}
			return
		}
		if err := store.Remove(token); err != nil {
			responseError(w, http.StatusServiceUnavailable, "Push registration could not be removed")
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusNoContent)
	}
	mux.HandleFunc("POST /api/push/registrations", register)
	mux.HandleFunc("DELETE /api/push/registrations", revoke)
	return nil
}

func readPushToken(request *http.Request) (string, error) {
	mediaType, _, err := mime.ParseMediaType(request.Header.Get("Content-Type"))
	if err != nil || mediaType != protoMediaType {
		return "", errProtoContentType
	}
	body, err := io.ReadAll(http.MaxBytesReader(nil, request.Body, maxPushRegistrationBytes))
	if err != nil {
		return "", err
	}
	var token string
	for len(body) > 0 {
		number, wireType, tagLength := protowire.ConsumeTag(body)
		if tagLength < 0 {
			return "", protowire.ParseError(tagLength)
		}
		body = body[tagLength:]
		if number == 1 && wireType == protowire.BytesType {
			value, length := protowire.ConsumeString(body)
			if length < 0 || token != "" {
				return "", errors.New("invalid push token field")
			}
			token = value
			body = body[length:]
			continue
		}
		length := protowire.ConsumeFieldValue(number, wireType, body)
		if length < 0 {
			return "", protowire.ParseError(length)
		}
		body = body[length:]
	}
	if !registrations.ValidToken(token) {
		return "", errors.New("invalid push token")
	}
	return token, nil
}
