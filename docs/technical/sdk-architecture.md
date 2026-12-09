# SDK architecture

The SDK (`sdk/`) is the only way the web app and the games talk to the server. This page explains how
it is built. For the list of methods and callbacks, see the
[SDK reference](../game-dev/sdk-reference.md). For the wire protocol, see
[Real-time protocol](realtime-protocol.md).

## Role

The SDK is a thin, typed client of the real-time protocol. It is **not a game engine**: it does not
draw, run game loops or hold game rules. It connects, joins rooms, sends and receives messages, and
keeps the few pieces of state that every game needs (room code, catalogue, running game, role).

It exposes two classes:

- `ConsoleSDK` for the shared screen.
- `ControllerSDK` for the phone.

Both are generic: `ConsoleSDK<A, M>` and `ControllerSDK<A, M>`, where `A` is the map of actions
(controller to screen) and `M` the map of messages (screen to controllers). The default is
`MessageMap = Record<string, unknown>`. Constructors take `{ serverUrl | channel, debug? }` (exactly one of
`serverUrl` and `channel`) for `ControllerSDK`, which also takes `playerId?` to rejoin with a known
id. `ConsoleSDKOptions` is optional: `new ConsoleSDK()` is valid and, inside a game's screen page
iframe, uses `PostMessageChannel`.

The SDK is built with tsdown into ESM, CJS and type declarations (used by the web app), and also
into a standalone game bundle, `dist/panic-control-sdk.js` (ESM, no external import, no
socket.io-client, `common` inlined), which game screen pages load with `<script type="module">`. It
exports only `ConsoleSDK`, `PanicControlError`, the manifest constants and the screen-side types:
no `ControllerSDK`. Rebuild it
(`cd sdk && npm run build`) before the web app sees a change.

## Structure

```mermaid
classDiagram
    class Channel {
        <<interface>>
        emit(event, payload)
        on(event, handler) unsubscribe
        request(event, payload) Promise
        waitFor(successEvent) Promise
    }
    class SocketChannel {
        emit(event, payload)
        on(event, handler) unsubscribe
        request(event, payload) Promise
        waitFor(successEvent) Promise
    }
    class PostMessageChannel {
        emit(event, payload)
        on(event, handler) unsubscribe
        request(event, payload) Promise
        waitFor(successEvent) Promise
    }
    class ConsoleSDKCore {
        catalogue
        game
        roomCode
    }
    class ConsoleSDK
    class ControllerSDK {
        isHost
        selectedGame
        game
        role
        status
        roomCode
        playerId
    }
    Channel <|.. SocketChannel
    Channel <|.. PostMessageChannel
    ConsoleSDKCore <|-- ConsoleSDK
    ConsoleSDKCore --> Channel
    ControllerSDK --> Channel
    class SocketIoClient
    SocketChannel --> SocketIoClient : wraps
    class WindowParent
    PostMessageChannel --> WindowParent : postMessage
```

`Channel` (`sdk/src/channels/channel.ts`) is the transport interface, exported from the SDK. Each
implementation has its own file, and `sdk/src/channels/channelFactory.ts` holds `selectChannel`, which picks
the channel of `ConsoleSDK`. Passing a
`channel` option to a constructor plugs another transport; `disconnect()` also closes it. It is
called a channel, not a transport, because "transport" already means WebSocket or polling in
Socket.IO. Two implementations exist, both internal and not exported:

