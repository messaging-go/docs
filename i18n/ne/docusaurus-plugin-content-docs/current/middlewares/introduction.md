# परिचय

मिडलवेयरले सन्देशको प्रशोधनलाई बेर्छ। यसले अर्को चरणअघि र पछि कोड चलाउन, context वा सन्देश बदल्न, वा चेन रोक्न सक्छ। messaging-go मा हरेक सुविधा मिडलवेयर हो, ब्रोकरबाट पढ्ने काम पनि। मिडलवेयर थपेर वा हटाएर सुविधा थप्ने वा हटाउने गरिन्छ।

## उपलब्ध मिडलवेयर {#available}

| मिडलवेयर | प्याकेज | के गर्छ |
| --- | --- | --- |
| [ब्याकअफ](./backoff.md) | `core/middlewares/backoff` | हालै त्रुटि भएको भए प्रशोधनअघि पर्खन्छ |
| [ग्रेसफुल सटडाउन](./graceful-shutdown.md) | `core/middlewares/gracefulshutdown` | सिग्नल आउँदा प्रोसेसर रोक्छ |
| [Kafka](../integrations/kafka.md) | `kafka/middlewares/consumer` | Kafka बाट सन्देश पढ्छ |
| [Amazon SQS](../integrations/sqs.md) | `sqs` | SQS बाट सन्देश पढ्छ |
| [Google Cloud Pub/Sub](../integrations/pubsub.md) | `pubsub` | Pub/Sub बाट सन्देश पढ्छ |

चाहिएको भेट्टाउनुभएन? [आफ्नै लेख्नुहोस्](./custom-middleware.md)।

## मिडलवेयर थप्ने {#adding}

`Run` कल गर्नुअघि मिडलवेयरलाई `AddMiddleware` मा दिनुहोस्:

```go
processor := core.New[kafka.Message](observer)

processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer))

processor.Run(handler)
```

## ध्यान दिनुपर्ने कुरा {#notes}

- मिडलवेयरहरू थपिएकै क्रममा चल्छन्। [मिडलवेयरको क्रम](./order-of-middleware.md) हेर्नुहोस्।
- इन्टिग्रेसन**अघि** थपिएको मिडलवेयरले `nil` सन्देश पाउँछ। इन्टिग्रेसन**पछि** थपिएकोले वास्तविक सन्देश पाउँछ।
- सबै सन्देशका लागि मिडलवेयरको एउटै इन्स्टेन्स प्रयोग हुन्छ। यसले state राख्छ भने यसलाई एकसाथ चल्दा सुरक्षित हुने गरी बनाउनुहोस्, किनभने इन्टिग्रेसनले सन्देशहरू एकसाथ प्रशोधन गर्न सक्छ।
