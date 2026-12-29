package api

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jad21/codex-remote/internal/config"
	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/pins"
	"google.golang.org/protobuf/proto"
)

type memorySoundPreferenceStore struct {
	value   models.SoundPreference
	volumes models.SoundVolumes
	err     error
}

func (store *memorySoundPreferenceStore) Volumes() (models.SoundVolumes, error) {
	return store.volumes, store.err
}
func (store *memorySoundPreferenceStore) SetVolume(kind models.SoundKind, volume int) (models.SoundVolumes, error) {
	if store.err != nil {
		return models.SoundVolumes{}, store.err
	}
	if kind == models.SoundCompleted {
		store.volumes.Completed = volume
	} else {
		store.volumes.Question = volume
	}
	return store.volumes, nil
}

// Objetivo: aceptar únicamente niveles válidos y conservar el otro sonido independiente.
// Flujo: GET niveles → PUT de un sonido → rechazo de tipo o rango inválido.
func TestSoundVolumesHTTPContract(t *testing.T) {
	store := &memorySoundPreferenceStore{volumes: models.SoundVolumes{Completed: 100, Question: 100}}
	mux := http.NewServeMux()
	RegisterSoundPreferences(mux, store)
	get := httptest.NewRecorder()
	mux.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/preferences/sound/volume", nil))
	volumes := new(protocol.SoundVolumes)
	if err := proto.Unmarshal(get.Body.Bytes(), volumes); err != nil || get.Code != 200 || volumes.GetCompleted() != 100 || volumes.GetQuestion() != 100 {
		t.Fatalf("GET=%d %s", get.Code, get.Body)
	}
	for _, tc := range []struct {
		request *protocol.SoundVolumeRequest
		want    int
	}{
		{&protocol.SoundVolumeRequest{Kind: "question", Volume: proto.Uint32(35)}, 200},
		{&protocol.SoundVolumeRequest{Kind: "unknown", Volume: proto.Uint32(1)}, 400},
		{&protocol.SoundVolumeRequest{Kind: "completed", Volume: proto.Uint32(101)}, 400},
		{&protocol.SoundVolumeRequest{Kind: "completed"}, 400},
	} {
		req := newProtoTestRequest(t, http.MethodPut, "/api/preferences/sound/volume", tc.request)
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != tc.want {
			t.Errorf("%v: status=%d want=%d", tc.request, res.Code, tc.want)
		}
	}
	if store.volumes != (models.SoundVolumes{Completed: 100, Question: 35}) {
		t.Fatalf("independent levels=%+v", store.volumes)
	}
}

func (store *memorySoundPreferenceStore) Get() (models.SoundPreference, error) {
	return store.value, store.err
}
func (store *memorySoundPreferenceStore) Set(value models.SoundPreference) (models.SoundPreference, error) {
	if store.err != nil {
		return models.SoundPreference{}, store.err
	}
	store.value = value
	return store.value, nil
}

// Objetivo: conservar el booleano durable y validar estrictamente los contratos GET/PUT.
// ```mermaid
// flowchart LR
//
//	G[GET] --> P[preferencia actual]
//	U[PUT booleano] --> V[validar JSON exacto]
//	V --> S[guardar] --> R[estado persistido]
//
// ```
func TestSoundPreferenceGETPUTAndValidation(t *testing.T) {
	pinsStore, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	sounds := &memorySoundPreferenceStore{}
	handler, err := New(config.Settings{}, pinsStore, nil, sounds)
	if err != nil {
		t.Fatal(err)
	}
	get := httptest.NewRecorder()
	handler.ServeHTTP(get, httptest.NewRequest(http.MethodGet, "/api/preferences/sound", nil))
	got := new(protocol.SoundPreference)
	if err := proto.Unmarshal(get.Body.Bytes(), got); err != nil || get.Code != http.StatusOK || got.Enabled == nil || got.GetEnabled() {
		t.Fatalf("default GET status=%d body=%s", get.Code, get.Body)
	}
	put := newProtoTestRequest(t, http.MethodPut, "/api/preferences/sound", &protocol.SoundPreference{Enabled: proto.Bool(true)})
	updated := httptest.NewRecorder()
	handler.ServeHTTP(updated, put)
	got.Reset()
	if err := proto.Unmarshal(updated.Body.Bytes(), got); err != nil || updated.Code != http.StatusOK || got.Enabled == nil || !got.GetEnabled() || !sounds.value.Enabled {
		t.Fatalf("PUT status=%d body=%s stored=%+v", updated.Code, updated.Body, sounds.value)
	}
	for _, value := range []*protocol.SoundPreference{{}, {Enabled: proto.Bool(false)}} {
		request := newProtoTestRequest(t, http.MethodPut, "/api/preferences/sound", value)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if value.Enabled == nil && response.Code != http.StatusBadRequest || value.Enabled != nil && response.Code != http.StatusOK {
			t.Errorf("request %v status=%d", value, response.Code)
		}
	}
	jsonRequest := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", strings.NewReader(`{"enabled":true}`))
	jsonRequest.Header.Set("Content-Type", "application/json")
	jsonResponse := httptest.NewRecorder()
	handler.ServeHTTP(jsonResponse, jsonRequest)
	if jsonResponse.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("JSON fallback status=%d", jsonResponse.Code)
	}
	method := httptest.NewRecorder()
	handler.ServeHTTP(method, httptest.NewRequest(http.MethodPost, "/api/preferences/sound", nil))
	if method.Code != http.StatusMethodNotAllowed {
		t.Fatalf("POST status=%d", method.Code)
	}
}

// Objetivo: convertir fallos SQLite en error visible sin confirmar un ajuste inexistente.
// Flujo: store falla → HTTP 503 → respuesta de error, no estado exitoso.
func TestSoundPreferenceStoreFailureReturnsUnavailable(t *testing.T) {
	pinsStore, err := pins.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	handler, err := New(config.Settings{}, pinsStore, nil, &memorySoundPreferenceStore{err: errors.New("fixture persistence failure")})
	if err != nil {
		t.Fatal(err)
	}
	request := newProtoTestRequest(t, http.MethodPut, "/api/preferences/sound", &protocol.SoundPreference{Enabled: proto.Bool(true)})
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
}
