// Objetivo: iniciar una instancia Go efímera para pruebas diferenciales, sin tocar servicios reales.
package main

import (
	"fmt"
	"net"
	"net/http"
	"os"

	"github.com/jad21/codex-remote/internal/app"
	"github.com/jad21/codex-remote/internal/config"
)

func main() {
	if len(os.Args) != 5 {
		os.Exit(2)
	}
	settings := config.Settings{
		StaticDir:           "upstream/codex-web/static",
		CustomAssetDir:      "src/codex-web",
		InstructionsPath:    "upstream/codex-web/codex-web-instructions.md",
		WorkspaceRoot:       os.Args[1],
		DefaultCWD:          os.Args[1],
		UploadDir:           os.Args[2],
		UploadHostDir:       os.Args[2],
		StateDir:            os.Args[3],
		AppServerURL:        os.Args[4],
		Host:                "127.0.0.1",
		MaxUploadBytes:      config.DefaultMaxUploadBytes,
		MaxUploadTotalBytes: config.DefaultMaxUploadTotalBytes,
		MaxUploadFiles:      config.DefaultMaxUploadFiles,
		HistoryChunkBytes:   config.DefaultHistoryChunkBytes,
		MaxMessageBytes:     config.DefaultMaxMessageBytes,
		ChatDefaults: map[string]string{
			"model": "gpt-6-astra", "effort": "medium", "serviceTier": "",
			"personality": "none", "summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace",
		},
		ShowToolActivity: true,
	}
	handler, err := app.New(settings)
	if err != nil {
		fmt.Fprintln(os.Stderr, "parity fixture initialization failed")
		os.Exit(1)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fmt.Fprintln(os.Stderr, "parity fixture listener failed")
		os.Exit(1)
	}
	fmt.Println(listener.Addr().String())
	if err := http.Serve(listener, handler); err != nil {
		os.Exit(1)
	}
}
