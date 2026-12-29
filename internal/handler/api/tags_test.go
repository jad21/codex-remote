package api

import (
	"database/sql"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/pins"
	"github.com/jad21/codex-remote/internal/repository/tags"
	"google.golang.org/protobuf/proto"
)

// Objetivo: preservar tags y asignaciones compartidos tras cada cambio confirmado.
// Criterio: crear/asignar/eliminar avanza revisiones y un impacto obsoleto no borra datos.
func TestTagHTTPContractAndDeletionImpact(t *testing.T) {
	pinStore, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	tagStore, err := tags.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := NewWithTags(config.Settings{}, pinStore, nil, nil, tagStore)
	if err != nil {
		t.Fatal(err)
	}
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/tags", nil))
	initial := new(protocol.TagsResponse)
	if get.Code != http.StatusOK || proto.Unmarshal(get.Body.Bytes(), initial) != nil || initial.GetStoreId() == "" {
		t.Fatalf("initial tags status=%d body=%x", get.Code, get.Body.Bytes())
	}
	create := newProtoTestRequest(t, http.MethodPost, "/api/tags", &protocol.TagCreateRequest{
		Name: "Trabajo", Color: "#2288cc", StoreId: initial.GetStoreId(), Revision: initial.GetRevision(),
	})
	createdResponse := httptest.NewRecorder()
	handler.ServeHTTP(createdResponse, create)
	created := new(protocol.TagsResponse)
	if createdResponse.Code != http.StatusOK || proto.Unmarshal(createdResponse.Body.Bytes(), created) != nil || len(created.GetTags()) != 1 || created.GetRevision() != 1 {
		t.Fatalf("create status=%d body=%x", createdResponse.Code, createdResponse.Body.Bytes())
	}
	assign := newProtoTestRequest(t, http.MethodPut, "/api/tags/assign", &protocol.ThreadTagsRequest{
		ThreadId: "thread-a", TagIds: []string{created.GetTags()[0].GetId()}, StoreId: created.GetStoreId(), Revision: created.GetRevision(),
	})
	assignedResponse := httptest.NewRecorder()
	handler.ServeHTTP(assignedResponse, assign)
	assigned := new(protocol.TagsResponse)
	if assignedResponse.Code != http.StatusOK || proto.Unmarshal(assignedResponse.Body.Bytes(), assigned) != nil || assigned.GetRevision() != 2 || len(assigned.GetAssignments()) != 1 {
		t.Fatalf("assign status=%d body=%x", assignedResponse.Code, assignedResponse.Body.Bytes())
	}
	staleDelete := newProtoTestRequest(t, http.MethodDelete, "/api/tags", &protocol.TagDeleteRequest{
		Id: created.GetTags()[0].GetId(), StoreId: assigned.GetStoreId(), Revision: assigned.GetRevision(), ExpectedAssignments: 0,
	})
	conflict := httptest.NewRecorder()
	handler.ServeHTTP(conflict, staleDelete)
	if conflict.Code != http.StatusConflict {
		t.Fatalf("stale impact status=%d", conflict.Code)
	}
	latest := httptest.NewRecorder()
	handler.ServeHTTP(latest, httptest.NewRequest(http.MethodGet, "/api/tags", nil))
	state := new(protocol.TagsResponse)
	if latest.Code != http.StatusOK || proto.Unmarshal(latest.Body.Bytes(), state) != nil || len(state.GetTags()) != 1 || len(state.GetAssignments()) != 1 {
		t.Fatalf("stale delete mutated state: status=%d body=%x", latest.Code, latest.Body.Bytes())
	}
	delete := newProtoTestRequest(t, http.MethodDelete, "/api/tags", &protocol.TagDeleteRequest{
		Id: created.GetTags()[0].GetId(), StoreId: state.GetStoreId(), Revision: state.GetRevision(), ExpectedAssignments: 1,
	})
	deletedResponse := httptest.NewRecorder()
	handler.ServeHTTP(deletedResponse, delete)
	deleted := new(protocol.TagsResponse)
	if deletedResponse.Code != http.StatusOK || proto.Unmarshal(deletedResponse.Body.Bytes(), deleted) != nil || deleted.GetAffectedConversations() != 1 || len(deleted.GetAssignments()) != 0 {
		t.Fatalf("delete status=%d body=%x", deletedResponse.Code, deletedResponse.Body.Bytes())
	}
}

