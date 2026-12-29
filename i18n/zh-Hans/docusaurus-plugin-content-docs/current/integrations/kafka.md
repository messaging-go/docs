# Kafka

[kafka](https://github.com/messaging-go/kafka) 集成从 Apache Kafka 读取消息。它基于 [confluent-kafka-go](https://github.com/confluentinc/confluent-kafka-go) 构建。本页介绍的是 v1.0.0。

## 安装 {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/kafka/middlewares/consumer
```

需要 Go 1.25 或更高版本。`confluent-kafka-go` 需要 `cgo`，因此构建时请设置 `CGO_ENABLED=1` 并准备好 C 编译器。

:::warning
使用 v1.0.0 时，`go mod tidy` 会报错，因为该版本没有包含其自身测试所用的包 `kafka/test/mocks`。你的代码不受影响。运行 `go mod tidy -e` 可以忽略错误并继续。
:::

## 用法 {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

func main() {
	client, err := ckafka.NewConsumer(&ckafka.ConfigMap{
		"bootstrap.servers":  "localhost:9092",
		"group.id":           "send-login-notification-worker",
		"auto.offset.reset":  "earliest",
		"enable.auto.commit": false,
	})
	if err != nil {
		log.Fatal(err)
	}

	kafkaConsumer, err := consumer.New(client, []string{"user-logged-in"})
	if err != nil {
		log.Fatal(err)
	}

	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("processing failed:", err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer))

	processor.Run(processUserLoggedIn)

	if err := kafkaConsumer.Close(); err != nil {
		log.Println(err)
	}
}

func processUserLoggedIn(ctx context.Context, message *ckafka.Message) error {
	log.Printf("received %s", message.Value)

	return nil // or error
}
```

:::tip
有两个包都叫 `consumer`。`kafka/consumer` 封装了 Kafka 客户端，`kafka/middlewares/consumer` 则是中间件。示例中把第二个导入为 `consumermw`。
:::

## 配置 {#configuration}

Kafka 客户端由你自己创建，因此所有 [librdkafka 选项](https://github.com/confluentinc/librdkafka/blob/master/CONFIGURATION.md)都可以使用。以下几项最重要：

- `group.id`（必需）：消费者组。同一组的实例共同分担主题的分区。
- `enable.auto.commit`：请设为 `false`。中间件会自行提交每条消息。如果启用自动提交，消息可能在处理之前就被提交。
- `auto.offset.reset`：新的消费者组从哪里开始。`earliest` 从最早的消息开始，`latest` 只读取新消息。
- `max.poll.interval.ms`：你的处理函数（包括退避时间）必须在此时间内完成。否则 Kafka 会把分区交给另一个消费者。默认值为 5 分钟。

## 消息如何提交 {#commits}

中间件轮询一条消息，运行链的其余部分，然后提交偏移量。即使链的其余部分返回错误，它也会提交。这是有意的设计：失败的消息不会阻塞它后面的消息。

错误应当在到达消费者中间件之前，由另外两个中间件捕获：

- **重试**把失败的消息发送到重试主题，以便稍后再次处理。
- **死信**把用尽尝试次数的消息发送到死信主题。

:::info
这两个中间件尚未移植到 messaging-go。在此之前，请[使用 kp 的中间件](../migration/migration.md#reuse-kp-middlewares)，它们可以原样用于这个集成。
:::

:::warning
如果没有它们，失败的消息只会报告给结果观察函数，不会再次投递。
:::

如果提交本身失败，错误会被忽略。重启或再均衡之后，消息可能会再次投递。请确保处理函数能够重复处理同一条消息。

## 退避 {#backoff}

把[退避](../middlewares/backoff.md)添加到消费者中间件之后，并且放在重试和死信之后：

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
	AddMiddleware(retryMiddleware).
	AddMiddleware(deadletterMiddleware).
	AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))
```

如果应用在等待期间关闭，消息会算作失败。它随后会进入重试主题；如果已经没有剩余的尝试次数，则进入死信主题，因此不会丢失。

## 没有消息时 {#no-messages}

每次轮询最多等待 100ms。如果没有消息，本次链的运行就此结束，循环重新开始。Kafka 客户端的错误也按同样的方式处理，因为客户端能够自行从大多数错误中恢复。这些错误不会传给结果观察函数。

## 发送消息 {#producing}

这个集成只读取消息。要发送消息，请直接使用 `confluent-kafka-go`，做法见[端到端示例](../examples/kafka-end-to-end.md)。
