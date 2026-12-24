package assets

import (
	"crypto/sha256"
	"embed"
	"errors"
	"fmt"
	"regexp"
	"strings"
)

// Objetivo: adaptar solo la versión upstream revisada y conservar como contrato su salida verificada.
// La huella completa falla explícitamente si upstream cambia fuera de los anclajes del parche.
//
//go:embed adaptation/*.patch
var adaptationPatches embed.FS

const (
	upstreamAppSHA256  = "30999b8bed8e351fe772914affa8e89327da05380dc0b68feb3b9c6ed3645b46"
	adaptedAppSHA256   = "5f33af12d5d4c0ca76faff7e8a1a724591d3387450a173803e0046c04517b387"
	upstreamHTMLSHA256 = "8bf361ceb2424a500ae5da95ebee150beec04f29dab1a5f8dc50306f1f67cfdd"
	adaptedHTMLSHA256  = "6b18c39b41204897a4e3783ad2cb5992fee1371637f3bc407a9f0be13abb0e01"
)

var hunkHeader = regexp.MustCompile(`^@@ -[0-9]+(?:,[0-9]+)? \+[0-9]+(?:,[0-9]+)? @@`)

// AdaptScript ports the pinned app.js adaptation as a strict, embedded patch.
func AdaptScript(source string) (string, error) {
	return adaptPinned("adaptation/app.patch", source, upstreamAppSHA256, adaptedAppSHA256)
}

// AdaptIndex ports the exact route, composer, and accessibility changes to upstream HTML.
func AdaptIndex(source string) (string, error) {
	return adaptPinned("adaptation/index.patch", source, upstreamHTMLSHA256, adaptedHTMLSHA256)
}

func adaptPinned(patchName, source, sourceHash, outputHash string) (string, error) {
	if digest(source) != sourceHash {
		return "", fmt.Errorf("upstream incompatible: unexpected source hash for %s", patchName)
	}
	patch, err := adaptationPatches.ReadFile(patchName)
	if err != nil {
		return "", fmt.Errorf("read embedded %s: %w", patchName, err)
	}
	adapted, err := applyPatch(source, string(patch))
	if err != nil {
		return "", fmt.Errorf("apply %s: %w", patchName, err)
	}
	if digest(adapted) != outputHash {
		return "", fmt.Errorf("adaptation contract mismatch for %s", patchName)
	}
	return adapted, nil
}

// applyPatch applies unified hunks only when each old hunk matches the source exactly.
func applyPatch(source, patch string) (string, error) {
	patchLines := strings.SplitAfter(patch, "\n")
	sourceLines := strings.SplitAfter(source, "\n")
	if len(sourceLines) > 0 && sourceLines[len(sourceLines)-1] == "" {
		sourceLines = sourceLines[:len(sourceLines)-1]
	}
	var output []string
	cursor := 0
	hunks := 0
	for i := 0; i < len(patchLines); i++ {
		if !hunkHeader.MatchString(strings.TrimSuffix(patchLines[i], "\n")) {
			continue
		}
		hunks++
		var oldLines, newLines []string
		for i++; i < len(patchLines); i++ {
			line := patchLines[i]
			if strings.HasPrefix(line, " ") {
				oldLines = append(oldLines, line[1:])
				newLines = append(newLines, line[1:])
			} else if strings.HasPrefix(line, "-") {
				oldLines = append(oldLines, line[1:])
			} else if strings.HasPrefix(line, "+") {
				newLines = append(newLines, line[1:])
			} else if strings.HasPrefix(line, `\ No newline at end of file`) {
				continue
			} else {
				i--
				break
			}
		}
		position := findLines(sourceLines, oldLines, cursor)
		if position < 0 {
			return "", errors.New("hunk context does not match pinned source")
		}
		output = append(output, sourceLines[cursor:position]...)
		output = append(output, newLines...)
		cursor = position + len(oldLines)
	}
	if hunks == 0 {
		return "", errors.New("patch has no hunks")
	}
	output = append(output, sourceLines[cursor:]...)
	return strings.Join(output, ""), nil
}

func findLines(source, expected []string, from int) int {
	for start := from; start+len(expected) <= len(source); start++ {
		match := true
		for offset := range expected {
			if source[start+offset] != expected[offset] {
				match = false
				break
			}
		}
		if match {
			return start
		}
	}
	return -1
}

func digest(value string) string {
	return fmt.Sprintf("%x", sha256.Sum256([]byte(value)))
}
