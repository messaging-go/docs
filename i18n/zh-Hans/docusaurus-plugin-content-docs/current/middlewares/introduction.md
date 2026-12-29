# 简介

中间件包裹着消息的处理过程。它可以在下一步之前和之后运行代码，修改上下文或消息，或者中止链。在 messaging-go 中，每个功能都是中间件，从消息代理读取消息也不例外。添加或移除中间件，就是添加或移除功能。

## 可用的中间件 {#available}

| 中间件 | 包 | 作用 |
| --- | --- | --- |
| [退避](./backoff.md) | `core/middlewares/backoff` | 最近出现过错误时，在处理前等待 |
| [优雅关闭](./graceful-shutdown.md) | `core/middlewares/gracefulshutdown` | 收到信号时停止处理器 |
| [Kafka](../integrations/kafka.md) | `kafka/middlewares/consumer` | 从 Kafka 读取消息 |
| [Amazon SQS](../integrations/sqs.md) | `sqs` | 从 SQS 读取消息 |
| [Google Cloud Pub/Sub](../integrations/pubsub.md) | `pubsub` | 从 Pub/Sub 读取消息 |

没有你需要的？[编写自己的中间件](./custom-middleware.md)。

## 添加中间件 {#adding}

在调用 `Run` 之前，把中间件传给 `AddMiddleware`：

```go
processor := core.New[kafka.Message](observer)

processor.
	AddMiddleware(gracefulshutdown.Middleware(processor)).
	AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer))

processor.Run(handler)
```

## 注意事项 {#notes}

- 中间件按照添加的顺序运行。请参阅[中间件的顺序](./order-of-middleware.md)。
- 在集成**之前**添加的中间件收到的消息是 `nil`。在集成**之后**添加的中间件收到的是真实的消息。
- 所有消息共用同一个中间件实例。如果它保存状态，请确保它可以安全地并发使用，因为集成可能会并发处理消息。
