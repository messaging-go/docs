---
sidebar_position: 1
---

# Kafka end to end

In this example you will:

- start Kafka on your machine
- produce five messages
- process them with a handler that sometimes fails
- retry failed messages, back off, and shut down cleanly

You need Docker, Go 1.25 or newer, and a C compiler for `cgo`.

## Start Kafka {#start-kafka}

```bash
docker run -d --name messaging-go-kafka -p 9092:9092 apache/kafka:3.9.1
```

## Create the project {#create-project}

```bash
mkdir kafka-example && cd kafka-example
go mod init kafka-example
go get github.com/messaging-go/core
go get github.com/messaging-go/kafka/middlewares/consumer
```

```go title="main.go"
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

const (
	server = "localhost:9092"
	topic  = "user-logged-in"
)

func main() {
	if err := produce(5); err != nil {
		log.Fatal(err)
	}

	client, err := ckafka.NewConsumer(&ckafka.ConfigMap{
		"bootstrap.servers":  server,
		"group.id":           "kafka-example",
		"auto.offset.reset":  "earliest",
		"enable.auto.commit": false,
	})
	if err != nil {
		log.Fatal(err)
	}

	kafkaConsumer, err := consumer.New(client, []string{topic})
	if err != nil {
		log.Fatal(err)
	}

	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("gave up on message:", err)
		}
	})

	policy := policies.Exponential(2, 200*time.Millisecond, 5*time.Second)

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
		AddMiddleware(retry{attempts: 3, wait: 100 * time.Millisecond}).
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))

	log.Println("waiting for messages, press Ctrl+C to stop")
	processor.Run(handle)

	if err := kafkaConsumer.Close(); err != nil {
		log.Println(err)
	}

	log.Println("stopped")
}

func handle(ctx context.Context, message *ckafka.Message) error {
	if rand.IntN(3) == 0 {
		log.Printf("%s failed", message.Value)

		return errors.New("simulated failure")
	}

	log.Printf("%s processed", message.Value)

	return nil
}

// retry calls the handler again if it fails.
type retry struct {
	attempts int
	wait     time.Duration
}

func (r retry) Process(
	ctx context.Context,
	item *ckafka.Message,
	next func(ctx context.Context, item *ckafka.Message) error,
) error {
	var err error

	for attempt := range r.attempts {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return err
			case <-time.After(r.wait):
			}
		}

		err = next(ctx, item)
		if err == nil {
			return nil
		}
	}

	return err
}

func produce(count int) error {
	producer, err := ckafka.NewProducer(&ckafka.ConfigMap{"bootstrap.servers": server})
	if err != nil {
		return err
	}
	defer producer.Close()

	name := topic
	delivered := make(chan ckafka.Event, 1)

	for i := range count {
		err := producer.Produce(&ckafka.Message{
			TopicPartition: ckafka.TopicPartition{Topic: &name, Partition: ckafka.PartitionAny},
			Value:          fmt.Appendf(nil, "user %d", i+1),
		}, delivered)
		if err != nil {
			return err
		}

		if message, ok := (<-delivered).(*ckafka.Message); ok && message.TopicPartition.Error != nil {
			return message.TopicPartition.Error
		}
	}

	return nil
}
```

## Run it {#run}

```bash
go run .
```

The retry in this example only keeps the message in memory. In production, send failed messages to a retry topic and a dead letter topic. See [how messages are committed](../integrations/kafka.md#commits).

The failures are random, so your output will look a little different:

```text
waiting for messages, press Ctrl+C to stop
user 1 processed
user 2 failed
user 2 processed
user 3 processed
user 4 processed
user 5 processed
```

Press `Ctrl+C`. The program finishes the current message and prints `stopped`.

## Clean up {#clean-up}

```bash
docker rm -f messaging-go-kafka
```
