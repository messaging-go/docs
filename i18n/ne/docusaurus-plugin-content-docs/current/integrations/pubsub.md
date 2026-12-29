# Google Cloud Pub/Sub

[pubsub](https://github.com/messaging-go/pubsub) इन्टिग्रेसनले Google Cloud Pub/Sub को सब्सक्रिप्सनबाट सन्देश पढ्छ। यसले [`cloud.google.com/go/pubsub/v2`](https://pkg.go.dev/cloud.google.com/go/pubsub/v2) प्रयोग गर्छ। यो पृष्ठ v0.1.0 बारे हो।

## इन्स्टलेसन {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/pubsub
```

Go 1.26.4 वा नयाँ चाहिन्छ।

## प्रयोग {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"

	gpubsub "cloud.google.com/go/pubsub/v2"

	"github.com/messaging-go/core"
	"github.com/messaging-go/pubsub"
)

func main() {
	client, err := gpubsub.NewClient(context.Background(), "my-project")
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()

	subscriber := client.Subscriber("my-subscription")
	subscriber.ReceiveSettings.MaxOutstandingMessages = 100

	processor := core.New[gpubsub.Message](func(err error) {
		if err != nil {
			log.Println("pubsub error:", err)
		}
	})

	consumer := pubsub.New(subscriber)
	processor.AddMiddleware(consumer)

	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-signals
		processor.Stop()
		consumer.Stop()
	}()

	processor.Run(processMessage)
}

func processMessage(ctx context.Context, message *gpubsub.Message) error {
	log.Printf("received %s", message.Data)

	return nil // or error
}
```

## सन्देश कसरी आउँछ {#receiving}

Pub/Sub क्लाइन्टले सब्सक्रिप्सन खुला राख्छ र हरेक सन्देशका लागि एउटा फङ्सन कल गर्छ। इन्टिग्रेसनले पनि त्यही मोडेल पछ्याउँछ। चेन **एक पटक** चल्छ र तपाईंले नरोकेसम्म खुला रहन्छ। हरेक सन्देशका लागि इन्टिग्रेसनपछिको भाग मात्र चल्छ।

यसका केही परिणाम छन्:

- इन्टिग्रेसनअघिका मिडलवेयर एक पटक चल्छन्, हरेक सन्देशका लागि होइन।
- इन्टिग्रेसनपछिका सबै कुरा एकसाथ चल्छन्।
- अघिल्ला मिडलवेयरको context प्रयोग हुँदैन, त्यसैले त्यसलाई रद्द गर्दा सब्सक्रिप्सन रोकिँदैन।

## एकसाथ प्रशोधन {#concurrency}

तपाईंको ह्यान्डलर एकै समयमा धेरै goroutine बाट कल हुन्छ। ह्यान्डलर र मिडलवेयर दुवैमा साझा state लाई सुरक्षित राख्नुहोस्।

एकै पटक कति सन्देश प्रशोधन गर्ने भन्ने सीमा राख्न `subscriber.ReceiveSettings.MaxOutstandingMessages` प्रयोग गर्नुहोस्। क्लाइन्टको पूर्वनिर्धारित मान 1000 हो।

## ब्याकअफ {#backoff}

[ब्याकअफ](../middlewares/backoff.md)लाई कन्ज्युमर मिडलवेयरपछि थप्नुहोस्, र एक पटकमा एउटा मात्र सन्देश प्रशोधन गर्नुहोस्:

```go
subscriber.ReceiveSettings.MaxOutstandingMessages = 1

processor.
	AddMiddleware(consumer).
	AddMiddleware(backoff.Middleware[*gpubsub.Message](policy, 10))
```

पर्खिरहेका बेला कन्ज्युमर रोक्नुभयो भने सन्देश nack हुन्छ र फेरि आउँछ।

:::warning
ब्याकअफ प्रयोग गर्दा `MaxOutstandingMessages` लाई 1 मै राख्नुहोस्। यसको काउन्टर एकसाथ प्रयोग गर्न सुरक्षित छैन। एकसाथ प्रशोधन चाहिन्छ भने ब्याकअफ नराख्नुहोस् र सब्सक्रिप्सनमा retry policy सेट गर्नुहोस्।
:::

## सन्देश कसरी acknowledge हुन्छ {#acks}

- ह्यान्डलरले `nil` फर्काए सन्देश ack हुन्छ।
- त्रुटि फर्काए सन्देश nack हुन्छ र Pub/Sub ले फेरि पठाउँछ।

एउटै सन्देश एकभन्दा बढी पटक आउन सक्छ। तपाईंको ह्यान्डलरले एउटै सन्देश दुई पटक प्रशोधन गर्न सक्ने बनाउनुहोस्।

पूर्वनिर्धारित रूपमा nack भएको सन्देश तुरुन्तै फेरि आउँछ। ढिलाइ थप्न सब्सक्रिप्सनमा retry policy सेट गर्नुहोस्। केही असफल प्रयासपछि सन्देश अन्यत्र सार्न सब्सक्रिप्सनमा dead letter टपिक सेट गर्नुहोस्।

:::warning
ह्यान्डलरका त्रुटि नतिजा अब्जर्भरलाई पठाइँ**दैनन्**। तिनलाई ह्यान्डलरमा वा [इन्टिग्रेसनपछिको मिडलवेयर](../features/error-handling.md#logging)मा लग गर्नुहोस्।
:::

## सब्सक्रिप्सन असफल हुँदा {#subscription-errors}

सब्सक्रिप्सन खोल्न सकिएन भने, जस्तै त्यो अस्तित्वमै नहुँदा, नतिजा अब्जर्भरले त्रुटि पाउँछ र लुपले तुरुन्तै फेरि प्रयास गर्छ। समस्या समाधान नभएसम्म यो दोहोरिरहन्छ, त्यसैले अब्जर्भरमा यस्ता त्रुटिमा ध्यान दिनुहोस्।

## रोक्ने {#stopping}

माथिको उदाहरणमा जस्तै प्रोसेसर र इन्टिग्रेसन दुवैमा `Stop` कल गर्नुहोस्:

- `consumer.Stop()` ले सब्सक्रिप्सन बन्द गर्छ। प्रशोधन भइरहेका सन्देश पहिले सकिन्छन्।
- `processor.Stop()` ले लुपलाई सब्सक्रिप्सन फेरि खोल्न दिँदैन।

`Run` फर्किएपछि सबै सन्देश सकिएका हुन्छन् र क्लाइन्ट बन्द गर्न सकिन्छ।

`consumer.Stop()` कल गर्नेबित्तिकै ह्यान्डलरको context रद्द हुन्छ। काम पूरा हुनै पर्छ भने [हालको सन्देश पूरा गर्ने](../middlewares/graceful-shutdown.md#finish-current-message) हेर्नुहोस्।

:::warning
- यहाँ [ग्रेसफुल सटडाउन](../middlewares/graceful-shutdown.md) मिडलवेयरमा भर नपर्नुहोस्। यसले सब्सक्रिप्सन रोक्दैन, त्यसैले `Run` कहिल्यै फर्कंदैन।
- सन्देशहरू प्रशोधन भइरहेकै भए पनि `consumer.Stop()` कल हुनेबित्तिकै `consumer.Wait()` फर्कन्छ। यसको सट्टा `Run` फर्कन पर्खनुहोस्।
:::
