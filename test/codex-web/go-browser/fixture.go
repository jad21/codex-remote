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
		AppServerURL: "ws" + strings.TrimPrefix(backend.URL, "http"), Host: "127.0.0.1", Port: fixturePort(), HistoryChunkBytes: 1_000_000,
		ChatDefaults:     map[string]string{"model": "gpt-6-astra", "effort": "medium", "serviceTier": "", "personality": "none", "summary": "auto", "approvalPolicy": "on-request", "permissions": ":workspace"},
		ShowToolActivity: true,
		AccessCode:       "000042",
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
			Params json.RawMessage `json:"params"`
		}
		if json.Unmarshal(raw, &request) != nil || len(request.ID) == 0 {
			continue
		}
		result := json.RawMessage(`{}`)
		var threadParams struct {
			ThreadID string `json:"threadId"`
		}
		_ = json.Unmarshal(request.Params, &threadParams)
		if request.Method == "collaborationMode/list" {
			result = json.RawMessage(`{"collaborationModes":[{"mode":"default"},{"mode":"plan"}]}`)
		} else if request.Method == "thread/settings/update" {
			result = json.RawMessage(`{}`)
		} else if request.Method == "thread/start" {
			result = json.RawMessage(`{"thread":{"id":"thread-mode-new","name":"Mode fixture","cwd":"/workspace","createdAt":1767225600,"turns":[]}}`)
		} else if request.Method == "turn/start" {
			result = json.RawMessage(`{"turn":{"id":"turn-mode-fixture","status":"completed","items":[]}}`)
		} else if request.Method == "thread/list" {
			result = json.RawMessage(`{"data":[{"id":"thread-fixture","name":"Browser fixture","cwd":"/workspace","createdAt":1767225600,"updatedAt":1767225600,"recencyAt":1767225600,"status":{"type":"active","activeFlags":["waitingOnUserInput"]}},{"id":"thread-other-fixture","name":"Other workspace fixture","cwd":"/workspace-other/deep","createdAt":1767225500,"updatedAt":1767225500,"recencyAt":1767225500,"status":{"type":"idle"}},{"id":"thread-unloaded-fixture","name":"Unloaded completed fixture","cwd":"/workspace-extra/proj","createdAt":1767225400,"updatedAt":1767225400,"recencyAt":1767225400,"status":{"type":"notLoaded"}}],"nextCursor":null}`)
		} else if request.Method == "thread/read" || request.Method == "thread/resume" {
			if threadParams.ThreadID == "thread-other-fixture" {
				result = json.RawMessage(`{"model":"gpt-6-astra","collaborationMode":{"mode":"plan","settings":{"model":"gpt-6-astra","reasoning_effort":"medium","developer_instructions":null}},"thread":{"id":"thread-other-fixture","name":"Other workspace fixture","cwd":"/workspace-other/deep","createdAt":1767225500,"turns":[]}}`)
			} else {
				result = json.RawMessage(`{"model":"gpt-6-astra","collaborationMode":{"mode":"default","settings":{"model":"gpt-6-astra","reasoning_effort":"medium","developer_instructions":null}},"thread":{"id":"thread-fixture","name":"Browser fixture","createdAt":1767225600,"turns":[{"id":"turn-fixture","status":"inProgress","startedAt":1767225600,"items":[{"id":"item-fixture","type":"userMessage","content":[{"type":"text","text":"fixture-history needle fixture-search"}]},{"id":"item-question","type":"agentMessage","questions":[{"id":"question-fixture","title":"Fixture question","options":[{"label":"Yes","value":"yes"}]},{"id":"question-fixture-2","title":"Second fixture question","question":"When should it happen?"}]}]}]}}`)
			}
		} else if request.Method == "thread/turns/list" {
			if threadParams.ThreadID == "thread-unloaded-fixture" {
				result = json.RawMessage(`{"data":[{"id":"unloaded-last-turn","status":"completed","items":[]}],"nextCursor":null}`)
			} else if threadParams.ThreadID == "thread-other-fixture" {
				result = json.RawMessage(`{"data":[],"nextCursor":null}`)
			} else {
				result = json.RawMessage(`{"data":[{"id":"turn-fixture","status":"inProgress","startedAt":1767225600,"items":[]}],"nextCursor":null}`)
			}
		} else if request.Method == "thread/items/list" {
			var parameters struct {
				Cursor *string `json:"cursor"`
			}
			_ = json.Unmarshal(request.Params, &parameters)
			if threadParams.ThreadID == "thread-other-fixture" {
				result = json.RawMessage(`{"data":[],"nextCursor":null}`)
			} else if parameters.Cursor != nil && *parameters.Cursor == "item-page-2" {
				result = json.RawMessage(`{"data":[{"turnId":"turn-fixture","item":{"id":"item-fixture","type":"userMessage","content":[{"type":"text","text":"fixture-history needle fixture-search"}]}}],"nextCursor":null}`)
			} else {
				result = json.RawMessage(`{"data":[{"turnId":"turn-fixture","item":{"id":"item-question","type":"agentMessage","questions":[{"id":"question-fixture","title":"Fixture question","options":[{"label":"Yes","value":"yes"}]},{"id":"question-fixture-2","title":"Second fixture question","question":"When should it happen?"}]}}],"nextCursor":"item-page-2"}`)
			}
		} else if request.Method == "model/list" {
			result = json.RawMessage(`{"data":[{"model":"gpt-6-astra"}],"nextCursor":null}`)
		}
		response, _ := json.Marshal(map[string]any{"id": request.ID, "result": result})
		if connection.WriteMessage(websocket.TextMessage, response) != nil {
			return
		}
	}
}
