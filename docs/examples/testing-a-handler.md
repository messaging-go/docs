---
sidebar_position: 2
---

# Test a handler

A handler is a plain function, so you can test it without a broker, a processor or any middleware.

Put the things your handler needs in a struct:

```go title="handler.go"
package notifications

import (
	"context"
	"encoding/json"
	"fmt"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"
)

type Mailer interface {
	Send(ctx context.Context, userID string) error
}

type Handler struct {
	Mailer Mailer
}

func (h Handler) Process(ctx context.Context, message *ckafka.Message) error {
	var event struct {
		UserID string `json:"user_id"`
	}

	if err := json.Unmarshal(message.Value, &event); err != nil {
		return fmt.Errorf("invalid event: %w", err)
	}

	return h.Mailer.Send(ctx, event.UserID)
}
```

Then call it with a message you create yourself:

```go title="handler_test.go"
package notifications

import (
	"context"
	"testing"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"
)

type fakeMailer struct {
	sentTo []string
}

func (f *fakeMailer) Send(_ context.Context, userID string) error {
	f.sentTo = append(f.sentTo, userID)

	return nil
}

func TestHandlerSendsMail(t *testing.T) {
	mailer := &fakeMailer{}
	handler := Handler{Mailer: mailer}

	err := handler.Process(t.Context(), &ckafka.Message{Value: []byte(`{"user_id":"42"}`)})
	if err != nil {
		t.Fatal(err)
	}

	if len(mailer.sentTo) != 1 || mailer.sentTo[0] != "42" {
		t.Fatalf("unexpected mails: %v", mailer.sentTo)
	}
}

func TestHandlerRejectsInvalidEvent(t *testing.T) {
	handler := Handler{Mailer: &fakeMailer{}}

	if err := handler.Process(t.Context(), &ckafka.Message{Value: []byte("not json")}); err == nil {
		t.Fatal("expected an error")
	}
}
```

In your application, pass the method to `Run`:

```go
processor.Run(handler.Process)
```
