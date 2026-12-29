# ह्यान्डलरको परीक्षण

ह्यान्डलर साधारण फङ्सन हो, त्यसैले ब्रोकर, प्रोसेसर वा कुनै मिडलवेयर बिनै यसको परीक्षण गर्न सकिन्छ।

ह्यान्डलरलाई चाहिने कुराहरू एउटा struct मा राख्नुहोस्:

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

त्यसपछि आफैँले बनाएको सन्देश दिएर कल गर्नुहोस्:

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

एप्लिकेसनमा त्यो मेथड `Run` लाई दिनुहोस्:

```go
processor.Run(handler.Process)
```
