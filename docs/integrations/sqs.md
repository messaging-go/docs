---
sidebar_position: 2
---

# Amazon SQS

The [sqs](https://github.com/messaging-go/sqs) integration reads messages from Amazon SQS. It uses the [AWS SDK for Go v2](https://github.com/aws/aws-sdk-go-v2). This page describes v1.0.0.

## Installation {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/sqs
go get github.com/aws/aws-sdk-go-v2/config
```

You need Go 1.26.4 or newer. Batches need `core` v1.0.4 or newer.

## Usage {#usage}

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

## Configuration {#configuration}

The second argument of `sqs.New` is a function that returns the request to send. It is called before every request. Return a new `ReceiveMessageInput` each time.

- `QueueUrl` (required): the URL of the queue.
- `MaxNumberOfMessages`: how many messages to fetch at once, from 1 to 10. The SQS default is 1.
- `WaitTimeSeconds`: how long SQS waits for a message, up to 20. If you leave it at 0, the integration uses 5. This means short polling is not available.
- `VisibilityTimeout`: how long a fetched message is hidden from other consumers. If you leave it out, the setting of the queue is used.

:::tip
The messages of a batch are processed one after another. The visibility timeout must be long enough for the **whole batch**, or the last messages may be delivered again while you still work on the first.
:::

## How messages are deleted {#deletes}

- If your handler returns `nil`, the message is deleted.
- If it returns an error, the message stays in the queue. SQS delivers it again after the visibility timeout. The rest of the batch is still processed.
- If deleting fails, the results observer receives the error. The rest of the batch is skipped and delivered again later.

A message can be delivered more than once. Make sure your handler can process the same message twice.

:::warning
Handler errors are **not** passed to the results observer. Log them in your handler or in a [middleware after the integration](../features/error-handling.md#logging).
:::

## Backoff {#backoff}

Add [backoff](../middlewares/backoff.md) after the consumer middleware:

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(sqs.New(client, receiveInput)).
	AddMiddleware(backoff.Middleware[*types.Message](policy, 10))
```

The wait counts towards the visibility timeout of the message and of the rest of its batch, so choose a timeout that is long enough for both. If the application shuts down during the wait, the message stays in the queue and is delivered again.

## When requests fail {#request-errors}

If a request to SQS fails, the AWS SDK tries it again when the error is temporary, up to 3 attempts by default. After that, or if the error is permanent, the results observer receives it and the loop sends the next request right away. A wrong queue URL or a missing permission therefore causes many failed requests in a row, so watch for these errors in the observer.

## Dead letters {#dead-letters}

Set a redrive policy on the queue. SQS then moves a message to a dead letter queue after a number of failed attempts. You don't need any code for it.

## Stopping {#stopping}

The [graceful shutdown](../middlewares/graceful-shutdown.md) middleware also ends a request that is waiting for messages. The results observer then receives a `context canceled` error, which you can ignore. Messages of the batch that were not started stay in the queue.
