// Objetivo: recorrer el app-server con paginación, límites y progreso.
package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/service/daemon"
)

func runSearch(parent context.Context, settings config.Settings, connector models.AppServerConnector, request searchRequest, report func(searchProgress) error) ([]searchMatch, int, int, bool, error) {
	ctx, cancel := context.WithTimeout(parent, searchTimeout)
	defer cancel()
	endpoint := models.AppServerEndpoint{URL: settings.AppServerURL, Token: settings.AppServerToken, Socket: settings.AppServerSocket}
	client, _, err := connector.Open(ctx, endpoint, "codex_web_search", "0.9.3")
	if err != nil {
		if searchEndpointUnavailable(err) {
			return nil, 0, 0, false, fmt.Errorf("%w: %v", errSearchUnavailable, err)
		}
		return nil, 0, 0, false, fmt.Errorf("search backend connection failed: %w", err)
	}
	defer func() { _ = client.Close() }()
	call := func(ctx context.Context, method string, params any) (json.RawMessage, error) {
		requestCtx, stop := context.WithTimeout(ctx, searchRPCTimeout)
		defer stop()
		encoded, marshalErr := json.Marshal(params)
		if marshalErr != nil {
			return nil, marshalErr
		}
		return client.Call(requestCtx, method, encoded)
	}
	reconnect := func() error {
		if err := client.Close(); err != nil {
			_ = err
		}
		next, _, openErr := connector.Open(ctx, endpoint, "codex_web_search", "0.9.3")
		if openErr != nil {
			return openErr
		}
		client = next
		return nil
	}
	threads, err := listSearchThreads(ctx, call)
	if err != nil {
		return nil, 0, 0, false, err
	}
	matches := make([]searchMatch, 0, request.limit)
	total, skipped := 0, 0
	for index, summary := range threads {
		if err := ctx.Err(); err != nil {
			skipped += len(threads) - index
			return matches, total, skipped, true, nil
		}
		if report != nil {
			progressResults := make([]searchMatch, len(matches))
			copy(progressResults, matches)
			if err := report(searchProgress{Results: progressResults, Total: total, Truncated: total > len(matches), Partial: skipped > 0, SkippedThreads: skipped, ScannedThreads: index, TotalThreads: len(threads)}); err != nil {
				return nil, 0, 0, false, err
			}
		}
		id := rawStringField(summary, "id")
		if id == "" {
			continue
		}
		result, callErr := call(ctx, "thread/read", map[string]any{"threadId": id, "includeTurns": true})
		if callErr != nil {
			var rpcErr *daemon.RPCError
			if errors.As(callErr, &rpcErr) && rpcErr.Code == -32601 {
				return nil, 0, skipped, false, callErr
			}
			if ctx.Err() != nil {
				skipped += len(threads) - index
				return matches, total, skipped, true, nil
			}
			skipped++
			if index+1 < len(threads) {
				if openErr := reconnect(); openErr != nil {
					skipped += len(threads) - index - 1
					return matches, total, skipped, ctx.Err() != nil, nil
				}
			}
			continue
		}
		var envelope struct {
			Thread json.RawMessage `json:"thread"`
		}
		if json.Unmarshal(result, &envelope) != nil || len(envelope.Thread) == 0 || string(envelope.Thread) == "null" {
			skipped++
			if index+1 < len(threads) {
				if openErr := reconnect(); openErr != nil {
					skipped += len(threads) - index - 1
					return matches, total, skipped, ctx.Err() != nil, nil
				}
			}
			continue
		}
		threadMatch, found := findThreadMatch(envelope.Thread, request)
		if !found {
			continue
		}
		threadMatch.sequence = total
		total++
		matches = append(matches, threadMatch)
		sort.SliceStable(matches, func(i, j int) bool { return searchLess(matches[i], matches[j], request.sortDirection) })
		if len(matches) > request.limit {
			matches = matches[:request.limit]
		}
	}
	return matches, total, skipped, false, nil
}

// searchEndpointUnavailable preserves 503 for invalid or absent endpoint configuration, not dial failures.
func searchEndpointUnavailable(err error) bool {
	if err == nil {
		return false
	}
	message := err.Error()
	return strings.Contains(message, "CODEX_APP_SERVER_URL must begin with") ||
		strings.Contains(message, "app-server socket path is required") ||
		strings.Contains(message, "app-server socket is not ready")
}

func listSearchThreads(ctx context.Context, call func(context.Context, string, any) (json.RawMessage, error)) ([]json.RawMessage, error) {
	all := make([]json.RawMessage, 0)
	seenIDs, seenCursors := map[string]bool{}, map[string]bool{}
	var cursor *string
	for {
		params := map[string]any{"archived": false, "limit": searchThreadPageSize, "sourceKinds": []string{"cli", "vscode", "appServer"}, "sortKey": "created_at", "sortDirection": "desc"}
		if cursor != nil {
			params["cursor"] = *cursor
		}
		raw, err := call(ctx, "thread/list", params)
		if err != nil {
			return nil, err
		}
		var page struct {
			Data       []json.RawMessage `json:"data"`
			NextCursor *string           `json:"nextCursor"`
		}
		if json.Unmarshal(raw, &page) != nil || page.Data == nil {
			return nil, errors.New("Codex backend returned an invalid thread list")
		}
		for _, item := range page.Data {
			id := rawStringField(item, "id")
			if id != "" && !seenIDs[id] {
				seenIDs[id] = true
				all = append(all, item)
			}
		}
		if page.NextCursor == nil {
			return all, nil
		}
		if *page.NextCursor == "" || seenCursors[*page.NextCursor] {
			return nil, errors.New("Codex backend returned an invalid search cursor")
		}
		seenCursors[*page.NextCursor] = true
		cursor = page.NextCursor
	}
}
