# 为什么使用 messaging-go？

消息消费者一开始很简单：读取消息，处理它，然后确认。接着，你需要在依赖的服务出故障时放慢速度，在部署期间干净地停止，还要记录每条消息的处理时长。很快，业务逻辑就变得难以找到，也难以测试。

messaging-go 把这些问题分开处理。你的处理函数是一个普通函数，其他一切都是中间件，每个只需一行代码即可添加。

```go
package main

import (
	"context"
	"log"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func run(kafkaConsumer consumer.Consumer) {
	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("processing failed:", err)
		}
	})

	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).          // 1 line to stop cleanly
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)). // 1 line to read from Kafka
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))  // 1 line to back off

	processor.Run(sendNotification)
}

func sendNotification(ctx context.Context, message *ckafka.Message) error {
	// only business logic here.
	return nil
}
```

## 你能得到什么 {#what-you-get}

- **所有消息代理都用同样的方式编写。** 换用另一个消息代理时，只需要改消息类型和消费者中间件，其余设置保持不变。
- **处理函数易于测试。** 处理函数接收上下文和消息，并返回错误。你可以在测试中直接调用它，不需要消息代理。
- **小而稳定的核心。** 核心接口不会改变。新功能通过中间件添加。
- **没有隐藏行为。** 默认不添加任何东西。你的程序只会做你所添加的中间件要做的事。

## 它不做什么 {#what-it-does-not-do}

- 它不发送消息。请使用消息代理的客户端库。
- 它不隐藏消息代理。你的处理函数接收的是消息代理自己的消息类型，例如 `*kafka.Message`。
- 它目前还不包含重试、死信、链路追踪和指标中间件。关于如何处理失败的消息，请参阅[处理错误](../features/error-handling.md)。