// Objetivo: simular dos dispositivos y reconexión sobre el mismo almacén del servidor.
// Criterio: cambios de A aparecen en B y asignaciones de B aparecen al recargar A.
func TestTagsAreSharedAcrossTwoHTTPClients(t *testing.T) {
	sharedDirectory := t.TempDir()
	clientAStore, err := tags.New(sharedDirectory)
	if err != nil {
		t.Fatal(err)
	}
	clientBStore, err := tags.New(sharedDirectory)
	if err != nil {
		t.Fatal(err)
	}
	pinsA, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	pinsB, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	clientA, err := NewWithTags(config.Settings{}, pinsA, nil, nil, clientAStore)
	if err != nil {
		t.Fatal(err)
	}
	clientB, err := NewWithTags(config.Settings{}, pinsB, nil, nil, clientBStore)
	if err != nil {
		t.Fatal(err)
	}
	read := func(handler http.Handler) *protocol.TagsResponse {
		t.Helper()
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/tags", nil))
		value := new(protocol.TagsResponse)
		if response.Code != http.StatusOK || proto.Unmarshal(response.Body.Bytes(), value) != nil {
			t.Fatalf("GET tags status=%d body=%x", response.Code, response.Body.Bytes())
		}
		return value
	}
	first := read(clientA)
	createdRecorder := httptest.NewRecorder()
	clientA.ServeHTTP(createdRecorder, newProtoTestRequest(t, http.MethodPost, "/api/tags", &protocol.TagCreateRequest{
		Name: "Compartido", Color: "#336699", StoreId: first.GetStoreId(), Revision: first.GetRevision(),
	}))
	created := new(protocol.TagsResponse)
	if createdRecorder.Code != http.StatusOK || proto.Unmarshal(createdRecorder.Body.Bytes(), created) != nil || len(created.GetTags()) != 1 {
		t.Fatalf("create status=%d body=%x", createdRecorder.Code, createdRecorder.Body.Bytes())
	}
	seenByB := read(clientB)
	if seenByB.GetRevision() != created.GetRevision() || len(seenByB.GetTags()) != 1 {
		t.Fatalf("client B did not observe client A: %v", seenByB)
	}
	assignedRecorder := httptest.NewRecorder()
	clientB.ServeHTTP(assignedRecorder, newProtoTestRequest(t, http.MethodPut, "/api/tags/assign", &protocol.ThreadTagsRequest{
		ThreadId: "thread-shared", TagIds: []string{created.GetTags()[0].GetId()}, StoreId: seenByB.GetStoreId(), Revision: seenByB.GetRevision(),
	}))
	if assignedRecorder.Code != http.StatusOK {
		t.Fatalf("assign status=%d body=%x", assignedRecorder.Code, assignedRecorder.Body.Bytes())
	}
	reconnectedA := read(clientA)
	if len(reconnectedA.GetAssignments()) != 1 || reconnectedA.GetAssignments()[0].GetThreadId() != "thread-shared" {
		t.Fatalf("client A did not recover client B assignment: %v", reconnectedA)
	}
}

// Objetivo: permitir borrar un tag usado por más de 500 conversaciones sin confundir límites.
// Criterio: el tope de 500 aplica solo a tags por conversación, no al impacto de borrado.
func TestTagDeleteAllowsMoreThanFiveHundredAffectedConversations(t *testing.T) {
	pinStore, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	tagStore, err := tags.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	empty, err := tagStore.Snapshot()
	if err != nil {
		t.Fatal(err)
	}
	created, err := tagStore.Create("Global", "#ffffff", empty.StoreID, empty.Revision)
	if err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite3", tagStore.Path())
	if err != nil {
		t.Fatal(err)
	}
	tx, err := db.Begin()
	if err != nil {
		_ = db.Close()
		t.Fatal(err)
	}
	for index := 0; index < 501; index++ {
		if _, err := tx.Exec("INSERT INTO thread_tags (thread_id, tag_id) VALUES (?, ?)", fmt.Sprintf("thread-%03d", index), created.Tags[0].ID); err != nil {
			_ = tx.Rollback()
			_ = db.Close()
			t.Fatal(err)
		}
	}
	if err := tx.Commit(); err != nil {
		_ = db.Close()
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	handler, err := NewWithTags(config.Settings{}, pinStore, nil, nil, tagStore)
	if err != nil {
		t.Fatal(err)
	}
	request := newProtoTestRequest(t, http.MethodDelete, "/api/tags", &protocol.TagDeleteRequest{
		Id: created.Tags[0].ID, StoreId: created.StoreID, Revision: created.Revision, ExpectedAssignments: 501,
	})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	deleted := new(protocol.TagsResponse)
	if response.Code != http.StatusOK || proto.Unmarshal(response.Body.Bytes(), deleted) != nil || deleted.GetAffectedConversations() != 501 || len(deleted.GetTags()) != 0 {
		t.Fatalf("delete status=%d affected=%d tags=%d body=%x", response.Code, deleted.GetAffectedConversations(), len(deleted.GetTags()), response.Body.Bytes())
	}
}
