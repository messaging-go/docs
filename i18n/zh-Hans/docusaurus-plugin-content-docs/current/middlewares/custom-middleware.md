# 编写自己的中间件

任何实现了以下接口的类型都是中间件：

```go
type Middleware[T any] interface {
	Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error
}
```

`Process` 接收：

- `ctx`：携带取消信号和值。请把它或基于它创建的上下文继续传递下去。
- `item`：消息。如果你的中间件位于集成之前，它是 `nil`。
- `next`：链的其余部分。调用它以继续，不调用则在此停止。

你返回的错误会传给前一个中间件。

## 示例：日志 {#logging}

这个中间件记录每条消息的处理时长。它适用于所有消息类型：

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

把它添加到集成之后，并使用指针类型：

```go
processor.AddMiddleware(LogDuration[*kafka.Message]())
```

## 示例：重试 {#retry}

你可以多次调用 `next`。这个中间件会对一条消息尝试几次，然后才放弃：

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
多次调用 `next` 需要 `core` v1.0.4 或更高版本。
:::

重试期间会一直占住这条消息，因此请让总时长保持较短。如果最后一次尝试也失败，错误会传给前一个中间件。

## 建议 {#tips}

- 除非你已经处理了失败，否则请返回 `next` 的错误。返回 `nil` 等于告诉集成消息已处理成功。
- 在构造函数中一次性创建状态。所有消息使用同一个实例。
- `Process` 可能会并发运行，这取决于集成。请用互斥锁或原子类型保护共享状态。
- 测试时，直接调用 `Process`，并传入你自己控制的 `next` 函数。

你的中间件对其他人也有用吗？请参阅[参与贡献](../contributing/contributing.md)。
