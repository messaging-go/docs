# Kafka

[kafka](https://github.com/messaging-go/kafka) इन्टिग्रेसनले Apache Kafka बाट सन्देश पढ्छ। यो [confluent-kafka-go](https://github.com/confluentinc/confluent-kafka-go) मा बनेको छ। यो पृष्ठ v1.0.0 बारे हो।

## इन्स्टलेसन {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/kafka/middlewares/consumer
```

Go 1.25 वा नयाँ चाहिन्छ। `confluent-kafka-go` लाई `cgo` चाहिन्छ, त्यसैले `CGO_ENABLED=1` र C कम्पाइलरसहित बिल्ड गर्नुहोस्।

:::warning
v1.0.0 मा `go mod tidy` ले त्रुटि देखाउँछ, किनभने यसका आफ्नै टेस्टले प्रयोग गर्ने `kafka/test/mocks` प्याकेज रिलिजमा छैन। तपाईंको कोडमा असर पर्दैन। त्रुटि भए पनि अगाडि बढ्न `go mod tidy -e` चलाउनुहोस्।
:::

## प्रयोग {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func main() {
	client, err := ckafka.NewConsumer(&ckafka.ConfigMap{
		"bootstrap.servers":  "localhost:9092",
		"group.id":           "send-login-notification-worker",
		"auto.offset.reset":  "earliest",
		"enable.auto.commit": false,
	})
	if err != nil {
		log.Fatal(err)
	}

	kafkaConsumer, err := consumer.New(client, []string{"user-logged-in"})
	if err != nil {
		log.Fatal(err)
	}

	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("processing failed:", err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer))

	processor.Run(processUserLoggedIn)

	if err := kafkaConsumer.Close(); err != nil {
		log.Println(err)
	}
}

func processUserLoggedIn(ctx context.Context, message *ckafka.Message) error {
	log.Printf("received %s", message.Value)

	return nil // or error
}
```

:::tip
दुईवटा प्याकेजको नाम `consumer` छ। `kafka/consumer` ले Kafka क्लाइन्टलाई बेर्छ, र `kafka/middlewares/consumer` मिडलवेयर हो। उदाहरणहरूमा दोस्रोलाई `consumermw` नामले import गरिएको छ।
:::

## कन्फिगरेसन {#configuration}

Kafka क्लाइन्ट तपाईं आफैँ बनाउनुहुन्छ, त्यसैले हरेक [librdkafka विकल्प](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md) उपलब्ध छ। सबैभन्दा महत्त्वपूर्ण यी हुन्:

- `group.id` (अनिवार्य): कन्ज्युमर ग्रुप। एउटै ग्रुपका इन्स्टेन्सले टपिकका पार्टिसन बाँड्छन्।
- `enable.auto.commit`: यसलाई `false` राख्नुहोस्। मिडलवेयरले हरेक सन्देश आफैँ कमिट गर्छ। स्वचालित कमिट हुँदा सन्देश प्रशोधन हुनुअघि नै कमिट हुन सक्छ।
- `auto.offset.reset`: नयाँ ग्रुप कहाँबाट सुरु हुने। `earliest` सबैभन्दा पुरानो सन्देशबाट सुरु हुन्छ, `latest` ले नयाँ मात्र पढ्छ।
- `max.poll.interval.ms`: ब्याकअफसहित तपाईंको ह्यान्डलर यति समयभित्र सकिनुपर्छ। नत्र Kafka ले पार्टिसन अर्को कन्ज्युमरलाई दिन्छ। पूर्वनिर्धारित मान 5 मिनेट हो।

## सन्देश कसरी कमिट हुन्छ {#commits}

मिडलवेयरले एउटा सन्देश poll गर्छ, चेनको बाँकी भाग चलाउँछ, अनि अफसेट कमिट गर्छ। चेनको बाँकी भागले त्रुटि फर्काए पनि यसले कमिट गर्छ। यो जानाजानी गरिएको हो: असफल सन्देशले आफूपछिका सन्देशलाई रोक्दैन।

त्रुटिहरू कन्ज्युमर मिडलवेयरसम्म पुग्नुअघि नै अन्य दुई मिडलवेयरले समात्नुपर्छ:

- **Retry** ले असफल सन्देशलाई retry टपिकमा पठाउँछ, ताकि त्यो पछि फेरि प्रशोधन होस्।
- **Dead letter** ले सबै प्रयास सकिएको सन्देशलाई dead letter टपिकमा पठाउँछ।

:::info
यी दुई मिडलवेयर अहिलेसम्म messaging-go मा सारिएका छैनन्। त्यतिन्जेल [kp कै प्रयोग गर्नुहोस्](../migration/migration.md#reuse-kp-middlewares)। ती यो इन्टिग्रेसनसँग जस्ताको तस्तै चल्छन्।
:::

:::warning
यी नभए असफल सन्देशबारे नतिजा अब्जर्भरलाई मात्र जानकारी जान्छ। सन्देश फेरि आउँदैन।
:::

कमिट नै असफल भयो भने त्यो त्रुटि बेवास्ता गरिन्छ। त्यसपछि रिस्टार्ट वा rebalance पछि सन्देश फेरि आउन सक्छ। तपाईंको ह्यान्डलरले एउटै सन्देश दुई पटक प्रशोधन गर्न सक्ने बनाउनुहोस्।

## ब्याकअफ {#backoff}

[ब्याकअफ](../middlewares/backoff.md)लाई कन्ज्युमर मिडलवेयर, retry र dead letter पछि थप्नुहोस्:

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
	AddMiddleware(retryMiddleware).
	AddMiddleware(deadletterMiddleware).
	AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))
```

पर्खिरहेका बेला एप्लिकेसन बन्द भयो भने सन्देश असफल मानिन्छ। त्यसपछि त्यो retry टपिकमा जान्छ, वा प्रयास बाँकी नभए dead letter टपिकमा जान्छ, त्यसैले हराउँदैन।

## सन्देश नहुँदा {#no-messages}

हरेक poll ले बढीमा 100ms पर्खन्छ। सन्देश नभए त्यो चक्र त्यहीँ सकिन्छ र लुप फेरि सुरु हुन्छ। Kafka क्लाइन्टका त्रुटिलाई पनि त्यसै गरिन्छ, किनभने क्लाइन्ट धेरैजसो त्रुटिबाट आफैँ उठ्छ। ती त्रुटि नतिजा अब्जर्भरलाई पठाइँदैनन्।

## सन्देश पठाउने {#producing}

इन्टिग्रेसनले सन्देश पढ्ने मात्र गर्छ। पठाउन `confluent-kafka-go` सिधै प्रयोग गर्नुहोस्, जस्तै [सुरुदेखि अन्त्यसम्मको उदाहरण](../examples/kafka-end-to-end.md)मा।
