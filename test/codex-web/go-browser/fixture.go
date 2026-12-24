// Objetivo: servir Codex Web Go contra un app-server sintético para comprobar el navegador sin sesiones reales.
package main

import (
	"context"
	"encoding/json"
	"log"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/gorilla/websocket"
	"github.com/jad21/remoto/internal/app"
)

func main() {
	root, err := os.Getwd()
	if err != nil {
		log.Fatal(err)
	}
	temporary, err := os.MkdirTemp("", "remoto-go-browser-")
	if err != nil {
		log.Fatal(err)
	}
	defer os.RemoveAll(temporary)
	backend := httptest.NewServer(http.HandlerFunc(fakeAppServer))
	defer backend.Close()
	settings := app.Config{
		StaticDir: filepath.Join(root, "vendor/sjtrny-codex-web/static"), CustomAssetDir: filepath.Join(root, "src/codex-web"),
		InstructionsPath: filepath.Join(root, "vendor/sjtrny-codex-web/codex-web-instructions.md"),
		DefaultCWD:       root, WorkspaceRoot: root, UploadDir: filepath.Join(temporary, "uploads"), UploadHostDir: filepath.Join(temporary, "visible"), StateDir: filepath.Join(temporary, "state"),
		AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http"), Host: "127.0.0.1", Port: fixturePort(),
		ChatDefaults:     map[string]string{"model": "gpt-6-astra", "effort": "medium", "serviceTier": "", "personality": "none", "summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace"},
		ShowToolActivity: true,
	}
	handler, err := app.New(settings)
	if err != nil {
		log.Fatal(err)
	}
	server := &http.Server{Addr: net.JoinHostPort("127.0.0.1", fixturePort()), Handler: handler}
	go func() {
		log.Printf("synthetic Codex Web Go fixture at http://%s", server.Addr)
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatal(err)
		}
	}()
	stop, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	<-stop.Done()
	_ = server.Shutdown(context.Background())
}

func fixturePort() string {
	if port := os.Getenv("BROWSER_FIXTURE_PORT"); port != "" {
		return port
	}
	return "4186"
}

func fakeAppServer(w http.ResponseWriter, r *http.Request) {
	upgrader := websocket.Upgrader{}
	connection, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer connection.Close()
	for {
		kind, raw, err := connection.ReadMessage()
		if err != nil {
			return
		}
		if kind != websocket.TextMessage {
			continue
		}
		var request struct {
			ID     json.RawMessage `json:"id"`
			Method string          `json:"method"`
		}
		if json.Unmarshal(raw, &request) != nil || len(request.ID) == 0 {
			continue
		}
		result := json.RawMessage(`{}`)
		if request.Method == "thread/list" || request.Method == "thread/turns/list" || request.Method == "thread/items/list" {
			result = json.RawMessage(`{"data":[],"nextCursor":null}`)
		} else if request.Method == "model/list" {
			result = json.RawMessage(`{"data":[{"model":"gpt-6-astra"}],"nextCursor":null}`)
		}
		response, _ := json.Marshal(map[string]any{"id": request.ID, "result": result})
		if connection.WriteMessage(websocket.TextMessage, response) != nil {
			return
		}
	}
}
