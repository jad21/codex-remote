// Package models owns typed contracts shared across Codex Web transport and domains.
package models

import (
	"context"
	"encoding/json"
)

// AppServerEndpoint describes either the configured remote WebSocket or local socket.
type AppServerEndpoint struct{ URL, Token, Socket string }

// AppServerClient represents one initialized RPC connection to the external daemon.
type AppServerClient interface {
	Call(context.Context, string, json.RawMessage) (json.RawMessage, error)
	Close() error
}

// AppServerConnector opens initialized clients with a named protocol identity.
type AppServerConnector interface {
	Open(context.Context, AppServerEndpoint, string, string) (AppServerClient, string, error)
}

// PinSnapshot is the stable JSON state shared by tabs and persistent storage.
type PinSnapshot struct {
	StoreID   string   `json:"storeId"`
	Revision  int64    `json:"revision"`
	ThreadIDs []string `json:"threadIds"`
}

// PinStore preserves pin decisions and revision metadata.
type PinStore interface {
	Snapshot([]string, map[string]bool) (PinSnapshot, error)
}

// PinBroadcaster publishes snapshots to all connected browsers.
type PinBroadcaster interface {
	PublishPins(PinSnapshot)
}

// Tag is a user-defined conversation label with a stable identifier and validated color.
type Tag struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

// TagsSnapshot is the complete server-shared catalog and thread assignment state.
type TagsSnapshot struct {
	StoreID     string              `json:"storeId"`
	Revision    int64               `json:"revision"`
	Tags        []Tag               `json:"tags"`
	Assignments map[string][]string `json:"assignments"`
}

// TagStore provides revision-checked atomic changes to the shared tag catalog.
type TagStore interface {
	Snapshot() (TagsSnapshot, error)
	Create(string, string, string, int64) (TagsSnapshot, error)
	Update(string, string, string, string, int64) (TagsSnapshot, error)
	Delete(string, string, int64, int) (TagsSnapshot, int, error)
	Assign(string, []string, string, int64) (TagsSnapshot, error)
}

// TagBroadcaster publishes committed catalog snapshots to connected browsers.
type TagBroadcaster interface {
	PublishTags(TagsSnapshot)
}

// SoundPreference is the instance-wide opt-in for sound notifications.
type SoundPreference struct {
	Enabled bool `json:"enabled"`
}

// SoundVolumes defines independent percentages for the two notification sounds.
type SoundVolumes struct {
	Completed int `json:"completed"`
	Question  int `json:"question"`
}

// SoundKind identifies an existing notification resource.
type SoundKind string

const (
	SoundCompleted SoundKind = "completed"
	SoundQuestion  SoundKind = "question"
)

// SoundPreferenceStore persists one instance-wide sound setting independently from pins.
type SoundPreferenceStore interface {
	Get() (SoundPreference, error)
	Set(SoundPreference) (SoundPreference, error)
	Volumes() (SoundVolumes, error)
	SetVolume(SoundKind, int) (SoundVolumes, error)
}

// PushRegistrationStore persists shared Android FCM installation targets without user ownership.
type PushRegistrationStore interface {
	Register(token string) error
	Remove(token string) error
	Tokens() ([]string, error)
}

const PushEventTurnCompleted = "turn_completed"

// PushNotification contains a confirmed event and non-message display metadata only.
type PushNotification struct {
	ThreadID  string
	EventType string
	Title     string
	Body      string
	CWD       string
}

// PushSender sends one confirmed terminal conversation notification to an installation.
type PushSender interface {
	Send(context.Context, string, PushNotification) error
}

// ThemePreference distinguishes an unset shared theme from an explicit system choice.
type ThemePreference struct {
	Theme *string `json:"theme"`
}

// ThemePreferenceStore persists a shared theme and supports race-safe initial migration.
type ThemePreferenceStore interface {
	GetTheme() (ThemePreference, error)
	SetTheme(string, bool) (ThemePreference, error)
}
