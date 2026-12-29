---
sidebar_position: 3
---

# Google Cloud Pub/Sub

The [pubsub](https://github.com/messaging-go/pubsub) integration reads messages from a Google Cloud Pub/Sub subscription. It uses [`cloud.google.com/go/pubsub/v2`](https://pkg.go.dev/cloud.google.com/go/pubsub/v2). This page describes v0.1.0.

## Installation {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/pubsub
```

You need Go 1.26.4 or newer.

## Usage {#usage}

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

## How messages are received {#receiving}

The Pub/Sub client keeps a subscription open and calls a function for every message. The integration follows that model. The chain runs **once** and stays open until you stop it, and only the part after the integration runs for each message.

This has a few consequences:

- Middlewares before the integration run once, not for every message.
- Everything after the integration runs concurrently.
- The context from earlier middlewares is not used, so cancelling it does not stop the subscription.

## Concurrency {#concurrency}

Your handler is called from several goroutines at the same time. Protect shared state, both in the handler and in your middlewares.

Use `subscriber.ReceiveSettings.MaxOutstandingMessages` to limit how many messages are processed at once. The default of the client is 1000.

## Backoff {#backoff}

Add [backoff](../middlewares/backoff.md) after the consumer middleware, and process one message at a time:

```go
subscriber.ReceiveSettings.MaxOutstandingMessages = 1

processor.
	AddMiddleware(consumer).
	AddMiddleware(backoff.Middleware[*gpubsub.Message](policy, 10))
```

If you stop the consumer during the wait, the message is nacked and delivered again.

:::warning
Keep `MaxOutstandingMessages` at 1 when you use backoff. Its counter is not safe for concurrent use. If you need concurrency, leave backoff out and set a retry policy on the subscription.
:::

## How messages are acknowledged {#acks}

- If your handler returns `nil`, the message is acked.
- If it returns an error, the message is nacked and Pub/Sub delivers it again.

A message can be delivered more than once. Make sure your handler can process the same message twice.

By default a nacked message is delivered again right away. To add a delay, set a retry policy on the subscription. To move messages away after a number of failed attempts, set a dead letter topic on the subscription.

:::warning
Handler errors are **not** passed to the results observer. Log them in your handler or in a [middleware after the integration](../features/error-handling.md#logging).
:::

## When the subscription fails {#subscription-errors}

If the subscription can't be opened, for example because it does not exist, the results observer receives the error and the loop tries again right away. This repeats until the problem is solved, so watch for these errors in the observer.

## Stopping {#stopping}

Call `Stop` on both the processor and the integration, as in the example above:

- `consumer.Stop()` closes the subscription. Messages that are being processed are finished first.
- `processor.Stop()` prevents the loop from opening it again.

When `Run` returns, all messages are finished and you can close the client.

The context of your handler is cancelled as soon as you call `consumer.Stop()`. If the work must be completed, see [Finishing the current message](../middlewares/graceful-shutdown.md#finish-current-message).

:::warning
- Don't rely on the [graceful shutdown](../middlewares/graceful-shutdown.md) middleware here. It does not stop the subscription, so `Run` never returns.
- `consumer.Wait()` returns as soon as `consumer.Stop()` is called, even if messages are still being processed. Wait for `Run` to return instead.
:::
