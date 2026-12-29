# Amazon SQS

[sqs](https://github.com/messaging-go/sqs) 集成从 Amazon SQS 读取消息。它使用 [AWS SDK for Go v2](https://github.com/aws/aws-sdk-go-v2)。本页介绍的是 v1.0.0。

## 安装 {#installation}

```bash
go get github.com/messaging-go/core
go get github.com/messaging-go/sqs
go get github.com/aws/aws-sdk-go-v2/config
```

需要 Go 1.26.4 或更高版本。批量处理需要 `core` v1.0.4 或更高版本。

## 用法 {#usage}

```go title="main.go"
package main

import (
	"context"
	"log"
	"os"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	awssqs "github.com/aws/aws-sdk-go-v2/service/sqs"
	"github.com/aws/aws-sdk-go-v2/service/sqs/types"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/sqs"
)

func main() {
	cfg, err := config.LoadDefaultConfig(context.Background())
	if err != nil {
		log.Fatal(err)
	}

	client := awssqs.NewFromConfig(cfg)
	queueURL := os.Getenv("QUEUE_URL")

	processor := core.New[types.Message](func(err error) {
		if err != nil {
			log.Println("sqs error:", err)
		}
	})

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(sqs.New(client, func(context.Context) *awssqs.ReceiveMessageInput {
			return &awssqs.ReceiveMessageInput{
				QueueUrl:            aws.String(queueURL),
				MaxNumberOfMessages: 10,
				WaitTimeSeconds:     20,
			}
		}))

	processor.Run(processMessage)
}

func processMessage(ctx context.Context, message *types.Message) error {
	log.Printf("received %s", aws.ToString(message.Body))

	return nil // or error
}
```

## 配置 {#configuration}

`sqs.New` 的第二个参数是一个返回请求的函数，每次请求之前都会调用它。请每次都返回一个新的 `ReceiveMessageInput`。

- `QueueUrl`（必需）：队列的 URL。
- `MaxNumberOfMessages`：一次获取多少条消息，范围是 1 到 10。SQS 的默认值是 1。
- `WaitTimeSeconds`：SQS 等待消息的时间，最长 20 秒。如果保留为 0，集成会使用 5。这意味着无法使用短轮询。
- `VisibilityTimeout`：获取的消息对其他消费者隐藏多久。如果不设置，则使用队列的设置。

:::tip
同一批消息是逐条处理的。可见性超时必须足够处理**整批消息**，否则在你还在处理第一条消息时，最后几条可能会再次投递。
:::

## 消息如何删除 {#deletes}

- 如果处理函数返回 `nil`，消息会被删除。
- 如果返回错误，消息会留在队列中，SQS 会在可见性超时后再次投递。同批的其余消息仍会继续处理。
- 如果删除失败，结果观察函数会收到错误。同批的其余消息会被跳过，稍后再次投递。

一条消息可能会投递多次。请确保处理函数能够重复处理同一条消息。

:::warning
处理函数的错误**不会**传给结果观察函数。请在处理函数中，或在[集成之后的中间件](../features/error-handling.md#logging)中记录它们。
:::

## 退避 {#backoff}

把[退避](../middlewares/backoff.md)添加到消费者中间件之后：

```go
processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(sqs.New(client, receiveInput)).
	AddMiddleware(backoff.Middleware[*types.Message](policy, 10))
```

等待时间会计入这条消息以及同批其余消息的可见性超时，因此请选择足够长的超时时间。如果应用在等待期间关闭，消息会留在队列中并再次投递。

## 请求失败时 {#request-errors}

如果对 SQS 的请求因临时错误而失败，AWS SDK 会再次尝试，默认最多尝试 3 次。之后，或者当错误是永久性的，结果观察函数会收到错误，循环会立即发送下一个请求。因此，队列 URL 错误或缺少权限会连续产生大量失败的请求，请在结果观察函数中留意这些错误。

## 死信 {#dead-letters}

在队列上设置重新驱动策略（redrive policy）。这样，消息在失败若干次之后，SQS 会把它移到死信队列。你不需要为此编写任何代码。

## 停止 {#stopping}

[优雅关闭](../middlewares/graceful-shutdown.md)中间件也会结束正在等待消息的请求。此时结果观察函数会收到一个 `context canceled` 错误，可以忽略它。同批中尚未开始处理的消息会留在队列中。
