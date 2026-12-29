# 编写集成

集成是一个[中间件](../middlewares/custom-middleware.md)，它获取消息，把消息传下去，然后确认消息。如果你的消息代理尚未得到支持，可以自己编写一个集成。

:::info
[rabbitmq](https://github.com/messaging-go/rabbitmq) 仓库已经存在，但集成尚未实现。欢迎帮忙。
:::

## 示例 {#example}

这个集成适用于任何能够获取和确认消息的客户端：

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

## 准则 {#guidelines}

- **定期返回。** 处理器只能在链的两次运行之间停止。如果没有消息，请短暂等待后返回 `nil`。
- **使用上下文。** 把它传给客户端，这样优雅关闭就能结束正在等待的请求。
- **没有消息时不要调用 `next`。** 后面的中间件需要真实的消息。
- **在 `next` 返回之后再确认**，并且只在它返回 `nil` 时确认。
- **接受接口**，而不是具体的客户端。这样集成更容易测试。
- **说明失败时会发生什么**，以及结果观察函数能否看到错误。

## 在 messaging-go 下发布 {#publishing}

1. 在 [core](https://github.com/messaging-go/core/issues) 中创建 issue，看看是否有人愿意与你合作。
2. 请维护者为该消息代理创建仓库。仓库基于[集成模板](https://github.com/messaging-go/integration-template)创建，其中包含 CI、代码检查和发布流程。
3. 实现中间件和测试，然后创建 pull request。
4. 合并之后，新版本会自动发布。
