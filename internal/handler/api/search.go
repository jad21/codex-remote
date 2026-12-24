// Objetivo: registrar búsqueda y conservar sus respuestas HTTP/NDJSON.
package api

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/service/daemon"
)

// RegisterSearch attaches search independently to the shared HTTP mux.
func RegisterSearch(mux *http.ServeMux, settings config.Settings, connector models.AppServerConnector) error {
	if mux == nil {
		return errors.New("search mux is required")
	}
	if connector == nil {
		return errors.New("search app-server connector is required")
	}
	mux.Handle("POST /api/search", searchHandler(settings, connector))
	return nil
}

func searchHandler(settings config.Settings, connector models.AppServerConnector) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := readSearchObject(w, r)
		if err != nil {
			if err.Error() == "search request must be an object" {
				responseError(w, http.StatusBadRequest, "Search request must be an object")
			} else {
				responseError(w, http.StatusBadRequest, "Expected a JSON search request")
			}
			return
		}
		request, err := parseSearchRequest(body)
		if err != nil {
			responseError(w, http.StatusBadRequest, err.Error())
			return
		}
		streaming := strings.Contains(r.Header.Get("Accept"), "application/x-ndjson")
		writer := searchStream{w: w, enabled: streaming}
		results, total, skipped, timedOut, err := runSearch(r.Context(), settings, connector, request, writer.progress)
		if err != nil {
			status, message := searchFailure(err)
			if writer.started {
				_ = writer.finish(map[string]any{"error": message})
				return
			}
			responseError(w, status, message)
			return
		}
		payload := map[string]any{"results": results, "total": total, "truncated": total > len(results), "partial": skipped > 0, "skippedThreads": skipped, "timedOut": timedOut, "timezone": request.timezone}
		if streaming {
			_ = writer.finish(payload)
			return
		}
		writeJSON(w, http.StatusOK, payload)
	})
}

func searchFailure(err error) (int, string) {
	var rpcErr *daemon.RPCError
	if errors.As(err, &rpcErr) {
		return http.StatusBadGateway, "Could not search chat history"
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return http.StatusGatewayTimeout, "Chat history search timed out"
	}
	if errors.Is(err, context.Canceled) {
		return http.StatusGatewayTimeout, "Chat history search timed out"
	}
	if errors.Is(err, errSearchUnavailable) {
		return http.StatusServiceUnavailable, "Codex backend is unavailable"
	}
	return http.StatusBadGateway, "Could not search chat history"
}
