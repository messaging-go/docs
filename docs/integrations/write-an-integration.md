---
sidebar_position: 4
---

# Write an integration

An integration is a [middleware](../middlewares/custom-middleware.md) that fetches a message, passes it on, and acknowledges it. If your broker is not supported yet, you can write one.

:::info
A [rabbitmq](https://github.com/messaging-go/rabbitmq) repository exists, but the integration is not implemented yet. Help is welcome.
:::

## Example {#example}

This integration works with any client that can fetch and acknowledge a message:

```go
package mybroker

import (
	"context"
	"fmt"
)

type Message struct {
	ID   string
	Body []byte
}

type Client interface {
	// Receive waits a short time and returns nil if there is no message.
	Receive(ctx context.Context) (*Message, error)
	Ack(ctx context.Context, message *Message) error
}

type Handler struct {
	client Client
}

func New(client Client) *Handler {
	return &Handler{client: client}
}

func (h *Handler) Process(
	ctx context.Context,
	_ *Message,
	next func(ctx context.Context, item *Message) error,
) error {
	message, err := h.client.Receive(ctx)
	if err != nil {
		return fmt.Errorf("failed to receive message: %w", err)
	}

	if message == nil {
		return nil // nothing to do, the loop calls us again
	}

	if err := next(ctx, message); err != nil {
		return err // not acknowledged, so the broker delivers it again
	}

	// the message was processed, so acknowledge it even during a shutdown
	if err := h.client.Ack(context.WithoutCancel(ctx), message); err != nil {
		return fmt.Errorf("failed to acknowledge message: %w", err)
	}

	return nil
}
```

## Guidelines {#guidelines}

- **Return regularly.** The processor can only stop between two runs of the chain. If there is no message, wait a short time and return `nil`.
- **Use the context.** Pass it to the client, so that graceful shutdown can end a waiting request.
- **Don't call `next` without a message.** Middlewares after yours expect a real one.
- **Acknowledge after `next` returns**, and only if it returned `nil`.
- **Accept an interface** instead of a concrete client. This makes the integration easy to test.
- **Document what happens on failure**, and whether the results observer sees the error.

## Publishing it under messaging-go {#publishing}

1. Open an issue in [core](https://github.com/messaging-go/core/issues) to see if someone wants to work on it with you.
2. Ask the maintainers to create a repository for the broker. It is created from the [integration template](https://github.com/messaging-go/integration-template), which includes CI, linting and releases.
3. Implement the middleware and its tests, and open a pull request.
4. Once it is merged, a new version is released automatically.
