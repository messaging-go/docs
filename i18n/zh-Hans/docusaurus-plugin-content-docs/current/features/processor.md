# 处理器

处理器在循环中运行你的中间件链。它的接口如下：

```go
type MessageProcessor[MessageType any] interface {
	AddMiddleware(middleware Middleware[*MessageType]) MessageProcessor[MessageType]
	Stop()
	Run(processor Processor[MessageType])
}
```

## 创建处理器 {#creating}

`core.New` 需要消息类型和一个结果观察函数：

```go
processor := core.New[kafka.Message](func(err error) {
	if err != nil {
		log.Println(err)
	}
})
```

这里的类型是消息本身，而不是指针。中间件和处理函数收到的是指向它的指针，在本例中是 `*kafka.Message`。

:::warning
结果观察函数是必需的。链每次运行后都会调用它，结果为 `nil` 时也一样。请务必检查 `nil`，并让它尽快返回，因为它在循环内运行。
:::

## 添加中间件 {#adding-middlewares}

`AddMiddleware` 在链的末尾添加一个步骤并返回处理器，因此可以链式调用。[顺序](../middlewares/order-of-middleware.md)很重要。

请在调用 `Run` 之前添加所有中间件。

## 运行 {#running}

`Run` 把你的处理函数添加为最后一步，然后启动循环。它会一直阻塞，直到处理器停止。链每次运行时都从空的上下文和 `nil` 消息开始，由[集成](../introduction/concepts.md#integration)负责提供消息。

:::info
如果没有集成，你的处理函数会在循环中被不停地调用，收到的消息始终是 `nil`。
:::

每个处理器只能调用一次 `Run`。停止后如需再次启动，请创建新的处理器。

核心库不会从 panic 中恢复。如果处理函数发生 panic，应用会崩溃，除非你的某个中间件进行了恢复。

## 停止 {#stopping}

`Stop` 让循环结束。链会先完成当前这次运行，然后 `Run` 返回。`Stop` 不会打断仍在工作的处理函数。

:::warning
`Stop` 只能调用一次，第二次调用会引发 panic。如果你使用[优雅关闭](../middlewares/graceful-shutdown.md)中间件，它会替你调用 `Stop`。
:::

## 并行处理消息 {#parallel}

处理器一次只运行一遍链。要处理更多消息，可以运行更多应用实例，或者启动多个处理器，并为每个处理器配置各自的消费者。

集成也可能在一次运行中并发调用你的处理函数。如果是这样，该集成的页面会加以说明。
