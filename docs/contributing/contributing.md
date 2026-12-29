---
sidebar_position: 1
---

# Contributing

Contributions are welcome, from bug reports and documentation to new middlewares.

## What can change {#what-can-change}

The core interfaces do not change, so that existing code keeps working. New functionality is added through middlewares.

- A middleware that works with every broker can be added to [core](https://github.com/messaging-go/core).
- A middleware for one broker belongs in the repository of that broker.
- A new broker gets its own repository. See [Write an integration](../integrations/write-an-integration.md#publishing).

## Reporting issues {#issues}

Open an issue in the repository it is about, and include:

- a clear description of the problem
- steps to reproduce it
- what you expected and what happened instead
- logs, error messages or screenshots, if you have them

## Pull requests {#pull-requests}

1. Fork the repository and create a branch.
2. Make your change and add tests for it. Keep it focused on one thing.
3. Generate the mocks and run the tests:

   ```bash
   make generate
   go test -race ./...
   ```

4. Write commit messages that follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/). They decide the next version number.
5. Open a pull request that explains what you changed and why.

Some integrations need their broker for the tests. If the repository has a `docker-compose.yaml`, run `docker compose up -d --wait` first.

Once a pull request is merged, a new version is released automatically.

## Documentation and translations {#documentation}

This site lives in the [docs](https://github.com/messaging-go/docs) repository. Use the "Edit this page" link at the bottom of a page to suggest a change. The README explains how to add a page and how to translate one.
