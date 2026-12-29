---
sidebar_position: 5
---

# Write your own

A middleware is any type that implements this interface:

```go
type Middleware[T any] interface {
	Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error
}
```

`Process` receives:

- `ctx`: carries cancellation and values. Pass it on, or a context based on it.
- `item`: the message. It is `nil` if your middleware comes before the integration.
- `next`: the rest of the chain. Call it to continue. Don't call it to stop here.

The error you return goes to the middleware before yours.

## Example: logging {#logging}

This middleware logs how long each message took. It works with every message type:

```go
package main

import (
	"context"
	"log"
	"time"

	"github.com/messaging-go/core"
)

type logDuration[T any] struct{}

func (logDuration[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
	start := time.Now()
	err := next(ctx, item)
	log.Printf("processed in %s, error: %v", time.Since(start), err)

	return err
}

func LogDuration[T any]() core.Middleware[T] {
	return logDuration[T]{}
}
```

Add it after the integration, with the pointer type:

```go
processor.AddMiddleware(LogDuration[*kafka.Message]())
```

## Example: retry {#retry}

You can call `next` more than once. This middleware tries a message a few times before giving up:

```go
package main

import (
	"context"
	"time"

	"github.com/messaging-go/core"
)

type retry[T any] struct {
	attempts int
	wait     time.Duration
}

func (r retry[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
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

func Retry[T any](attempts int, wait time.Duration) core.Middleware[T] {
	return retry[T]{attempts: attempts, wait: wait}
}
```

:::info
Calling `next` more than once requires `core` v1.0.4 or newer.
:::

The message is held while it retries, so keep the total time short. If the last attempt fails too, the error goes to the middleware before it.

## Tips {#tips}

- Return the error from `next` unless you handled the failure. Returning `nil` tells the integration that the message was processed.
- Create state once in the constructor. The same instance is used for every message.
- `Process` can run concurrently, depending on the integration. Protect shared state with a mutex or an atomic.
- Test it by calling `Process` directly with a `next` function you control.

Would your middleware help others? See [Contributing](../contributing/contributing.md).
