# Real-time protocol

The console, the controllers and the server talk over Socket.IO. Every event name is defined once in
[`common/events/eventsCodes.ts`](../../common/events/eventsCodes.ts): `ServerEvents` (client to server) and
`ClientEvents` (server to client). Games never use these names directly: they call the SDK (see the
[SDK reference](../game-dev/sdk-reference.md)). For the architecture, see
[Architecture](architecture.md).

## Conventions

- **Direction**: `ServerEvents` are sent by a client (console or controller) and handled by the
  server. `ClientEvents` are sent by the server.
- **Who sends**: the server decides who may send what. A console can only do console things, a
  player only player things (see the tables below).
- **Acknowledged requests** (newer events) use a Socket.IO acknowledgement. The response is either
  `{ ok: true }` or `{ ok: false, error: { code, message } }`. The SDK waits 5 seconds, then fails
  with `TIMEOUT`.
- **Legacy events** (`create_room`, `join_room`, `reconnect_to_room`) have no acknowledgement. The
  server answers with a success event, or with the `error` event `{ message }`.
- **Fire-and-forget events** (`navigate_catalogue`, `send_action`, `broadcast_message`) have no
  answer. Invalid input is dropped and the server only logs a warning.
- **Identity comes from the server**: the player id in `player_action` is taken from server state,
  never from the payload.

### Error codes

| Code                    | Meaning                                                          |
| ----------------------- | ---------------------------------------------------------------- |
| `NOT_CONSOLE`           | The action is reserved for the console                           |
| `NOT_HOST`              | The action is reserved for the host player                       |
| `NOT_IN_ROOM`           | The socket is not in a room                                      |
| `INVALID_PAYLOAD`       | The payload failed validation                                    |
| `NO_GAME_SELECTED`      | No game is selected in the catalogue                             |
| `GAME_ALREADY_RUNNING`  | A game is already running                                        |
| `NO_GAME_RUNNING`       | The action needs a running game                                  |
| `NOT_ENOUGH_PLAYERS`    | Fewer players than the game's `minPlayers`                       |
| `TOO_MANY_PLAYERS`      | More players than the game's `maxPlayers`                        |
| `PLAYER_NOT_FOUND`      | No player with that id in the room                               |
| `PLAYER_DISCONNECTED`   | The target player is in the grace period                         |
| `COMPONENT_NOT_ALLOWED` | The layout uses a component the game's manifest does not declare |
| `NOT_ALLOWED`           | Bridge code: a game used a forbidden event                       |

