package tags

import (
	"errors"
	"os"
	"reflect"
	"testing"
)

// Objetivo: fijar el contrato del catálogo y la asignación compartidos desde la primera escritura.
// Criterio: IDs estables, orden determinista, mutaciones idempotentes y revisión por cambio real.
func TestCatalogAndAssignmentsAreRevisioned(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	empty, err := store.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(store.Path())
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("database mode/stat=%v err=%v", info, err)
	}
	created, err := store.Create("Trabajo", "#2288cc", empty.StoreID, empty.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if created.Revision != empty.Revision+1 || len(created.Tags) != 1 || created.Tags[0].Name != "Trabajo" {
		t.Fatalf("create snapshot=%#v", created)
	}
	assigned, err := store.Assign("thread-a", []string{created.Tags[0].ID}, created.StoreID, created.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(assigned.Assignments["thread-a"], []string{created.Tags[0].ID}) || assigned.Revision != created.Revision+1 {
		t.Fatalf("assignment snapshot=%#v", assigned)
	}
	unchanged, err := store.Assign("thread-a", []string{created.Tags[0].ID}, assigned.StoreID, assigned.Revision)
	if err != nil || unchanged.Revision != assigned.Revision {
		t.Fatalf("idempotent assignment snapshot=%#v err=%v", unchanged, err)
	}
}

// Objetivo: evitar que una pestaña obsoleta borre o sobrescriba cambios hechos desde otro dispositivo.
// Criterio: revisiones y storeId obsoletos se rechazan sin mutar el estado actual.
func TestStaleRevisionCannotOverwriteAnotherDevice(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	base, err := store.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	current, err := store.Create("A", "#336699", base.StoreID, base.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Create("B", "#996633", base.StoreID, base.Revision); !errors.Is(err, ErrRevisionConflict) {
		t.Fatalf("stale create error=%v", err)
	}
	after, err := store.Snapshot()
	if err != nil || after.Revision != current.Revision || len(after.Tags) != 1 {
		t.Fatalf("stale mutation changed state: snapshot=%#v err=%v", after, err)
	}
}

// Objetivo: validar datos de tags y conservar un catálogo inequívoco.
// Criterio: nombres/colores inválidos y nombres duplicados no crean filas ni avanzan revisión.
func TestCreateRejectsInvalidAndDuplicateTags(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	base, err := store.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	for _, pair := range [][2]string{{" ", "#336699"}, {"válido", "rojo"}} {
		if _, err := store.Create(pair[0], pair[1], base.StoreID, base.Revision); !errors.Is(err, ErrTagInvalid) {
			t.Fatalf("Create(%q, %q) error=%v", pair[0], pair[1], err)
		}
	}
	current, err := store.Create("Trabajo", "#2288cc", base.StoreID, base.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.Create("trabajo", "#2288cc", current.StoreID, current.Revision); !errors.Is(err, ErrTagDuplicate) {
		t.Fatalf("duplicate create error=%v", err)
	}
}

// Objetivo: editar la ficha de un tag sin tocar las relaciones con sus conversaciones.
// Criterio: nombre y color se normalizan, el ID se conserva y el cambio avanza una revisión.
func TestUpdatePreservesStableIDAndAssignments(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	base, err := store.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	created, err := store.Create("Trabajo", "#2288cc", base.StoreID, base.Revision)
	if err != nil {
		t.Fatal(err)
	}
	assigned, err := store.Assign("thread-a", []string{created.Tags[0].ID}, created.StoreID, created.Revision)
	if err != nil {
		t.Fatal(err)
	}
	updated, err := store.Update(created.Tags[0].ID, "  Urgente  ", "#ffffff", assigned.StoreID, assigned.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if updated.Revision != assigned.Revision+1 || updated.Tags[0].ID != created.Tags[0].ID || updated.Tags[0].Name != "Urgente" || updated.Tags[0].Color != "#FFFFFF" || len(updated.Assignments["thread-a"]) != 1 {
		t.Fatalf("updated snapshot=%#v", updated)
	}
}

// Objetivo: proteger la confirmación de borrado si otro cliente asigna el tag mientras se confirma.
// Criterio: conteo de impacto obsoleto falla y no elimina el tag ni sus asignaciones.
func TestDeleteRequiresCurrentImpactCount(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	base, err := store.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	created, err := store.Create("Trabajo", "#2288cc", base.StoreID, base.Revision)
	if err != nil {
		t.Fatal(err)
	}
	assigned, err := store.Assign("thread-a", []string{created.Tags[0].ID}, created.StoreID, created.Revision)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := store.Delete(created.Tags[0].ID, assigned.StoreID, assigned.Revision, 0); !errors.Is(err, ErrDeletionImpactChanged) {
		t.Fatalf("stale impact error=%v", err)
	}
	latest, err := store.Snapshot()
	if err != nil || len(latest.Tags) != 1 || len(latest.Assignments["thread-a"]) != 1 {
		t.Fatalf("delete was not atomic: snapshot=%#v err=%v", latest, err)
	}
}
