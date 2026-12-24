// Objetivo: extraer coincidencias fieles al texto y las fechas de los turnos.
package api

import (
	"encoding/json"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"golang.org/x/text/cases"
)

func findThreadMatch(raw json.RawMessage, request searchRequest) (searchMatch, bool) {
	var thread map[string]json.RawMessage
	if json.Unmarshal(raw, &thread) != nil {
		return searchMatch{}, false
	}
	threadID := rawString(thread["id"])
	if threadID == "" {
		return searchMatch{}, false
	}
	title := "Untitled thread"
	for _, key := range []string{"name", "preview"} {
		value := strings.TrimSpace(rawString(thread[key]))
		if value != "" {
			title = value
			if utf8.RuneCountInString(title) > 200 {
				runes := []rune(title)
				title = string(runes[:199]) + "…"
			}
			break
		}
	}
	var turns []json.RawMessage
	if json.Unmarshal(thread["turns"], &turns) != nil {
		return searchMatch{}, false
	}
	fallback, _ := rawNumber(thread["createdAt"])
	var best searchMatch
	found := false
	for _, turnRaw := range turns {
		var turn map[string]json.RawMessage
		if json.Unmarshal(turnRaw, &turn) != nil {
			continue
		}
		turnID := rawString(turn["id"])
		if turnID == "" {
			continue
		}
		started, startOK := rawNumber(turn["startedAt"])
		completed, completeOK := rawNumber(turn["completedAt"])
		var items []json.RawMessage
		if json.Unmarshal(turn["items"], &items) != nil {
			continue
		}
		for _, itemRaw := range items {
			var item map[string]json.RawMessage
			if json.Unmarshal(itemRaw, &item) != nil {
				continue
			}
			itemID, itemType := rawString(item["id"]), rawString(item["type"])
			if itemID == "" {
				continue
			}
			role, text := "", ""
			var timestamp float64
			timestampOK := false
			switch itemType {
			case "userMessage":
				role = "user"
				text = userMessageText(item["content"])
				timestamp, timestampOK = started, startOK
			case "agentMessage":
				role = "assistant"
				text = rawString(item["text"])
				timestamp, timestampOK = started, startOK
				if completeOK {
					timestamp, timestampOK = completed, true
				}
			default:
				continue
			}
			start, end, ok := caseFoldMatch(text, request.query)
			if !ok {
				continue
			}
			if !timestampOK && (request.from != nil || request.to != nil) {
				continue
			}
			source := "turn"
			if !timestampOK {
				timestamp, source = fallback, "thread"
			}
			if math.IsNaN(timestamp) || math.IsInf(timestamp, 0) || timestamp < -62135596800 || timestamp > 253402300799 {
				continue
			}
			stamp := time.Unix(int64(timestamp), int64((timestamp-math.Trunc(timestamp))*float64(time.Second))).UTC()
			localDate := stamp.In(request.location)
			dateOnly := time.Date(localDate.Year(), localDate.Month(), localDate.Day(), 0, 0, 0, 0, time.UTC)
			if request.from != nil && dateOnly.Before(*request.from) || request.to != nil && dateOnly.After(*request.to) {
				continue
			}
			formatted := stamp.Format("2006-01-02T15:04:05Z")
			excerpt := matchedExcerpt(text, start, end, maxSearchSnippetChars)
			match := searchMatch{ThreadID: threadID, TurnID: turnID, ItemID: itemID, MessageID: itemID, ThreadTitle: title, Title: title, Role: role, Snippet: excerpt, MatchedText: string([]rune(text)[start:end]), Timestamp: formatted, CreatedAt: formatted, TimestampSource: source, DateSource: source, timestamp: timestamp}
			if !found || searchLess(match, best, request.sortDirection) {
				best, found = match, true
			}
		}
	}
	return best, found
}

func userMessageText(raw json.RawMessage) string {
	var parts []json.RawMessage
	if json.Unmarshal(raw, &parts) != nil {
		return ""
	}
	text := make([]string, 0, len(parts))
	for _, partRaw := range parts {
		var part struct {
			Type string `json:"type"`
			Text string `json:"text"`
		}
		if json.Unmarshal(partRaw, &part) == nil && part.Type == "text" && part.Text != "" {
			text = append(text, part.Text)
		}
	}
	return strings.Join(text, "\n")
}

func caseFoldMatch(text, query string) (int, int, bool) {
	folded, positions := foldWithPositions(text)
	needle, _ := foldWithPositions(query)
	start := strings.Index(folded, needle)
	if start < 0 || len(needle) == 0 {
		return 0, 0, false
	}
	end := start + len(needle)
	first, last := -1, -1
	for i, p := range positions {
		if p.end > start && p.start < end {
			if first < 0 {
				first = i
			}
			last = i + 1
		}
	}
	return first, last, first >= 0
}

type foldedPosition struct{ start, end int }

func foldWithPositions(value string) (string, []foldedPosition) {
	var out strings.Builder
	positions := make([]foldedPosition, 0, utf8.RuneCountInString(value))
	offset := 0
	for _, r := range value {
		folded := caseFoldRune(r)
		out.WriteString(folded)
		positions = append(positions, foldedPosition{offset, offset + len(folded)})
		offset += len(folded)
	}
	return out.String(), positions
}
func caseFoldRune(r rune) string {
	return cases.Fold().String(string(r))
}

func matchedExcerpt(text string, start, end, maximum int) string {
	runes := []rune(text)
	if len(runes) <= maximum {
		return text
	}
	length := end - start
	left, right := 0, len(runes)
	if length >= maximum {
		left, right = start, min(len(runes), start+maximum)
	} else {
		context := maximum - length
		before := min(start, context/2)
		after := min(len(runes)-end, context-before)
		before = min(start, context-after)
		left, right = start-before, end+after
	}
	prefix, suffix := "", ""
	if left > 0 {
		prefix = "…"
	}
	if right < len(runes) {
		suffix = "…"
	}
	return prefix + string(runes[left:right]) + suffix
}
func searchLess(a, b searchMatch, direction string) bool {
	if a.timestamp == b.timestamp {
		return a.sequence < b.sequence
	}
	if direction == "desc" {
		return a.timestamp > b.timestamp
	}
	return a.timestamp < b.timestamp
}
func rawString(raw json.RawMessage) string {
	var value string
	_ = json.Unmarshal(raw, &value)
	return value
}
func rawStringField(raw json.RawMessage, key string) string {
	var object map[string]json.RawMessage
	_ = json.Unmarshal(raw, &object)
	return rawString(object[key])
}
func rawNumber(raw json.RawMessage) (float64, bool) {
	var value float64
	if json.Unmarshal(raw, &value) != nil || math.IsNaN(value) || math.IsInf(value, 0) {
		return 0, false
	}
	return value, true
}
