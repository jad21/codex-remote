// Package themes discovers and validates local palette definitions for Codex Web.
package themes

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"unicode"
)

const maxThemeBytes = 64 << 10

var (
	themeIDPattern  = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,39}$`)
	hexColorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?$`)
	colorTokens     = []string{
		"page-bg", "text", "border", "border-subtle", "button-bg", "button-hover", "sidebar-bg",
		"thread-active", "muted", "muted-strong", "input-text", "panel-bg", "control-bg",
		"notice-text", "notice-bg", "notice-border", "jump-border", "jump-bg", "jump-hover",
		"focus", "empty", "link", "link-hover", "quote-border", "quote-text", "code-bg", "pre-text",
		"user-bg", "activity-bg", "activity-text", "activity-output", "request-border", "request-bg",
		"request-output", "request-control-border", "drop-bg", "attachment-text", "composer-bg", "success",
		"success-text", "match-bg", "match-outline", "shadow", "floating-shadow", "scrim",
	}
)

// Theme is a validated semantic palette; JSON files are its sole customizable source of truth.
type Theme struct {
	ID     string            `json:"id"`
	Name   string            `json:"name"`
	Mode   string            `json:"mode"`
	Colors map[string]string `json:"colors"`
}

// Catalog returns known-good themes and a count of malformed files, never raw filesystem errors.
type Catalog struct {
	Themes       []Theme `json:"themes"`
	InvalidCount int     `json:"invalidCount"`
	Fallback     string  `json:"fallback"`
}

// Discover reads only regular JSON files in the fixed theme directory and rejects unsafe palette data.
func Discover(directory string) (Catalog, error) {
	entries, err := os.ReadDir(directory)
	if err != nil {
		return Catalog{Fallback: "dark"}, errors.New("theme directory is unavailable")
	}
	catalog := Catalog{Themes: make([]Theme, 0), Fallback: "dark"}
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != ".json" || entry.Type()&os.ModeSymlink != 0 {
			continue
		}
		info, err := entry.Info()
		if err != nil || !info.Mode().IsRegular() || info.Size() > maxThemeBytes {
			catalog.InvalidCount++
			continue
		}
		file, err := os.Open(filepath.Join(directory, entry.Name()))
		if err != nil {
			catalog.InvalidCount++
			continue
		}
		decoder := json.NewDecoder(io.LimitReader(file, maxThemeBytes+1))
		decoder.DisallowUnknownFields()
		var theme Theme
		decodeErr := decoder.Decode(&theme)
		if decodeErr == nil {
			var extra any
			if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
				decodeErr = errors.New("multiple JSON values")
			}
		}
		closeErr := file.Close()
		if decodeErr != nil || closeErr != nil || validate(theme, strings.TrimSuffix(entry.Name(), ".json")) != nil {
			catalog.InvalidCount++
			continue
		}
		catalog.Themes = append(catalog.Themes, theme)
	}
	sort.Slice(catalog.Themes, func(i, j int) bool { return catalog.Themes[i].ID < catalog.Themes[j].ID })
	return catalog, nil
}

func validate(theme Theme, filenameID string) error {
	if !themeIDPattern.MatchString(theme.ID) || theme.ID != filenameID {
		return errors.New("invalid theme id")
	}
	if strings.TrimSpace(theme.Name) == "" || len(theme.Name) > 64 {
		return errors.New("invalid theme name")
	}
	for _, char := range theme.Name {
		if unicode.IsControl(char) {
			return errors.New("invalid theme name")
		}
	}
	if theme.Mode != "light" && theme.Mode != "dark" {
		return errors.New("invalid theme mode")
	}
	if len(theme.Colors) != len(colorTokens) {
		return errors.New("incomplete theme palette")
	}
	for _, token := range colorTokens {
		color, exists := theme.Colors[token]
		if !exists || !hexColorPattern.MatchString(color) {
			return fmt.Errorf("invalid color token %s", token)
		}
	}
	for token := range theme.Colors {
		if !contains(colorTokens, token) {
			return fmt.Errorf("unknown color token %s", token)
		}
	}
	for _, pair := range [][3]any{
		{"text", "page-bg", 4.5}, {"muted", "page-bg", 4.5}, {"link", "page-bg", 4.5},
		{"notice-text", "notice-bg", 4.5}, {"success-text", "page-bg", 4.5}, {"focus", "page-bg", 3.0},
	} {
		foreground := theme.Colors[pair[0].(string)]
		background := theme.Colors[pair[1].(string)]
		minimum := pair[2].(float64)
		if contrast(foreground, background) < minimum {
			return fmt.Errorf("insufficient contrast for %s", pair[0].(string))
		}
	}
	return nil
}

func contrast(foreground, background string) float64 {
	fg := luminance(foreground)
	bg := luminance(background)
	if fg < bg {
		fg, bg = bg, fg
	}
	return (fg + 0.05) / (bg + 0.05)
}

func luminance(color string) float64 {
	color = strings.TrimPrefix(color, "#")
	components := [3]float64{}
	for index := range components {
		value := color[index*2 : index*2+2]
		var channel uint64
		_, _ = fmt.Sscanf(value, "%02x", &channel)
		srgb := float64(channel) / 255
		if srgb <= 0.04045 {
			components[index] = srgb / 12.92
		} else {
			components[index] = math.Pow((srgb+0.055)/1.055, 2.4)
		}
	}
	return 0.2126*components[0] + 0.7152*components[1] + 0.0722*components[2]
}

func contains(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}
