package observer

import (
	"encoding/json"
	"testing"
)

func TestTrackerNotifiesOnlyNewCompletedRootTurnAfterReceiptChange(t *testing.T) {
	// Objetivo: notificar solo un turno completado nuevo con readState vigente y filiación raíz.
	// Mermaid: flowchart LR; R[revisión nueva] --> F{firstUnread turn?}; F -->|sí| T{turn completed y no visto?}; T -->|sí, raíz| N[notificar]; T -->|no| I[ignorar]
	tracker := NewTracker()
	tracker.Seed("root", ReadState{Revision: "r1", FirstUnread: &ReadPosition{Type: "turn", TurnID: "old"}}, []Turn{{ID: "old", Status: "completed"}})
	next, notify, err := tracker.Reconcile("root", ThreadLineage{Known: true}, "r2", ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "old"}}, []Turn{{ID: "new", Status: "completed"}, {ID: "old", Status: "completed"}})
	if err != nil || len(notify) != 1 || notify[0] != "new" {
		t.Fatalf("notify=%v err=%v", notify, err)
	}
	tracker.Commit("root", next)
	_, notify, err = tracker.Reconcile("root", ThreadLineage{Known: true}, "r2", ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "old"}}, []Turn{{ID: "new", Status: "completed"}, {ID: "old", Status: "completed"}})
	if err != nil || len(notify) != 0 {
		t.Fatalf("duplicate notify=%v err=%v", notify, err)
	}
}

func TestTrackerFailsClosedForManualUnreadChildRunningAndConcurrentRead(t *testing.T) {
	// Objetivo: ignorar marcas manuales, subagentes, turnos no terminales y snapshots fuera de revisión.
	// Mermaid: flowchart LR; E[evento] --> C{revision coincide?}; C -->|no| X[error]; C -->|sí| G{root + completed + turn-unread?}; G -->|no| I[sin push]
	cases := []struct {
		name      string
		lineage   ThreadLineage
		state     ReadState
		turns     []Turn
		wantError bool
	}{
		{name: "manual read", lineage: ThreadLineage{Known: true}, state: ReadState{Revision: "r2"}, turns: []Turn{{ID: "new", Status: "completed"}}},
		{name: "manual unread", lineage: ThreadLineage{Known: true}, state: ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "threadStart"}}, turns: []Turn{{ID: "new", Status: "completed"}}},
		{name: "child", lineage: ThreadLineage{Known: true, ParentID: "root"}, state: ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "new"}}, turns: []Turn{{ID: "new", Status: "completed"}}},
		{name: "unknown lineage", lineage: ThreadLineage{}, state: ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "new"}}, turns: []Turn{{ID: "new", Status: "completed"}}},
		{name: "running", lineage: ThreadLineage{Known: true}, state: ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "new"}}, turns: []Turn{{ID: "new", Status: "inProgress"}}},
		{name: "concurrent snapshot", lineage: ThreadLineage{Known: true}, state: ReadState{Revision: "r3", FirstUnread: &ReadPosition{Type: "turn", TurnID: "new"}}, turns: []Turn{{ID: "new", Status: "completed"}}, wantError: true},
	}
	for _, item := range cases {
		t.Run(item.name, func(t *testing.T) {
			tracker := NewTracker()
			tracker.Seed("thread", ReadState{Revision: "r1"}, nil)
			_, notify, err := tracker.Reconcile("thread", item.lineage, "r2", item.state, item.turns)
			if item.wantError {
				if err == nil {
					t.Fatal("expected concurrent revision error")
				}
				return
			}
			if err != nil || len(notify) != 0 {
				t.Fatalf("notify=%v err=%v", notify, err)
			}
		})
	}
}

func TestTrackerSeedsExistingHistoryWithoutNotification(t *testing.T) {
	// Objetivo: establecer línea base al arranque/reconexión sin avisar resultados históricos.
	// Mermaid: flowchart LR; B[bootstrap] --> S[sembrar revisión y turnos vistos]; S -->|sin enviar| E[esperar revisión posterior]
	tracker := NewTracker()
	tracker.Seed("root", ReadState{Revision: "r1", FirstUnread: &ReadPosition{Type: "turn", TurnID: "old"}}, []Turn{{ID: "old", Status: "completed"}})
	_, notify, err := tracker.Reconcile("root", ThreadLineage{Known: true}, "r1", ReadState{Revision: "r1", FirstUnread: &ReadPosition{Type: "turn", TurnID: "old"}}, []Turn{{ID: "old", Status: "completed"}})
	if err != nil || len(notify) != 0 {
		t.Fatalf("bootstrap notify=%v err=%v", notify, err)
	}
}

