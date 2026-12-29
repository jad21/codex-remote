// Objetivo: mantener historial NDJSON newest-first con cursores byte-acotados.
package api

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/jad21/codex-remote/internal/protocol/dynamic"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	protocolstream "github.com/jad21/codex-remote/internal/protocol/stream"
)

func (s service) history(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.HistoryRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid history request")
		return
	}
	threadID := request.GetThreadId()
	cursorText := request.GetCursor()
	if threadID == "" || len(cursorText) > 16384 {
		responseError(w, http.StatusBadRequest, "Invalid history request")
		return
	}
	cursor, err := decodeHistoryCursor(cursorText, threadID)
	if err != nil {
		responseError(w, http.StatusBadRequest, "Invalid history request")
		return
	}
	limit := int(s.settings.HistoryChunkBytes)
	if limit <= 0 {
		limit = 1_000_000
	}
	ctx, cancel := requestContext(r, 60*time.Second)
	defer cancel()
	client, err := s.open(ctx, "codex_web_history")
	if err != nil {
		if ctx.Err() != nil {
			responseError(w, http.StatusGatewayTimeout, "History download timed out. Try again.")
		} else {
			responseError(w, http.StatusBadGateway, "Could not load history. The Codex backend must support thread/turns/list and thread/items/list.")
		}
		return
	}
	defer client.Close()
	bodyBytes, next, reset, err := readHistoryChunk(ctx, client, cursor, limit)
	if err != nil {
		if ctx.Err() != nil {
			responseError(w, http.StatusGatewayTimeout, "History download timed out. Try again.")
		} else {
			responseError(w, http.StatusBadGateway, "Could not load history. The Codex backend must support thread/turns/list and thread/items/list.")
		}
		return
	}
	maxRecordBytes := s.settings.MaxMessageBytes
	if maxRecordBytes <= 0 {
		maxRecordBytes = 16 << 20
	}
	if int64(len(bodyBytes)) > maxRecordBytes-16 {
		responseError(w, http.StatusBadGateway, "History fragment exceeds the configured message limit")
		return
	}
	w.Header().Set("Content-Type", protoStreamMediaType)
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Vary", "Accept-Encoding")
	w.Header().Set("X-Codex-History-Cursor", next)
	if reset {
		w.Header().Set("X-Codex-History-Reset", "1")
	} else {
		w.Header().Set("X-Codex-History-Reset", "0")
	}
	w.WriteHeader(http.StatusOK)
	flush := func() {
		if flusher, ok := w.(http.Flusher); ok {
			flusher.Flush()
		}
	}
	header := &protocol.HistoryHeader{Reset_: reset}
	if next != "" {
		header.NextCursor = &next
	}
	if err := protocolstream.WriteDelimitedLimit(w, &protocol.HistoryStreamRecord{Record: &protocol.HistoryStreamRecord_Header{Header: header}}, maxRecordBytes); err != nil {
		return
	}
	flush()
	if len(bodyBytes) > 0 {
		record := &protocol.HistoryStreamRecord{Record: &protocol.HistoryStreamRecord_Fragment{Fragment: &protocol.HistoryFragment{Data: bodyBytes}}}
		if err := protocolstream.WriteDelimitedLimit(w, record, maxRecordBytes); err != nil {
			return
		}
		flush()
	}
	if err := protocolstream.WriteDelimitedLimit(w, &protocol.HistoryStreamRecord{Record: &protocol.HistoryStreamRecord_Complete{Complete: &protocol.Empty{}}}, maxRecordBytes); err != nil {
		return
	}
	flush()
}

