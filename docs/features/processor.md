---
sidebar_position: 1
---

# Processor

The processor runs your middleware chain in a loop. This is its interface:

```go
type MessageProcessor[MessageType any] interface {
	AddMiddleware(middleware Middleware[*MessageType]) MessageProcessor[MessageType]
	Stop()
	Run(processor Processor[MessageType])
}
```

## Creating a processor {#creating}

`core.New` takes the message type and a results observer:

```go
processor := core.New[kafka.Message](func(err error) {
	if err != nil {
		log.Println(err)
	}
})
```

The type is the message itself, not a pointer. Middlewares and the handler receive a pointer to it, in this case `*kafka.Message`.

:::warning
The observer is required. It is called after every run of the chain, also when the result is `nil`. Always check for `nil`, and keep it fast because it runs inside the loop.
:::

## Adding middlewares {#adding-middlewares}

`AddMiddleware` adds a step to the end of the chain and returns the processor, so you can chain the calls. The [order](../middlewares/order-of-middleware.md) matters.

Add all middlewares before you call `Run`.

## Running {#running}

`Run` adds your handler as the last step and starts the loop. It blocks until the processor is stopped. Each run of the chain starts with an empty context and a `nil` message, and it is up to an [integration](../introduction/concepts.md#integration) to provide the message.

:::info
Without an integration, your handler is called in a tight loop with a `nil` message.
:::

Call `Run` once per processor. To start again after stopping, create a new processor.

The core does not recover from panics. If your handler panics, the application crashes unless one of your middlewares recovers.

## Stopping {#stopping}

`Stop` tells the loop to end. The current run of the chain finishes first, and then `Run` returns. `Stop` does not interrupt a handler that is still working.

:::warning
Call `Stop` only once. A second call panics. If you use the [graceful shutdown](../middlewares/graceful-shutdown.md) middleware, it calls `Stop` for you.
:::

## Processing messages in parallel {#parallel}

A processor runs the chain one run at a time. To process more messages, run more instances of your application, or start several processors with their own consumers.

An integration can also call your handler concurrently within one run. If it does, its page says so.
