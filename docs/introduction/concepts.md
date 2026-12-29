---
sidebar_position: 3
---

# Concepts

These are the words used across the docs.

## Processor {#processor}

The processor runs the loop. It calls the middleware chain again and again until you stop it. You create one with `core.New`. See [Processor](../features/processor.md).

## Middleware {#middleware}

A middleware is a step in the chain. It can do something before the next step, after it, or both. It can also decide not to call the next step at all. See [Middlewares](../middlewares/introduction.md).

## Integration {#integration}

An integration is a middleware that brings messages in from a broker. Each run of the chain starts without a message. The integration fetches one and passes it to the next step. It also acknowledges the message afterwards.

## Handler {#handler}

The handler is your function. It is always the last step of the chain. It returns `nil` if the message was processed, or an error if it was not.

## Results observer {#results-observer}

The results observer is the function you pass to `core.New`. It receives the result of every run of the chain. Use it for logging. See [Handling errors](../features/error-handling.md).

## How they fit together {#how-they-fit-together}

```text
Run ──► middleware ──► integration ──► middleware ──► handler
                       (fetches a                        │
                        message)                         │
observer ◄── middleware ◄── integration ◄── middleware ◄─┘
                            (acknowledges)          error or nil
```

A message travels from left to right. The result travels back through the same steps in reverse order. Then the loop starts again.
