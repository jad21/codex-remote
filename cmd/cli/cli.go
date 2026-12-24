// Package cli owns productive startup configuration and listener lifecycle.
package cli

import (
	"fmt"
	"log"
	"net"
	"net/http"
	"strconv"

	"github.com/jad21/remoto/internal/app"
	"github.com/jad21/remoto/internal/auth"
	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/startup/access"
)

// Run loads configuration, composes the service and serves until termination.
func Run() error {
	settings, err := config.Load()
	if err != nil {
		return err
	}
	code, err := auth.NewCode()
	if err != nil {
		return err
	}
	settings.AccessCode = code
	handler, err := app.New(settings)
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp", net.JoinHostPort(settings.Host, settings.Port))
	if err != nil {
		return fmt.Errorf("listen for Codex Web: %w", err)
	}
	selected, err := access.Default()
	if err != nil {
		_ = listener.Close()
		return err
	}
	address, ok := listener.Addr().(*net.TCPAddr)
	if !ok {
		_ = listener.Close()
		return fmt.Errorf("unexpected Codex Web listener address %T", listener.Addr())
	}
	announcement, err := access.BuildAnnouncement(selected, strconv.Itoa(address.Port), code)
	if err != nil {
		if announcement.URL == "" {
			_ = listener.Close()
			return err
		}
		log.Printf("No fue posible generar el QR; se mantiene el enlace de acceso: %v", err)
	}
	server := &http.Server{Addr: listener.Addr().String(), Handler: handler}
	log.Printf("Codex Web escuchando en %s", server.Addr)
	fmt.Printf("\nAcceso Codex Web (%s, interfaz %s)\nCódigo de acceso: %s\nEnlace: %s\n", selected.Class, selected.Interface, announcement.Code, announcement.URL)
	if announcement.QR != "" {
		fmt.Printf("\n%s\n", announcement.QR)
	}
	if selected.Class == access.Local {
		log.Printf("La dirección localhost solo es accesible desde el dispositivo donde se ejecuta Codex Web")
	}
	return server.Serve(listener)
}
