# messaging-go किन प्रयोग गर्ने?

सन्देश कन्ज्युमर सुरुमा सरल हुन्छ: सन्देश पढ्ने, काम गर्ने र acknowledge गर्ने। त्यसपछि निर्भर सेवा बिग्रिँदा गति घटाउनुपर्छ, डिप्लोइमेन्टका बेला राम्ररी रोकिनुपर्छ, र हरेक सन्देशलाई कति समय लाग्यो भनेर लग गर्नुपर्छ। चाँडै नै बिजनेस लजिक भेट्टाउन र परीक्षण गर्न गाह्रो हुन्छ।

messaging-go ले यी कुरालाई अलग राख्छ। तपाईंको ह्यान्डलर एउटा साधारण फङ्सन हो, र बाँकी सबै एक लाइनमा थप्न मिल्ने मिडलवेयर हुन्।

```go
package main

import (
	"context"
	"log"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func run(kafkaConsumer consumer.Consumer) {
	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("processing failed:", err)
		}
	})

	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).          // 1 line to stop cleanly
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)). // 1 line to read from Kafka
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))  // 1 line to back off

	processor.Run(sendNotification)
}

func sendNotification(ctx context.Context, message *ckafka.Message) error {
	// only business logic here.
	return nil
}
```

## तपाईंले के पाउनुहुन्छ {#what-you-get}

- **हरेक ब्रोकरका लागि उस्तै कोड।** अर्को ब्रोकरमा जाँदा सन्देशको प्रकार र कन्ज्युमर मिडलवेयर मात्र बदलिन्छ। बाँकी सेटअप उस्तै रहन्छ।
- **सजिलै परीक्षण गर्न मिल्ने ह्यान्डलर।** ह्यान्डलरले context र सन्देश लिन्छ र त्रुटि फर्काउँछ। ब्रोकर बिनै टेस्टबाट यसलाई कल गर्न सकिन्छ।
- **सानो र स्थिर core।** core का इन्टरफेस बदलिँदैनन्। नयाँ सुविधा मिडलवेयरमार्फत थपिन्छन्।
- **लुकेको व्यवहार छैन।** पूर्वनिर्धारित रूपमा केही थपिँदैन। तपाईंले थपेका मिडलवेयरले गर्ने काम मात्र हुन्छ।

## यसले के गर्दैन {#what-it-does-not-do}

- यसले सन्देश पठाउँदैन। त्यसका लागि आफ्नो ब्रोकरको क्लाइन्ट लाइब्रेरी प्रयोग गर्नुहोस्।
- यसले ब्रोकरलाई लुकाउँदैन। तपाईंको ह्यान्डलरले ब्रोकरकै सन्देश प्रकार पाउँछ, जस्तै `*kafka.Message`।
- यसमा retry, dead letter, tracing र metrics का मिडलवेयर अहिलेसम्म छैनन्। असफल सन्देशलाई के गर्ने भन्ने जान्न [त्रुटि व्यवस्थापन](../features/error-handling.md) हेर्नुहोस्।
