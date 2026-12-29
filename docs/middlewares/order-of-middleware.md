---
sidebar_position: 2
---

# Order of middlewares

Middlewares run in the order you add them. After the handler returns, control goes back through them in reverse order. This lets each middleware act both **before** and **after** everything that comes after it.

## Example {#example}

```go title="main.go"
package main

import (
	"context"
	"fmt"

	"github.com/messaging-go/core"
)

type printer struct {
	name string
}

func (p printer) Process(ctx context.Context, item *string, next func(ctx context.Context, item *string) error) error {
	fmt.Println(p.name, "before")
	err := next(ctx, item)
	fmt.Println(p.name, "after")

	return err
}

func main() {
	processor := core.New[string](func(error) {})

	processor.
		AddMiddleware(printer{name: "A"}).
		AddMiddleware(printer{name: "B"}).
		AddMiddleware(printer{name: "C"})

	processor.Run(func(ctx context.Context, item *string) error {
		fmt.Println("handler")
		processor.Stop() // stop after the first run

		return nil
	})
}
```

```text
A before
B before
C before
handler
C after
B after
A after
```

## Before or after the integration {#around-the-integration}

The position relative to the integration, also called the consumer middleware, makes the biggest difference:

| | Before the integration | After the integration |
| --- | --- | --- |
| Message | `nil` | The real message |
| Runs when there is no message | Yes | No |
| Sees handler errors | Only if the integration passes them on | Yes |

## Recommended order {#recommended-order}

1. **Graceful shutdown.** It cancels the context of everything after it, so it goes first.
2. **The integration**, which reads the message.
3. **Middlewares that handle failures**, such as retry and dead letter.
4. **Backoff.** It always goes after the integration. See [where to put it](./backoff.md#placement).
5. **Your own middlewares**, such as logging. After backoff, they don't measure the time spent waiting.
6. **The handler.** `Run` always adds it last.
