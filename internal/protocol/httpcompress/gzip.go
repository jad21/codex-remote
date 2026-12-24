// Package httpcompress conditionally compresses Protobuf responses without buffering streams.
package httpcompress

import (
	"compress/gzip"
	"io"
	"net/http"
	"strconv"
	"strings"
)

const smallResponseThreshold = 512

// Wrap gzip-compresses only Protobuf responses; other MIME types pass through unchanged.
func Wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		wrapped := &responseWriter{ResponseWriter: writer, acceptGzip: acceptsGzip(request.Header.Get("Accept-Encoding"))}
		next.ServeHTTP(wrapped, request)
		wrapped.finish()
	})
}

// Serve applies the same negotiation to one framework-managed response.
func Serve(writer http.ResponseWriter, request *http.Request, handler func(http.ResponseWriter)) {
	Wrap(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { handler(w) })).ServeHTTP(writer, request)
}

type responseWriter struct {
	http.ResponseWriter
	acceptGzip  bool
	status      int
	started     bool
	gzip        *gzip.Writer
	buffer      []byte
	passthrough bool
	err         error
}

func (writer *responseWriter) WriteHeader(status int) {
	if writer.started || writer.status != 0 {
		return
	}
	writer.status = status
}

func (writer *responseWriter) Write(data []byte) (int, error) {
	if writer.err != nil {
		return 0, writer.err
	}
	if !writer.started {
		if writer.status == 0 {
			writer.status = http.StatusOK
		}
		if !writer.compressible() {
			writer.startIdentity()
		}
	}
	if writer.gzip != nil {
		count, err := writer.gzip.Write(data)
		writer.err = err
		return count, err
	}
	if writer.passthrough {
		return writer.ResponseWriter.Write(data)
	}
	if len(writer.buffer)+len(data) <= smallResponseThreshold {
		writer.buffer = append(writer.buffer, data...)
		return len(data), nil
	}
	writer.startGzip()
	if err := writer.writeBuffered(); err != nil {
		return 0, err
	}
	count, err := writer.gzip.Write(data)
	writer.err = err
	return count, err
}

func (writer *responseWriter) Flush() {
	if !writer.started {
		if writer.status == 0 {
			writer.status = http.StatusOK
		}
		if writer.compressible() {
			writer.startGzip()
		} else {
			writer.startIdentity()
		}
	}
	if writer.gzip != nil {
		if err := writer.writeBuffered(); err == nil {
			writer.err = writer.gzip.Flush()
		}
	}
	if flusher, ok := writer.ResponseWriter.(http.Flusher); ok {
		flusher.Flush()
	}
}

func (writer *responseWriter) finish() {
	if writer.gzip != nil {
		if err := writer.writeBuffered(); err != nil {
			return
		}
		writer.err = writer.gzip.Close()
		return
	}
	if !writer.started {
		if writer.status == 0 {
			writer.status = http.StatusOK
		}
		if writer.compressible() && len(writer.buffer) > smallResponseThreshold {
			writer.startGzip()
			if writer.writeBuffered() == nil {
				writer.err = writer.gzip.Close()
			}
			return
		}
		writer.startIdentity()
	}
	if len(writer.buffer) > 0 {
		_, _ = writer.ResponseWriter.Write(writer.buffer)
		writer.buffer = nil
	}
}

func (writer *responseWriter) writeBuffered() error {
	if writer.err != nil {
		return writer.err
	}
	if len(writer.buffer) == 0 || writer.gzip == nil {
		return nil
	}
	_, writer.err = writer.gzip.Write(writer.buffer)
	writer.buffer = nil
	return writer.err
}

func (writer *responseWriter) compressible() bool {
	if !writer.acceptGzip || writer.status == http.StatusNoContent || writer.status == http.StatusNotModified {
		return false
	}
	return isProtobuf(writer.Header().Get("Content-Type"))
}

func (writer *responseWriter) startIdentity() {
	if writer.started {
		return
	}
	writer.started = true
	if isProtobuf(writer.Header().Get("Content-Type")) {
		addVary(writer.Header(), "Accept-Encoding")
	}
	writer.ResponseWriter.WriteHeader(writer.status)
	writer.passthrough = true
}

func (writer *responseWriter) startGzip() {
	if writer.started {
		return
	}
	writer.started = true
	addVary(writer.Header(), "Accept-Encoding")
	writer.Header().Set("Content-Encoding", "gzip")
	writer.Header().Del("Content-Length")
	writer.ResponseWriter.WriteHeader(writer.status)
	writer.gzip = gzip.NewWriter(writer.ResponseWriter)
}

func isProtobuf(contentType string) bool {
	mediaType := strings.ToLower(strings.TrimSpace(strings.SplitN(contentType, ";", 2)[0]))
	return mediaType == "application/protobuf" || mediaType == "application/protobuf-delimited"
}

func acceptsGzip(value string) bool {
	for _, item := range strings.Split(value, ",") {
		parts := strings.Split(strings.TrimSpace(item), ";")
		if !strings.EqualFold(strings.TrimSpace(parts[0]), "gzip") {
			continue
		}
		for _, parameter := range parts[1:] {
			key, quality, found := strings.Cut(strings.TrimSpace(parameter), "=")
			if found && strings.EqualFold(key, "q") {
				value, err := strconv.ParseFloat(strings.TrimSpace(quality), 64)
				return err == nil && value > 0 && value <= 1
			}
		}
		return true
	}
	return false
}

func addVary(header http.Header, token string) {
	for _, existing := range header.Values("Vary") {
		for _, value := range strings.Split(existing, ",") {
			if strings.EqualFold(strings.TrimSpace(value), token) {
				return
			}
		}
	}
	header.Add("Vary", token)
}

var _ io.Writer = (*responseWriter)(nil)
var _ http.Flusher = (*responseWriter)(nil)
