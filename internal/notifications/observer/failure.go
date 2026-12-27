package observer

import (
	"errors"
	"strings"
)

// FailureCategory reports a bounded stage only; it never returns the original error text.
func FailureCategory(err error) string {
	if err == nil {
		return "none"
	}
	message := strings.ToLower(err.Error())
	switch {
	case strings.Contains(message, "initialize"):
		return "initialize"
	case strings.Contains(message, "thread/list"), strings.Contains(message, "thread list"), strings.Contains(message, "readable thread state"):
		return "baseline"
	case strings.Contains(message, "thread/readstate"):
		return "read_state_event"
	case strings.Contains(message, "thread/read"):
		return "thread_read"
	case strings.Contains(message, "turn summaries"), strings.Contains(message, "thread/turns/list"):
		return "turns_list"
	case errors.Is(err, errPushDestinations), strings.Contains(message, "push destinations"):
		return "registrations"
	case strings.Contains(message, "fcm"):
		return "fcm_send"
	case strings.Contains(message, "connection"):
		return "connection"
	default:
		return "unspecified"
	}
}
