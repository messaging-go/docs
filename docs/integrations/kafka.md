---
sidebar_position: 1
---

# Kafka

The [kafka](https://github.com/messaging-go/kafka) integration reads messages from Apache Kafka. It is built on [confluent-kafka-go](https://github.com/confluentinc/confluent-kafka-go). This page describes v1.0.0.

## Installation {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/kafka/middlewares/consumer
```

You need Go 1.25 or newer. `confluent-kafka-go` needs `cgo`, so build with `CGO_ENABLED=1` and a C compiler.

:::warning
`go mod tidy` reports an error with v1.0.0, because the release does not contain the package `kafka/test/mocks` that its own tests use. Your code is not affected. Run `go mod tidy -e` to continue despite the error.
:::

## Usage {#usage}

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
Two packages are named `consumer`. `kafka/consumer` wraps the Kafka client, and `kafka/middlewares/consumer` is the middleware. The examples import the second one as `consumermw`.
:::

## Configuration {#configuration}

You create the Kafka client yourself, so every [librdkafka option](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md) is available. These matter most:

- `group.id` (required): the consumer group. Instances with the same group share the partitions of a topic.
- `enable.auto.commit`: set it to `false`. The middleware commits each message itself. With automatic commits, a message can be committed before it is processed.
- `auto.offset.reset`: where a new group starts. `earliest` starts at the oldest message, `latest` only reads new ones.
- `max.poll.interval.ms`: your handler, including any backoff, must finish within this time. Otherwise Kafka gives the partition to another consumer. The default is 5 minutes.

## How messages are committed {#commits}

The middleware polls for one message, runs the rest of the chain, and then commits the offset. It commits even if the rest of the chain returned an error. This is intended: a message that fails does not block the ones behind it.

Errors are meant to be captured before they reach the consumer middleware, by two other middlewares:

- **Retry** sends a failed message to a retry topic, so that it is processed again later.
- **Dead letter** sends a message to a dead letter topic once it has used up its attempts.

:::info
These two middlewares have not been moved to messaging-go yet. Until then, [use the ones from kp](../migration/migration.md#reuse-kp-middlewares). They work with this integration as they are.
:::

:::warning
Without them, a failed message is only reported to the results observer. It is not delivered again.
:::

If the commit itself fails, the error is ignored. The message may then be delivered again after a restart or rebalance. Make sure your handler can process the same message twice.

## Backoff {#backoff}

Add [backoff](../middlewares/backoff.md) after the consumer middleware, and after retry and dead letter:

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
	AddMiddleware(retryMiddleware).
	AddMiddleware(deadletterMiddleware).
	AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))
```

If the application shuts down during the wait, the message counts as failed. It then goes to the retry topic, or to the dead letter topic if it has no attempts left, so it is not lost.

## When there are no messages {#no-messages}

A poll waits up to 100ms. If there is no message, the chain ends for that run and the loop starts again. Kafka client errors are treated in the same way, because the client recovers from most of them by itself. They are not passed to the results observer.

## Producing messages {#producing}

The integration only reads messages. To produce them, use `confluent-kafka-go` directly, as in the [end to end example](../examples/kafka-end-to-end.md).
