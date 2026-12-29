// Package soundpreferences persists the single instance-wide sound-notification opt-in.
package soundpreferences

import (
	"context"
	"database/sql"
	"errors"
	"net/url"
	"os"
	"path/filepath"

	"github.com/jad21/codex-remote/internal/models"
	_ "github.com/mattn/go-sqlite3"
)

// Preference aliases the typed contract shared with the HTTP adapter.
type Preference = models.SoundPreference

// Store owns an independent SQLite file so sound settings never alter pins.sqlite3.
type Store struct{ directory, path string }

var _ models.SoundPreferenceStore = (*Store)(nil)

// New requires an absolute state directory and delays filesystem access until use.
func New(directory string) (*Store, error) {
	if !filepath.IsAbs(directory) {
		return nil, errors.New("CODEX_WEB_STATE_DIR must be absolute")
	}
	directory = filepath.Clean(directory)
	return &Store{directory: directory, path: filepath.Join(directory, "sound-preferences.sqlite3")}, nil
}

// Path returns the dedicated database path for permission and isolation checks.
func (s *Store) Path() string { return s.path }

// Get returns false when no preference has been saved yet.
func (s *Store) Get() (Preference, error) {
	db, err := s.open()
	if err != nil {
		return Preference{}, err
	}
	defer db.Close()
	var value int
	err = db.QueryRow("SELECT enabled FROM sound_preference WHERE id = 1").Scan(&value)
	if err != nil {
		return Preference{}, err
	}
	return Preference{Enabled: value == 1}, nil
}

// Set atomically replaces the single instance-wide preference.
func (s *Store) Set(preference Preference) (Preference, error) {
	db, err := s.open()
	if err != nil {
		return Preference{}, err
	}
	defer db.Close()
	value := 0
	if preference.Enabled {
		value = 1
	}
	if _, err := db.Exec("UPDATE sound_preference SET enabled = ? WHERE id = 1", value); err != nil {
		return Preference{}, err
	}
	return Preference{Enabled: value == 1}, nil
}

// Volumes returns durable independent levels, defaulting to the previous full volume.
func (s *Store) Volumes() (models.SoundVolumes, error) {
	db, err := s.open()
	if err != nil {
		return models.SoundVolumes{}, err
	}
	defer db.Close()
	var result models.SoundVolumes
	err = db.QueryRow("SELECT completed, question FROM sound_volume WHERE id = 1").Scan(&result.Completed, &result.Question)
	return result, err
}

// SetVolume changes one level atomically without modifying the other or the opt-in.
func (s *Store) SetVolume(kind models.SoundKind, volume int) (models.SoundVolumes, error) {
	if volume < 0 || volume > 100 {
		return models.SoundVolumes{}, errors.New("volume must be between 0 and 100")
	}
	var column string
	switch kind {
	case models.SoundCompleted:
		column = "completed"
	case models.SoundQuestion:
		column = "question"
	default:
		return models.SoundVolumes{}, errors.New("unknown sound kind")
	}
	db, err := s.open()
	if err != nil {
		return models.SoundVolumes{}, err
	}
	defer db.Close()
	var result models.SoundVolumes
	err = db.QueryRow("UPDATE sound_volume SET "+column+" = ? WHERE id = 1 RETURNING completed, question", volume).Scan(&result.Completed, &result.Question)
	return result, err
}

func (s *Store) open() (*sql.DB, error) {
	if err := os.MkdirAll(s.directory, 0o700); err != nil {
		return nil, err
	}
	if err := os.Chmod(s.directory, 0o700); err != nil {
		return nil, err
	}
	dsn := (&url.URL{Scheme: "file", Path: s.path}).String() + "?_busy_timeout=10000&_journal_mode=WAL"
	db, err := sql.Open("sqlite3", dsn)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err := db.ExecContext(context.Background(), "CREATE TABLE IF NOT EXISTS sound_preference (id INTEGER PRIMARY KEY CHECK (id = 1), enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)))"); err != nil {
		_ = db.Close()
		return nil, err
	}
	if _, err := db.ExecContext(context.Background(), "INSERT OR IGNORE INTO sound_preference (id, enabled) VALUES (1, 0)"); err != nil {
		_ = db.Close()
		return nil, err
	}
	// La tabla separada preserva las preferencias existentes sin migración destructiva.
	if _, err := db.ExecContext(context.Background(), "CREATE TABLE IF NOT EXISTS sound_volume (id INTEGER PRIMARY KEY CHECK (id = 1), completed INTEGER NOT NULL CHECK (completed BETWEEN 0 AND 100), question INTEGER NOT NULL CHECK (question BETWEEN 0 AND 100))"); err != nil {
		_ = db.Close()
		return nil, err
	}
	if _, err := db.ExecContext(context.Background(), "INSERT OR IGNORE INTO sound_volume (id, completed, question) VALUES (1, 100, 100)"); err != nil {
		_ = db.Close()
		return nil, err
	}
	// El tema comparte la base de preferencias sin alterar las tablas de sonido.
	if _, err := db.ExecContext(context.Background(), "CREATE TABLE IF NOT EXISTS theme_preference (id INTEGER PRIMARY KEY CHECK (id = 1), theme TEXT NOT NULL)"); err != nil {
		_ = db.Close()
		return nil, err
	}
	if err := os.Chmod(s.path, 0o600); err != nil {
		_ = db.Close()
		return nil, err
	}
	return db, nil
}
