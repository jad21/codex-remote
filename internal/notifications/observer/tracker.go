// Objetivo: reconciliar señales readState sin convertir marcas manuales ni actividad de subagentes en avisos.
package observer

import "errors"

type ReadPosition struct {
	Type   string `json:"type"`
	TurnID string `json:"turnId,omitempty"`
}
type ReadState struct {
	Revision    string        `json:"revision"`
	FirstUnread *ReadPosition `json:"firstUnread"`
}
type Turn struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}
type ThreadLineage struct {
	Known    bool
	ParentID string
}

type checkpoint struct {
	revision string
	statuses map[string]string
}

// Tracker keeps only opaque revisions and turn IDs; it never stores conversation content.
type Tracker struct{ threads map[string]checkpoint }

func NewTracker() *Tracker { return &Tracker{threads: make(map[string]checkpoint)} }

// Seed establishes a no-notification baseline during startup or reconnection.
func (t *Tracker) Seed(threadID string, state ReadState, turns []Turn) {
	t.threads[threadID] = checkpoint{revision: state.Revision, statuses: turnStatuses(turns)}
}

// Reconcile requires the event revision to match read-only thread/read evidence.
func (t *Tracker) Reconcile(threadID string, lineage ThreadLineage, eventRevision string, state ReadState, turns []Turn) (checkpoint, []string, error) {
	if threadID == "" || eventRevision == "" || state.Revision == "" {
		return checkpoint{}, nil, errors.New("observer evidence omitted thread or revision")
	}
	if eventRevision != state.Revision {
		return checkpoint{}, nil, errors.New("observer readState changed during reconciliation")
	}
	previous, exists := t.threads[threadID]
	if !exists {
		next := checkpoint{revision: state.Revision, statuses: turnStatuses(turns)}
		if lineage.Known && lineage.ParentID == "" && state.FirstUnread != nil && state.FirstUnread.Type == "turn" && len(turns) > 0 {
			latest := turns[0]
			if latest.ID == state.FirstUnread.TurnID && latest.Status == "completed" {
				return next, []string{latest.ID}, nil
			}
		}
		return next, nil, nil
	}
	if previous.revision == eventRevision {
		return previous, nil, nil
	}
	next := checkpoint{revision: state.Revision, statuses: turnStatuses(turns)}
	if !lineage.Known || lineage.ParentID != "" || state.FirstUnread == nil || state.FirstUnread.Type != "turn" || state.FirstUnread.TurnID == "" {
		return next, nil, nil
	}
	firstUnreadIsCompleted := false
	for _, turn := range turns {
		if turn.ID == state.FirstUnread.TurnID && turn.Status == "completed" {
			firstUnreadIsCompleted = true
			break
		}
	}
	if !firstUnreadIsCompleted {
		return next, nil, nil
	}
	var notify []string
	for _, turn := range turns {
		if turn.ID == "" || turn.Status != "completed" {
			continue
		}
		if previous.statuses[turn.ID] != "completed" {
			notify = append(notify, turn.ID)
		}
	}
	return next, notify, nil
}

// Commit advances a checkpoint only after caller accepts the resulting notification work.
func (t *Tracker) Commit(threadID string, value checkpoint) { t.threads[threadID] = value }

func turnStatuses(turns []Turn) map[string]string {
	result := make(map[string]string, len(turns))
	for _, turn := range turns {
		if turn.ID != "" {
			result[turn.ID] = turn.Status
		}
	}
	return result
}
