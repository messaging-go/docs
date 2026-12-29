---
sidebar_position: 4
---

# Graceful shutdown

The graceful shutdown middleware stops the processor when the application receives `SIGINT`, `SIGTERM`, `SIGHUP` or `SIGQUIT`. `Run` then returns, and you can clean up before the application exits.

:::info
An integration can need an extra step to stop. If it does, its page says so.
:::

## Usage {#usage}

Add it first, and pass it the processor:

```go
package main

import (
	"log"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
)

func run[T any](consumer core.Middleware[*T], handler core.Processor[T]) {
	processor := core.New[T](func(err error) {
		if err != nil {
			log.Println(err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumer)

	processor.Run(handler) // returns after a signal

	log.Println("stopped") // close your clients here
}
```

## What happens on a signal {#on-signal}

1. The middleware calls `Stop` on the processor.
2. It cancels the context that was passed to the rest of the chain.
3. The current run of the chain finishes.
4. `Run` returns.

There is no time limit for step 3. If your handler ignores the context, shutdown waits until it is done.

## Finishing the current message {#finish-current-message}

The context is cancelled right away. If your handler passes it to a database or an HTTP client, that call fails during shutdown and the message counts as failed.

If the work must be completed, detach it from the cancellation and give it its own time limit:

```go
package main

import (
	"context"
	"time"
)

type Order struct {
	ID string
}

func handler(ctx context.Context, order *Order) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()

	return save(ctx, order)
}

func save(ctx context.Context, order *Order) error {
	return nil // your database call
}
```

Choose a limit that is shorter than the time your platform waits before it kills the application. In Kubernetes this is 30 seconds by default.

## Using your own signal channel {#custom-channel}

Use `MiddlewareWithStopSignalChannel` to decide yourself when to stop. This is useful in tests, or when you want to listen to other signals:

```go
signals := make(chan os.Signal, 1)
signal.Notify(signals, syscall.SIGTERM)

processor.AddMiddleware(gracefulshutdown.MiddlewareWithStopSignalChannel(signals, processor))
```

:::warning
Don't call `processor.Stop()` yourself when you use this middleware. The second call to `Stop` panics.
:::
