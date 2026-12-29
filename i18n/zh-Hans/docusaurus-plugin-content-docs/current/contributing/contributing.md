# 参与贡献

欢迎各种形式的贡献，包括问题报告、文档和新的中间件。

## 哪些内容可以改变 {#what-can-change}

核心接口不会改变，以保证现有代码继续工作。新功能通过中间件添加。

- 适用于所有消息代理的中间件可以添加到 [core](https://github.com/messaging-go/core)。
- 只针对某个消息代理的中间件应放在该消息代理的仓库中。
- 新的消息代理会有自己的仓库。请参阅[编写集成](../integrations/write-an-integration.md#publishing)。

## 报告问题 {#issues}

请在相关的仓库中创建 issue，并提供：

- 对问题的清晰描述
- 重现步骤
- 你期望的结果，以及实际发生的情况
- 日志、错误信息或截图（如果有）

## Pull request {#pull-requests}

1. Fork 仓库并创建分支。
2. 进行修改并添加测试。每次只专注于一件事。
3. 生成 mock 并运行测试：

   ```bash
   make generate
   go test -race ./...
   ```

4. 提交信息请遵循[约定式提交](https://www.conventionalcommits.org/en/v1.0.0/)规范，它决定下一个版本号。
5. 创建 pull request，说明你改了什么以及为什么。

有些集成的测试需要相应的消息代理。如果仓库中有 `docker-compose.yaml`，请先运行 `docker compose up -d --wait`。

Pull request 合并之后，新版本会自动发布。

## 文档和翻译 {#documentation}

本网站位于 [docs](https://github.com/messaging-go/docs) 仓库。使用页面底部的“编辑此页”链接可以提出修改建议。README 说明了如何添加页面以及如何翻译页面。
