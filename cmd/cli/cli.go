// Package cli owns productive startup configuration and listener lifecycle.
package cli

import (
	"log"
	"net/http"

	"github.com/jad21/remoto/internal/app"
	"github.com/jad21/remoto/internal/config"
)

// Run loads configuration, composes the service and serves until termination.
func Run() error {
	settings, err := config.Load()
	if err != nil {
		return err
	}
	handler, err := app.New(settings)
	if err != nil {
		return err
	}
	server := &http.Server{Addr: settings.Host + ":" + settings.Port, Handler: handler}
	log.Printf("Codex Web escuchando en %s", server.Addr)
	return server.ListenAndServe()
}
