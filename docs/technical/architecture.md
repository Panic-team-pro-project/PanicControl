# Architecture

PanicControl is a browser game console. A shared screen (the **console**) hosts the game, and the
players' phones (the **controllers**) send inputs through a real-time server. This page describes how
the pieces fit together. For setup and scripts, see the [README](../../README.md).

## Components

```mermaid
flowchart LR
    subgraph Console["Console (shared screen)"]
        CP["Console page (React)"]
        BR["Game bridge<br/>(allowlist, relay)"]
        FR["Game iframe<br/>sandbox=allow-scripts"]
        CSDK["ConsoleSDK"]
        CP --> BR
        CP --> FR
        FR <-- "postMessage" --> BR
        BR --> CSDK
    end
    subgraph Phone["Controller (phone, one per player)"]
        PP["Controller page (React)"]
        PSDK["ControllerSDK"]
        PP --> PSDK
    end
    SRV["Real-time server<br/>(Express + Socket.IO)<br/>rooms, players, validation"]
    COM["common<br/>event names, manifest type, bridge protocol"]
    GAMES["games folder per game<br/>manifest.json + pages"]

    CSDK <-- "Socket.IO" --> SRV
    PSDK <-- "Socket.IO" --> SRV
    SRV -. "uses" .-> COM
    CSDK -. "uses" .-> COM
    PSDK -. "uses" .-> COM
    BR -. "uses" .-> COM
    SRV -- "reads manifests at startup" --> GAMES
    SRV -- "serves /games/id/... and /sdk/panic-control-sdk.js" --> FR
```

- **Console page and controller pages** are routes of the same React app (`client_host/`). They never
  use Socket.IO directly: everything goes through the SDK.
- **SDK** (`sdk/`) exposes `ConsoleSDK` and `ControllerSDK`. See [SDK architecture](sdk-architecture.md).
- **Server** (`server/`) is the single source of truth for rooms and players. It validates every
  payload and relays messages. See [Server](server.md).
- **`common/`** holds what the server, the SDK and the web app share, one folder per module:
  `events/` (socket event names and error codes), `gameStop/`, `gameManifest/`, `bridge/` (iframe
  bridge), `controllerLayout/` and `validation/` (payload type guards). Each folder has an
  `index.ts` that is the module's public API (`import { BridgeEvents } from 'common/bridge'`);
  constants, `*.types.ts` and validators are separate files inside it.
- **`games/`** holds game packages. The server reads their manifests at startup to build the
  catalogue and serves the files of valid games at `/games/<id>/...`. The console page displays the
  running game's screen page in a sandboxed iframe (see
  [Game iframe and bridge](#game-iframe-and-bridge)).

## Data flows

```mermaid
flowchart TD
    A["Console: createRoom"] --> B["Server creates the room, replies with the room code and the catalogue"]
    B --> C["Controller: joinRoom(code, name)"]
    C --> D["Server validates the name, adds the player, updates the console"]
    D --> E["Host controller: navigate, then startGame"]
    E --> F["Server checks host and player count, sends game_started to the room"]
    F --> G["Controller: sendAction"]
    G --> H["Server relays player_action to the console only"]
    H --> I["Console: sendToPlayer / broadcast"]
    I --> J["Server relays game_message to one player or to all players"]
```

- **Join**: the console creates a room and shows the code and a QR code. A controller joins with the
  code and a name. The first player to join becomes the host.
- **Game start**: only the host player starts the game. The server checks the player count against the
  manifest and notifies the whole room.
- **An action**: a controller sends `send_action`. The server adds the player id from its own state
  and forwards it to the console only.
- **A private message**: the console sends `send_private_message` with a player id. The server
  forwards it to that player's socket only.

Event details, payloads and sequence diagrams are in [Real-time protocol](realtime-protocol.md).

## Game iframe and bridge

When the host starts a game, the console page (`client_host/src/console/ConsolePage.tsx`, state in `client_host/src/console/`) renders
`GameFrame` (`client_host/src/console/components/GameFrame.tsx`): a full-screen
`<iframe sandbox="allow-scripts">` titled with the game name, loading `GameInfo.screenUrl`
(`/games/<id>/screen.html`, served by the server). There is no `allow-same-origin`, so the page has
an opaque origin: no access to the platform's cookies, `localStorage` or DOM. Focus moves into the
iframe when it loads. On `game_stopped` the iframe is removed, focus returns to the "Catalogue des
jeux" heading, and an `aria-live` region announces the start ("Partie lancée : X") and the stop
("Partie terminée, retour au catalogue").

The bridge (`client_host/src/console/logic/gameBridge/`: `createGameBridge`, request checks in `gameRequests.ts`) is pure logic. It only handles messages whose
`event.source` is the iframe's window and that pass `parseBridgeMessage` (`common/bridge/bridgeParsers.ts`). It
relays the allowlisted game events (`gameAllowedEvents`: `broadcast_message`,
`send_private_message`, `set_player_role`, `set_player_status`, `ping_server`, `ping_player`) to the
platform's `ConsoleSDK`, and forwards server events back to the game (`player_action`,
`update_players`, `disconnected_user`, `latency_pong`). Anything else is refused with `NOT_ALLOWED`:
a game cannot create or close a room, change the host, or start, stop or select a game. Messages to
the iframe use `targetOrigin: '*'` because its origin is opaque. The server stays authoritative and
validates every payload. See [ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md).

