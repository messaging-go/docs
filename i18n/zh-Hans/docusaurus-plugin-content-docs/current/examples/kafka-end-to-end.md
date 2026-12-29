# Kafka 端到端示例

在这个示例中，你将：

- 在自己的机器上启动 Kafka
- 发送五条消息
- 用一个偶尔会失败的处理函数处理它们
- 重试失败的消息、进行退避，并干净地关闭

你需要 Docker、Go 1.25 或更高版本，以及供 `cgo` 使用的 C 编译器。

## 启动 Kafka {#start-kafka}

```bash
docker run -d --name messaging-go-kafka -p 9092:9092 apache/kafka:3.9.1
```

## 创建项目 {#create-project}

```bash
mkdir kafka-example && cd kafka-example
go mod init kafka-example
go get github.com/messaging-go/core
go get github.com/messaging-go/kafka/middlewares/consumer
```

```go title="main.go"
package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"time"

	ckafka "github.com/confluentinc/confluent-kafka-go/v2/kafka"

	"github.com/messaging-go/core"
	"github.com/messaging-go/core/middlewares/backoff"
	"github.com/messaging-go/core/middlewares/backoff/policies"
	"github.com/messaging-go/core/middlewares/gracefulshutdown"
	"github.com/messaging-go/kafka/consumer"
	consumermw "github.com/messaging-go/kafka/middlewares/consumer"
)

const (
	server = "localhost:9092"
	topic  = "user-logged-in"
)

func main() {
	if err := produce(5); err != nil {
		log.Fatal(err)
	}

	client, err := ckafka.NewConsumer(&ckafka.ConfigMap{
		"bootstrap.servers":  server,
		"group.id":           "kafka-example",
		"auto.offset.reset":  "earliest",
		"enable.auto.commit": false,
	})
	if err != nil {
		log.Fatal(err)
	}

	kafkaConsumer, err := consumer.New(client, []string{topic})
	if err != nil {
		log.Fatal(err)
	}

	processor := core.New[ckafka.Message](func(err error) {
		if err != nil {
			log.Println("gave up on message:", err)
		}
	})

	policy := policies.Exponential(2, 200*time.Millisecond, 5*time.Second)

	processor.
		AddMiddleware(gracefulshutdown.Middleware(processor)).
		AddMiddleware(consumermw.NewConsumerMiddleware(kafkaConsumer)).
		AddMiddleware(retry{attempts: 3, wait: 100 * time.Millisecond}).
		AddMiddleware(backoff.Middleware[*ckafka.Message](policy, 10))

	log.Println("waiting for messages, press Ctrl+C to stop")
	processor.Run(handle)

	if err := kafkaConsumer.Close(); err != nil {
		log.Println(err)
	}

	log.Println("stopped")
}

func handle(ctx context.Context, message *ckafka.Message) error {
	if rand.IntN(3) == 0 {
		log.Printf("%s failed", message.Value)

		return errors.New("simulated failure")
	}

	log.Printf("%s processed", message.Value)

	return nil
}

// retry calls the handler again if it fails.
type retry struct {
	attempts int
	wait     time.Duration
}

func (r retry) Process(
	ctx context.Context,
	item *ckafka.Message,
	next func(ctx context.Context, item *ckafka.Message) error,
) error {
	var err error

	for attempt := range r.attempts {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return err
			case <-time.After(r.wait):
			}
		}

		err = next(ctx, item)
		if err == nil {
			return nil
		}
	}

	return err
}

func produce(count int) error {
	producer, err := ckafka.NewProducer(&ckafka.ConfigMap{"bootstrap.servers": server})
	if err != nil {
		return err
	}
	defer producer.Close()

	name := topic
	delivered := make(chan ckafka.Event, 1)

	for i := range count {
		err := producer.Produce(&ckafka.Message{
			TopicPartition: ckafka.TopicPartition{Topic: &name, Partition: ckafka.PartitionAny},
			Value:          fmt.Appendf(nil, "user %d", i+1),
		}, delivered)
		if err != nil {
			return err
		}

		if message, ok := (<-delivered).(*ckafka.Message); ok && message.TopicPartition.Error != nil {
			return message.TopicPartition.Error
		}
	}

	return nil
}
```

## 运行 {#run}

```bash
go run .
```

这个示例中的重试只把消息保留在内存中。在生产环境中，请把失败的消息发送到重试主题和死信主题。请参阅[消息如何提交](../integrations/kafka.md#commits)。

失败是随机的，所以你的输出会略有不同：

```text
waiting for messages, press Ctrl+C to stop
user 1 processed
user 2 failed
user 2 processed
user 3 processed
user 4 processed
user 5 processed
```

按下 `Ctrl+C`。程序会完成当前消息，然后输出 `stopped`。

## 清理 {#clean-up}

```bash
docker rm -f messaging-go-kafka
```
