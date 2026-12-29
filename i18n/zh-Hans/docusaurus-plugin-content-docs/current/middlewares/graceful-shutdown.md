# 优雅关闭

当应用收到 `SIGINT`、`SIGTERM`、`SIGHUP` 或 `SIGQUIT` 时，优雅关闭中间件会停止处理器。随后 `Run` 返回，你可以在应用退出前进行清理。

:::info
某些集成可能需要额外的步骤才能停止。如果是这样，该集成的页面会加以说明。
:::

## 用法 {#usage}

最先添加它，并把处理器传给它：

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

## 收到信号时会发生什么 {#on-signal}

1. 中间件调用处理器的 `Stop`。
2. 它取消传给链中其余部分的上下文。
3. 链完成当前这次运行。
4. `Run` 返回。

第 3 步没有时间限制。如果你的处理函数忽略上下文，关闭过程会一直等到它完成。

## 完成当前消息 {#finish-current-message}

上下文会立即被取消。如果你的处理函数把它传给数据库或 HTTP 客户端，该调用会在关闭期间失败，消息也会算作失败。

如果这项工作必须完成，请让它不受取消的影响，并为它单独设置时间限制：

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

时间限制应当短于平台强制结束应用之前的等待时间。在 Kubernetes 中，默认是 30 秒。

## 使用自己的信号通道 {#custom-channel}

使用 `MiddlewareWithStopSignalChannel` 可以自行决定何时停止。这在测试中，或者需要监听其他信号时很有用：

```go
signals := make(chan os.Signal, 1)
signal.Notify(signals, syscall.SIGTERM)

processor.AddMiddleware(gracefulshutdown.MiddlewareWithStopSignalChannel(signals, processor))
```

:::warning
使用这个中间件时，不要自己调用 `processor.Stop()`。第二次调用 `Stop` 会引发 panic。
:::
