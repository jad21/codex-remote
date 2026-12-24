package api

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jad21/remoto/internal/config"
	"github.com/jad21/remoto/internal/models"
	"github.com/jad21/remoto/internal/repository/pins"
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
	if get.Code != 200 || strings.TrimSpace(get.Body.String()) != `{"completed":100,"question":100}` {
		t.Fatalf("GET=%d %s", get.Code, get.Body)
	}
	for _, tc := range []struct {
		body string
		want int
	}{
		{`{"kind":"question","volume":35}`, 200}, {`{"kind":"unknown","volume":1}`, 400},
		{`{"kind":"completed","volume":-1}`, 400}, {`{"kind":"completed","volume":101}`, 400},
		{`{"kind":"completed","volume":1.5}`, 400}, {`{"kind":"completed"}`, 400},
	} {
		req := httptest.NewRequest(http.MethodPut, "/api/preferences/sound/volume", strings.NewReader(tc.body))
		req.Header.Set("Content-Type", "application/json")
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != tc.want {
			t.Errorf("%s: status=%d want=%d", tc.body, res.Code, tc.want)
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
	if get.Code != http.StatusOK || strings.TrimSpace(get.Body.String()) != `{"enabled":false}` {
		t.Fatalf("default GET status=%d body=%s", get.Code, get.Body)
	}
	put := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", strings.NewReader(`{"enabled":true}`))
	put.Header.Set("Content-Type", "application/json")
	updated := httptest.NewRecorder()
	handler.ServeHTTP(updated, put)
	if updated.Code != http.StatusOK || strings.TrimSpace(updated.Body.String()) != `{"enabled":true}` || !sounds.value.Enabled {
		t.Fatalf("PUT status=%d body=%s stored=%+v", updated.Code, updated.Body, sounds.value)
	}
	for _, body := range []string{`{}`, `{"enabled":"true"}`, `{"enabled":true,"other":1}`, `not-json`} {
		request := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", strings.NewReader(body))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusBadRequest {
			t.Errorf("body %q status=%d", body, response.Code)
		}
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
	request := httptest.NewRequest(http.MethodPut, "/api/preferences/sound", strings.NewReader(`{"enabled":true}`))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s", response.Code, response.Body)
	}
}
