---
sidebar_position: 3
---

# Backoff

The backoff middleware slows down processing when errors occur. This gives a failing dependency time to recover.

:::info
Backoff does not retry a message. It only waits before the next one is processed.
:::

## Usage {#usage}

Add it after the consumer middleware, the one that reads from your broker:

```go
package main

import (
	"time"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
)

func addMiddlewares[T any](processor core.MessageProcessor[T], consumer core.Middleware[*T]) {
	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(consumer).
		AddMiddleware(backoff.Middleware[*T](policy, 10))
}
```

`backoff.Middleware` takes two arguments:

- `policy` decides how long to wait for a given error count.
- `maxError` is the highest error count that is tracked. It limits how long it takes to get back to full speed.

The type parameter is the pointer type. If your message type is `Order`, use `*Order`.

## How it counts {#counting}

The middleware keeps one counter:

- An error adds 1, up to `maxError`.
- A success subtracts 1, down to 0.

Before each message it asks the policy how long to wait. At 0 there is no wait. After several errors, it takes the same number of successes to get back to full speed.

## Policies {#policies}

| Policy | Wait for error count `n` | Example with a 200ms base, `n` = 1, 2, 3, 4 |
| --- | --- | --- |
| `Constant(duration)` | `duration` | 200ms, 200ms, 200ms, 200ms |
| `Linear(base)` | `base × n` | 200ms, 400ms, 600ms, 800ms |
| `Exponential(exponent, base, max)` | `base × exponent^(n-1)` | 200ms, 400ms, 800ms, 1.6s (`exponent` = 2) |
| `Fibonacci(base, max)` | `base × Fib(n)` | 200ms, 200ms, 400ms, 600ms |

For `Exponential` and `Fibonacci`, `max` is the longest wait. Set it to 0 for no limit.

:::warning
Keep `maxError` small. 10 is plenty for most policies. With large values, such as 40 for `Exponential(2, 200*time.Millisecond, max)`, the calculation overflows and the middleware stops waiting, even if you set `max`.
:::

### Jitter {#jitter}

If many instances fail together, they also retry together. `Jitter` spreads them out by making the wait of another policy random:

```go
policy := policies.Jitter(policies.Constant(time.Second), 0.5) // between 0.5s and 1.5s
```

Jitter is applied last, so the wait can be longer than the `max` of the policy it wraps.

### Your own policy {#custom-policy}

A policy is a function from an error count to a duration:

```go
policy := func(count int) time.Duration {
	if count < 3 {
		return 0 // ignore the first errors
	}

	return 10 * time.Second
}
```

## Where to put it {#placement}

Always add backoff **after** the consumer middleware. There it runs once for every message and sees every error of your handler. When there is no message, it does not run and the counter stays as it is.

If you use middlewares that handle failures, such as retry or dead letter, add them between the consumer and backoff. They can return `nil` after they have handled an error, and a backoff before them would never see the failure.

If the context is cancelled during the wait, for example by [graceful shutdown](./graceful-shutdown.md), backoff returns an error and your handler is not called. The message is then treated like any other failed message.

:::warning
The counter is not safe for concurrent use. If your integration processes messages concurrently, limit it to one message at a time.
:::

The page of each integration shows the full setup: [Kafka](../integrations/kafka.md#backoff), [Amazon SQS](../integrations/sqs.md#backoff), [Google Cloud Pub/Sub](../integrations/pubsub.md#backoff).
