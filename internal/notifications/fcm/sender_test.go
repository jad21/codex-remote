package fcm

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/jad21/codex-remote/internal/models"
)

type fixedToken string

func (t fixedToken) AccessToken(context.Context) (string, error) { return string(t), nil }

func TestSenderSendsThreadMetadataAndHighPriorityWithoutMessageContent(t *testing.T) {
	// Objetivo: enviar título/cwd autorizados y prioridad alta, nunca contenido de conversación.
	// Mermaid: flowchart LR; E[finalización + thread/read metadata] --> P[threadId/title/cwd + high]; P --> F[FCM sin mensajes]
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.Header.Get("Authorization") != "Bearer test-access-token" {
			t.Fatalf("unexpected request: %s", r.Method)
		}
		var envelope struct {
			Message struct {
				Token   string            `json:"token"`
				Data    map[string]string `json:"data"`
				Android struct {
					Priority string `json:"priority"`
				} `json:"android"`
			} `json:"message"`
		}
		if err := json.NewDecoder(r.Body).Decode(&envelope); err != nil {
			t.Fatal(err)
		}
		if envelope.Message.Token != "fcm-test-token-0123456789" || envelope.Message.Data["threadId"] != "thread-safe-id" || envelope.Message.Data["eventType"] != "turn_completed" || envelope.Message.Data["title"] != "Build remoto" || envelope.Message.Data["body"] != "Proceso finalizado." || envelope.Message.Data["cwd"] != "/workspace/remoto" || envelope.Message.Android.Priority != "HIGH" || len(envelope.Message.Data) != 5 {
			t.Fatalf("unexpected FCM payload: %#v", envelope.Message.Data)
		}
		w.WriteHeader(http.StatusOK)
	}))
	defer server.Close()
	sender := &Sender{projectID: "remoto-android", tokens: fixedToken("test-access-token"), client: server.Client(), endpoint: server.URL}
	if err := sender.Send(context.Background(), "fcm-test-token-0123456789", models.PushNotification{ThreadID: "thread-safe-id", EventType: "turn_completed", Title: "Build remoto", Body: "Proceso finalizado.", CWD: "/workspace/remoto"}); err != nil {
		t.Fatal(err)
	}
}

func TestSenderRejectsInvalidDestinationAndThread(t *testing.T) {
	// Objetivo: rechazar destinos vacíos y referencias inválidas antes de iniciar llamadas externas.
	// Mermaid: flowchart LR; C[token + threadId] --> V{ambos válidos?}; V -->|no| E[error sin HTTP]; V -->|sí| S[enviar]
	sender := &Sender{projectID: "remoto-android", tokens: fixedToken("test-access-token"), client: http.DefaultClient, endpoint: "https://fcm.googleapis.com"}
	if err := sender.Send(context.Background(), "", models.PushNotification{ThreadID: "thread-safe-id", EventType: "turn_completed"}); err == nil {
		t.Fatal("empty FCM destination accepted")
	}
	if err := sender.Send(context.Background(), "fcm-test-token-0123456789", models.PushNotification{EventType: "turn_completed"}); err == nil {
		t.Fatal("empty thread ID accepted")
	}
	if err := sender.Send(context.Background(), "fcm-test-token-0123456789", models.PushNotification{ThreadID: "thread-safe-id", EventType: "made-up"}); err == nil {
		t.Fatal("unknown event type accepted")
	}
}
