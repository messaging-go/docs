# Amazon SQS

[sqs](https://github.com/messaging-go/sqs) इन्टिग्रेसनले Amazon SQS बाट सन्देश पढ्छ। यसले [AWS SDK for Go v2](https://github.com/aws/aws-sdk-go-v2) प्रयोग गर्छ। यो पृष्ठ v1.0.0 बारे हो।

## इन्स्टलेसन {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/sqs
go get github.com/aws/aws-sdk-go-v2/config
```

Go 1.26.4 वा नयाँ चाहिन्छ। ब्याचका लागि `core` v1.0.4 वा नयाँ चाहिन्छ।

## प्रयोग {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"
	"os"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	awssqs "github.com/aws/aws-sdk-go-v2/service/sqs"
	"github.com/aws/aws-sdk-go-v2/service/sqs/types"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/sqs"
)

func main() {
	cfg, err := config.LoadDefaultConfig(context.Background())
	if err != nil {
		log.Fatal(err)
	}

	client := awssqs.NewFromConfig(cfg)
	queueURL := os.Getenv("QUEUE_URL")

	processor := core.New[types.Message](func(err error) {
		if err != nil {
			log.Println("sqs error:", err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(sqs.New(client, func(context.Context) *awssqs.ReceiveMessageInput {
			return &awssqs.ReceiveMessageInput{
				QueueUrl:            aws.String(queueURL),
				MaxNumberOfMessages: 10,
				WaitTimeSeconds:     20,
			}
		}))

	processor.Run(processMessage)
}

func processMessage(ctx context.Context, message *types.Message) error {
	log.Printf("received %s", aws.ToString(message.Body))

	return nil // or error
}
```

## कन्फिगरेसन {#configuration}

`sqs.New` को दोस्रो आर्गुमेन्ट पठाउने अनुरोध फर्काउने फङ्सन हो। यो हरेक अनुरोधअघि कल हुन्छ। हरेक पटक नयाँ `ReceiveMessageInput` फर्काउनुहोस्।

- `QueueUrl` (अनिवार्य): क्युको URL।
- `MaxNumberOfMessages`: एक पटकमा कति सन्देश ल्याउने, 1 देखि 10 सम्म। SQS को पूर्वनिर्धारित मान 1 हो।
- `WaitTimeSeconds`: SQS ले सन्देशका लागि कति पर्खने, बढीमा 20। 0 छोड्नुभयो भने इन्टिग्रेसनले 5 प्रयोग गर्छ। त्यसैले short polling उपलब्ध छैन।
- `VisibilityTimeout`: ल्याइएको सन्देश अरू कन्ज्युमरबाट कति समय लुकाउने। नदिए क्युको सेटिङ प्रयोग हुन्छ।

:::tip
ब्याचका सन्देश एकपछि अर्को गरी प्रशोधन हुन्छन्। visibility timeout **पूरै ब्याच**का लागि पुग्ने हुनुपर्छ, नत्र पहिलो सन्देशमा काम भइरहेकै बेला अन्तिम सन्देशहरू फेरि आउन सक्छन्।
:::

## सन्देश कसरी मेटिन्छ {#deletes}

- ह्यान्डलरले `nil` फर्काए सन्देश मेटिन्छ।
- त्रुटि फर्काए सन्देश क्युमै रहन्छ। SQS ले visibility timeout पछि फेरि पठाउँछ। ब्याचका बाँकी सन्देश भने प्रशोधन हुन्छन्।
- मेट्न असफल भए नतिजा अब्जर्भरले त्रुटि पाउँछ। ब्याचका बाँकी सन्देश छोडिन्छन् र पछि फेरि आउँछन्।

एउटै सन्देश एकभन्दा बढी पटक आउन सक्छ। तपाईंको ह्यान्डलरले एउटै सन्देश दुई पटक प्रशोधन गर्न सक्ने बनाउनुहोस्।

:::warning
ह्यान्डलरका त्रुटि नतिजा अब्जर्भरलाई पठाइँ**दैनन्**। तिनलाई ह्यान्डलरमा वा [इन्टिग्रेसनपछिको मिडलवेयर](../features/error-handling.md#logging)मा लग गर्नुहोस्।
:::

## ब्याकअफ {#backoff}

[ब्याकअफ](../middlewares/backoff.md)लाई कन्ज्युमर मिडलवेयरपछि थप्नुहोस्:

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(sqs.New(client, receiveInput)).
	AddMiddleware(backoff.Middleware[*types.Message](policy, 10))
```

पर्खेको समय त्यो सन्देश र ब्याचका बाँकी सन्देशको visibility timeout मा गनिन्छ, त्यसैले दुवैका लागि पुग्ने timeout रोज्नुहोस्। पर्खिरहेका बेला एप्लिकेसन बन्द भयो भने सन्देश क्युमै रहन्छ र फेरि आउँछ।

## अनुरोध असफल हुँदा {#request-errors}

SQS को अनुरोध असफल भयो र त्रुटि अस्थायी हो भने AWS SDK ले फेरि प्रयास गर्छ, पूर्वनिर्धारित रूपमा बढीमा 3 पटक। त्यसपछि वा त्रुटि स्थायी भए नतिजा अब्जर्भरले त्रुटि पाउँछ र लुपले तुरुन्तै अर्को अनुरोध पठाउँछ। त्यसैले क्युको URL गलत हुँदा वा अनुमति नहुँदा लगातार धेरै अनुरोध असफल हुन्छन्। अब्जर्भरमा यस्ता त्रुटिमा ध्यान दिनुहोस्।

## Dead letter {#dead-letters}

क्युमा redrive policy सेट गर्नुहोस्। त्यसपछि केही असफल प्रयासपछि SQS ले सन्देशलाई dead letter क्युमा सार्छ। यसका लागि कुनै कोड चाहिँदैन।

## रोक्ने {#stopping}

[ग्रेसफुल सटडाउन](../middlewares/graceful-shutdown.md) मिडलवेयरले सन्देश पर्खिरहेको अनुरोधलाई पनि अन्त्य गर्छ। त्यसबेला नतिजा अब्जर्भरले `context canceled` त्रुटि पाउँछ, जसलाई बेवास्ता गर्न सकिन्छ। ब्याचका सुरु नभएका सन्देश क्युमै रहन्छन्।
