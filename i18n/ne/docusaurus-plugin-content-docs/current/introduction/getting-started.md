# सुरु गर्नुहोस्

messaging-go ले Go मा सन्देश कन्ज्युमर लेख्न मद्दत गर्छ। तपाईं सन्देश प्रशोधन गर्ने एउटा फङ्सन लेख्नुहुन्छ। बाँकी काम मिडलवेयरले गर्छन्: ब्रोकरबाट सन्देश पढ्ने, त्रुटि हुँदा गति घटाउने र राम्ररी बन्द हुने।

यस गाइडमा तपाईं लाइब्रेरी इन्स्टल गरेर पहिलो सन्देशहरू प्रशोधन गर्नुहुनेछ। यसका लागि ब्रोकर चाहिँदैन।

## आवश्यकताहरू {#requirements}

Go 1.25 वा नयाँ। कुनै इन्टिग्रेसनलाई थप कुरा चाहिन सक्छ, जुन त्यसैको पृष्ठमा लेखिएको हुन्छ।

## इन्स्टलेसन {#installation}

core इन्स्टल गर्नुहोस्:

```bash
go get github.com/messaging-go/core
```

त्यसपछि आफ्नो ब्रोकरको इन्टिग्रेसन थप्नुहोस्:

```bash
go get github.com/messaging-go/kafka/middlewares/consumer  # Apache Kafka
go get github.com/messaging-go/sqs                         # Amazon SQS
go get github.com/messaging-go/pubsub                      # Google Cloud Pub/Sub
```

## आधारभूत उदाहरण {#basic-example}

यो प्रोग्रामले वास्तविक ब्रोकरको सट्टा एउटा सानो मिडलवेयर प्रयोग गर्छ, जसले मेमोरीबाट तीनवटा सन्देश दिन्छ।

```go title="main.go"
package main

import (
	"context"
	"fmt"

	"github.com/messaging-go/core"
)

type Order struct {
	ID string
}

// memorySource plays the role of a broker.
type memorySource struct {
	orders []*Order
	stop   func()
}

func (m *memorySource) Process(
	ctx context.Context,
	_ *Order,
	next func(ctx context.Context, item *Order) error,
) error {
	if len(m.orders) == 0 {
		m.stop()

		return nil
	}

	order := m.orders[0]
	m.orders = m.orders[1:]

	return next(ctx, order)
}

func main() {
	processor := core.New[Order](func(err error) {
		if err != nil {
			fmt.Println("failed:", err)
		}
	})

	processor.AddMiddleware(&memorySource{
		orders: []*Order{{ID: "1"}, {ID: "2"}, {ID: "3"}},
		stop:   processor.Stop,
	})

	processor.Run(processOrder)
}

func processOrder(ctx context.Context, order *Order) error {
	// here, you can focus on your business logic.
	fmt.Println("processing order", order.ID)

	return nil // or error
}
```

चलाउनुहोस्:

```bash
go run .
```

```text
processing order 1
processing order 2
processing order 3
```

## के भयो? {#what-just-happened}

1. `core.New[Order]` ले `Order` प्रकारका सन्देशका लागि प्रोसेसर बनाउँछ। तपाईंले दिएको फङ्सनले लुपको हरेक चक्रको नतिजा पाउँछ।
2. `AddMiddleware` ले सन्देशको स्रोत थप्छ। वास्तविक ब्रोकर प्रयोग गर्दा यही भाग मात्र बदलिन्छ।
3. `Run` ले लुप सुरु गर्छ र `Stop` कल नभएसम्म रोकिएर बस्छ।
4. `processOrder` तपाईंको ह्यान्डलर हो। यसले एक पटकमा एउटा सन्देश पाउँछ र असफल भए त्रुटि फर्काउँछ।

## अब के गर्ने? {#next-steps}

- वास्तविक ब्रोकरसँग जोड्नुहोस्: [Kafka](../integrations/kafka.md), [Amazon SQS](../integrations/sqs.md) वा [Google Cloud Pub/Sub](../integrations/pubsub.md)
- यी डकुमेन्टमा प्रयोग भएका केही [अवधारणाहरू](./concepts.md) बुझ्नुहोस्
- [ब्याकअफ](../middlewares/backoff.md) र [ग्रेसफुल सटडाउन](../middlewares/graceful-shutdown.md) थप्नुहोस्
