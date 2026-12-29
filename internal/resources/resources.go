// Package resources supplies browser resources that are distributed with the Go module.
package resources

import (
	"embed"
	"io/fs"
)

// Objetivo: distribuir la interfaz sin depender del directorio vendor del checkout.
//
//go:embed bundle/static bundle/custom bundle/codex-web-instructions.md
var bundle embed.FS

// Static exposes the embedded upstream browser distribution.
func Static() fs.FS {
	return mustSub("bundle/static")
}

// Custom exposes the embedded first-party browser resources.
func Custom() fs.FS {
	return mustSub("bundle/custom")
}

// Instructions returns the browser instructions distributed with the application.
func Instructions() ([]byte, error) {
	return fs.ReadFile(bundle, "bundle/codex-web-instructions.md")
}

func mustSub(name string) fs.FS {
	root, err := fs.Sub(bundle, name)
	if err != nil {
		panic("embedded resource root is unavailable: " + name)
	}
	return root
}
