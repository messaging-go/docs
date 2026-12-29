# ग्रेसफुल सटडाउन

एप्लिकेसनले `SIGINT`, `SIGTERM`, `SIGHUP` वा `SIGQUIT` पाउँदा ग्रेसफुल सटडाउन मिडलवेयरले प्रोसेसर रोक्छ। त्यसपछि `Run` फर्कन्छ, र एप्लिकेसन बन्द हुनुअघि तपाईंले सरसफाइ गर्न सक्नुहुन्छ।

:::info
कुनै इन्टिग्रेसन रोक्न थप चरण चाहिन सक्छ। त्यस्तो भए त्यसको पृष्ठमा लेखिएको हुन्छ।
:::

## प्रयोग {#usage}

यसलाई सबैभन्दा पहिले थप्नुहोस् र प्रोसेसर दिनुहोस्:

```go
package main

import (
	"log"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
)

func run[T any](consumer core.Middleware[*T], handler core.Processor[T]) {
	processor := core.New[T](func(err error) {
		if err != nil {
			log.Println(err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumer)

	processor.Run(handler) // returns after a signal

	log.Println("stopped") // close your clients here
}
```

## सिग्नल आउँदा के हुन्छ {#on-signal}

1. मिडलवेयरले प्रोसेसरको `Stop` कल गर्छ।
2. चेनको बाँकी भागलाई दिइएको context रद्द गर्छ।
3. चेनको हालको चक्र सकिन्छ।
4. `Run` फर्कन्छ।

चरण 3 मा समयसीमा छैन। तपाईंको ह्यान्डलरले context लाई बेवास्ता गर्छ भने त्यो नसकिएसम्म सटडाउनले पर्खन्छ।

## हालको सन्देश पूरा गर्ने {#finish-current-message}

context तुरुन्तै रद्द हुन्छ। तपाईंको ह्यान्डलरले यसलाई डेटाबेस वा HTTP क्लाइन्टमा पठाउँछ भने त्यो कल सटडाउनका बेला असफल हुन्छ र सन्देश पनि असफल मानिन्छ।

काम पूरा हुनै पर्छ भने यसलाई रद्द हुनबाट अलग गरेर आफ्नै समयसीमा दिनुहोस्:

```go
package main

import (
	"context"
	"time"
)

type Order struct {
	ID string
}

func handler(ctx context.Context, order *Order) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()

	return save(ctx, order)
}

func save(ctx context.Context, order *Order) error {
	return nil // your database call
}
```

तपाईंको प्लेटफर्मले एप्लिकेसनलाई जबर्जस्ती बन्द गर्नुअघि पर्खने समयभन्दा छोटो सीमा रोज्नुहोस्। Kubernetes मा यो पूर्वनिर्धारित रूपमा 30 सेकेन्ड हुन्छ।

## आफ्नै सिग्नल च्यानल प्रयोग गर्ने {#custom-channel}

कहिले रोक्ने भन्ने आफैँ तय गर्न `MiddlewareWithStopSignalChannel` प्रयोग गर्नुहोस्। यो टेस्टमा वा अन्य सिग्नल सुन्नुपर्दा उपयोगी हुन्छ:

```go
signals := make(chan os.Signal, 1)
signal.Notify(signals, syscall.SIGTERM)

processor.AddMiddleware(gracefulshutdown.MiddlewareWithStopSignalChannel(signals, processor))
```

:::warning
यो मिडलवेयर प्रयोग गर्दा `processor.Stop()` आफैँ कल नगर्नुहोस्। `Stop` को दोस्रो कलले panic गराउँछ।
:::
