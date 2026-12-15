# Documentation

All documentation is written in English. The user documentation will come later.

## Technical documentation

For someone taking over the project.

- [Architecture](technical/architecture.md): components, data flows, stack, deployment, CI pipeline.
- [Data model](technical/data-model.md): entities, field dictionary, room phases, account document (MongoDB).
- [Real-time protocol](technical/realtime-protocol.md): events, error codes, sequences, reconnection,
  host change, limits.
- [Server](technical/server.md): modules, startup, configuration, validation, tests, limitations.
- [Developer mode](technical/developer-mode.md): virtual controllers, message log, latency
  measurement.
- [SDK architecture](technical/sdk-architecture.md): channel, exchange modes, state, typing, lifecycle.

## Game developer guide

- [Overview](game-dev/README.md)
- [SDK reference](game-dev/sdk-reference.md)
- [Game manifest](game-dev/manifest.md)
- [Tutorial](game-dev/tutorial.md)
- [Testing without phones](game-dev/testing-without-phones.md)

## Decisions

- [Architecture decision records](adr/), starting with
  [ADR 0001: game packages and launch](adr/0001-game-packages-and-launch.md),
  [ADR 0002: games in sandboxed iframes with a postMessage bridge](adr/0002-game-iframes-and-postmessage-bridge.md)
  and
  [ADR 0003: accounts in a single MongoDB `users` collection](adr/0003-account-storage-single-users-collection.md).

## Team rules

- [Commit, branch and pull request rules](COMMIT_RULES.md)
- [Good practice](GOOD_PRACTICE.md)
- [Contributing](../CONTRIBUTING.md)

## User documentation

Coming later.
