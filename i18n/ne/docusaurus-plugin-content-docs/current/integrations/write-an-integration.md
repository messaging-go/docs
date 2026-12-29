# इन्टिग्रेसन लेख्ने

इन्टिग्रेसन एउटा [मिडलवेयर](../middlewares/custom-middleware.md) हो, जसले सन्देश ल्याउँछ, अगाडि पठाउँछ र acknowledge गर्छ। तपाईंको ब्रोकर अहिलेसम्म समर्थित छैन भने आफैँ लेख्न सक्नुहुन्छ।

:::info
[rabbitmq](https://github.com/messaging-go/rabbitmq) रिपोजिटरी छ, तर इन्टिग्रेसन अझै बनिसकेको छैन। सहयोगको स्वागत छ।
:::

## उदाहरण {#example}

यो इन्टिग्रेसन सन्देश ल्याउन र acknowledge गर्न सक्ने जुनसुकै क्लाइन्टसँग चल्छ:

```go
package mybroker

import (
	"context"
	"fmt"
)

type Message struct {
	ID   string
	Body []byte
}

type Client interface {
	// Receive waits a short time and returns nil if there is no message.
	Receive(ctx context.Context) (*Message, error)
	Ack(ctx context.Context, message *Message) error
}

type Handler struct {
	client Client
}

func New(client Client) *Handler {
	return &Handler{client: client}
}

func (h *Handler) Process(
	ctx context.Context,
	_ *Message,
	next func(ctx context.Context, item *Message) error,
) error {
	message, err := h.client.Receive(ctx)
	if err != nil {
		return fmt.Errorf("failed to receive message: %w", err)
	}

	if message == nil {
		return nil // nothing to do, the loop calls us again
	}

	if err := next(ctx, message); err != nil {
		return err // not acknowledged, so the broker delivers it again
	}

	// the message was processed, so acknowledge it even during a shutdown
	if err := h.client.Ack(context.WithoutCancel(ctx), message); err != nil {
		return fmt.Errorf("failed to acknowledge message: %w", err)
	}

	return nil
}
```

## दिशानिर्देश {#guidelines}

- **नियमित रूपमा फर्कनुहोस्।** प्रोसेसर चेनका दुई चक्रबीच मात्र रोकिन सक्छ। सन्देश नभए छोटो समय पर्खेर `nil` फर्काउनुहोस्।
- **context प्रयोग गर्नुहोस्।** यसलाई क्लाइन्टमा पठाउनुहोस्, ताकि ग्रेसफुल सटडाउनले पर्खिरहेको अनुरोध अन्त्य गर्न सकोस्।
- **सन्देश बिना `next` कल नगर्नुहोस्।** पछिका मिडलवेयरले वास्तविक सन्देशको अपेक्षा गर्छन्।
- **`next` फर्किएपछि मात्र acknowledge गर्नुहोस्**, त्यो पनि `nil` फर्काएको भए मात्र।
- **इन्टरफेस लिनुहोस्**, ठोस क्लाइन्ट होइन। यसले इन्टिग्रेसनको परीक्षण सजिलो बनाउँछ।
- **असफल हुँदा के हुन्छ लेख्नुहोस्**, र नतिजा अब्जर्भरले त्रुटि देख्छ कि देख्दैन भन्ने पनि।

## messaging-go अन्तर्गत प्रकाशित गर्ने {#publishing}

1. तपाईंसँग मिलेर काम गर्न कोही इच्छुक छ कि भनेर हेर्न [core](https://github.com/messaging-go/core/issues) मा issue खोल्नुहोस्।
2. ब्रोकरका लागि रिपोजिटरी बनाइदिन मेन्टेनरहरूलाई भन्नुहोस्। यो [इन्टिग्रेसन टेम्प्लेट](https://github.com/messaging-go/integration-template)बाट बन्छ, जसमा CI, linting र रिलिज समावेश छन्।
3. मिडलवेयर र त्यसका टेस्ट लेख्नुहोस्, अनि pull request खोल्नुहोस्।
4. मर्ज भएपछि नयाँ संस्करण स्वतः रिलिज हुन्छ।
