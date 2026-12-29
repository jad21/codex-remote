// Package tags persists the shared Codex Web tag catalog and conversation assignments.
package tags

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/jad21/codex-remote/internal/models"
	_ "github.com/mattn/go-sqlite3"
)

var (
	ErrRevisionConflict      = errors.New("tag catalog revision conflict")
	ErrTagInvalid            = errors.New("invalid tag")
	ErrTagDuplicate          = errors.New("tag name already exists")
	ErrTagNotFound           = errors.New("tag not found")
	ErrDeletionImpactChanged = errors.New("tag deletion impact changed")
	validColor               = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)
)

const maxTags = 500

// Snapshot aliases the shared browser-facing tag contract.
type Snapshot = models.TagsSnapshot

// Store owns a private SQLite database for tags and assignments.
type Store struct{ directory, path string }

// New validates the state directory without creating it before the first operation.
func New(directory string) (*Store, error) {
	if !filepath.IsAbs(directory) {
		return nil, errors.New("CODEX_WEB_STATE_DIR must be absolute")
	}
	directory = filepath.Clean(directory)
	return &Store{directory: directory, path: filepath.Join(directory, "tags.sqlite3")}, nil
}

// Path returns the stable location of the catalog database.
func (s *Store) Path() string { return s.path }

// Snapshot returns the complete shared state in deterministic order.
func (s *Store) Snapshot() (models.TagsSnapshot, error) {
	db, err := s.open()
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	defer db.Close()
	tx, err := db.BeginTx(context.Background(), nil)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	defer tx.Rollback()
	if err := initialize(tx); err != nil {
		return models.TagsSnapshot{}, err
	}
	snapshot, err := readSnapshot(tx)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	if err := tx.Commit(); err != nil {
		return models.TagsSnapshot{}, fmt.Errorf("commit tag snapshot: %w", err)
	}
	if err := os.Chmod(s.path, 0o600); err != nil {
		return models.TagsSnapshot{}, err
	}
	return snapshot, nil
}

// Create adds a unique tag only when the caller's catalog revision is current.
func (s *Store) Create(name, color, storeID string, revision int64) (models.TagsSnapshot, error) {
	name, color, err := validateTag(name, color)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	return s.mutate(storeID, revision, func(tx *sql.Tx) error {
		var count int
		if err := tx.QueryRow("SELECT count(*) FROM tags").Scan(&count); err != nil {
			return err
		}
		if count >= maxTags {
			return ErrTagInvalid
		}
		if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM tags WHERE lower(name) = lower(?))", name).Scan(&count); err != nil {
			return err
		}
		if count != 0 {
			return ErrTagDuplicate
		}
		_, err := tx.Exec("INSERT INTO tags (tag_id, name, color) VALUES (lower(hex(randomblob(16))), ?, ?)", name, color)
		return err
	})
}

// Update changes a tag's visible name/color without changing assignments.
func (s *Store) Update(id, name, color, storeID string, revision int64) (models.TagsSnapshot, error) {
	name, color, err := validateTag(name, color)
	if err != nil || !validID(id) {
		return models.TagsSnapshot{}, ErrTagInvalid
	}
	return s.mutate(storeID, revision, func(tx *sql.Tx) error {
		var duplicate int
		if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM tags WHERE lower(name) = lower(?) AND tag_id != ?)", name, id).Scan(&duplicate); err != nil {
			return err
		}
		if duplicate != 0 {
			return ErrTagDuplicate
		}
		result, err := tx.Exec("UPDATE tags SET name = ?, color = ? WHERE tag_id = ?", name, color, id)
		if err != nil {
			return err
		}
		count, err := result.RowsAffected()
		if err != nil {
			return err
		}
		if count == 0 {
			return ErrTagNotFound
		}
		return nil
	})
}

