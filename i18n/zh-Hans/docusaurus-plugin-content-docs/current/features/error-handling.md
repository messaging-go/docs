# 处理错误

处理函数通过返回错误来报告失败。错误沿着链返回，每个中间件都可以对它做出反应。

消息最终如何处理由集成决定。请阅读你所用集成的页面：

- [Kafka：消息如何提交](../integrations/kafka.md#commits)
- [Amazon SQS：消息如何删除](../integrations/sqs.md#deletes)
- [Google Cloud Pub/Sub：消息如何确认](../integrations/pubsub.md#acks)

## 记录每次失败 {#logging}

并非每个集成都会把处理函数的错误传给结果观察函数。要确保记录这些错误，请在集成**之后**添加一个中间件：

```go
package main

import (
	"context"
	"log"

	"github.com/messaging-go/core"
)

type logErrors[T any] struct{}

func (logErrors[T]) Process(ctx context.Context, item T, next func(ctx context.Context, item T) error) error {
	err := next(ctx, item)
	if err != nil {
		log.Println("handler failed:", err)
	}

	return err
}

func LogErrors[T any]() core.Middleware[T] {
	return logErrors[T]{}
}
```

记录日志后请返回该错误。如果返回 `nil`，集成会认为消息已处理成功。

## 永远无法成功的消息 {#poison-messages}

有些消息每次都会失败，例如格式错误的消息。请在尝试若干次之后停止，并把它们移到死信队列或死信主题，以便日后查看。具体做法请参阅你所用集成的页面。
