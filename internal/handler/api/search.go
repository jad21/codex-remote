// Objetivo: registrar búsqueda y conservar sus respuestas HTTP/NDJSON.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/service/daemon"
	"google.golang.org/protobuf/encoding/protojson"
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
		wireRequest := new(protocol.SearchRequest)
		if err := readProtoRequest(r, wireRequest, 1<<20); err != nil {
			writeProtoRequestError(w, err, "Invalid search request")
			return
		}
		encodedRequest, err := protojson.Marshal(wireRequest)
		if err != nil {
			responseError(w, http.StatusBadRequest, "Invalid search request")
			return
		}
		var body map[string]json.RawMessage
		if err := json.Unmarshal(encodedRequest, &body); err != nil {
			responseError(w, http.StatusBadRequest, "Invalid search request")
			return
		}
		request, err := parseSearchRequest(body)
		if err != nil {
			responseError(w, http.StatusBadRequest, err.Error())
			return
		}
		streaming := strings.Contains(r.Header.Get("Accept"), protoStreamMediaType)
		maxRecordBytes := settings.MaxMessageBytes
		if maxRecordBytes <= 0 {
			maxRecordBytes = 16 << 20
		}
		writer := searchStream{w: w, enabled: streaming, maxRecordBytes: maxRecordBytes}
		results, total, skipped, timedOut, err := runSearch(r.Context(), settings, connector, request, writer.progress)
		if err != nil {
			status, message := searchFailure(err)
			if writer.started {
				_ = writer.finishError(message)
				return
			}
			responseError(w, status, message)
			return
		}
		payload := makeSearchResponse(results, total, skipped, timedOut, request.timezone)
		if streaming {
			_ = writer.finish(payload)
			return
		}
		_ = writeProtoResponse(w, http.StatusOK, payload)
	})
}

func makeSearchResponse(results []searchMatch, total, skipped int, timedOut bool, timezone string) *protocol.SearchResponse {
	response := &protocol.SearchResponse{
		Results: wireSearchMatches(results), Total: uint32(total), Truncated: total > len(results),
		Partial: skipped > 0, SkippedThreads: uint32(skipped), TimedOut: timedOut, Timezone: timezone,
	}
	return response
}

func wireSearchMatches(results []searchMatch) []*protocol.SearchMatch {
	matches := make([]*protocol.SearchMatch, 0, len(results))
	for _, item := range results {
		matches = append(matches, &protocol.SearchMatch{
			ThreadId: item.ThreadID, TurnId: item.TurnID, ItemId: item.ItemID, MessageId: item.MessageID,
			ThreadTitle: item.ThreadTitle, Title: item.Title, Role: item.Role, Snippet: item.Snippet,
			MatchedText: item.MatchedText, Timestamp: item.Timestamp, CreatedAt: item.CreatedAt,
			TimestampSource: item.TimestampSource, DateSource: item.DateSource,
		})
	}
	return matches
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