// Delete removes a tag and its links only when the confirmed impact still matches.
func (s *Store) Delete(id, storeID string, revision int64, expectedAssignments int) (models.TagsSnapshot, int, error) {
	if !validID(id) || expectedAssignments < 0 {
		return models.TagsSnapshot{}, 0, ErrTagInvalid
	}
	var removed int
	snapshot, err := s.mutate(storeID, revision, func(tx *sql.Tx) error {
		var exists int
		if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM tags WHERE tag_id = ?)", id).Scan(&exists); err != nil {
			return err
		}
		if exists == 0 {
			return ErrTagNotFound
		}
		if err := tx.QueryRow("SELECT count(DISTINCT thread_id) FROM thread_tags WHERE tag_id = ?", id).Scan(&removed); err != nil {
			return err
		}
		if removed != expectedAssignments {
			return ErrDeletionImpactChanged
		}
		if _, err := tx.Exec("DELETE FROM thread_tags WHERE tag_id = ?", id); err != nil {
			return err
		}
		_, err := tx.Exec("DELETE FROM tags WHERE tag_id = ?", id)
		return err
	})
	return snapshot, removed, err
}

// Assign replaces one conversation's tag set atomically at the supplied revision.
func (s *Store) Assign(threadID string, tagIDs []string, storeID string, revision int64) (models.TagsSnapshot, error) {
	if !validThreadID(threadID) || len(tagIDs) > maxTags {
		return models.TagsSnapshot{}, ErrTagInvalid
	}
	ids := append([]string(nil), tagIDs...)
	sort.Strings(ids)
	for i, id := range ids {
		if !validID(id) || i > 0 && id == ids[i-1] {
			return models.TagsSnapshot{}, ErrTagInvalid
		}
	}
	return s.mutate(storeID, revision, func(tx *sql.Tx) error {
		for _, id := range ids {
			var exists int
			if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM tags WHERE tag_id = ?)", id).Scan(&exists); err != nil {
				return err
			}
			if exists == 0 {
				return ErrTagNotFound
			}
		}
		if _, err := tx.Exec("DELETE FROM thread_tags WHERE thread_id = ?", threadID); err != nil {
			return err
		}
		for _, id := range ids {
			if _, err := tx.Exec("INSERT INTO thread_tags (thread_id, tag_id) VALUES (?, ?)", threadID, id); err != nil {
				return err
			}
		}
		return nil
	})
}

// mutate validates optimistic concurrency and advances the shared revision only on change.
func (s *Store) mutate(storeID string, revision int64, change func(*sql.Tx) error) (models.TagsSnapshot, error) {
	db, err := s.open()
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	defer db.Close()
	tx, err := db.BeginTx(context.Background(), nil)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	defer tx.Rollback()
	if err := initialize(tx); err != nil {
		return models.TagsSnapshot{}, err
	}
	var currentID string
	var currentRevision int64
	if err := tx.QueryRow("SELECT store_id, revision FROM metadata WHERE id = 1").Scan(&currentID, &currentRevision); err != nil {
		return models.TagsSnapshot{}, err
	}
	if storeID == "" || storeID != currentID || revision != currentRevision {
		return models.TagsSnapshot{}, ErrRevisionConflict
	}
	before, err := readSnapshot(tx)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	if err := change(tx); err != nil {
		return models.TagsSnapshot{}, err
	}
	after, err := readSnapshot(tx)
	if err != nil {
		return models.TagsSnapshot{}, err
	}
	if !sameState(before, after) {
		if _, err := tx.Exec("UPDATE metadata SET revision = revision + 1 WHERE id = 1"); err != nil {
			return models.TagsSnapshot{}, err
		}
		after.Revision++
	}
	if err := tx.Commit(); err != nil {
		return models.TagsSnapshot{}, fmt.Errorf("commit tag change: %w", err)
	}
	if err := os.Chmod(s.path, 0o600); err != nil {
		return models.TagsSnapshot{}, err
	}
	return after, nil
}

// open creates only this store's private directory and SQLite file.
func (s *Store) open() (*sql.DB, error) {
	if err := os.MkdirAll(s.directory, 0o700); err != nil {
		return nil, err
	}
	fileURL := (&url.URL{Scheme: "file", Path: s.path}).String() + "?_busy_timeout=10000&_txlock=immediate"
	db, err := sql.Open("sqlite3", fileURL)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if err := os.Chmod(s.path, 0o600); err != nil && !errors.Is(err, os.ErrNotExist) {
		_ = db.Close()
		return nil, err
	}
	return db, nil
}