- `SocketChannel` (`sdk/src/channels/socketChannel.ts`) wraps the socket.io-client socket. It is used when `serverUrl` is given.
- `PostMessageChannel` (`sdk/src/channels/postMessageChannel.ts`) talks to `window.parent` with `postMessage`
  and the envelope of `common/bridge/bridge.types.ts`. It is used by `ConsoleSDK` only, inside a game's screen page; its `id` is always `undefined`. It
  accepts only
  messages sent by the parent that pass `parseBridgeMessage`, refuses events a game may not use
  (`NOT_ALLOWED`), correlates requests by `id` and starts with the `bridge:ready` and
  `bridge:snapshot` handshake (snapshot `{ game, players }`; it fires `connect`, `bridge:snapshot`,
  `game_started`, `update_players`, and a later snapshot is a full resync without a second
  `connect`). See the [postMessage bridge](realtime-protocol.md#postmessage-bridge).

The latency filtering and the 100 entries per second limit of `onTraffic` are shared by both in
`sdk/src/channels/trafficRecorder.ts`.

`ConsoleSDKCore` holds the console logic and does not import Socket.IO. The npm entry (`index.ts`)
exports `ConsoleSDK`, a subclass that adds the Socket.IO factory, and `ControllerSDK` (Socket.IO
only, used by the platform, not by games). The game bundle (`game.ts`) exports a `ConsoleSDK`
without the factory, so `serverUrl` is refused there (clear error).

Channel selection applies to `ConsoleSDK` only, in order: the `channel` option; else `serverUrl`
(Socket.IO); else, inside an iframe (`window.parent !== window`), `PostMessageChannel`; else an
error. `ControllerSDK` has no iframe case and still requires `serverUrl` or `channel`. The reason
for this layer is isolation: game screen pages run in a sandboxed iframe without changing the public
API
([ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md)).

## Three exchange modes

| Mode            | Channel method | Used by                                                                     | Behaviour                                                                    |
| --------------- | -------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Request         | `request`      | `sendToPlayer`, `setPlayerRole`, `setPlayerStatus`, `startGame`, `stopGame` | Socket.IO acknowledgement, 5000 ms timeout. Resolves on `{ ok: true }`       |
| Fire-and-forget | `emit`         | `broadcast`, `sendAction`, `navigateCatalogue`                              | No answer, lowest latency                                                    |
| Legacy wait     | `waitFor`      | `createRoom`, `reconnectToRoom`, `joinRoom`                                 | Waits for a success event or the `error` event; rejects with a plain `Error` |

## Errors

A failed `request` rejects with a `PanicControlError` that carries the server's error code
(see the [error codes](realtime-protocol.md#error-codes)). Two codes come from the SDK: `TIMEOUT`
(no answer within 5 s) and `BAD_RESPONSE` (malformed answer). `NOT_ALLOWED` is raised in a game
when a request uses an event the platform does not allow. Legacy calls reject with a plain
`Error` holding the server message.

## State and listeners

Internal state is updated by listeners registered in the constructor, before any callback given by
the game. When a game callback runs, the state is already up to date.

| Class           | State                         | Updated by                                                         |
| --------------- | ----------------------------- | ------------------------------------------------------------------ |
| `ConsoleSDK`    | `catalogue`, `selectedGameId` | `catalogue`, `catalogue_selection`                                 |
|                 | `game`                        | set on `game_started`, cleared on `game_stopped`                   |
|                 | `roomCode`                    | room creation and reconnection                                     |
| `ControllerSDK` | `isHost`                      | `player_joined`, `promote_to_host`                                 |
|                 | `selectedGame`                | `catalogue_selection`                                              |
|                 | `game`                        | `game_started`, `game_stopped`                                     |
|                 | `role`, `status`              | `player_state`; reset to null on `game_started` and `game_stopped` |
|                 | `roomCode`, `playerId`        | join                                                               |

State is not reset on disconnect. Event listeners return an unsubscribe function.

## Typing

Messages are typed through the generics `A` and `M`. A helper type (`DataArgs`) makes the `data`
argument follow the map: required when the message type declares data, forbidden when it declares
none, optional when the data type allows `undefined`. A wrong type name or payload is a compile-time
error in the game.

## Debug

Off by default. With `debug: true` the SDK logs connection and disconnection as `[PanicControl] ...`.
The web app turns it on with `VITE_SDK_DEBUG=true`.

`ConsoleSDK.measureLatency` and `measureServerLatency` measure round trips with a ping/pong relayed
by the server; the `ControllerSDK` answers by itself. Latency events are left out of `onTraffic`.
See [developer mode](developer-mode.md) for the flow and how the console shows the numbers.

## Game lifecycle

```mermaid
sequenceDiagram
    participant C as ConsoleSDK
    participant S as Server
    participant H as ControllerSDK (host)
    participant P as ControllerSDK (player)
    C->>S: createRoom
    S-->>C: room code, catalogue
    H->>S: joinRoom (first player is host)
    P->>S: joinRoom
    H->>S: navigateCatalogue
    S-->>C: catalogue selection
    H->>S: startGame
    S-->>C: game started (roles and statuses reset)
    S-->>P: game started
    P->>S: sendAction
    S-->>C: player action
    C->>S: broadcast, sendToPlayer, setPlayerRole, setPlayerStatus
    S-->>P: game message, player state
    alt the host stops the game
        H->>S: stopGame
    else the watchdog sees a failure
        C->>S: stopGame (reason crashed or timeout)
    end
    S-->>C: game stopped { reason } (back to lobby)
    S-->>P: game stopped { reason }
```

The server serves the game page declared by a manifest (`entry.screen`) at `/games/<id>/...`. The
console displays it in a sandboxed iframe, and the controllers are rendered by the platform. When the
game fails (see [Game watchdog](#game-watchdog)), the console removes the iframe, goes back to the
catalogue and stops the game with a reason.

`STOP_GAME` carries an optional `reason`: `stopped` (default), `crashed` or `timeout`. The room
console may send any reason; the host (phone) may only send `stopped`. The server broadcasts
`GAME_STOPPED { reason }`, keeps the room and the players, and puts the room back in the lobby. The
game itself cannot stop the game: `STOP_GAME` is not in the bridge allowlist (`NOT_ALLOWED`). Both
SDKs give the reason to `onGameStopped`.

The catalogue, the catalogue selection and `game_started` carry a `GameInfo` (the manifest plus a
`screenUrl`). The server sends `screenUrl` relative to itself (`/games/<id>/<entry.screen>`).
`ConsoleSDK` and `ControllerSDK` resolve it with `new URL(screenUrl, serverUrl)` before calling
`onCatalogue`, `onCatalogueSelection` and `onGameStarted`. Without `serverUrl` (custom `channel`
option, or inside the game iframe) it stays relative.

## Isolation

The game's screen page runs in `<iframe sandbox="allow-scripts">` on the console and talks to the
console page through `postMessage`. The controller is not in an iframe: the platform renders it.
What exists:

- The `Channel` interface and `PostMessageChannel`, used by `ConsoleSDK` automatically inside an iframe.
- The bridge constants and allowlist of events a game may use in `common/bridge/bridge.ts`, its types in
  `common/bridge/bridge.types.ts` and its validators in `common/bridge/bridgeParsers.ts`.
- The standalone game bundle and example pages (`sdk/examples/host.html`, which simulates the
  platform, and `sdk/examples/iframe-game.html`). Serve `sdk/` with CORS headers, for example
  `npx http-server sdk --cors`, then open `/examples/host.html`. A sandboxed iframe has an opaque
  origin, so the server of the bundle and of the game files must send `Access-Control-Allow-Origin`.

- The platform side of the bridge in the web app (`client_host/src/console/logic/gameBridge/`,
  `console/components/GameFrame.tsx`): it loads the iframe, answers `bridge:ready`, relays events and enforces
  the allowlist.

The server serves `/games/<id>/...` and `/sdk/panic-control-sdk.js`. The decision, the alternatives
and the launch flow are in [ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md) and
[ADR 0001](../adr/0001-game-packages-and-launch.md). For game authors, see the
[game developer guide](../game-dev/README.md).

## Game watchdog

The console watches the game iframe with a pure watchdog (`client_host/src/console/logic/gameWatchdog.ts`),
plugged into `GameFrame.tsx`. Three checks, all stopping the game with a reason:

- **Load timeout**: the game must send `bridge:ready` within 15 s (`VITE_GAME_LOAD_TIMEOUT_MS`) after the iframe `load` event,
  otherwise the game is stopped with reason `timeout`. The SDK sends `bridge:ready` by itself when the
  game creates `new ConsoleSDK()`.
- **Heartbeat**: once ready, the platform sends `bridge:ping` every 5 s and the `PostMessageChannel`
  answers `bridge:pong` by itself (game code does nothing). If 3 pings are still unanswered at the
  next tick, the game is stopped with reason `crashed`: a frozen game is detected in about 15 to 20 s.
  The heartbeat pauses while the console tab is hidden (`visibilitychange`, browsers throttle timers)
  and restarts with a fresh count.
- **Errors**: `PostMessageChannel` reports the game page's `error` and `unhandledrejection` events as
  `bridge:error { message, stack? }` (message at most 500 characters, stack at most 4000, at most 10
  reports per 10 s). The platform logs them in the browser console (`[PanicControl] Erreur du jeu`).
  An error alone does not stop the game. An error thrown before the SDK is loaded cannot be
  reported: it shows up as a `timeout`.

On failure the console removes the iframe, goes back to the catalogue and calls
`ConsoleSDK.stopGame(reason)`. The console and the controllers show and announce a message per reason
(a visible notice for `crashed` and `timeout`, and a screen-reader live region). Test games are in
`server/tests/fixtures/watchdog-games/` (see
[testing without phones](../game-dev/testing-without-phones.md#testing-the-watchdog)).

Limit: a sandboxed iframe without `allow-same-origin` has an opaque origin, but browsers do not
guarantee it runs in a separate process. If it shares the console's process, an infinite loop also
freezes the console, no timer runs and the watchdog cannot fire until the loop ends. See
[Process isolation limit](../adr/0002-game-iframes-and-postmessage-bridge.md#process-isolation-limit).

## Not yet available

- The controller description (platform-rendered controller components enabled by the game, step 5),
  vibration and other sensor helpers.
- Automatic state reset on disconnect.
- SDK tests beyond placeholders.
