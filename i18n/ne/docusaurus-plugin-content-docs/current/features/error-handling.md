# त्रुटि व्यवस्थापन

ह्यान्डलरले त्रुटि फर्काएर असफलता जनाउँछ। त्रुटि चेनबाट फर्कन्छ, र हरेक मिडलवेयरले त्यसमा केही गर्न सक्छ।

सन्देशलाई के हुन्छ भन्ने कुरा इन्टिग्रेसनले तय गर्छ। आफूले प्रयोग गर्ने इन्टिग्रेसनको पृष्ठ पढ्नुहोस्:

- [Kafka: सन्देश कसरी कमिट हुन्छ](../integrations/kafka.md#commits)
- [Amazon SQS: सन्देश कसरी मेटिन्छ](../integrations/sqs.md#deletes)
- [Google Cloud Pub/Sub: सन्देश कसरी acknowledge हुन्छ](../integrations/pubsub.md#acks)

## हरेक असफलता लग गर्ने {#logging}

सबै इन्टिग्रेसनले ह्यान्डलरका त्रुटि नतिजा अब्जर्भरलाई पठाउँदैनन्। जुनसुकै अवस्थामा ती लग गर्न इन्टिग्रेसन**पछि** एउटा मिडलवेयर थप्नुहोस्:

```go
package main

import (
	"context"
	"log"

	"github.com/messaging-go/core"
)

type logErrors[T any] struct{}

func (logErrors[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
	err := next(ctx, item)
	if err != nil {
		log.Println("handler failed:", err)
	}

	return err
}

func LogErrors[T any]() core.Middleware[T] {
	return logErrors[T]{}
}
```

लग गरेपछि त्रुटि फर्काउनुहोस्। `nil` फर्काउनुभयो भने इन्टिग्रेसनले सन्देश प्रशोधन भइसक्यो भन्ने ठान्छ।

## कहिल्यै सफल नहुने सन्देश {#poison-messages}

केही सन्देश हरेक पटक असफल हुन्छन्, जस्तै ढाँचा बिग्रिएका सन्देश। केही प्रयासपछि रोकिनुहोस् र तिनलाई dead letter क्यु वा टपिकमा सार्नुहोस्, जहाँ पछि हेर्न सकिन्छ। कसरी गर्ने भन्ने तपाईंको इन्टिग्रेसनको पृष्ठमा लेखिएको छ।
