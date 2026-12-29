---
sidebar_position: 1
---

# Getting Started

messaging-go helps you write message consumers in Go. You write one function that handles a message. Middlewares take care of the rest: reading from the broker, slowing down on errors and shutting down cleanly.

In this guide you will install the library and process your first messages. You don't need a broker for it.

## Requirements {#requirements}

Go 1.25 or newer. An integration can have more requirements, which are listed on its page.

## Installation {#installation}

Install the core:

```bash
go get github.com/messaging-go/core
```

Then add the integration for your broker:

```bash
go get github.com/messaging-go/kafka/middlewares/consumer  # Apache Kafka
go get github.com/messaging-go/sqs                         # Amazon SQS
go get github.com/messaging-go/pubsub                      # Google Cloud Pub/Sub
```

## Basic example {#basic-example}

This program uses a small middleware that hands out three messages from memory, in place of a real broker.

```go title="main.go"
package main

import (
	"context"
	"fmt"

	"github.com/messaging-go/core"
)

type Order struct {
	ID string
}

// memorySource plays the role of a broker.
type memorySource struct {
	orders []*Order
	stop   func()
}

func (m *memorySource) Process(
	ctx context.Context,
	_ *Order,
	next func(ctx context.Context, item *Order) error,
) error {
	if len(m.orders) == 0 {
		m.stop()

		return nil
	}

	order := m.orders[0]
	m.orders = m.orders[1:]

	return next(ctx, order)
}

func main() {
	processor := core.New[Order](func(err error) {
		if err != nil {
			fmt.Println("failed:", err)
		}
	})

	processor.AddMiddleware(&memorySource{
		orders: []*Order{{ID: "1"}, {ID: "2"}, {ID: "3"}},
		stop:   processor.Stop,
	})

	processor.Run(processOrder)
}

func processOrder(ctx context.Context, order *Order) error {
	// here, you can focus on your business logic.
	fmt.Println("processing order", order.ID)

	return nil // or error
}
```

Run it:

```bash
go run .
```

```text
processing order 1
processing order 2
processing order 3
```

## What just happened {#what-just-happened}

1. `core.New[Order]` creates a processor for messages of type `Order`. The function you pass receives the result of every run of the loop.
2. `AddMiddleware` adds the source of messages. With a real broker, this is the only part that changes.
3. `Run` starts the loop and blocks until `Stop` is called.
4. `processOrder` is your handler. It receives one message at a time and returns an error if it fails.

## Next steps {#next-steps}

- Connect to a real broker: [Kafka](../integrations/kafka.md), [Amazon SQS](../integrations/sqs.md) or [Google Cloud Pub/Sub](../integrations/pubsub.md)
- Learn the few [concepts](./concepts.md) used across these docs
- Add [backoff](../middlewares/backoff.md) and [graceful shutdown](../middlewares/graceful-shutdown.md)
