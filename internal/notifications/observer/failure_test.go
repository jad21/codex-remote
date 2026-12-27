package observer

import (
	"errors"
	"testing"
)

func TestFailureCategoryIsUsefulAndNeverEchoesErrorText(t *testing.T) {
	// Objetivo: clasificar causas operativas sin filtrar identificadores, credenciales o payloads.
	cases := []struct {
		err  error
		want string
	}{
		{errors.New("app-server does not provide readable thread state"), "baseline"},
		{errors.New("observer connection closed"), "connection"},
		{errors.New("FCM request returned HTTP 401"), "fcm_send"},
		{errors.New("unexpected error token-secret thread-private"), "unspecified"},
	}
	for _, item := range cases {
		if got := FailureCategory(item.err); got != item.want {
			t.Fatalf("category=%q want=%q", got, item.want)
		}
	}
}
