// Objetivo: enviar avisos FCM HTTP v1 sin incluir contenido de conversaciones.
package fcm

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/jad21/codex-remote/internal/models"
	"github.com/jad21/codex-remote/internal/notifications/registrations"
)

const (
	defaultFCMEndpoint = "https://fcm.googleapis.com/v1/projects/"
	tokenEndpoint      = "https://oauth2.googleapis.com/token"
	fcmScope           = "https://www.googleapis.com/auth/firebase.messaging"
)

type accessTokenSource interface {
	AccessToken(context.Context) (string, error)
}

type Sender struct {
	projectID string
	tokens    accessTokenSource
	client    *http.Client
	endpoint  string
}

type serviceAccountFile struct {
	ProjectID   string `json:"project_id"`
	ClientEmail string `json:"client_email"`
	PrivateKey  string `json:"private_key"`
	TokenURI    string `json:"token_uri"`
}

// New loads service-account credentials from a server-only file; it never logs credential material.
func New(projectID, credentialPath string) (*Sender, error) {
	if projectID == "" || credentialPath == "" {
		return nil, errors.New("FCM project and credential path are required")
	}
	data, err := os.ReadFile(credentialPath)
	if err != nil {
		return nil, errors.New("FCM service-account credentials are unavailable")
	}
	var account serviceAccountFile
	if err := json.Unmarshal(data, &account); err != nil {
		return nil, errors.New("FCM service-account credentials are invalid")
	}
	if account.ProjectID != projectID || account.ClientEmail == "" || account.PrivateKey == "" {
		return nil, errors.New("FCM service-account credentials do not match the configured project")
	}
	if account.TokenURI == "" {
		account.TokenURI = tokenEndpoint
	}
	if err := validateHTTPS(account.TokenURI); err != nil {
		return nil, errors.New("FCM token endpoint must use HTTPS")
	}
	key, err := parsePrivateKey(account.PrivateKey)
	if err != nil {
		return nil, errors.New("FCM service-account key is invalid")
	}
	return &Sender{projectID: projectID, tokens: &jwtTokenSource{email: account.ClientEmail, key: key, endpoint: account.TokenURI, client: &http.Client{Timeout: 15 * time.Second}}, client: &http.Client{Timeout: 15 * time.Second}, endpoint: defaultFCMEndpoint + url.PathEscape(projectID) + "/messages:send"}, nil
}

// Send includes only the thread reference and bounded thread display metadata, never message content.
func (s *Sender) Send(ctx context.Context, token string, notification models.PushNotification) error {
	if !registrations.ValidToken(token) || notification.ThreadID == "" || len(notification.ThreadID) > 256 || strings.ContainsAny(notification.ThreadID, "\r\n\x00") || notification.EventType != models.PushEventTurnCompleted {
		return errors.New("invalid FCM destination or thread ID")
	}
	if s.tokens == nil || s.client == nil || s.projectID == "" {
		return errors.New("FCM sender is not configured")
	}
	access, err := s.tokens.AccessToken(ctx)
	if err != nil {
		return errors.New("FCM authorization failed")
	}
	data := map[string]string{"threadId": notification.ThreadID}
	data["eventType"] = notification.EventType
	if body := safeDisplayMetadata(notification.Body, 256); body != "" {
		data["body"] = body
	} else {
		return errors.New("push event body is required")
	}
	if title := safeDisplayMetadata(notification.Title, 256); title != "" {
		data["title"] = title
	}
	if cwd := safeDisplayMetadata(notification.CWD, 1024); cwd != "" {
		data["cwd"] = cwd
	}
	body, err := json.Marshal(map[string]any{"message": map[string]any{
		"token":   token,
		"data":    data,
		"android": map[string]string{"priority": "HIGH"},
	}})
	if err != nil {
		return errors.New("encode FCM message")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, s.endpoint, strings.NewReader(string(body)))
	if err != nil {
		return errors.New("create FCM request")
	}
	request.Header.Set("Authorization", "Bearer "+access)
	request.Header.Set("Content-Type", "application/json")
	response, err := s.client.Do(request)
	if err != nil {
		return errors.New("FCM request failed")
	}
	defer response.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(response.Body, 4096))
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return fmt.Errorf("FCM request returned HTTP %d", response.StatusCode)
	}
	return nil
}

func safeDisplayMetadata(value string, limit int) string {
	value = strings.TrimSpace(value)
	var result strings.Builder
	for _, r := range value {
		if unicode.IsControl(r) {
			continue
		}
		if result.Len()+len(string(r)) > limit {
			break
		}
		result.WriteRune(r)
	}
	return strings.TrimSpace(result.String())
}

type jwtTokenSource struct {
	email    string
	key      *rsa.PrivateKey
	endpoint string
	client   *http.Client
	mu       sync.Mutex
	token    string
	expires  time.Time
}

func (s *jwtTokenSource) AccessToken(ctx context.Context) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.token != "" && time.Until(s.expires) > time.Minute {
		return s.token, nil
	}
	now := time.Now()
	header, _ := json.Marshal(map[string]string{"alg": "RS256", "typ": "JWT"})
	claims, _ := json.Marshal(map[string]any{"iss": s.email, "scope": fcmScope, "aud": s.endpoint, "iat": now.Unix(), "exp": now.Add(time.Hour).Unix()})
	unsigned := base64.RawURLEncoding.EncodeToString(header) + "." + base64.RawURLEncoding.EncodeToString(claims)
	digest := sha256.Sum256([]byte(unsigned))
	signature, err := rsa.SignPKCS1v15(rand.Reader, s.key, crypto.SHA256, digest[:])
	if err != nil {
		return "", errors.New("sign FCM authorization assertion")
	}
	assertion := unsigned + "." + base64.RawURLEncoding.EncodeToString(signature)
	form := url.Values{"grant_type": {"urn:ietf:params:oauth:grant-type:jwt-bearer"}, "assertion": {assertion}}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, s.endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return "", errors.New("create FCM authorization request")
	}
	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	response, err := s.client.Do(request)
	if err != nil {
		return "", errors.New("request FCM authorization token")
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return "", errors.New("FCM authorization endpoint rejected credentials")
	}
	var value struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int64  `json:"expires_in"`
	}
	decoder := json.NewDecoder(io.LimitReader(response.Body, 16<<10))
	if err := decoder.Decode(&value); err != nil || value.AccessToken == "" || value.ExpiresIn <= 0 {
		return "", errors.New("FCM authorization response is invalid")
	}
	s.token, s.expires = value.AccessToken, now.Add(time.Duration(value.ExpiresIn)*time.Second)
	return s.token, nil
}

func parsePrivateKey(value string) (*rsa.PrivateKey, error) {
	block, _ := pem.Decode([]byte(value))
	if block == nil {
		return nil, errors.New("missing PEM block")
	}
	parsed, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err == nil {
		key, ok := parsed.(*rsa.PrivateKey)
		if !ok {
			return nil, errors.New("service-account key is not RSA")
		}
		return key, nil
	}
	key, legacyErr := x509.ParsePKCS1PrivateKey(block.Bytes)
	if legacyErr != nil {
		return nil, errors.New("invalid RSA private key")
	}
	return key, nil
}

func validateHTTPS(raw string) error {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return errors.New("endpoint must be HTTPS")
	}
	if parsed.User != nil {
		return errors.New("endpoint userinfo is not permitted")
	}
	return nil
}
