# 退避

退避中间件会在出现错误时放慢处理速度，让出故障的依赖服务有时间恢复。

:::info
退避不会重试消息。它只是在处理下一条消息之前等待。
:::

## 用法 {#usage}

把它添加到消费者中间件之后，也就是从消息代理读取消息的那个中间件：

```go
package main

import (
	"time"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
)

func addMiddlewares[T any](processor core.MessageProcessor[T], consumer core.Middleware[*T]) {
	policy := policies.Exponential(2, 200*time.Millisecond, 30*time.Second)

	processor.
		AddMiddleware(consumer).
		AddMiddleware(backoff.Middleware[*T](policy, 10))
}
```

`backoff.Middleware` 接受两个参数：

- `policy` 决定在给定错误计数下等待多久。
- `maxError` 是错误计数的上限。它限制了恢复到全速所需的时间。

类型参数是指针类型。如果你的消息类型是 `Order`，请使用 `*Order`。

## 如何计数 {#counting}

中间件维护一个计数器：

- 出现错误时加 1，最多到 `maxError`。
- 成功时减 1，最少到 0。

处理每条消息之前，它会向策略询问需要等待多久。计数为 0 时不等待。连续出错几次之后，需要同样次数的成功才能恢复到全速。

## 策略 {#policies}

| 策略 | 错误计数为 `n` 时的等待时间 | 基准为 200ms，`n` = 1、2、3、4 时的示例 |
| --- | --- | --- |
| `Constant(duration)` | `duration` | 200ms、200ms、200ms、200ms |
| `Linear(base)` | `base × n` | 200ms、400ms、600ms、800ms |
| `Exponential(exponent, base, max)` | `base × exponent^(n-1)` | 200ms、400ms、800ms、1.6s（`exponent` = 2） |
| `Fibonacci(base, max)` | `base × Fib(n)` | 200ms、200ms、400ms、600ms |

对于 `Exponential` 和 `Fibonacci`，`max` 是最长等待时间。设为 0 表示没有上限。

:::warning
请把 `maxError` 设得小一些，对大多数策略来说 10 就足够了。如果数值很大，例如对 `Exponential(2, 200*time.Millisecond, max)` 使用 40，计算会溢出，中间件将不再等待，即使设置了 `max` 也是如此。
:::

### 抖动 {#jitter}

如果许多实例同时失败，它们也会同时重试。`Jitter` 让另一个策略的等待时间变得随机，从而把它们错开：

```go
policy := policies.Jitter(policies.Constant(time.Second), 0.5) // between 0.5s and 1.5s
```

抖动最后才应用，因此等待时间可能会超过被包裹策略的 `max`。

### 自定义策略 {#custom-policy}

策略是一个从错误计数到时长的函数：

```go
policy := func(count int) time.Duration {
	if count < 3 {
		return 0 // ignore the first errors
	}

	return 10 * time.Second
}
```

## 应该放在哪里 {#placement}

始终把退避添加到消费者中间件**之后**。在这个位置，它对每条消息运行一次，并能看到处理函数的每个错误。没有消息时它不会运行，计数器保持不变。

如果你使用重试或死信等处理失败的中间件，请把它们添加到消费者中间件和退避之间。它们处理完错误后可能返回 `nil`，放在它们前面的退避永远看不到失败。

如果上下文在等待期间被取消，例如由[优雅关闭](./graceful-shutdown.md)取消，退避会返回错误，你的处理函数不会被调用。这条消息随后会像其他失败的消息一样处理。

:::warning
计数器不能安全地并发使用。如果你的集成会并发处理消息，请限制为一次处理一条。
:::

每个集成的页面都给出了完整的设置：[Kafka](../integrations/kafka.md#backoff)、[Amazon SQS](../integrations/sqs.md#backoff)、[Google Cloud Pub/Sub](../integrations/pubsub.md#backoff)。
