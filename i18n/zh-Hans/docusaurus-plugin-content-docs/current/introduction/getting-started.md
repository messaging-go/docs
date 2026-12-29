# 快速开始

messaging-go 帮助你用 Go 编写消息消费者。你只需要写一个处理消息的函数，其余的工作交给中间件：从消息代理读取消息、出错时放慢速度，以及干净地关闭。

在本指南中，你将安装这个库并处理第一批消息。这一步不需要消息代理。

## 环境要求 {#requirements}

Go 1.25 或更高版本。某些集成可能有额外要求，请查看该集成的页面。

## 安装 {#installation}

安装核心库：

```bash
go get github.com/messaging-go/core
```

然后添加你所用消息代理的集成：

```bash
go get github.com/messaging-go/kafka/middlewares/consumer  # Apache Kafka
go get github.com/messaging-go/sqs                         # Amazon SQS
go get github.com/messaging-go/pubsub                      # Google Cloud Pub/Sub
```

## 基本示例 {#basic-example}

这个程序用一个小型中间件代替真实的消息代理，从内存中依次给出三条消息。

```go title="main.go"
package main

import (
	"context"
	"fmt"

	"github.com/messaging-go/core"
)

type Order struct {
	ID string
}

// memorySource plays the role of a broker.
type memorySource struct {
	orders []*Order
	stop   func()
}

func (m *memorySource) Process(
	ctx context.Context,
	_ *Order,
	next func(ctx context.Context, item *Order) error,
) error {
	if len(m.orders) == 0 {
		m.stop()

		return nil
	}

	order := m.orders[0]
	m.orders = m.orders[1:]

	return next(ctx, order)
}

func main() {
	processor := core.New[Order](func(err error) {
		if err != nil {
			fmt.Println("failed:", err)
		}
	})

	processor.AddMiddleware(&memorySource{
		orders: []*Order{{ID: "1"}, {ID: "2"}, {ID: "3"}},
		stop:   processor.Stop,
	})

	processor.Run(processOrder)
}

func processOrder(ctx context.Context, order *Order) error {
	// here, you can focus on your business logic.
	fmt.Println("processing order", order.ID)

	return nil // or error
}
```

运行：

```bash
go run .
```

```text
processing order 1
processing order 2
processing order 3
```

## 发生了什么 {#what-just-happened}

1. `core.New[Order]` 创建一个处理 `Order` 类型消息的处理器。你传入的函数会收到每次循环的结果。
2. `AddMiddleware` 添加消息来源。换成真实的消息代理时，只有这一部分需要改动。
3. `Run` 启动循环，并一直阻塞到 `Stop` 被调用。
4. `processOrder` 是你的处理函数。它每次接收一条消息，失败时返回错误。

## 下一步 {#next-steps}

- 连接真实的消息代理：[Kafka](../integrations/kafka.md)、[Amazon SQS](../integrations/sqs.md) 或 [Google Cloud Pub/Sub](../integrations/pubsub.md)
- 了解本文档中用到的几个[概念](./concepts.md)
- 添加[退避](../middlewares/backoff.md)和[优雅关闭](../middlewares/graceful-shutdown.md)
