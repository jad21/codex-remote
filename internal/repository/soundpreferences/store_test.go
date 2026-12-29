package soundpreferences

import (
	"database/sql"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/jad21/codex-remote/internal/models"
)

// Objetivo: actualizar una base anterior sin borrar la preferencia ya guardada.
// Flujo: esquema antiguo habilitado → lectura de niveles → estado conservado.
func TestLegacyDatabaseKeepsEnabledAndDefaultsVolumes(t *testing.T) {
	dir := t.TempDir()
	db, err := sql.Open("sqlite3", filepath.Join(dir, "sound-preferences.sqlite3"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec("CREATE TABLE sound_preference (id INTEGER PRIMARY KEY, enabled INTEGER NOT NULL); INSERT INTO sound_preference VALUES (1, 1)"); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	store, err := New(dir)
	if err != nil {
		t.Fatal(err)
	}
	volumes, err := store.Volumes()
	if err != nil || volumes != (models.SoundVolumes{Completed: 100, Question: 100}) {
		t.Fatalf("volumes=%+v err=%v", volumes, err)
	}
	preference, err := store.Get()
	if err != nil || !preference.Enabled {
		t.Fatalf("enabled changed: %+v err=%v", preference, err)
	}
}

// Objetivo: conservar el volumen y la activación al migrar una preferencia existente.
// Flujo: base con estado previo → volúmenes por defecto → ajustes independientes → reapertura.
func TestVolumesPersistWithoutChangingEnabled(t *testing.T) {
	store, err := New(filepath.Join(t.TempDir(), "state"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Set(Preference{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	volumes, err := store.Volumes()
	if err != nil || volumes != (models.SoundVolumes{Completed: 100, Question: 100}) {
		t.Fatalf("default volumes=%+v err=%v", volumes, err)
	}
	if _, err := store.SetVolume(models.SoundCompleted, 25); err != nil {
		t.Fatal(err)
	}
	if _, err := store.SetVolume(models.SoundQuestion, 75); err != nil {
		t.Fatal(err)
	}
	reopened, err := New(store.directory)
	if err != nil {
		t.Fatal(err)
	}
	volumes, err = reopened.Volumes()
	if err != nil || volumes != (models.SoundVolumes{Completed: 25, Question: 75}) {
		t.Fatalf("reopened volumes=%+v err=%v", volumes, err)
	}
	preference, err := reopened.Get()
	if err != nil || !preference.Enabled {
		t.Fatalf("enabled changed: %+v err=%v", preference, err)
	}
	for _, invalid := range []struct {
		kind  models.SoundKind
		value int
	}{{"unknown", 20}, {models.SoundQuestion, -1}, {models.SoundCompleted, 101}} {
		if _, err := store.SetVolume(invalid.kind, invalid.value); err == nil {
			t.Fatal("invalid volume accepted")
		}
	}
}

// Objetivo: mantener la preferencia desactivada por defecto y durable entre aperturas.
// ```mermaid
// flowchart LR
//
//	A[crear store] --> D[false por defecto]
//	D --> E[guardar true]
//	E --> R[reabrir y leer true]
//
// ```
func TestPreferenceDefaultsPersistsAndReopens(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "private")
	store, err := New(dir)
	if err != nil {
		t.Fatal(err)
	}
	got, err := store.Get()
	if err != nil || got.Enabled {
		t.Fatalf("default=%+v err=%v", got, err)
	}
	if _, err := store.Set(Preference{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	reopened, err := New(dir)
	if err != nil {
		t.Fatal(err)
	}
	got, err = reopened.Get()
	if err != nil || !got.Enabled {
		t.Fatalf("reopened=%+v err=%v", got, err)
	}
	for path, want := range map[string]os.FileMode{dir: 0o700, reopened.Path(): 0o600} {
		info, err := os.Stat(path)
		if err != nil {
			t.Fatalf("stat %s: %v", path, err)
		}
		if info.Mode().Perm() != want {
			t.Fatalf("%s mode=%o, want %o", path, info.Mode().Perm(), want)
		}
	}
}

// Objetivo: serializar escrituras concurrentes y dejar una preferencia válida.
// ```mermaid
// flowchart LR
//
//	W[escrituras concurrentes] --> S[SQLite serializa]
//	S --> R[lectura booleana durable]
//
// ```
func TestConcurrentSetLeavesReadablePreference(t *testing.T) {
	store, err := New(filepath.Join(t.TempDir(), "state"))
	if err != nil {
		t.Fatal(err)
	}
	var workers sync.WaitGroup
	for i := 0; i < 16; i++ {
		workers.Add(1)
		go func(enabled bool) {
			defer workers.Done()
			if _, err := store.Set(Preference{Enabled: enabled}); err != nil {
				t.Error(err)
			}
		}(i%2 == 0)
	}
	workers.Wait()
	if _, err := store.Get(); err != nil {
		t.Fatalf("concurrent writes left unreadable preference: %v", err)
	}
}

// Objetivo: rechazar ubicaciones relativas para evitar estado fuera del directorio configurado.
// Flujo: ruta relativa → error de configuración antes de tocar disco.
func TestNewRequiresAbsoluteDirectory(t *testing.T) {
	if _, err := New("relative-state"); err == nil {
		t.Fatal("relative state directory was accepted")
	}
}

// Objetivo: compartir tema sin alterar sonido ni sobrescribir una migración ya realizada.
// Flujo: sin tema → migración → actualización → migración tardía ignorada → reapertura.
func TestThemePreferencePersistsAndMigratesOnce(t *testing.T) {
	dir := t.TempDir()
	store, err := New(dir)
	if err != nil {
		t.Fatal(err)
	}
	initial, err := store.GetTheme()
	if err != nil || initial.Theme != nil {
		t.Fatalf("initial=%+v err=%v", initial, err)
	}
	if _, err := store.Set(models.SoundPreference{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	if _, err := store.SetTheme("monokai", true); err != nil {
		t.Fatal(err)
	}
	if _, err := store.SetTheme("system", false); err != nil {
		t.Fatal(err)
	}
	result, err := store.SetTheme("dark", true)
	if err != nil || result.Theme == nil || *result.Theme != "system" {
		t.Fatalf("result=%+v err=%v", result, err)
	}
	reopened, _ := New(dir)
	saved, err := reopened.GetTheme()
	if err != nil || saved.Theme == nil || *saved.Theme != "system" {
		t.Fatalf("saved=%+v err=%v", saved, err)
	}
	sound, err := reopened.Get()
	if err != nil || !sound.Enabled {
		t.Fatalf("sound=%+v err=%v", sound, err)
	}
}