func TestTrackerNotifiesRunningTurnWhenSameIDBecomesCompleted(t *testing.T) {
	// Objetivo: detectar el cierre del turno activo aunque conserve su ID, sin redeliver al duplicar revisión.
	// Mermaid: flowchart LR; B[baseline same ID inProgress] --> E[readState nueva revision]; E --> S[snapshot same ID completed] --> N[notificar]; N -->|misma revision| D[deduplicar]
	tracker := NewTracker()
	tracker.Seed("root", ReadState{Revision: "r1"}, []Turn{{ID: "turn-current", Status: "inProgress"}})
	next, notify, err := tracker.Reconcile("root", ThreadLineage{Known: true}, "r2", ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "turn-current"}}, []Turn{{ID: "turn-current", Status: "completed"}})
	if err != nil || len(notify) != 1 || notify[0] != "turn-current" {
		t.Fatalf("transition notify=%v err=%v", notify, err)
	}
	tracker.Commit("root", next)
	_, notify, err = tracker.Reconcile("root", ThreadLineage{Known: true}, "r2", ReadState{Revision: "r2", FirstUnread: &ReadPosition{Type: "turn", TurnID: "turn-current"}}, []Turn{{ID: "turn-current", Status: "completed"}})
	if err != nil || len(notify) != 0 {
		t.Fatalf("duplicate transition notify=%v err=%v", notify, err)
	}
}

func TestParseThreadReadDistinguishesConfirmedRootFromUnknownLineage(t *testing.T) {
	// Objetivo: no interpretar la ausencia de parentThreadId como evidencia de conversación principal.
	// Mermaid: flowchart LR; FieldNull --> Root[principal confirmado]; FieldString --> Child[subagente]; FieldAbsent --> Unknown[descartar]
	cases := []struct {
		name   string
		raw    string
		known  bool
		parent string
	}{{"root", `{"thread":{"id":"r","parentThreadId":null},"readState":{"revision":"1"}}`, true, ""}, {"child", `{"thread":{"id":"c","parentThreadId":"r"},"readState":{"revision":"1"}}`, true, "r"}, {"unknown", `{"thread":{"id":"x"},"readState":{"revision":"1"}}`, false, ""}}
	for _, item := range cases {
		t.Run(item.name, func(t *testing.T) {
			lineage, _, err := parseThreadRead(json.RawMessage(item.raw))
			if err != nil || lineage.Known != item.known || lineage.ParentID != item.parent {
				t.Fatalf("lineage=%+v err=%v", lineage, err)
			}
		})
	}
}

func TestTrackerAcceptsOnlyExactLatestCompletionForUnseededRoot(t *testing.T) {
	// Objetivo: cubrir un hilo creado tras bootstrap sin avisar históricos o revisar filiación incierta.
	// Mermaid: flowchart LR; LiveEvent --> RootConfirmed --> FirstUnread[turn == último completed] --> Notify; cualquier ambigüedad --> Ignore
	tracker := NewTracker()
	state := ReadState{Revision: "r1", FirstUnread: &ReadPosition{Type: "turn", TurnID: "new"}}
	_, notify, err := tracker.Reconcile("new-thread", ThreadLineage{Known: true}, "r1", state, []Turn{{ID: "new", Status: "completed"}})
	if err != nil || len(notify) != 1 || notify[0] != "new" {
		t.Fatalf("new root notify=%v err=%v", notify, err)
	}
	tracker = NewTracker()
	state.FirstUnread.TurnID = "old"
	_, notify, err = tracker.Reconcile("unknown-old", ThreadLineage{Known: true}, "r1", state, []Turn{{ID: "new", Status: "completed"}, {ID: "old", Status: "completed"}})
	if err != nil || len(notify) != 0 {
		t.Fatalf("historical unread notify=%v err=%v", notify, err)
	}
}
