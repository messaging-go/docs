---
sidebar_position: 2
---

# Why use messaging-go?

A message consumer starts out simple: read a message, do some work, acknowledge it. Then you need to slow down when a dependency is failing, stop cleanly during a deployment, and log how long each message took. Soon the business logic is hard to find, and hard to test.

messaging-go keeps those concerns apart. Your handler is a plain function, and everything else is a middleware that you add with one line.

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

## What you get {#what-you-get}

- **The same worker for every broker.** Moving to another broker changes the message type and the consumer middleware. The rest of the setup stays the same.
- **Handlers that are easy to test.** A handler takes a context and a message and returns an error. You can call it from a test without a broker.
- **A small, stable core.** The core interfaces do not change. New functionality is added through middlewares.
- **No hidden behaviour.** Nothing is added by default. Your worker does only what the middlewares you added do.

## What it does not do {#what-it-does-not-do}

- It does not produce messages. Use the client library of your broker for that.
- It does not hide your broker. Your handler receives the broker's own message type, such as `*kafka.Message`.
- It does not include retry, dead letter, tracing or metrics middlewares yet. See [Handling errors](../features/error-handling.md) for what to do with failed messages.