Two additional error codes produced by the SDK itself: `TIMEOUT` (no answer in 5 s) and
`BAD_RESPONSE` (malformed answer). `NOT_ALLOWED` is a bridge code (platform and SDK, never sent by
the server): a game used an event it may not use (see [postMessage bridge](#postmessage-bridge)).

## Client to server (`ServerEvents`)

| Event                   | Sender                 | Phase   | Payload                                                                  | Response                                                             | Recipients of the effect                                          |
| ----------------------- | ---------------------- | ------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `create_room`           | any socket (console)   | any     | none                                                                     | `room_created`, `catalogue`                                          | the sender                                                        |
| `join_room`             | controller             | any     | `roomCode`, `playerName`, `playerId?`                                    | `player_joined` or `error`                                           | the sender; console gets `update_players`                         |
| `reconnect_to_room`     | console                | any     | `roomCode`                                                               | `reconnected_to_room` or `error`                                     | console; room gets `console_reconnected`                          |
| `navigate_catalogue`    | host player            | lobby   | `{ direction }` left/right: game, up/down: focus inside the card         | none (invalid is ignored)                                            | room gets `catalogue_selection` if the selection or focus changed |
| `catalogue_command`     | host player            | lobby   | `{ command }` `activate` or `back`                                       | none (invalid is ignored)                                            | console only: `catalogue_command { command, gameId, focus }`      |
| `set_console_account`   | console                | any     | `{ signedIn }`                                                           | none (invalid is ignored)                                            | room gets `catalogue_selection` if the focus had to move back     |
| `start_game`            | host player            | lobby   | none                                                                     | ack                                                                  | room gets `game_started`; console gets `update_players`           |
| `stop_game`             | host player or console | playing | `{ reason? }` (`stopped` by default; console only: `crashed`, `timeout`) | ack                                                                  | room gets `game_stopped`; console gets `update_players`           |
| `end_game`              | console                | playing | `{ results: [{ playerId, won, score? }] }`                               | ack                                                                  | none (history and stats of signed-in players updated)             |
| `send_action`           | connected player       | playing | `{ type, data? }`                                                        | none (invalid is dropped)                                            | console only: `player_action`                                     |
| `broadcast_message`     | console                | playing | `{ type, data? }`                                                        | none                                                                 | every player socket: `game_message` (`isPrivate: false`)          |
| `send_private_message`  | console                | playing | `{ playerId, type, data? }`                                              | ack                                                                  | that player only: `game_message` (`isPrivate: true`)              |
| `set_player_role`       | console                | playing | `{ playerId, role }`                                                     | ack                                                                  | that player: `player_state`; console: `update_players`            |
| `set_player_status`     | console                | playing | `{ playerId, status }`                                                   | ack                                                                  | that player: `player_state`; console: `update_players`            |
| `set_controller_layout` | console                | playing | `{ layout, playerId? }` (only the game's declared components)            | ack (`INVALID_PAYLOAD`, `COMPONENT_NOT_ALLOWED`, `PLAYER_NOT_FOUND`) | every player, or that player: `controller_layout`                 |
| `ping_server`           | any socket             | any     | ignored                                                                  | ack                                                                  | none                                                              |
| `ping_player`           | console                | any     | `{ playerId, pingId }`                                                   | ack                                                                  | that player: `latency_ping`                                       |
| `answer_ping`           | connected player       | any     | `{ pingId }`                                                             | none (invalid is ignored)                                            | console only: `latency_pong`                                      |

Details:

- **`create_room`** creates a room and selects the first game of the catalogue. The catalogue is sorted by game name
  (`localeCompare`), so the initially selected game is the first by name.
- **`join_room`** errors, through `error`: `Invalid payload` (`roomCode` or `playerName` not a
  string, `playerId` given but not a string), `Room not found`, `Invalid player name`,
  `This player is already connected.`, `Room is full`. The first
  joiner of an empty room becomes host. With a `playerId` already in the room, the player's seat is restored
  (refused if that player is still connected). An unknown `playerId` is not an error: it is accepted
  as the id of a new player; the socket id and name are updated. On success the
  server sends `player_joined { playerId, isHost }`, then `game_started` plus `player_state` if a game
  is running, or `catalogue_selection` otherwise, and `update_players` to the console. Joining during a
  game is allowed: only the room capacity is checked, not the game's `maxPlayers`.
- **`reconnect_to_room`** errors: `Invalid payload` (`roomCode` not a string),
  `Room not found for reconnection`, `Room is already connected`. The console's 30-second
  disconnection timer is cancelled. On
  success the console receives `reconnected_to_room { roomCode }`, `update_players`, `catalogue`, and
  `game_started` if a game is running. The room then receives
  `console_reconnected { message: 'Console is back online' }`.
- **`start_game`** checks, in order: `NOT_IN_ROOM`, `NOT_HOST` (the console also gets this error),
  `GAME_ALREADY_RUNNING`, `NO_GAME_SELECTED`, `NOT_ENOUGH_PLAYERS`, `TOO_MANY_PLAYERS`. The player count
  includes disconnected players still in their grace period.
- **`stop_game`** can fail with `NOT_IN_ROOM`, `NOT_HOST` or `NO_GAME_RUNNING`.
- **`end_game`** can fail with `NOT_IN_ROOM`, `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD` (bad
  shape, `won` not a boolean, `score` not a finite number, duplicate `playerId`) or `PLAYER_NOT_FOUND`
  (players in grace time count as present). On any error nothing is recorded. The game id comes from
  the room. The game keeps running: each call is one match.
- **`send_private_message`** can fail with `NOT_IN_ROOM`, `NOT_CONSOLE`, `NO_GAME_RUNNING`,
  `INVALID_PAYLOAD`, `PLAYER_NOT_FOUND`, `PLAYER_DISCONNECTED`.
- **`set_player_role` / `set_player_status`** can fail with `NOT_IN_ROOM`, `NOT_CONSOLE`,
  `NO_GAME_RUNNING`, `INVALID_PAYLOAD`, `PLAYER_NOT_FOUND`. The value is `null` or a trimmed string of 1 to 50 characters.
  It is stored even if the player is in the grace period, and sent with `player_state` only if
  connected.
- **`ping_server`** is acknowledged with `{ ok: true }` at once. It needs no room.
- **`ping_player`** is for the [developer mode](developer-mode.md). `pingId` is a safe integer
  greater than or equal to 0. It checks, in order: `NOT_IN_ROOM`, `NOT_CONSOLE`, `INVALID_PAYLOAD`,
  `PLAYER_NOT_FOUND` (also for a player of another room), `PLAYER_DISCONNECTED`. No game needs to run.
  On success the server sends `latency_ping { pingId }` to the player's current socket.
- **`answer_ping`** is silently ignored unless the sender is a connected player in a room and
  `pingId` is valid. The server then sends `latency_pong` to the room's console only.
- The three latency events share a rate limit of 20 per second per socket. Extra events are dropped
  without answer, relay or log. Nothing is logged for latency messages.

### Account link (handshake)

A controller socket may send a session token in the Socket.IO handshake: `io(url, { auth: { token } })`
(`ControllerSDK` option `token`). The token is optional and never causes a rejection: a valid one links
the socket to the account, an invalid, expired or missing one makes the player a guest. A linked
player gets the account nickname (the `playerName` sent in `join_room` is ignored) and its preset
avatar, which `update_players` entries expose as `avatar` (`null` for a guest). Two refusals are sent
as `error { message }`: `This account is already in the room.` and `This player is linked to another
account.` (rejoining with a `playerId` that belongs to another account).

## Server to client (`ClientEvents`)

| Event                  | Recipients                                      | Payload                                                                       | Sent when                                                              |
| ---------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `error`                | the sender                                      | `{ message }`                                                                 | A legacy event fails                                                   |
| `room_created`         | console                                         | `{ roomCode }`                                                                | After `create_room`                                                    |
| `room_closed`          | the room                                        | `{ message }`                                                                 | Console offline for 30 s, or room inactive for 15 min                  |
| `reconnected_to_room`  | console                                         | `{ roomCode }`                                                                | After `reconnect_to_room`                                              |
| `update_players`       | console                                         | players with `name, playerId, isConnected, isHost, role, status`              | The player list changes                                                |
| `disconnected_user`    | console                                         | `{ playerId }`                                                                | A player disconnects                                                   |
| `player_joined`        | the joining player                              | `{ playerId, isHost }`                                                        | After a successful `join_room`                                         |
| `promote_to_host`      | new host                                        | `{ message: 'You are now the host' }`                                         | Host migration, if the new host is connected                           |
| `console_disconnected` | the room                                        | `{ message: 'Console disconnected' }`                                         | The console loses its connection                                       |
| `console_reconnected`  | the room                                        | `{ message: 'Console is back online' }`                                       | The console comes back                                                 |
| `catalogue`            | console                                         | `{ games, selectedGameId }`                                                   | After `create_room` and `reconnect_to_room`                            |
| `catalogue_selection`  | the room or the joining player                  | `{ selectedGame, focus }` (`game`, `achievements`, `favorite`, `leaderboard`) | The selection or the focus changes, or a player joins in the lobby     |
| `catalogue_command`    | console                                         | `{ command, gameId, focus }`                                                  | The host sent `catalogue_command` (OK or Back on the focused element)  |
| `game_started`         | the room, or the joining or reconnecting socket | the manifest                                                                  | `start_game`, or a join or reconnection during a game                  |
| `game_stopped`         | the room                                        | `{ reason }` (`stopped`, `crashed`, `timeout`)                                | `stop_game`                                                            |
| `player_action`        | console                                         | `{ playerId, type, data }`                                                    | A player sent `send_action`                                            |
| `game_message`         | players                                         | `{ type, data, isPrivate }`                                                   | `broadcast_message` or `send_private_message`                          |
| `player_state`         | one player                                      | `{ role, status }`                                                            | Role or status set, or a player joins during a game                    |
| `controller_layout`    | one player or every player                      | `{ layout }`                                                                  | `set_controller_layout`, or a player joins or reconnects during a game |
| `latency_ping`         | one player                                      | `{ pingId }`                                                                  | The console sent `ping_player` for that player                         |
| `latency_pong`         | console                                         | `{ playerId, pingId }`                                                        | A player sent `answer_ping`; `playerId` set by server                  |

## postMessage bridge

Only the game's screen page runs in a sandboxed iframe, on the console (see
[ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md)). It has no socket: the SDK inside
the iframe talks to the console page with `postMessage`, and the platform relays to the server. The
bridge carries messages between the console page and the game's screen page only. Controllers are
rendered by the platform and use Socket.IO through it, never the bridge. The format is defined in
[`common/bridge/bridge.ts`](../../common/bridge/bridge.ts) and
[`common/bridge/bridge.types.ts`](../../common/bridge/bridge.types.ts), its validators in
[`common/bridge/bridgeParsers.ts`](../../common/bridge/bridgeParsers.ts).

> Only the SDK side exists today. The platform-side bridge, serving the game files and the SDK
> bundle from the server, and the heartbeat are later steps.

### Envelope

| Field     | Type                                           | Meaning                                                      |
| --------- | ---------------------------------------------- | ------------------------------------------------------------ |
| `source`  | `'panic-control'`                              | Identifies the message as ours                               |
| `version` | `1`                                            | Format version                                               |
| `kind`    | `'emit' \| 'event' \| 'request' \| 'response'` | Direction and behaviour, see below                           |
| `id`      | non-empty string, optional                     | Correlates a response with its request; only on those two    |
| `event`   | non-empty string                               | Event name; a response echoes the request's `event`          |
| `payload` | one value, optional                            | The event argument (the SDK never sends more than one)       |
| `error`   | `{ code, message }`, optional                  | Only on a response; absent means success. `code` is an error |
|           |                                                | code or `NOT_ALLOWED`                                        |

### Kinds

| Kind       | Sender   | Answer              | Use                                       |
| ---------- | -------- | ------------------- | ----------------------------------------- |
| `emit`     | game     | none                | Fire-and-forget (`ping_server`, ...)      |
| `event`    | platform | none                | An event for the game (`game_message`...) |
| `request`  | game     | one `response`      | Acknowledged call (`send_private_...`)    |
| `response` | platform | answers a `request` | Success, or an `error`                    |

### Lifecycle

1. The SDK sends `bridge:ready` (`emit`) on the next tick after its construction.
2. The platform answers with a `bridge:snapshot` (`event`): `{ game, players }`. Each player carries
   `playerId`, `name`, `isConnected`, `isHost`, `role` and `status`. There is no `self` and no
   per-controller state. The iframe loads after `game_started`, so it missed the earlier events.
3. The SDK's `id` stays `undefined` and it fires `connect`, `bridge:snapshot`, then the derived
   standard events in order: `game_started` and `update_players`. The usual SDK callbacks then
   fire. A later `bridge:snapshot` is a full resync: `bridge:snapshot`, `game_started` and
   `update_players` fire again; `connect` does not.
4. From then on the platform forwards the room events to the game as `event` messages, and relays
   the game's `emit` and `request` messages to the server.

The `bridge:` prefix avoids collisions with socket events.

### Allowlist

A game screen page may send only: `broadcast_message`, `send_private_message`, `set_player_role`,
`set_player_status`, `end_game`, `ping_server`, `ping_player` and `bridge:ready` (`gameAllowedEvents`,
`isGameAllowedEvent`). `send_action` and `answer_ping` are controller-only and not allowed.
Everything else (`create_room`, `reconnect_to_room`, and all controller events) is refused with
`NOT_ALLOWED`. The platform enforces this, because the iframe can post without the SDK. The SDK also
checks, to fail at once: a `request` rejects with `NOT_ALLOWED`, an `emit` fires a local `error`
event, so the console platform-only methods `createRoom` and `reconnectToRoom` (waitFor-based)
reject with a plain `Error` whose message names `NOT_ALLOWED`. A refused event is never posted.

### Validation

`parseBridgeMessage(data)` returns the message or `null`. It rejects: a non-object, a wrong `source`,
a `version` other than 1, an unknown `kind`, an empty `event`, an `id` missing on a request or
response or present on another kind, an `error` outside a response, and an unknown error code. The
payload is not checked there: the server stays authoritative and validates every payload. The SDK
also accepts a message only if `event.source` is its `window.parent`.

```mermaid
sequenceDiagram
    participant G as Game iframe (SDK)
    participant W as Platform page
    participant S as Server
    G->>W: emit bridge:ready
    W-->>G: event bridge:snapshot { game, players }
    G->>W: request send_private_message { playerId, type } (id)
    Note over W: allowlist, then relay
    W->>S: send_private_message (ack)
    S-->>W: ack { ok: true }
    W-->>G: response (id), no error
    S-->>W: game_message
    W-->>G: event game_message
```

## Sequences

### Create a room and join

```mermaid
sequenceDiagram
    participant C as Console
    participant S as Server
    participant P as Controller
    C->>S: create_room
    S-->>C: room_created { roomCode }
    S-->>C: catalogue { games, selectedGameId }
    P->>S: join_room(roomCode, name)
    S-->>P: player_joined { playerId, isHost }
    S-->>P: catalogue_selection { selectedGame, focus }
    S-->>C: update_players
```

### Start a game

```mermaid
sequenceDiagram
    participant H as Host controller
    participant S as Server
    participant C as Console
    participant O as Other controllers
    H->>S: navigate_catalogue { direction }
    S-->>C: catalogue_selection
    S-->>O: catalogue_selection
    H->>S: start_game (ack)
    Note over S: host, selected game, player count
    S-->>H: ack { ok: true }
    S-->>C: game_started (manifest)
    S-->>O: game_started (manifest)
    S-->>C: update_players
```

### Private message

```mermaid
sequenceDiagram
    participant C as Console
    participant S as Server
    participant P as Target player
    participant O as Other players
    C->>S: send_private_message { playerId, type, data } (ack)
    Note over S: console, game running, player found and connected
    S-->>C: ack { ok: true }
    S-->>P: game_message { isPrivate: true }
    Note over O: receives nothing
```

### Player reconnection (grace period)

```mermaid
sequenceDiagram
    participant P as Controller
    participant S as Server
    participant C as Console
    P--xS: connection lost
    S-->>C: disconnected_user { playerId }
    S-->>C: update_players (isConnected false)
    Note over S: 30 s grace period
    P->>S: join_room(roomCode, name, playerId)
    S-->>P: player_joined { playerId, isHost }
    S-->>P: game_started + player_state (if playing)
    S-->>C: update_players (isConnected true)
```

### Host migration

```mermaid
sequenceDiagram
    participant H as Host controller
    participant S as Server
    participant N as players[0]
    participant C as Console
    H--xS: connection lost
    S-->>C: disconnected_user
    Note over S: 30 s without return
    S->>S: remove the player, migrateHost()
    S-->>N: promote_to_host (if connected)
    S-->>C: update_players
```

### Latency measurement

```mermaid
sequenceDiagram
    participant C as Console
    participant S as Server
    participant P as Controller
    C->>S: ping_player { playerId, pingId } (ack)
    Note over S: console, valid payload, player found and connected
    S-->>P: latency_ping { pingId }
    S-->>C: ack { ok: true }
    P->>S: answer_ping { pingId }
    S-->>C: latency_pong { playerId, pingId }
    Note over C: round trip = time between the send and the pong
```

## Disconnection and grace periods

| Who     | On disconnect                                                                    | After 30 s                                                                                        |
| ------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Console | `isConnected = false`; the room receives `console_disconnected`                  | Room removed; the room receives `room_closed` (`Room closed due to host disconnection`)           |
| Player  | `isConnected = false`; console receives `disconnected_user` and `update_players` | Player removed; if host, `migrateHost()` promotes `players[0]`; console receives `update_players` |

A returning player uses `join_room` with the same `playerId` within 30 seconds. Their seat, role and
status are restored (re-sent with `player_state` while a game runs) and the name is updated. A
disconnected player still counts toward the room capacity and toward `minPlayers` and `maxPlayers`.
A `playerId` that is not in the room is never an error: it is accepted as the id of a new player.
The console comes back with `reconnect_to_room`.

## Room inactivity

Every 60 seconds the `RoomManager` closes rooms idle for more than 15 minutes and sends `room_closed`
with `Room has been closed due to inactivity.`

## Synchronisation and latency

- The server is a **validating relay**: it keeps the room state, checks each message and forwards it.
  It does not simulate the game.
- Real-time inputs (`send_action`, `broadcast_message`, `navigate_catalogue`) are fire-and-forget,
  with no acknowledgement, to keep latency low.
- Requests that change state or can fail (`start_game`, `stop_game`, private messages, roles,
  statuses) use acknowledgements with a 5-second client timeout.
- Socket.IO provides the transport (WebSocket with HTTP long-polling fallback) and automatic
  reconnection of the socket. The application-level seat recovery described above is on top of it.
- The latency is measured by the console in developer mode, with a ping that goes console, server,
  controller, server, console: `ping_player` then `latency_ping`, `answer_ping` and `latency_pong`.
  The controller SDK answers automatically. The SDK reports the round trip time
  (`ConsoleSDK.measureLatency`, with `performance.now()`); the press to screen delay is estimated as
  half of it (see [Developer mode](developer-mode.md)). `ConsoleSDK.measureServerLatency` measures the
  console to server round trip with `ping_server`.
- The server sets `playerId` in `latency_pong` from its own state, so a controller cannot answer for
  another player. The ping events are limited to 20 per second per socket (token bucket); extra ones
  are dropped silently and show up as lost measures.

## Validation limits

| Input          | Rule                                                                                                                                                     |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room code      | 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, generated with `crypto.randomInt`                                                                  |
| Player name    | Trimmed, 1 to 20 characters, profanity filter (French and English, leetspeak, unicode normalisation, custom list); accepted or rejected, never rewritten |
| Message `type` | `/^[A-Za-z0-9_.:-]+$/`, 1 to 64 characters                                                                                                               |
| Message `data` | JSON-serialisable, UTF-8 size at most `MAX_MESSAGE_BYTES` (65536). Socket.IO's buffer is set to this value plus 4096                                     |
| Role, status   | `null` or a trimmed string of 1 to 50 characters                                                                                                         |
| Manifest       | See the [manifest reference](../game-dev/manifest.md)                                                                                                    |

## Security and privacy

- The server validates every client payload and never trusts the client for identity or role.
- Roles are private: `update_players` (which carries roles), `disconnected_user` and `player_action`
  go to the console only; `player_state` goes to one player only.
- `send_action` goes to the console only. Players cannot message each other.
- Only the console can broadcast, send private messages and set roles or statuses.

## Known limitations

- The player name is checked trimmed but stored untrimmed.
- `playerId` is generated with `Math.random`, not a cryptographic source, and an unknown `playerId`
  supplied by a client is accepted as the new player's id. Reconnection relies on the secrecy of that
  id. After an abrupt network loss, a reconnection can be refused (`This player is already connected.`)
  until Socket.IO detects the dead socket.
- An offline console can be reclaimed by anyone who knows the room code.
- `getRoom` refreshes the activity timestamp on every read, which weakens inactivity cleanup. Cleanup
  does not disconnect the sockets.
- `migrateHost` picks `players[0]` even if that player is offline (no `promote_to_host` is sent then).
- Only the host player can start or stop a game. The console cannot.
- `navigate_catalogue`, `catalogue_command`, `set_console_account`, `send_action` and
  `broadcast_message` drop invalid input silently.
- Player-typed text inside generic message `data` is not filtered by the server.
- CORS is open (`*`).

## Not yet available

- Vibration commands to controllers.
- Secret reconnection token (planned in [ADR 0001](../adr/0001-game-packages-and-launch.md)).
- Rate limiting of events other than the latency ping events.
