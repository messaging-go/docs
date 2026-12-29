# आफ्नै मिडलवेयर लेख्ने

यो इन्टरफेस कार्यान्वयन गर्ने जुनसुकै टाइप मिडलवेयर हो:

```go
type Middleware[T any] interface {
	Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error
}
```

`Process` ले यी कुरा पाउँछ:

- `ctx`: रद्द हुने सङ्केत र मानहरू बोक्छ। यसलाई वा यसमा आधारित context लाई अगाडि पठाउनुहोस्।
- `item`: सन्देश। तपाईंको मिडलवेयर इन्टिग्रेसनअघि छ भने यो `nil` हुन्छ।
- `next`: चेनको बाँकी भाग। अगाडि बढ्न यसलाई कल गर्नुहोस्। यहीँ रोक्न कल नगर्नुहोस्।

तपाईंले फर्काएको त्रुटि अघिल्लो मिडलवेयरले पाउँछ।

## उदाहरण: लगिङ {#logging}

यो मिडलवेयरले हरेक सन्देशलाई कति समय लाग्यो भनेर लग गर्छ। यो हरेक सन्देश प्रकारसँग चल्छ:

```go
package main

import (
	"context"
	"log"
	"time"

	"github.com/messaging-go/core"
)

type logDuration[T any] struct{}

func (logDuration[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
	start := time.Now()
	err := next(ctx, item)
	log.Printf("processed in %s, error: %v", time.Since(start), err)

	return err
}

func LogDuration[T any]() core.Middleware[T] {
	return logDuration[T]{}
}
```

यसलाई इन्टिग्रेसनपछि, पोइन्टर प्रकारसहित थप्नुहोस्:

```go
processor.AddMiddleware(LogDuration[*kafka.Message]())
```

## उदाहरण: retry {#retry}

`next` लाई एकभन्दा बढी पटक कल गर्न सकिन्छ। यो मिडलवेयरले हार मान्नुअघि सन्देशलाई केही पटक प्रयास गर्छ:

```go
package main

import (
	"context"
	"time"

	"github.com/messaging-go/core"
)

type retry[T any] struct {
	attempts int
	wait     time.Duration
}

func (r retry[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
	var err error

	for attempt := range r.attempts {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return err
			case <-time.After(r.wait):
			}
		}

		err = next(ctx, item)
		if err == nil {
			return nil
		}
	}

	return err
}

func Retry[T any](attempts int, wait time.Duration) core.Middleware[T] {
	return retry[T]{attempts: attempts, wait: wait}
}
```

:::info
`next` लाई एकभन्दा बढी पटक कल गर्न `core` v1.0.4 वा नयाँ चाहिन्छ।
:::

पुनः प्रयास गर्दा त्यही सन्देश समातिराखिन्छ, त्यसैले कुल समय छोटो राख्नुहोस्। अन्तिम प्रयास पनि असफल भयो भने त्रुटि अघिल्लो मिडलवेयरमा जान्छ।

## सुझाव {#tips}

- असफलता आफैँले नसम्हालेसम्म `next` को त्रुटि फर्काउनुहोस्। `nil` फर्काउँदा इन्टिग्रेसनले सन्देश प्रशोधन भयो भन्ने बुझ्छ।
- state लाई constructor मा एक पटक बनाउनुहोस्। हरेक सन्देशका लागि एउटै इन्स्टेन्स प्रयोग हुन्छ।
- इन्टिग्रेसनअनुसार `Process` एकसाथ चल्न सक्छ। साझा state लाई mutex वा atomic ले सुरक्षित गर्नुहोस्।
- परीक्षण गर्न आफ्नै नियन्त्रणको `next` फङ्सन दिएर `Process` लाई सिधै कल गर्नुहोस्।

तपाईंको मिडलवेयर अरूलाई पनि काम लाग्छ? [योगदान](../contributing/contributing.md) हेर्नुहोस्।
