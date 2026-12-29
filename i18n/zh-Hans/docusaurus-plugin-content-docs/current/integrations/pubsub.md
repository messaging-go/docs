# Google Cloud Pub/Sub

[pubsub](https://github.com/messaging-go/pubsub) 集成从 Google Cloud Pub/Sub 订阅读取消息。它使用 [`cloud.google.com/go/pubsub/v2`](https://pkg.go.dev/cloud.google.com/go/pubsub/v2)。本页介绍的是 v0.1.0。

## 安装 {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/pubsub
```

需要 Go 1.26.4 或更高版本。

## 用法 {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"syscall"

	gpubsub "cloud.google.com/go/pubsub/v2"

	"github.com/messaging-go/core"
	"github.com/messaging-go/pubsub"
)

func main() {
	client, err := gpubsub.NewClient(context.Background(), "my-project")
	if err != nil {
		log.Fatal(err)
	}
	defer client.Close()

	subscriber := client.Subscriber("my-subscription")
	subscriber.ReceiveSettings.MaxOutstandingMessages = 100

	processor := core.New[gpubsub.Message](func(err error) {
		if err != nil {
			log.Println("pubsub error:", err)
		}
	})

	consumer := pubsub.New(subscriber)
	processor.AddMiddleware(consumer)

	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		<-signals
		processor.Stop()
		consumer.Stop()
	}()

	processor.Run(processMessage)
}

func processMessage(ctx context.Context, message *gpubsub.Message) error {
	log.Printf("received %s", message.Data)

	return nil // or error
}
```

## 消息如何接收 {#receiving}

Pub/Sub 客户端会保持订阅打开，并为每条消息调用一个函数。这个集成遵循同样的模型：链只运行**一次**，并一直保持打开，直到你停止它。只有集成之后的部分会针对每条消息运行。

这会带来以下影响：

- 集成之前的中间件只运行一次，而不是每条消息运行一次。
- 集成之后的所有内容都会并发运行。
- 不会使用前面中间件的上下文，因此取消该上下文不会停止订阅。

## 并发 {#concurrency}

你的处理函数会同时被多个 goroutine 调用。请保护共享状态，处理函数和中间件中都要注意。

使用 `subscriber.ReceiveSettings.MaxOutstandingMessages` 限制同时处理的消息数量。客户端的默认值是 1000。

## 退避 {#backoff}

把[退避](../middlewares/backoff.md)添加到消费者中间件之后，并且一次只处理一条消息：

```go
subscriber.ReceiveSettings.MaxOutstandingMessages = 1

processor.
	AddMiddleware(consumer).
	AddMiddleware(backoff.Middleware[*gpubsub.Message](policy, 10))
```

如果你在等待期间停止消费者，消息会被拒绝（nack）并再次投递。

:::warning
使用退避时，请让 `MaxOutstandingMessages` 保持为 1，因为它的计数器不能安全地并发使用。如果需要并发，请不要使用退避，改为在订阅上设置重试策略。
:::

## 消息如何确认 {#acks}

- 如果处理函数返回 `nil`，消息会被确认（ack）。
- 如果返回错误，消息会被拒绝（nack），Pub/Sub 会再次投递。

一条消息可能会投递多次。请确保处理函数能够重复处理同一条消息。

默认情况下，被拒绝的消息会立即再次投递。要增加延迟，请在订阅上设置重试策略。要在失败若干次之后移走消息，请在订阅上设置死信主题。

:::warning
处理函数的错误**不会**传给结果观察函数。请在处理函数中，或在[集成之后的中间件](../features/error-handling.md#logging)中记录它们。
:::

## 订阅失败时 {#subscription-errors}

如果无法打开订阅，例如订阅不存在，结果观察函数会收到错误，循环会立即重试。问题解决之前会一直重复，因此请在结果观察函数中留意这些错误。

## 停止 {#stopping}

如上面的示例所示，处理器和集成都需要调用 `Stop`：

- `consumer.Stop()` 关闭订阅。正在处理的消息会先完成。
- `processor.Stop()` 防止循环再次打开订阅。

当 `Run` 返回时，所有消息都已处理完毕，你可以关闭客户端。

一旦调用 `consumer.Stop()`，处理函数的上下文就会被取消。如果工作必须完成，请参阅[完成当前消息](../middlewares/graceful-shutdown.md#finish-current-message)。

:::warning
- 在这里不要依赖[优雅关闭](../middlewares/graceful-shutdown.md)中间件。它不会停止订阅，因此 `Run` 永远不会返回。
- 只要调用了 `consumer.Stop()`，`consumer.Wait()` 就会返回，即使仍有消息正在处理。请改为等待 `Run` 返回。
:::
