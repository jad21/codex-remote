// Objetivo: iniciar Codex Web y delegar el ciclo de vida al comando CLI.
package main

import (
	"errors"
	"log"
	"net/http"

	"github.com/jad21/codex-remote/cmd/cli"
)

func main() {
	if err := cli.Run(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