func readHistoryChunk(ctx context.Context, client rpcClient, cursor *historyCursor, limit int) ([]byte, string, bool, error) {
	if limit <= 0 {
		return nil, "", false, errors.New("history byte limit must be positive")
	}
	cursor = copyCursor(cursor)
	output := make([]byte, 0, limit)
	reset := false
	for cursor != nil && len(output) < limit {
		if cursor.Turn == nil {
			result, err := callParams(ctx, client, "thread/turns/list", map[string]any{"threadId": cursor.ThreadID, "limit": 1, "itemsView": "notLoaded", "sortDirection": "desc", "cursor": cursor.TurnCursor})
			if err != nil {
				return nil, "", false, err
			}
			page, err := parsePage(result, cursor.TurnCursor)
			if err != nil {
				return nil, "", false, err
			}
			if len(page.Data) == 0 {
				cursor = nil
				break
			}
			turn, err := parseHistoryTurn(page.Data[0])
			if err != nil {
				return nil, "", false, err
			}
			cursor.Turn = turn
			cursor.TurnCursor = page.NextCursor
			cursor.Stage = "turn"
			cursor.ItemCursor = nil
		}
		var record any
		var following *historyCursor
		if cursor.Stage == "turn" {
			record = historyTurnRecord{Turn: cursor.Turn}
			following = copyCursor(cursor)
			following.Stage = "items"
			following.Offset = 0
			following.Digest = ""
		} else {
			result, err := callParams(ctx, client, "thread/items/list", map[string]any{"threadId": cursor.ThreadID, "turnId": cursor.Turn.ID, "limit": 1, "sortDirection": "desc", "cursor": cursor.ItemCursor})
			if err != nil {
				return nil, "", false, err
			}
			page, err := parsePage(result, cursor.ItemCursor)
			if err != nil {
				return nil, "", false, err
			}
			if len(page.Data) > 0 {
				var row map[string]json.RawMessage
				if json.Unmarshal(page.Data[0], &row) != nil {
					return nil, "", false, errInvalidPage
				}
				var turnID string
				var item map[string]json.RawMessage
				if json.Unmarshal(row["turnId"], &turnID) != nil || turnID != cursor.Turn.ID || json.Unmarshal(row["item"], &item) != nil || item == nil {
					return nil, "", false, errInvalidPage
				}
				record = historyItemRecord{TurnID: turnID, Item: row["item"], StartedAtMS: row["startedAtMs"], CompletedAtMS: row["completedAtMs"]}
			}
			following = copyCursor(cursor)
			following.ItemCursor = page.NextCursor
			following.Offset = 0
			following.Digest = ""
			if page.NextCursor == nil {
				if cursor.TurnCursor != nil {
					following.Turn = nil
					following.Stage = "turn"
					following.ItemCursor = nil
				} else {
					following = nil
				}
			}
			if len(page.Data) == 0 {
				if cursor.Offset > 0 {
					reset = true
				}
				cursor = following
				continue
			}
		}
		encoded, err := marshalHistoryProtoRecord(record)
		if err != nil {
			return nil, "", false, err
		}
		digestBytes := sha256.Sum256(encoded)
		digest := hex.EncodeToString(digestBytes[:])
		offset := cursor.Offset
		if offset > 0 && cursor.Digest != digest {
			offset = 0
			reset = true
		}
		remaining := limit - len(output)
		if len(encoded)-offset > remaining && len(output) > 0 {
			break
		}
		end := offset + remaining
		if end > len(encoded) {
			end = len(encoded)
		}
		output = append(output, encoded[offset:end]...)
		offset = end
		if offset < len(encoded) {
			cursor.Offset = offset
			cursor.Digest = digest
			break
		}
		cursor = following
	}
	return output, encodeHistoryCursor(cursor), reset, nil
}

type rpcClient interface {
	Call(context.Context, string, json.RawMessage) (json.RawMessage, error)
}

func callParams(ctx context.Context, client rpcClient, method string, params any) (json.RawMessage, error) {
	encoded, err := json.Marshal(params)
	if err != nil {
		return nil, err
	}
	return client.Call(ctx, method, encoded)
}

// marshalHistoryProtoRecord turns daemon JSON into a versioned value, then uses the official delimited Protobuf encoder.
func marshalHistoryProtoRecord(record any) ([]byte, error) {
	jsonRecord, err := marshalHistoryRecord(record)
	if err != nil {
		return nil, err
	}
	value, err := dynamic.FromJSON(jsonRecord)
	if err != nil {
		return nil, err
	}
	message := &protocol.HistoryRecord{Value: value}
	var framed bytes.Buffer
	if err := protocolstream.WriteDelimitedDeterministic(&framed, message); err != nil {
		return nil, err
	}
	return framed.Bytes(), nil
}
