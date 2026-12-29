---
sidebar_position: 1
---

# Introduction

A middleware wraps the processing of a message. It can run code before and after the next step, change the context or the message, or stop the chain. In messaging-go every feature is a middleware, including reading from the broker. You add or remove features by adding or removing middlewares.

## Available middlewares {#available}

| Middleware | Package | What it does |
| --- | --- | --- |
| [Backoff](./backoff.md) | `core/middlewares/backoff` | Waits before processing when there were recent errors |
| [Graceful shutdown](./graceful-shutdown.md) | `core/middlewares/gracefulshutdown` | Stops the processor on a signal |
| [Kafka](../integrations/kafka.md) | `kafka/middlewares/consumer` | Reads messages from Kafka |
| [Amazon SQS](../integrations/sqs.md) | `sqs` | Reads messages from SQS |
| [Google Cloud Pub/Sub](../integrations/pubsub.md) | `pubsub` | Reads messages from Pub/Sub |

Missing something? [Write your own](./custom-middleware.md).

## Adding a middleware {#adding}

Pass the middleware to `AddMiddleware` before you call `Run`:

```go
processor := core.New[kafka.Message](observer)

processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer))

processor.Run(handler)
```

## Notes {#notes}

- Middlewares run in the order you add them. See [Order of middlewares](./order-of-middleware.md).
- A middleware added **before** the integration receives a `nil` message. A middleware added **after** it receives the real message.
- One middleware instance is used for all messages. If it keeps state, make it safe for concurrent use, because an integration can process messages concurrently.
