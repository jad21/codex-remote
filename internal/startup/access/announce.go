package access

import (
	"errors"
	"fmt"
	"net/url"
	"strconv"

	qrcode "github.com/skip2/go-qrcode"
)

// Announcement is the address, one-time startup code, and terminal QR.
type Announcement struct {
	URL  string
	Code string
	QR   string
}

// BuildAnnouncement forms the exact URL represented in the terminal QR.
func BuildAnnouncement(candidate Candidate, port string, code string) (Announcement, error) {
	portNumber, err := strconv.Atoi(port)
	if err != nil || portNumber < 1 || portNumber > 65535 {
		return Announcement{}, errors.New("invalid access port")
	}
	if len(code) != 6 {
		return Announcement{}, errors.New("access code must contain six digits")
	}
	for _, char := range code {
		if char < '0' || char > '9' {
			return Announcement{}, errors.New("access code must contain six digits")
		}
	}
	base := url.URL{Scheme: "http", Host: fmt.Sprintf("%s:%d", candidate.IP, portNumber), Path: "/"}
	base.Fragment = "code=" + code
	announcement := Announcement{URL: base.String(), Code: code}
	encoded, err := qrcode.New(base.String(), qrcode.Medium)
	if err != nil {
		return announcement, errors.New("generate access QR")
	}
	announcement.QR = encoded.ToSmallString(false)
	return announcement, nil
}
