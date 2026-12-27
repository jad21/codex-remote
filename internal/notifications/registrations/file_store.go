// Package registrations owns secret FCM installation destinations on the server.
package registrations

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"unicode"
	"unicode/utf8"
)

type fileStore struct {
	mu     sync.Mutex
	path   string
	tokens map[string]struct{}
}

// NewFileStore loads the private, durable token set without exposing token values.
func NewFileStore(path string) (*fileStore, error) {
	if !filepath.IsAbs(path) {
		return nil, errors.New("FCM registration path must be absolute")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, errors.New("prepare FCM registration store")
	}
	if err := os.Chmod(filepath.Dir(path), 0o700); err != nil {
		return nil, errors.New("restrict FCM registration directory")
	}
	s := &fileStore{path: path, tokens: make(map[string]struct{})}
	info, err := os.Lstat(path)
	if err == nil {
		if !info.Mode().IsRegular() {
			return nil, errors.New("FCM registration store must be a regular file")
		}
		if err := os.Chmod(path, 0o600); err != nil {
			return nil, errors.New("restrict FCM registration file")
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return nil, errors.New("inspect FCM registration store")
	}
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return s, nil
	}
	if err != nil {
		return nil, errors.New("read FCM registrations")
	}
	var saved []string
	if err := json.Unmarshal(data, &saved); err != nil {
		return nil, errors.New("FCM registration store is invalid")
	}
	for _, token := range saved {
		if !validToken(token) {
			return nil, errors.New("FCM registration store contains an invalid token")
		}
		s.tokens[token] = struct{}{}
	}
	return s, nil
}

// Register adds one FCM destination idempotently; token material is never logged.
func (s *fileStore) Register(token string) error {
	if !validToken(token) {
		return errors.New("invalid FCM registration token")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.tokens[token]; ok {
		return nil
	}
	s.tokens[token] = struct{}{}
	if err := s.save(); err != nil {
		delete(s.tokens, token)
		return err
	}
	return nil
}

// Remove revokes one installation and is safe to repeat.
func (s *fileStore) Remove(token string) error {
	if !validToken(token) {
		return errors.New("invalid FCM registration token")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.tokens[token]; !ok {
		return nil
	}
	delete(s.tokens, token)
	if err := s.save(); err != nil {
		s.tokens[token] = struct{}{}
		return err
	}
	return nil
}

// Tokens returns a deterministic snapshot for delivery; callers must not log it.
func (s *fileStore) Tokens() ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	data, err := os.ReadFile(s.path)
	if errors.Is(err, os.ErrNotExist) {
		s.tokens = make(map[string]struct{})
	} else if err != nil {
		return nil, errors.New("read FCM registrations")
	} else {
		var saved []string
		if err := json.Unmarshal(data, &saved); err != nil {
			return nil, errors.New("FCM registration store is invalid")
		}
		fresh := make(map[string]struct{}, len(saved))
		for _, token := range saved {
			if !ValidToken(token) {
				return nil, errors.New("FCM registration store contains an invalid token")
			}
			fresh[token] = struct{}{}
		}
		s.tokens = fresh
	}
	result := make([]string, 0, len(s.tokens))
	for token := range s.tokens {
		result = append(result, token)
	}
	sort.Strings(result)
	return result, nil
}

func (s *fileStore) save() error {
	if err := os.MkdirAll(filepath.Dir(s.path), 0o700); err != nil {
		return errors.New("prepare FCM registration store")
	}
	if err := os.Chmod(filepath.Dir(s.path), 0o700); err != nil {
		return errors.New("restrict FCM registration directory")
	}
	tokens := make([]string, 0, len(s.tokens))
	for token := range s.tokens {
		tokens = append(tokens, token)
	}
	sort.Strings(tokens)
	data, err := json.Marshal(tokens)
	if err != nil {
		return errors.New("encode FCM registration store")
	}
	temporary, err := os.CreateTemp(filepath.Dir(s.path), ".fcm-registrations-*")
	if err != nil {
		return errors.New("prepare FCM registration file")
	}
	name := temporary.Name()
	defer os.Remove(name)
	if err := temporary.Chmod(0o600); err != nil {
		_ = temporary.Close()
		return errors.New("restrict FCM registration file")
	}
	if _, err := temporary.Write(data); err != nil {
		_ = temporary.Close()
		return errors.New("write FCM registration file")
	}
	if err := temporary.Sync(); err != nil {
		_ = temporary.Close()
		return errors.New("sync FCM registration file")
	}
	if err := temporary.Close(); err != nil {
		return errors.New("close FCM registration file")
	}
	if err := os.Rename(name, s.path); err != nil {
		return errors.New("replace FCM registration file")
	}
	return nil
}

func validToken(token string) bool {
	return ValidToken(token)
}

// ValidToken validates only opaque token size, UTF-8, whitespace and controls.
func ValidToken(token string) bool {
	if len(token) < 16 || len(token) > 4096 || !utf8.ValidString(token) || strings.TrimSpace(token) != token {
		return false
	}
	for _, r := range token {
		if unicode.IsControl(r) || unicode.IsSpace(r) {
			return false
		}
	}
	return true
}
