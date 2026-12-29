package soundpreferences

import (
	"database/sql"
	"errors"
	"regexp"

	"github.com/jad21/codex-remote/internal/models"
)

var themeID = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,39}$`)
var _ models.ThemePreferenceStore = (*Store)(nil)

// GetTheme returns an unset preference until a user chooses or migrates one.
func (s *Store) GetTheme() (models.ThemePreference, error) {
	db, err := s.open()
	if err != nil {
		return models.ThemePreference{}, err
	}
	defer db.Close()
	var id string
	err = db.QueryRow("SELECT theme FROM theme_preference WHERE id = 1").Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return models.ThemePreference{}, nil
	}
	if err != nil {
		return models.ThemePreference{}, err
	}
	return models.ThemePreference{Theme: &id}, nil
}

// SetTheme atomically preserves an existing shared choice during legacy migration.
func (s *Store) SetTheme(id string, onlyIfAbsent bool) (models.ThemePreference, error) {
	if !themeID.MatchString(id) {
		return models.ThemePreference{}, errors.New("invalid theme id")
	}
	db, err := s.open()
	if err != nil {
		return models.ThemePreference{}, err
	}
	defer db.Close()
	query := "INSERT INTO theme_preference (id, theme) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET theme = excluded.theme"
	if onlyIfAbsent {
		query = "INSERT OR IGNORE INTO theme_preference (id, theme) VALUES (1, ?)"
	}
	if _, err = db.Exec(query, id); err != nil {
		return models.ThemePreference{}, err
	}
	var saved string
	if err = db.QueryRow("SELECT theme FROM theme_preference WHERE id = 1").Scan(&saved); err != nil {
		return models.ThemePreference{}, err
	}
	return models.ThemePreference{Theme: &saved}, nil
}
