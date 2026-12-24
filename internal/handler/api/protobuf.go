// Objetivo: centralizar el transporte binario Protobuf para APIs estructuradas.
package api

import (
	"errors"
	"io"
	"mime"
	"net/http"

	"google.golang.org/protobuf/proto"
)

const (
	protoMediaType       = "application/protobuf"
	protoStreamMediaType = "application/protobuf-delimited"
)

var (
	errProtoContentType = errors.New("expected application/protobuf")
	errProtoMalformed   = errors.New("invalid Protobuf request")
	errProtoTooLarge    = errors.New("Protobuf request body too large")
)

func readProtoRequest(request *http.Request, message proto.Message, maxBytes int64) error {
	mediaType, _, err := mime.ParseMediaType(request.Header.Get("Content-Type"))
	if err != nil || mediaType != protoMediaType {
		return errProtoContentType
	}
	if maxBytes <= 0 {
		return errors.New("Protobuf request size limit must be positive")
	}
	body, err := io.ReadAll(http.MaxBytesReader(nil, request.Body, maxBytes))
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			return errProtoTooLarge
		}
		return errProtoMalformed
	}
	if err := proto.Unmarshal(body, message); err != nil {
		return errProtoMalformed
	}
	return nil
}

func writeProtoResponse(writer http.ResponseWriter, status int, message proto.Message) error {
	body, err := proto.Marshal(message)
	if err != nil {
		return err
	}
	writer.Header().Set("Content-Type", protoMediaType)
	writer.Header().Set("Cache-Control", "no-store")
	writer.WriteHeader(status)
	_, err = writer.Write(body)
	return err
}

func writeProtoRequestError(writer http.ResponseWriter, err error, message string) {
	status := http.StatusBadRequest
	if errors.Is(err, errProtoContentType) {
		status = http.StatusUnsupportedMediaType
	} else if errors.Is(err, errProtoTooLarge) {
		status = http.StatusRequestEntityTooLarge
	}
	responseError(writer, status, message)
}
