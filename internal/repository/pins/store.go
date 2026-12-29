// Package pins preserves the SQLite snapshot and revision contract shared by browser tabs.
package pins

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"sort"

	"github.com/jad21/codex-remote/internal/models"
	_ "github.com/mattn/go-sqlite3"
)

// Snapshot aliases the shared browser-facing pin contract.
type Snapshot = models.PinSnapshot

// Store owns one absolute directory containing pins.sqlite3.
type Store struct{ directory, path string }

// New validates a private-state location without creating it until first use.
func New(directory string) (*Store, error) {
	if !filepath.IsAbs(directory) {
		return nil, errors.New("CODEX_WEB_STATE_DIR must be absolute")
	}
	return &Store{directory: filepath.Clean(directory), path: filepath.Join(filepath.Clean(directory), "pins.sqlite3")}, nil
}

// Path returns the stable SQLite path for diagnostics and migration checks.
func (s *Store) Path() string { return s.path }

// Snapshot imports legacy IDs without overwriting explicit pin/unpin decisions.
func (s *Store) Snapshot(imports []string, changes map[string]bool) (Snapshot, error) {
	if err := os.MkdirAll(s.directory, 0o700); err != nil {
		return Snapshot{}, err
	}
	fileURL := (&url.URL{Scheme: "file", Path: s.path}).String() + "?_busy_timeout=10000&_txlock=immediate"
	db, err := sql.Open("sqlite3", fileURL)
	if err != nil {
		return Snapshot{}, err
	}
	defer db.Close()
	db.SetMaxOpenConns(1)
	if err := os.Chmod(s.path, 0o600); err != nil && !errors.Is(err, os.ErrNotExist) {
		return Snapshot{}, err
	}
	ctx := context.Background()
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Snapshot{}, err
	}
	defer tx.Rollback()
	statements := []string{
		"CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK (id = 1), store_id TEXT, revision INTEGER)",
		"CREATE TABLE IF NOT EXISTS pins (thread_id TEXT PRIMARY KEY, pinned INTEGER NOT NULL)",
	}
	for _, statement := range statements {
		if _, err := tx.ExecContext(ctx, statement); err != nil {
			return Snapshot{}, err
		}
	}
	_, err = tx.ExecContext(ctx, "INSERT OR IGNORE INTO metadata VALUES (1, lower(hex(randomblob(16))), 0)")
	if err != nil {
		return Snapshot{}, err
	}
	changed := false
	for _, threadID := range imports {
		result, err := tx.ExecContext(ctx, "INSERT OR IGNORE INTO pins VALUES (?, 1)", threadID)
		if err != nil {
			return Snapshot{}, err
		}
		count, _ := result.RowsAffected()
		changed = changed || count > 0
	}
	keys := make([]string, 0, len(changes))
	for key := range changes {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, threadID := range keys {
		pinned := 0
		if changes[threadID] {
			pinned = 1
		}
		result, err := tx.ExecContext(ctx, "INSERT INTO pins VALUES (?, ?) ON CONFLICT(thread_id) DO UPDATE SET pinned = excluded.pinned WHERE pinned != excluded.pinned", threadID, pinned)
		if err != nil {
			return Snapshot{}, err
		}
		count, _ := result.RowsAffected()
		changed = changed || count > 0
	}
	if changed {
		if _, err := tx.ExecContext(ctx, "UPDATE metadata SET revision = revision + 1 WHERE id = 1"); err != nil {
			return Snapshot{}, err
		}
	}
	var snapshot Snapshot
	if err := tx.QueryRowContext(ctx, "SELECT store_id, revision FROM metadata WHERE id = 1").Scan(&snapshot.StoreID, &snapshot.Revision); err != nil {
		return Snapshot{}, err
	}
	rows, err := tx.QueryContext(ctx, "SELECT thread_id FROM pins WHERE pinned = 1 ORDER BY thread_id")
	if err != nil {
		return Snapshot{}, err
	}
	for rows.Next() {
		var threadID string
		if err := rows.Scan(&threadID); err != nil {
			rows.Close()
			return Snapshot{}, err
		}
		snapshot.ThreadIDs = append(snapshot.ThreadIDs, threadID)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return Snapshot{}, err
	}
	_ = rows.Close()
	if snapshot.ThreadIDs == nil {
		snapshot.ThreadIDs = []string{}
	}
	if err := tx.Commit(); err != nil {
		return Snapshot{}, fmt.Errorf("commit pin snapshot: %w", err)
	}
	if err := os.Chmod(s.path, 0o600); err != nil {
		return Snapshot{}, err
	}
	return snapshot, nil
}

var _ models.PinStore = (*Store)(nil)
