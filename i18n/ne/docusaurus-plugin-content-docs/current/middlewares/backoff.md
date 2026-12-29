# ब्याकअफ

त्रुटि हुँदा ब्याकअफ मिडलवेयरले प्रशोधनको गति घटाउँछ। यसले समस्यामा परेको सेवालाई ठीक हुने समय दिन्छ।

:::info
ब्याकअफले सन्देशलाई फेरि प्रयास गर्दैन। यसले अर्को सन्देश प्रशोधन गर्नुअघि पर्खने मात्र गर्छ।
:::

## प्रयोग {#usage}

यसलाई कन्ज्युमर मिडलवेयर, अर्थात् ब्रोकरबाट सन्देश पढ्ने मिडलवेयरपछि थप्नुहोस्:

```go
package main

import (
	"time"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
)

func addMiddlewares[T any](processor core.MessageProcessor[T], consumer core.Middleware[*T]) {
	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(consumer).
		AddMiddleware(backoff.Middleware[*T](policy, 10))
}
```

`backoff.Middleware` ले दुई आर्गुमेन्ट लिन्छ:

- `policy` ले त्रुटिको गन्तीअनुसार कति पर्खने भन्ने तय गर्छ।
- `maxError` त्रुटि गन्तीको अधिकतम सीमा हो। यसले पूरा गतिमा फर्कन लाग्ने समय सीमित गर्छ।

टाइप प्यारामिटर पोइन्टर प्रकार हो। तपाईंको सन्देशको प्रकार `Order` भए `*Order` प्रयोग गर्नुहोस्।

## कसरी गन्छ {#counting}

मिडलवेयरले एउटा काउन्टर राख्छ:

- त्रुटि भए 1 थपिन्छ, बढीमा `maxError` सम्म।
- सफल भए 1 घट्छ, कम्तीमा 0 सम्म।

हरेक सन्देशअघि यसले policy लाई कति पर्खने भनेर सोध्छ। 0 मा पर्खनु पर्दैन। धेरै त्रुटिपछि पूरा गतिमा फर्कन त्यति नै सफलता चाहिन्छ।

## पोलिसीहरू {#policies}

| पोलिसी | त्रुटि गन्ती `n` हुँदा पर्खने समय | 200ms आधारमा उदाहरण, `n` = 1, 2, 3, 4 |
| --- | --- | --- |
| `Constant(duration)` | `duration` | 200ms, 200ms, 200ms, 200ms |
| `Linear(base)` | `base × n` | 200ms, 400ms, 600ms, 800ms |
| `Exponential(exponent, base, max)` | `base × exponent^(n-1)` | 200ms, 400ms, 800ms, 1.6s (`exponent` = 2) |
| `Fibonacci(base, max)` | `base × Fib(n)` | 200ms, 200ms, 400ms, 600ms |

`Exponential` र `Fibonacci` मा `max` सबैभन्दा लामो पर्खाइ हो। सीमा नचाहिए 0 राख्नुहोस्।

:::warning
`maxError` सानो राख्नुहोस्। धेरैजसो पोलिसीका लागि 10 पर्याप्त हुन्छ। ठूलो मान राख्दा, जस्तै `Exponential(2, 200*time.Millisecond, max)` मा 40, गणना overflow हुन्छ र `max` सेट गरे पनि मिडलवेयरले पर्खन छाड्छ।
:::

### जिटर {#jitter}

धेरै इन्स्टेन्स सँगै असफल भए तिनले सँगै पुनः प्रयास पनि गर्छन्। `Jitter` ले अर्को पोलिसीको पर्खने समयलाई अनियमित बनाएर तिनलाई छुट्याउँछ:

```go
policy := policies.Jitter(policies.Constant(time.Second), 0.5) // between 0.5s and 1.5s
```

जिटर अन्त्यमा लागू हुन्छ, त्यसैले पर्खने समय भित्री पोलिसीको `max` भन्दा लामो हुन सक्छ।

### आफ्नै पोलिसी {#custom-policy}

पोलिसी भनेको त्रुटि गन्ती लिएर अवधि फर्काउने फङ्सन हो:

```go
policy := func(count int) time.Duration {
	if count < 3 {
		return 0 // ignore the first errors
	}

	return 10 * time.Second
}
```

## कहाँ राख्ने {#placement}

ब्याकअफलाई सधैँ कन्ज्युमर मिडलवेयर**पछि** थप्नुहोस्। त्यहाँ यो हरेक सन्देशका लागि एक पटक चल्छ र तपाईंको ह्यान्डलरका सबै त्रुटि देख्छ। सन्देश नहुँदा यो चल्दैन र काउन्टर जस्ताको तस्तै रहन्छ।

Retry वा dead letter जस्ता असफलता सम्हाल्ने मिडलवेयर प्रयोग गर्नुहुन्छ भने तिनलाई कन्ज्युमर र ब्याकअफको बीचमा थप्नुहोस्। तिनले त्रुटि सम्हालेपछि `nil` फर्काउन सक्छन्, र तिनीभन्दा अघि राखिएको ब्याकअफले असफलता कहिल्यै देख्दैन।

पर्खिरहेका बेला context रद्द भयो भने, जस्तै [ग्रेसफुल सटडाउन](./graceful-shutdown.md)ले गर्दा, ब्याकअफले त्रुटि फर्काउँछ र तपाईंको ह्यान्डलर कल हुँदैन। त्यसपछि सन्देशलाई अरू असफल सन्देशजस्तै मानिन्छ।

:::warning
काउन्टर एकसाथ प्रयोग गर्न सुरक्षित छैन। तपाईंको इन्टिग्रेसनले सन्देशहरू एकसाथ प्रशोधन गर्छ भने एक पटकमा एउटा सन्देशमा सीमित गर्नुहोस्।
:::

हरेक इन्टिग्रेसनको पृष्ठमा पूरा सेटअप छ: [Kafka](../integrations/kafka.md#backoff), [Amazon SQS](../integrations/sqs.md#backoff), [Google Cloud Pub/Sub](../integrations/pubsub.md#backoff)।
