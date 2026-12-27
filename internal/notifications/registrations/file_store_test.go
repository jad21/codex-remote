package registrations

import (
	"os"
	"path/filepath"
	"testing"
)

func TestFileStoreRegisterRemoveAndRestrictFile(t *testing.T) {
	// Objetivo: persistir los tokens compartidos necesarios para FCM sin permisos de lectura grupales.
	// Mermaid: flowchart LR; T[token válido] --> R[registrar idempotente] --> F[archivo 0600]; F --> X[revocar]
	path := filepath.Join(t.TempDir(), "tokens.json")
	store, err := NewFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Register("fcm-test-token-0123456789"); err != nil {
		t.Fatal(err)
	}
	if err := store.Register("fcm-test-token-0123456789"); err != nil {
		t.Fatal(err)
	}
	tokens, err := store.Tokens()
	if err != nil || len(tokens) != 1 {
		t.Fatalf("tokens=%d err=%v", len(tokens), err)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("token file permissions = %o", info.Mode().Perm())
	}
	if err := store.Remove("fcm-test-token-0123456789"); err != nil {
		t.Fatal(err)
	}
	tokens, err = store.Tokens()
	if err != nil || len(tokens) != 0 {
		t.Fatalf("tokens after removal=%d err=%v", len(tokens), err)
	}
}

func TestFileStoreRejectsInvalidToken(t *testing.T) {
	// Objetivo: impedir valores vacíos o excesivos antes de persistir destinos push.
	// Mermaid: flowchart LR; T[token] --> V{forma permitida?}; V -->|no| E[error]; V -->|sí| S[guardar]
	store, err := NewFileStore(filepath.Join(t.TempDir(), "tokens.json"))
	if err != nil {
		t.Fatal(err)
	}
	for _, token := range []string{"", "short", "contains space token 123", string(make([]byte, 4097))} {
		if err := store.Register(token); err == nil {
			t.Fatalf("accepted invalid token length=%d", len(token))
		}
	}
}

func TestFileStoreRestrictsExistingTokenFile(t *testing.T) {
	// Objetivo: corregir permisos heredados antes de reutilizar destinos FCM ya persistidos.
	// Mermaid: flowchart LR; E[archivo existente 0644] --> L[cargar store] --> P[archivo 0600]
	path := filepath.Join(t.TempDir(), "tokens.json")
	if err := os.WriteFile(path, []byte(`[]`), 0o644); err != nil {
		t.Fatal(err)
	}
	store, err := NewFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Tokens(); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("existing token file permissions = %o", info.Mode().Perm())
	}
}

func TestFileStoreAcceptsOpaqueTokenCharacters(t *testing.T) {
	// Objetivo: tratar FCM como token opaco y no asumir un alfabeto no documentado.
	// Mermaid: flowchart LR; T[token con / + =] --> B[validar tamaño y controles] --> S[persistir literal]
	store, err := NewFileStore(filepath.Join(t.TempDir(), "tokens.json"))
	if err != nil {
		t.Fatal(err)
	}
	token := "fcm/token+with=opaque-1234567890"
	if err := store.Register(token); err != nil {
		t.Fatal(err)
	}
	tokens, err := store.Tokens()
	if err != nil || len(tokens) != 1 || tokens[0] != token {
		t.Fatalf("opaque token was not preserved: count=%d err=%v", len(tokens), err)
	}
}

func TestReadOnlyStoreSeesRegistrationsWrittenByAnotherInstance(t *testing.T) {
	// Objetivo: mantener visible al observador un token agregado desde la API tras iniciar el proceso.
	// Mermaid: flowchart LR; O[observador inicia] --> A[API registra token]; A --> R[store Tokens refresca archivo] --> F[destino disponible]
	path := filepath.Join(t.TempDir(), "tokens.json")
	apiStore, err := NewFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	observerStore, err := NewFileStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if err := apiStore.Register("fcm/token+with=opaque-1234567890"); err != nil {
		t.Fatal(err)
	}
	tokens, err := observerStore.Tokens()
	if err != nil || len(tokens) != 1 {
		t.Fatalf("observer tokens=%d err=%v", len(tokens), err)
	}
}
