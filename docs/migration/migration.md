---
sidebar_position: 1
---

# Migrating from kp

messaging-go grew out of [kp](https://github.com/honestbank/kp), a library for processing Kafka messages. The ideas are the same: a processor, a chain of middlewares and a handler. The core no longer depends on Kafka, so it works with other brokers too.

This page is about kp v2.

:::danger
Keep the name of your consumer group exactly as it is. With a new name, Kafka treats your worker as a new consumer. With `auto.offset.reset` set to `earliest`, it processes every message in the topic again.
:::

## What changed {#what-changed}

| | kp v2 | messaging-go |
| --- | --- | --- |
| Create a processor | `v2.New[kafka.Message]()` | `core.New[kafka.Message](observer)` |
| Start | `err := processor.Run(handler)` | `processor.Run(handler)`, returns nothing |
| Errors at the end of the chain | Dropped | Passed to the observer |
| Calling `Stop` twice | Allowed | Panics |
| Kafka configuration | `config.Kafka` struct | `kafka.ConfigMap` from `confluent-kafka-go` |
| Automatic commits | Always turned off | You set `enable.auto.commit` to `false` |
| Graceful shutdown | Calls your function | Calls `Stop` and cancels the context |
| Backoff | Policy from `honestbank/backoff-policy` | Policies included in `core` |
| Producer and schema registry | Included | Not included |
| Retry, dead letter, tracing, metrics | Included | Not included yet, [reuse the ones from kp](#reuse-kp-middlewares) |

Your handler does not change. It is still `func(ctx context.Context, message *kafka.Message) error`.

## Configuration {#configuration}

kp built the Kafka configuration for you. Now you write it yourself. If you used `WithDefaults()`, these settings keep the same behaviour:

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

## Reusing kp middlewares {#reuse-kp-middlewares}

A kp middleware has the same method as a messaging-go middleware, so you can add it to the new processor as it is. This keeps retries and dead letters working while you migrate:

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
Keep [backoff](../middlewares/backoff.md) after the retry and dead letter middlewares. The retry middleware handles the error and returns `nil`, so a backoff placed before it never sees a failure.
:::

## Steps {#steps}

1. Copy the name of the consumer group from your Kafka admin UI, not from memory. kp v1 added `-kp` to the name you configured.
2. Replace the kp consumer with a `confluent-kafka-go` consumer and `consumer.New`.
3. Replace `v2.New` with `core.New` and log errors in the observer.
4. Replace the backoff and graceful shutdown middlewares with the ones from `core`.
5. If your handler passes its context on, read [Finishing the current message](../middlewares/graceful-shutdown.md#finish-current-message). In kp the context was not cancelled on shutdown.
6. Try it in a staging environment first.
