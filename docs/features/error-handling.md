---
sidebar_position: 2
---

# Handling errors

Your handler reports a failure by returning an error. The error travels back through the chain, and each middleware can act on it.

What happens to the message is up to the integration. Read the page of the one you use:

- [Kafka: how messages are committed](../integrations/kafka.md#commits)
- [Amazon SQS: how messages are deleted](../integrations/sqs.md#deletes)
- [Google Cloud Pub/Sub: how messages are acknowledged](../integrations/pubsub.md#acks)

## Logging every failure {#logging}

Not every integration passes handler errors on to the results observer. To log them in any case, add a middleware **after** the integration:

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

Return the error after logging it. If you return `nil`, the integration treats the message as processed.

## Messages that can never succeed {#poison-messages}

Some messages fail every time, for example because they are malformed. Stop trying after a number of attempts and move them to a dead letter queue or topic, where you can look at them later. The page of your integration explains how.
