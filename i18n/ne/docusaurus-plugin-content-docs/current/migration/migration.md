# kp बाट सर्ने

messaging-go को सुरुवात Kafka सन्देश प्रशोधन गर्ने लाइब्रेरी [kp](https://github.com/honestbank/kp) बाट भएको हो। अवधारणा उही हुन्: एउटा प्रोसेसर, मिडलवेयरको चेन र एउटा ह्यान्डलर। core अब Kafka मा निर्भर छैन, त्यसैले यो अन्य ब्रोकरसँग पनि चल्छ।

यो पृष्ठ kp v2 बारे हो।

:::danger
कन्ज्युमर ग्रुपको नाम ठ्याक्कै उही राख्नुहोस्। नाम फरक भए Kafka ले तपाईंको वर्करलाई नयाँ कन्ज्युमर मान्छ। `auto.offset.reset` मा `earliest` भएको बेला यसले टपिकका सबै सन्देश फेरि प्रशोधन गर्छ।
:::

## के बदलियो {#what-changed}

| | kp v2 | messaging-go |
| --- | --- | --- |
| प्रोसेसर बनाउने | `v2.New[kafka.Message]()` | `core.New[kafka.Message](observer)` |
| सुरु गर्ने | `err := processor.Run(handler)` | `processor.Run(handler)`, केही फर्काउँदैन |
| चेनको अन्त्यमा पुगेका त्रुटि | हराउँछन् | अब्जर्भरलाई पठाइन्छन् |
| `Stop` दुई पटक कल गर्ने | मिल्छ | panic हुन्छ |
| Kafka कन्फिगरेसन | `config.Kafka` struct | `confluent-kafka-go` को `kafka.ConfigMap` |
| स्वचालित कमिट | सधैँ बन्द | तपाईंले `enable.auto.commit` लाई `false` राख्नुपर्छ |
| ग्रेसफुल सटडाउन | तपाईंको फङ्सन कल गर्छ | `Stop` कल गर्छ र context रद्द गर्छ |
| ब्याकअफ | `honestbank/backoff-policy` को पोलिसी | पोलिसीहरू `core` मै छन् |
| प्रोड्युसर र schema registry | समावेश छ | समावेश छैन |
| Retry, dead letter, tracing, metrics | समावेश छ | अहिलेसम्म छैन, [kp कै प्रयोग गर्नुहोस्](#reuse-kp-middlewares) |

तपाईंको ह्यान्डलर बदलिँदैन। यो अझै `func(ctx context.Context, message *kafka.Message) error` नै हो।

## कन्फिगरेसन {#configuration}

पहिले kp ले Kafka कन्फिगरेसन बनाइदिन्थ्यो। अब तपाईं आफैँ लेख्नुहुन्छ। `WithDefaults()` प्रयोग गर्नुभएको थियो भने यी सेटिङले उही व्यवहार कायम राख्छन्:

```go
client, err := kafka.NewConsumer(&kafka.ConfigMap{
	"bootstrap.servers":  "localhost:9092",
	"group.id":           "the-same-group-as-before",
	"enable.auto.commit": false,
	"auto.offset.reset":  "earliest",
	"session.timeout.ms": 30000,
	"client.id":          "rdkafka",
})
```

## kp का मिडलवेयर पुनः प्रयोग गर्ने {#reuse-kp-middlewares}

kp र messaging-go का मिडलवेयरको मेथड एउटै छ, त्यसैले kp का मिडलवेयर जस्ताको तस्तै नयाँ प्रोसेसरमा थप्न सकिन्छ। यसरी सर्ने क्रममा पनि retry र dead letter चलिरहन्छन्:

```go
package main

import (
	"log"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"
	"github.com/honestbank/kp/v2/middlewares/deadletter"
	"github.com/honestbank/kp/v2/middlewares/retry"
	"github.com/honestbank/kp/v2/middlewares/retry_count"
	"github.com/honestbank/kp/v2/producer"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func addMiddlewares(
	processor core.MessageProcessor[ckafka.Message],
	kafkaConsumer consumer.Consumer, // subscribed to the main topic and the retry topic
	retryProducer producer.UntypedProducer,
	deadletterProducer producer.UntypedProducer,
) {
	onProduceError := func(err error) { log.Println("failed to produce:", err) }
	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
		AddMiddleware(retry.NewRetryMiddleware(retryProducer, onProduceError)).
		AddMiddleware(deadletter.NewBuilder().OnProduceErrors(onProduceError).Build(deadletterProducer, 5)).
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10)).
		AddMiddleware(retry_count.NewRetryCountMiddleware())
}
```

:::warning
[ब्याकअफ](../middlewares/backoff.md)लाई retry र dead letter मिडलवेयरपछि राख्नुहोस्। Retry मिडलवेयरले त्रुटि सम्हालेर `nil` फर्काउँछ, त्यसैले त्यसअघि राखिएको ब्याकअफले कहिल्यै असफलता देख्दैन।
:::

## चरणहरू {#steps}

1. कन्ज्युमर ग्रुपको नाम सम्झनाबाट होइन, Kafka को एडमिन UI बाट कपी गर्नुहोस्। kp v1 ले तपाईंले दिएको नाममा `-kp` थप्थ्यो।
2. kp को कन्ज्युमरको सट्टा `confluent-kafka-go` को कन्ज्युमर र `consumer.New` प्रयोग गर्नुहोस्।
3. `v2.New` को सट्टा `core.New` प्रयोग गर्नुहोस् र अब्जर्भरमा त्रुटि लग गर्नुहोस्।
4. ब्याकअफ र ग्रेसफुल सटडाउन मिडलवेयरको सट्टा `core` का प्रयोग गर्नुहोस्।
5. तपाईंको ह्यान्डलरले context अन्यत्र पठाउँछ भने [हालको सन्देश पूरा गर्ने](../middlewares/graceful-shutdown.md#finish-current-message) पढ्नुहोस्। kp मा सटडाउनका बेला context रद्द हुँदैनथ्यो।
6. पहिले staging वातावरणमा चलाएर हेर्नुहोस्।
