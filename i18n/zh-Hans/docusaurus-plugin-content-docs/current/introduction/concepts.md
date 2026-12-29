# 概念

以下是本文档中使用的术语。

## 处理器（processor） {#processor}

处理器负责运行循环。它不断调用中间件链，直到你让它停止。你可以用 `core.New` 创建处理器。请参阅[处理器](../features/processor.md)。

## 中间件（middleware） {#middleware}

中间件是链中的一个步骤。它可以在下一步之前、之后，或者前后都执行一些操作。它也可以决定不调用下一步。请参阅[中间件](../middlewares/introduction.md)。

## 集成（integration） {#integration}

集成是从消息代理读入消息的中间件。链每次运行时，一开始都没有消息。集成会获取一条消息并传给下一步，之后还会确认这条消息。

## 处理函数（handler） {#handler}

处理函数是你编写的函数，它始终是链的最后一步。消息处理成功时返回 `nil`，否则返回错误。

## 结果观察函数（results observer） {#results-observer}

结果观察函数是你传给 `core.New` 的函数。它会收到链每次运行的结果，可以用来记录日志。请参阅[处理错误](../features/error-handling.md)。

## 它们如何协作 {#how-they-fit-together}

```text
Run ──► middleware ──► integration ──► middleware ──► handler
                       (fetches a                        │
                        message)                         │
observer ◄── middleware ◄── integration ◄── middleware ◄─┘
                            (acknowledges)          error or nil
```

消息从左向右传递，结果沿着相同的步骤反向返回，然后循环重新开始。
