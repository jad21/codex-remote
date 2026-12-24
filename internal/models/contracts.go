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

// ThemePreference distinguishes an unset shared theme from an explicit system choice.
type ThemePreference struct {
	Theme *string `json:"theme"`
}

// ThemePreferenceStore persists a shared theme and supports race-safe initial migration.
type ThemePreferenceStore interface {
	GetTheme() (ThemePreference, error)
	SetTheme(string, bool) (ThemePreference, error)
}
