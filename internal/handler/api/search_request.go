// Objetivo: definir y validar el contrato de búsqueda HTTP.
package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode/utf8"
)

var errSearchUnavailable = errors.New("Codex backend is unavailable")

const (
	defaultSearchLimit    = 100
	maxSearchLimit        = 200
	maxSearchQueryChars   = 256
	maxSearchSnippetChars = 480
	searchThreadPageSize  = 100
	searchTimeout         = 120 * time.Second
	searchRPCTimeout      = 20 * time.Second
)

type searchRequest struct {
	query, sortDirection, timezone string
	from, to                       *time.Time
	location                       *time.Location
	limit                          int
}

type searchMatch struct {
	ThreadID        string `json:"threadId"`
	TurnID          string `json:"turnId"`
	ItemID          string `json:"itemId"`
	MessageID       string `json:"messageId"`
	ThreadTitle     string `json:"threadTitle"`
	Title           string `json:"title"`
	Role            string `json:"role"`
	Snippet         string `json:"snippet"`
	MatchedText     string `json:"matchedText"`
	Timestamp       string `json:"timestamp"`
	CreatedAt       string `json:"createdAt"`
	TimestampSource string `json:"timestampSource"`
	DateSource      string `json:"dateSource"`
	timestamp       float64
	sequence        int
}

type searchProgress struct {
	Results        []searchMatch `json:"results"`
	Total          int           `json:"total"`
	Truncated      bool          `json:"truncated"`
	Partial        bool          `json:"partial"`
	SkippedThreads int           `json:"skippedThreads"`
	ScannedThreads int           `json:"scannedThreads"`
	TotalThreads   int           `json:"totalThreads"`
	Done           bool          `json:"done"`
}

func parseSearchRequest(body map[string]json.RawMessage) (searchRequest, error) {
	stringValue := func(name, fallback string) (string, error) {
		raw, ok := body[name]
		if !ok || string(raw) == "null" {
			return fallback, nil
		}
		var value string
		if json.Unmarshal(raw, &value) != nil {
			return "", fmt.Errorf("%s must be a string", name)
		}
		return value, nil
	}
	query, err := stringValue("q", "")
	if err != nil {
		return searchRequest{}, err
	}
	query = strings.TrimSpace(query)
	if query == "" {
		return searchRequest{}, errors.New("q is required")
	}
	if utf8.RuneCountInString(query) > maxSearchQueryChars {
		return searchRequest{}, fmt.Errorf("q must be at most %d characters", maxSearchQueryChars)
	}
	sortValue, err := stringValue("sort", "newest")
	if err != nil {
		return searchRequest{}, err
	}
	sortValue = strings.ToLower(sortValue)
	direction := map[string]string{"newest": "desc", "oldest": "asc", "desc": "desc", "asc": "asc"}[sortValue]
	if direction == "" {
		return searchRequest{}, errors.New("sort must be newest or oldest")
	}
	fromText, err := stringValue("from", "")
	if err != nil {
		return searchRequest{}, err
	}
	toText, err := stringValue("to", "")
	if err != nil {
		return searchRequest{}, err
	}
	from, err := parseSearchDate(fromText, "from")
	if err != nil {
		return searchRequest{}, err
	}
	to, err := parseSearchDate(toText, "to")
	if err != nil {
		return searchRequest{}, err
	}
	if from != nil && to != nil && from.After(*to) {
		return searchRequest{}, errors.New("from must not be after to")
	}
	tz, err := stringValue("timezone", "UTC")
	if err != nil {
		return searchRequest{}, err
	}
	if tz == "" {
		tz = "UTC"
	}
	if utf8.RuneCountInString(tz) > 128 || strings.ContainsRune(tz, 0) {
		return searchRequest{}, errors.New("timezone must be a valid IANA time zone")
	}
	location, err := time.LoadLocation(tz)
	if err != nil {
		return searchRequest{}, errors.New("timezone must be a valid IANA time zone")
	}
	limit := defaultSearchLimit
	if raw, ok := body["limit"]; ok && string(raw) != `""` && string(raw) != "null" {
		decoder := json.NewDecoder(strings.NewReader(string(raw)))
		decoder.UseNumber()
		var value any
		if decoder.Decode(&value) != nil {
			return searchRequest{}, errors.New("limit must be an integer")
		}
		switch v := value.(type) {
		case json.Number:
			parsed, e := v.Int64()
			if e != nil {
				decimal, floatErr := v.Float64()
				if floatErr != nil || math.IsNaN(decimal) || math.IsInf(decimal, 0) {
					return searchRequest{}, errors.New("limit must be an integer")
				}
				parsed = int64(decimal)
			}
			limit = int(parsed)
		case string:
			parsed, e := json.Number(strings.TrimSpace(v)).Int64()
			if e != nil {
				return searchRequest{}, errors.New("limit must be an integer")
			}
			limit = int(parsed)
		default:
			return searchRequest{}, errors.New("limit must be an integer")
		}
		if limit < 1 || limit > maxSearchLimit {
			return searchRequest{}, fmt.Errorf("limit must be between 1 and %d", maxSearchLimit)
		}
	}
	return searchRequest{query: query, sortDirection: direction, timezone: tz, from: from, to: to, location: location, limit: limit}, nil
}

func parseSearchDate(raw, field string) (*time.Time, error) {
	if raw == "" {
		return nil, nil
	}
	if !validSearchDateShape(raw) {
		return nil, fmt.Errorf("%s must use YYYY-MM-DD", field)
	}
	value, err := time.Parse("2006-01-02", raw)
	if err != nil {
		return nil, fmt.Errorf("%s must be a valid date", field)
	}
	if value.Format("2006-01-02") != raw {
		return nil, fmt.Errorf("%s must use YYYY-MM-DD", field)
	}
	return &value, nil
}

func validSearchDateShape(value string) bool {
	if len(value) != 10 || value[4] != '-' || value[7] != '-' {
		return false
	}
	for i, r := range value {
		if i != 4 && i != 7 && (r < '0' || r > '9') {
			return false
		}
	}
	return true
}
