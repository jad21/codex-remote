// Package stream owns bounded length-delimited Protobuf record framing.
package stream

import (
	"errors"
	"fmt"
	"io"

	"google.golang.org/protobuf/encoding/protodelim"
	"google.golang.org/protobuf/proto"
)

var errInvalidFrameLimit = errors.New("delimited frame limit must be positive")

// WriteDelimited writes one standard Protobuf varint-delimited message.
func WriteDelimited(writer io.Writer, message proto.Message) error {
	if writer == nil || message == nil {
		return errors.New("delimited writer and message are required")
	}
	_, err := protodelim.MarshalTo(writer, message)
	return err
}

// WriteDelimitedLimit refuses an oversized message before writing any frame bytes.
func WriteDelimitedLimit(writer io.Writer, message proto.Message, maxSize int64) error {
	if maxSize <= 0 {
		return errInvalidFrameLimit
	}
	if message == nil || int64(proto.Size(message)) > maxSize {
		return fmt.Errorf("delimited frame exceeds limit of %d bytes", maxSize)
	}
	return WriteDelimited(writer, message)
}

// ReadDelimited reads one message from a persistent byte reader and enforces maxSize.
func ReadDelimited(reader protodelim.Reader, message proto.Message, maxSize int64) error {
	if reader == nil || message == nil {
		return errors.New("delimited reader and message are required")
	}
	if maxSize <= 0 {
		return errInvalidFrameLimit
	}
	return (protodelim.UnmarshalOptions{MaxSize: maxSize}).UnmarshalFrom(reader, message)
}

// WriteDelimitedDeterministic emits a stable frame so resumable byte offsets survive map iteration.
func WriteDelimitedDeterministic(writer io.Writer, message proto.Message) error {
	if _, err := (protodelim.MarshalOptions{MarshalOptions: proto.MarshalOptions{Deterministic: true}}).MarshalTo(writer, message); err != nil {
		return fmt.Errorf("write deterministic delimited Protobuf: %w", err)
	}
	return nil
}
