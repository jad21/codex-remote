package access

import (
	"net/netip"
	"strings"
	"testing"
)

// Objetivo: enlazar QR, código y puerto mediante un fragmento que no viaja en HTTP.
// Flujo: dirección + puerto + código -> URL con fragmento -> QR que codifica la URL.
// ```mermaid
// flowchart LR
// A[Dirección] --> D[URL]
// B[Código] --> D
// C[Puerto] --> D
// D --> E[QR]
// ```
func TestBuildAnnouncementUsesSelectedAddressAndPort(t *testing.T) {
	got, err := BuildAnnouncement(Candidate{IP: netip.MustParseAddr("192.0.2.8")}, "4176", "000042")
	if err != nil {
		t.Fatal(err)
	}
	if got.URL != "http://192.0.2.8:4176/#code=000042" || got.Code != "000042" || !strings.Contains(got.QR, "█") {
		t.Fatalf("unexpected announcement: URL=%q code=%q QR-empty=%t", got.URL, got.Code, got.QR == "")
	}
}

// Objetivo: impedir que un anuncio ambiguo o malformado llegue al QR.
func TestBuildAnnouncementRejectsInvalidPortAndCode(t *testing.T) {
	candidate := Candidate{IP: netip.MustParseAddr("127.0.0.1")}
	for _, item := range []struct{ port, code string }{{"0", "123456"}, {"70000", "123456"}, {"4176", "12345"}, {"4176", "12x456"}} {
		if _, err := BuildAnnouncement(candidate, item.port, item.code); err == nil {
			t.Fatalf("accepted port=%q code=%q", item.port, item.code)
		}
	}
}
