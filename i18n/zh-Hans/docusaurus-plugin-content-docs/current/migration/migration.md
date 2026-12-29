# 从 kp 迁移

messaging-go 源自 [kp](https://github.com/honestbank/kp)，一个用于处理 Kafka 消息的库。两者的思路相同：一个处理器、一条中间件链和一个处理函数。核心库不再依赖 Kafka，因此也能用于其他消息代理。

本页针对 kp v2。

:::danger
消费者组的名称必须与原来完全一致。如果名称变了，Kafka 会把你的程序当作新的消费者。当 `auto.offset.reset` 设为 `earliest` 时，它会重新处理主题中的每一条消息。
:::

## 有哪些变化 {#what-changed}

| | kp v2 | messaging-go |
| --- | --- | --- |
| 创建处理器 | `v2.New[kafka.Message]()` | `core.New[kafka.Message](observer)` |
| 启动 | `err := processor.Run(handler)` | `processor.Run(handler)`，没有返回值 |
| 到达链末端的错误 | 被丢弃 | 传给结果观察函数 |
| 调用两次 `Stop` | 允许 | 引发 panic |
| Kafka 配置 | `config.Kafka` 结构体 | `confluent-kafka-go` 的 `kafka.ConfigMap` |
| 自动提交 | 始终关闭 | 由你把 `enable.auto.commit` 设为 `false` |
| 优雅关闭 | 调用你的函数 | 调用 `Stop` 并取消上下文 |
| 退避 | 来自 `honestbank/backoff-policy` 的策略 | `core` 自带策略 |
| 生产者和 schema registry | 包含 | 不包含 |
| 重试、死信、链路追踪、指标 | 包含 | 尚未包含，[可复用 kp 的中间件](#reuse-kp-middlewares) |

你的处理函数不需要改动，仍然是 `func(ctx context.Context, message *kafka.Message) error`。

## 配置 {#configuration}

以前由 kp 为你生成 Kafka 配置，现在需要自己编写。如果你用过 `WithDefaults()`，以下设置可以保持相同的行为：

```go
client, err := kafka.NewConsumer(&kafka.ConfigMap{
	"bootstrap.servers":  "localhost:9092",
	"group.id":           "the-same-group-as-before",
	"enable.auto.commit": false,
	"auto.offset.reset":  "earliest",
	"session.timeout.ms": 30000,
	"client.id":          "rdkafka",
})
```

## 复用 kp 的中间件 {#reuse-kp-middlewares}

kp 中间件与 messaging-go 中间件的方法相同，因此可以原样添加到新的处理器中。这样，在迁移期间重试和死信可以继续工作：

```go
package main

import (
	"log"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"
	"github.com/honestbank/kp/v2/middlewares/deadletter"
	"github.com/honestbank/kp/v2/middlewares/retry"
	"github.com/honestbank/kp/v2/middlewares/retry_count"
	"github.com/honestbank/kp/v2/producer"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func addMiddlewares(
	processor core.MessageProcessor[ckafka.Message],
	kafkaConsumer consumer.Consumer, // subscribed to the main topic and the retry topic
	retryProducer producer.UntypedProducer,
	deadletterProducer producer.UntypedProducer,
) {
	onProduceError := func(err error) { log.Println("failed to produce:", err) }
	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
		AddMiddleware(retry.NewRetryMiddleware(retryProducer, onProduceError)).
		AddMiddleware(deadletter.NewBuilder().OnProduceErrors(onProduceError).Build(deadletterProducer, 5)).
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10)).
		AddMiddleware(retry_count.NewRetryCountMiddleware())
}
```

:::warning
请把[退避](../middlewares/backoff.md)放在重试和死信中间件之后。重试中间件会处理错误并返回 `nil`，放在它前面的退避永远看不到失败。
:::

## 步骤 {#steps}

1. 从 Kafka 管理界面复制消费者组的名称，不要凭记忆填写。kp v1 会在你配置的名称后面加上 `-kp`。
2. 用 `confluent-kafka-go` 消费者和 `consumer.New` 替换 kp 的消费者。
3. 用 `core.New` 替换 `v2.New`，并在结果观察函数中记录错误。
4. 用 `core` 中的退避和优雅关闭中间件替换原来的中间件。
5. 如果处理函数会把上下文传给其他调用，请阅读[完成当前消息](../middlewares/graceful-shutdown.md#finish-current-message)。在 kp 中，关闭时不会取消上下文。
6. 先在预发布环境中试运行。
