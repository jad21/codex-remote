package pins

import (
	"fmt"
	"os"
	"reflect"
	"sync"
	"testing"
)

// Objetivo: preservar storeId, revisión, importación idempotente y desanclado explícito.
// Flujo: vacío → import legacy → revisión 1 → unpin → revisión 2 sin ID en snapshot.
func TestSnapshotKeepsPinRevisionAndExplicitUnpin(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	first, err := store.Snapshot([]string{"thread-a"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(first.ThreadIDs) != 1 || first.ThreadIDs[0] != "thread-a" || first.Revision != 1 || first.StoreID == "" {
		t.Fatalf("first=%#v", first)
	}
	second, err := store.Snapshot([]string{"thread-a"}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if second.Revision != first.Revision || second.StoreID != first.StoreID {
		t.Fatalf("idempotent import changed metadata: %#v", second)
	}
	third, err := store.Snapshot(nil, map[string]bool{"thread-a": false})
	if err != nil {
		t.Fatal(err)
	}
	if third.Revision != 2 || len(third.ThreadIDs) != 0 || third.StoreID != first.StoreID {
		t.Fatalf("unpin=%#v", third)
	}
	info, err := os.Stat(store.Path())
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Fatalf("database mode=%o", info.Mode().Perm())
	}
}

// Objetivo: asegurar que escrituras concurrentes desde pestañas/servidores no reemplacen pins ajenos.
// Criterio: cada transacción agrega su ID, revisiones no se pierden y una importación no revive un unpin.
func TestConcurrentSnapshotsMergeAndPreserveUnpins(t *testing.T) {
	store, err := New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	var group sync.WaitGroup
	errors := make(chan error, 20)
	for index := 0; index < 20; index++ {
		group.Add(1)
		go func(index int) {
			defer group.Done()
			_, callErr := store.Snapshot(nil, map[string]bool{fmt.Sprintf("thread-%02d", index): true})
			if callErr != nil {
				errors <- callErr
			}
		}(index)
	}
	group.Wait()
	close(errors)
	for err := range errors {
		t.Fatal(err)
	}
	snapshot, err := store.Snapshot(nil, map[string]bool{"thread-00": false})
	if err != nil {
		t.Fatal(err)
	}
	if len(snapshot.ThreadIDs) != 19 || snapshot.Revision != 21 {
		t.Fatalf("snapshot=%#v", snapshot)
	}
	if imported, err := store.Snapshot([]string{"thread-00"}, nil); err != nil || !reflect.DeepEqual(imported.ThreadIDs, snapshot.ThreadIDs) {
		t.Fatalf("stale import resurrected unpin: snapshot=%#v err=%v", imported, err)
	}
}
