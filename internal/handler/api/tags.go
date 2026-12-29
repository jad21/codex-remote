// Objetivo: exponer el catálogo compartido con escrituras revisionadas y difusión tras commit.
package api

import (
	"errors"
	"net/http"
	"sort"

	"github.com/jad21/codex-remote/internal/models"
	protocol "github.com/jad21/codex-remote/internal/protocol/gen/codexweb/v1"
	"github.com/jad21/codex-remote/internal/repository/tags"
)

const maxTagsPerConversation = 500

func (s service) getTags(w http.ResponseWriter, _ *http.Request) {
	snapshot, err := s.tags.Snapshot()
	if err != nil {
		responseError(w, http.StatusServiceUnavailable, "Conversation tags could not be loaded")
		return
	}
	writeTagsSnapshot(w, snapshot, 0)
}

func (s service) createTag(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.TagCreateRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid tag request")
		return
	}
	snapshot, err := s.tags.Create(request.GetName(), request.GetColor(), request.GetStoreId(), request.GetRevision())
	if !writeTagError(w, err) {
		s.broadcastTags(snapshot)
		writeTagsSnapshot(w, snapshot, 0)
	}
}

func (s service) updateTag(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.TagUpdateRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid tag request")
		return
	}
	snapshot, err := s.tags.Update(request.GetId(), request.GetName(), request.GetColor(), request.GetStoreId(), request.GetRevision())
	if !writeTagError(w, err) {
		s.broadcastTags(snapshot)
		writeTagsSnapshot(w, snapshot, 0)
	}
}

func (s service) deleteTag(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.TagDeleteRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid tag deletion request")
		return
	}
	snapshot, removed, err := s.tags.Delete(request.GetId(), request.GetStoreId(), request.GetRevision(), int(request.GetExpectedAssignments()))
	if !writeTagError(w, err) {
		s.broadcastTags(snapshot)
		writeTagsSnapshot(w, snapshot, uint32(removed))
	}
}

func (s service) assignTags(w http.ResponseWriter, r *http.Request) {
	request := new(protocol.ThreadTagsRequest)
	if err := readProtoRequest(r, request, 1<<20); err != nil {
		writeProtoRequestError(w, err, "Invalid conversation tag assignment")
		return
	}
	if len(request.GetTagIds()) > maxTagsPerConversation {
		responseError(w, http.StatusBadRequest, "Too many conversation tags")
		return
	}
	snapshot, err := s.tags.Assign(request.GetThreadId(), request.GetTagIds(), request.GetStoreId(), request.GetRevision())
	if !writeTagError(w, err) {
		s.broadcastTags(snapshot)
		writeTagsSnapshot(w, snapshot, 0)
	}
}

func writeTagError(w http.ResponseWriter, err error) bool {
	if err == nil {
		return false
	}
	switch {
	case errors.Is(err, tags.ErrRevisionConflict), errors.Is(err, tags.ErrDeletionImpactChanged), errors.Is(err, tags.ErrTagDuplicate):
		responseError(w, http.StatusConflict, "Conversation tags changed; reload the latest catalog and retry")
	case errors.Is(err, tags.ErrTagNotFound):
		responseError(w, http.StatusNotFound, "Conversation tag was not found")
	case errors.Is(err, tags.ErrTagInvalid):
		responseError(w, http.StatusBadRequest, "Tag name, color, ID, or assignment is invalid")
	default:
		responseError(w, http.StatusServiceUnavailable, "Conversation tags could not be saved")
	}
	return true
}

func writeTagsSnapshot(w http.ResponseWriter, snapshot tags.Snapshot, affected uint32) {
	response := &protocol.TagsResponse{StoreId: snapshot.StoreID, Revision: snapshot.Revision, AffectedConversations: affected}
	for _, tag := range snapshot.Tags {
		response.Tags = append(response.Tags, &protocol.TagInfo{Id: tag.ID, Name: tag.Name, Color: tag.Color})
	}
	threadIDs := make([]string, 0, len(snapshot.Assignments))
	for threadID := range snapshot.Assignments {
		threadIDs = append(threadIDs, threadID)
	}
	sort.Strings(threadIDs)
	for _, threadID := range threadIDs {
		ids := snapshot.Assignments[threadID]
		response.Assignments = append(response.Assignments, &protocol.ThreadTagAssignment{ThreadId: threadID, TagIds: ids})
	}
	_ = writeProtoResponse(w, http.StatusOK, response)
}

func (s service) broadcastTags(snapshot tags.Snapshot) {
	if s.hub != nil {
		if broadcaster, ok := s.hub.(models.TagBroadcaster); ok {
			broadcaster.PublishTags(snapshot)
		}
	}
}