// initialize applies the minimal schema and creates stable store metadata once.
func initialize(tx *sql.Tx) error {
	for _, statement := range []string{
		"CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK (id = 1), store_id TEXT NOT NULL, revision INTEGER NOT NULL)",
		"CREATE TABLE IF NOT EXISTS tags (tag_id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, color TEXT NOT NULL)",
		"CREATE TABLE IF NOT EXISTS thread_tags (thread_id TEXT NOT NULL, tag_id TEXT NOT NULL REFERENCES tags(tag_id) ON DELETE CASCADE, PRIMARY KEY(thread_id, tag_id))",
		"CREATE INDEX IF NOT EXISTS thread_tags_by_tag ON thread_tags(tag_id, thread_id)",
		"INSERT OR IGNORE INTO metadata VALUES (1, lower(hex(randomblob(16))), 0)",
	} {
		if _, err := tx.Exec(statement); err != nil {
			return err
		}
	}
	return nil
}

// readSnapshot builds an ordered, complete view inside the caller's transaction.
func readSnapshot(tx *sql.Tx) (models.TagsSnapshot, error) {
	var snapshot models.TagsSnapshot
	snapshot.Assignments = make(map[string][]string)
	if err := tx.QueryRow("SELECT store_id, revision FROM metadata WHERE id = 1").Scan(&snapshot.StoreID, &snapshot.Revision); err != nil {
		return snapshot, err
	}
	rows, err := tx.Query("SELECT tag_id, name, color FROM tags ORDER BY lower(name), tag_id")
	if err != nil {
		return snapshot, err
	}
	for rows.Next() {
		var tag models.Tag
		if err := rows.Scan(&tag.ID, &tag.Name, &tag.Color); err != nil {
			rows.Close()
			return snapshot, err
		}
		snapshot.Tags = append(snapshot.Tags, tag)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return snapshot, err
	}
	if err := rows.Close(); err != nil {
		return snapshot, err
	}
	rows, err = tx.Query("SELECT thread_id, tag_id FROM thread_tags ORDER BY thread_id, tag_id")
	if err != nil {
		return snapshot, err
	}
	for rows.Next() {
		var threadID, tagID string
		if err := rows.Scan(&threadID, &tagID); err != nil {
			rows.Close()
			return snapshot, err
		}
		snapshot.Assignments[threadID] = append(snapshot.Assignments[threadID], tagID)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return snapshot, err
	}
	if err := rows.Close(); err != nil {
		return snapshot, err
	}
	if snapshot.Tags == nil {
		snapshot.Tags = []models.Tag{}
	}
	return snapshot, nil
}

// validateTag normalizes surrounding whitespace and enforces picker-compatible colors.
func validateTag(name, color string) (string, string, error) {
	name = strings.TrimSpace(name)
	color = strings.ToUpper(strings.TrimSpace(color))
	if name == "" || utf8.RuneCountInString(name) > 48 || strings.ContainsRune(name, '\x00') || !validColor.MatchString(color) {
		return "", "", ErrTagInvalid
	}
	return name, color, nil
}

func validID(value string) bool {
	if len(value) != 32 {
		return false
	}
	for _, character := range value {
		if !(character >= '0' && character <= '9' || character >= 'a' && character <= 'f') {
			return false
		}
	}
	return true
}

func validThreadID(value string) bool {
	if value == "" || utf8.RuneCountInString(value) > 256 || strings.TrimSpace(value) != value {
		return false
	}
	for _, character := range value {
		if character < 0x20 {
			return false
		}
	}
	return true
}

func sameState(left, right models.TagsSnapshot) bool {
	if len(left.Tags) != len(right.Tags) || len(left.Assignments) != len(right.Assignments) {
		return false
	}
	for index := range left.Tags {
		if left.Tags[index] != right.Tags[index] {
			return false
		}
	}
	for threadID, ids := range left.Assignments {
		other, exists := right.Assignments[threadID]
		if !exists || len(ids) != len(other) {
			return false
		}
		for index := range ids {
			if ids[index] != other[index] {
				return false
			}
		}
	}
	return true
}

var _ models.TagStore = (*Store)(nil)