```mermaid
sequenceDiagram
    participant G as Game iframe
    participant B as Console bridge
    participant S as Server
    participant P as Controller

    Note over B,G: game_started: console renders the iframe
    G->>B: bridge:ready
    B->>G: bridge:snapshot {game, players}
    P->>S: send_action
    S->>B: player_action (via ConsoleSDK)
    B->>G: player_action
    G->>B: broadcast_message
    B->>S: broadcast_message (via ConsoleSDK)
    G->>B: create_room (not allowlisted)
    B-->>G: NOT_ALLOWED
    S->>B: game_stopped
    Note over B,G: iframe removed, focus back to the catalogue heading
```

## Stack

| Technology                   | Version               | Why                                                                                                              |
| ---------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Node.js                      | 22 (`node:22-alpine`) | One language across server, SDK and web app. README requires 22.9+ and npm 10+.                                  |
| Express                      | ^5.3.0                | Minimal HTTP layer; today it only serves a health route.                                                         |
| Socket.IO / socket.io-client | ^4.8.4                | Rooms, acknowledgements, automatic reconnection and fallback transports, useful on phone networks.               |
| glin-profanity               | ^4.0.1                | Player name filter (French and English) without maintaining our own word lists.                                  |
| React                        | ^19.3.1               | Component model for the console and controller pages.                                                            |
| react-router-dom             | ^7.18.5               | Routing between home, console and controller pages.                                                              |
| Vite                         | ^8.3.5                | Fast dev server and static build served by nginx.                                                                |
| TypeScript                   | ^7.0.2 (root ^6.0.3)  | Strict typing, important for a public SDK API.                                                                   |
| tsdown                       | ^0.23.4               | Bundles the server into `dist/server.mjs` together with the raw-TS `common`; builds the SDK (ESM, CJS, `.d.ts`). |
| Vitest                       | ^5.1.0                | One runner for all packages, native TypeScript. A root config runs every package with one `npm test`.            |
| ESLint / Prettier            | ^9 / ^3               | Lint (`--max-warnings=0`) and formatting enforced by hooks and CI.                                               |
| Husky + commitlint           |                       | Git hooks checking code and Conventional Commits messages.                                                       |

## Repository layout

| Folder         | Role                                                           |
| -------------- | -------------------------------------------------------------- |
| `common/`      | Socket event names and manifest type, shared as raw TypeScript |
| `server/`      | Real-time server                                               |
| `sdk/`         | `ConsoleSDK` and `ControllerSDK`                               |
| `client_host/` | React web app: home, console page, controller page             |
| `games/`       | Game packages (manifest and pages)                             |
| `docs/`        | Documentation                                                  |

Dependency direction: `common` is used by `server` and `sdk`; `sdk` is used by `client_host`. There
are no npm workspaces: packages are linked with `file:` dependencies and each has its own
`package.json` and lockfile. When the protocol changes, the change goes through `common`, then the
server, the SDK and the web app, in that order.

## Deployment

| Stack                        | Services                                                                | Ports (host)                                 |
| ---------------------------- | ----------------------------------------------------------------------- | -------------------------------------------- |
| `compose.yaml` (production)  | `server` (Node, healthcheck) and `web` (nginx serving the static build) | `${SERVER_PORT:-3000}`, `${WEB_PORT:-8080}`  |
| `compose.dev.yaml` (develop) | `server` with `tsx watch`, `web` with the Vite dev server               | `${SERVER_PORT:-3000}`, `${VITE_PORT:-5173}` |

- `web` waits for the `server` healthcheck. The server container reads an optional `server/.env`.
- The `VITE_SERVER_URL`, `VITE_PUBLIC_URL`, `VITE_SDK_DEBUG` and `VITE_GAME_LOAD_TIMEOUT_MS` variables are build arguments of the
  web image, written into the JavaScript at build time. Change them, then rebuild.
- `server/Dockerfile` has a build stage and a runtime stage. It copies `common/` and `games/`, runs
  as the unprivileged user `node`, exposes 3000 and starts `node dist/server.mjs`.
- `client_host/Dockerfile` builds the SDK, then the app, and serves the result with nginx.
- The development stack uses Compose Watch: it syncs `server/src`, `common`, `games`,
  `client_host/src` and `public`, and rebuilds when a `package.json` or the SDK changes.

Environment variables are listed in [Server](server.md#configuration) and in
`client_host/.env.example`.

## CI pipeline

Defined in `.github/workflows/ci.yml`. It runs on every pull request into `develop` or `main`, on
Node 22. A new run cancels the one still in progress for the same ref.

| Job                | What it does                                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint and Format    | `npm ci`, ESLint with `--max-warnings=0`, then `format:check`                                                                                                                    |
| Tests and Coverage | `npm ci` in each package, builds the SDK, the server and the web app in that order, then `npm test`                                                                              |
| Development stack  | Starts `compose.dev.yaml`, checks the Vite and server ports and the Socket.IO handshake, checks that Compose Watch syncs an edit into both containers, then tears the stack down |

The job is named "Tests and Coverage" but there is no coverage step yet.

## Decisions

Architecture decisions are recorded in [docs/adr/](../adr/). Current records:
[ADR 0001: game packages and launch](../adr/0001-game-packages-and-launch.md) (package format, launch
flow, channel abstraction, alternatives),
[ADR 0002: games in sandboxed iframes with a postMessage bridge](../adr/0002-game-iframes-and-postmessage-bridge.md)
and
[ADR 0003: accounts in a single MongoDB `users` collection](../adr/0003-account-storage-single-users-collection.md).
Team rules: [commit rules](../COMMIT_RULES.md),
[good practice](../GOOD_PRACTICE.md), [CONTRIBUTING](../../CONTRIBUTING.md).

## Not yet available

- Controller components rendered by the platform (the controller page does not render game-specific components yet).
- Accounts, profiles and persistence: the server keeps everything in memory.
- Coverage reporting in CI, and deployment jobs.
- Several server instances: room state lives in one process.
