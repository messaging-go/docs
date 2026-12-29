# 中间件的顺序

中间件按照添加的顺序运行。处理函数返回后，控制权以相反的顺序依次回到各个中间件。因此，每个中间件都可以在其后所有步骤**之前**和**之后**执行操作。

## 示例 {#example}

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

## 在集成之前还是之后 {#around-the-integration}

相对于集成（也称为消费者中间件）的位置影响最大：

| | 集成之前 | 集成之后 |
| --- | --- | --- |
| 消息 | `nil` | 真实的消息 |
| 没有消息时是否运行 | 是 | 否 |
| 能否看到处理函数的错误 | 仅当集成把错误传出来时 | 能 |

## 推荐顺序 {#recommended-order}

1. **优雅关闭。** 它会取消其后所有步骤的上下文，所以放在最前面。
2. **集成**，负责读取消息。
3. **处理失败的中间件**，例如重试和死信。
4. **退避。** 它始终放在集成之后。请参阅[应该放在哪里](./backoff.md#placement)。
5. **你自己的中间件**，例如日志。放在退避之后，它们就不会把等待时间计算在内。
6. **处理函数。** `Run` 总是把它添加到最后。
