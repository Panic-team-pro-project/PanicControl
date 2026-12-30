# SDK reference

The SDK is the link between a game and the console. It is not a game engine: use Phaser, PixiJS,
Three.js or plain DOM for rendering, physics and sound. Architecture:
[SDK architecture](../technical/sdk-architecture.md). Wire format:
[realtime protocol](../technical/realtime-protocol.md).

## Getting started

The SDK is the `sdk` package (local `file:` dependency). Build it with `cd sdk && npm run build`
(ESM, CJS and `.d.ts`).

```ts
import { ConsoleSDK, ControllerSDK, PanicControlError } from 'sdk';
```

Options:

- `ConsoleSDKOptions { serverUrl | channel; debug?: boolean }` (the whole object is optional)
- `ControllerSDKOptions { serverUrl | channel; playerId?: string; debug?: boolean; token?: string }` (`token` is a signed-in account's session token, sent in the handshake so the player is linked to the account: its nickname and avatar are used; ignored with `channel`)

Pass at most one of `serverUrl` (the SDK opens a Socket.IO connection to the server) or `channel`
(a ready-made `Channel`, to plug another transport). `disconnect()` also closes a provided channel.
The type `TransportOptions` describes this choice. `ConsoleSDK` accepts no option at all: in a
game's screen page, which runs in an iframe, `new ConsoleSDK()` talks to the console page through
the [bridge](#channel). `ControllerSDK` still requires `serverUrl` or `channel`; it is used by the
platform to render the phone controller, not by games.

With `debug: true` the SDK logs connection and disconnection as `[PanicControl] ...`. It is off by
default.

> The platform owns the connection. A game's screen page must never create a room or open its own
> connection. The `Platform` sections below are for the platform pages, they are listed so you know
> what exists. The screen page runs in a sandboxed iframe and creates `new ConsoleSDK()` with no
> option (see [Channel](#channel)); the controller is rendered by the platform, not by the game: the
> game picks its components with [`setControllerLayout`](controller-layouts.md).

### Typing messages

Both classes take two generics: `ConsoleSDK<A, M>` and `ControllerSDK<A, M>`, where `A` is the
**actions** (controller to screen) and `M` the **messages** (screen to controllers). Both default to
`MessageMap = Record<string, unknown>`.

```ts
type Actions = { jump: void; move: { x: number } };
type Messages = { score: { value: number } };

const pad = new ControllerSDK<Actions, Messages>({ serverUrl });
pad.sendAction('jump');
pad.sendAction('move', { x: 1 });
// pad.sendAction('move'); -> type error: data required
pad.onMessage('score', (data) => data.value);
```

The data argument follows `DataArgs<T>`: optional when the type is untyped (`unknown`), forbidden
when it is `void` or `undefined`, required otherwise.

### Unsubscribing

Every `on*` method returns a `() => void` that removes exactly that listener.

```ts
const off = sdk.onUpdatePlayers((players) => render(players));
off();
```

### Errors

Methods that wait for the server reject with `PanicControlError` (`extends Error`, with
`readonly code: SdkErrorCode`). See the [error codes](#error-codes). Server messages are in English.

```ts
try {
  await sdk.sendToPlayer(id, 'question', { text: 'Hi' });
} catch (e) {
  if (e instanceof PanicControlError && e.code === 'PLAYER_DISCONNECTED') {
    // the player is in the 30 s grace period
  }
}
```

State on the SDK (`game`, `role`, `status`...) is updated by internal listeners registered before
yours, so a callback always reads the new state. State is not reset on disconnect.

## ConsoleSDK

`new ConsoleSDK<A, M>(options: ConsoleSDKOptions)`

### For games

| Member                                                                                 | Description                                                                                                                |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `get game(): GameInfo \| null`                                                         | Running game (manifest plus `screenUrl`), `null` in the lobby.                                                             |
| `roomCode: string \| null`                                                             | The room code.                                                                                                             |
| `onConnect(cb: () => void)`                                                            | Socket connected.                                                                                                          |
| `onDisconnect(cb: (reason: string) => void)`                                           | Socket disconnected.                                                                                                       |
| `onGameStarted(cb: (game: GameInfo) => void)`                                          | A game started.                                                                                                            |
| `onGameStopped(cb: (reason: GameStopReason) => void)`                                  | The game stopped (back to the catalogue), with the reason.                                                                 |
| `onUpdatePlayers(cb: (players: PlayerListInfo[]) => void)`                             | Player list changed (join, leave, status, host).                                                                           |
| `onDisconnectedUser(cb: (playerId: string) => void)`                                   | A player lost their connection.                                                                                            |
| `onAction<K>(type: K, cb: (playerId: string, data: A[K]) => void)`                     | An action of exactly that type arrived. `playerId` is set by the server.                                                   |
| `onAnyAction(cb: (playerId: string, type: string, data: unknown) => void): () => void` | Every player action, whatever its type. The platform uses it to relay actions to the game iframe.                          |
| `broadcast<K>(type: K, ...data: DataArgs<M[K]>): void`                                 | Send to every controller of the room (not the console). Fire-and-forget.                                                   |
| `sendToPlayer<K>(playerId, type: K, ...data: DataArgs<M[K]>): Promise<void>`           | Private message to one player, acknowledged by the server.                                                                 |
| `setPlayerRole(playerId: string, role: string \| null): Promise<void>`                 | Private role, seen only by that player and the console.                                                                    |
| `setPlayerStatus(playerId: string, status: string \| null): Promise<void>`             | Status shared with the screen (`onUpdatePlayers`) and that player (`onPlayerStateChanged`); other phones do not get it.    |
| `setControllerLayout(layout: ControllerLayout, playerId?: string): Promise<void>`      | Set the controller drawn on the phones: every player, or only `playerId`. See [controller layouts](controller-layouts.md). |
| `endGame(payload: EndGamePayload): Promise<void>`                                      | Report the match results; signed-in players get history and stats.                                                         |
| `unlockAchievement(playerId: string, achievementId: string): Promise<void>`            | Unlock an achievement declared in the manifest for a player; stored once per signed-in account.                            |

Details:

- `onAction` fires only for that exact `type`. Register one listener per action type.
- `onAnyAction` fires for every action of every type, with the `type` as second argument. Games
  usually prefer `onAction`; the platform uses `onAnyAction` to relay actions to the game iframe.
- `setControllerLayout` without `playerId` sets the layout of every player (also those joining
  later) and clears per-player layouts; with `playerId` it only changes that player. It rejects
  with `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD`, `COMPONENT_NOT_ALLOWED` (a type is not
  in the manifest `controllerComponents`), `PLAYER_NOT_FOUND`, `NOT_ALLOWED` or `TIMEOUT`. The
  platform resends the layout on reconnection and late join, and clears it when the game stops.
  Formats, actions and examples: [controller layouts](controller-layouts.md).
- `endGame` reports one finished match: `EndGamePayload { results: GameResult[] }` with
  `GameResult { playerId: string; won: boolean; score?: number }`. For each listed player linked to
  an account the server adds a history entry and updates the stats (played, wins, best score);
  guests are ignored. The game keeps running (show your own end screen, a rematch can call `endGame`
  again). `stopGame` without `endGame` records nothing. Empty `results` is accepted and does
  nothing. It rejects with `NOT_IN_ROOM`, `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD` (bad
  shape, `won` not a boolean, `score` not a finite number, duplicate `playerId`),
  `PLAYER_NOT_FOUND` (nothing is recorded) or `TIMEOUT`. If the database is down it still resolves.
  Games are not told who has an account.
- `unlockAchievement` unlocks one achievement declared in the manifest `achievements` for one
  player. Call it when the player earns it; calling again is harmless. For a player linked to an
  account the server stores it once (game id, achievement id, unlock date) and it shows on the
  profile; for a guest it resolves and nothing is stored. Games are not told who has an account.
  It rejects with `NOT_IN_ROOM`, `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD` (bad shape),
  `PLAYER_NOT_FOUND`, `UNKNOWN_ACHIEVEMENT` (id not declared by the running game) or `TIMEOUT`.
  Catch the error so a failure never stops the game.
- `onGameStopped` receives a `GameStopReason`: `stopped` (the host stopped it), `crashed` (the
  watchdog saw the game freeze) or `timeout` (the game never became ready). It falls back to
  `stopped` for a missing or invalid payload. A callback that ignores the argument keeps working.
- `broadcast` is ignored by the server outside a running game or when the message is invalid. It
  never throws.
- `sendToPlayer` arrives on the controller with `isPrivate: true`. It rejects with
  `PLAYER_NOT_FOUND`, `PLAYER_DISCONNECTED` (the player is in the 30 s grace period, the message is
  not queued), `NO_GAME_RUNNING`, `INVALID_PAYLOAD`, `NOT_CONSOLE`, `TIMEOUT` or `BAD_RESPONSE`.
- `setPlayerRole` keeps the role across reconnection (it is sent again), resets it when a game
  starts or stops, and is accepted while the player is in grace. Never show a role to everyone: it
  is private. `PlayerListInfo.role` is there for the console only.
- `setPlayerStatus` and `setPlayerRole` accept `null` (clear) or 1 to 50 characters after trim,
  otherwise `INVALID_PAYLOAD`.

```ts
await sdk.endGame({
  results: [
    { playerId, won: true, score: 120 },
    { playerId: other, won: false },
  ],
});
```

```ts
await sdk.unlockAchievement(playerId, 'first-win').catch(() => undefined);
```

```ts
sdk.onGameStarted(async () => {
  await sdk.setPlayerStatus(playerId, 'ready');
  sdk.broadcast('score', { value: 0 });
});
```

### Platform

Used by the platform console page, not by games.

- `stopGame(reason: GameStopReason = 'stopped'): Promise<void>`: stops the running game for the
  whole room, with a reason (the watchdog uses `crashed` and `timeout`). The room and the players
  are kept and the room goes back to the lobby. Rejects with `NOT_IN_ROOM`, `NO_GAME_RUNNING`,
  `INVALID_PAYLOAD` (unknown reason) or `TIMEOUT`. From a game's screen page it is
  refused with `NOT_ALLOWED`.
- `createRoom(): Promise<string>`: creates a room and resolves the room code.
- `reconnectToRoom(roomCode: string): Promise<string>`: takes the room back after a reload.
  Rejects with a plain `Error` carrying the server message (`Room not found for reconnection`,
  `Room is already connected`) or a timeout message after 5 s.
- `setAccountSignedIn(signedIn: boolean): void`: tells the server whether the console is signed in
  to an account, so the host can reach the favourite and leaderboard buttons of the catalogue
  cards. Send it after creating or taking back the room, and on each change. Not in the game
  bundle.
- `onCatalogueCommand(cb: (event: CatalogueCommandEvent) => void)`: the host pressed OK
  (`activate`) or Back (`back`) on the focused element of the selected card; the event carries
  `{ command, gameId, focus }`. Not in the game bundle.
- `get catalogue(): CatalogueState | null` and `onCatalogue(cb: (state: CatalogueState) => void)`:
  the games list and the selection.
- `onCatalogueSelection(cb: (selectedGame: GameInfo | null, focus: CatalogueFocus) => void)`:
  selection moved, or the host moved the focus inside the selected card (`game`, `achievements`,
  `favorite`, `leaderboard`).
- `onReconnectedToRoom(cb: (roomCode: string) => void)`: the room was recovered; receives its code.
- `onRoomClosed(cb: (message: string) => void)`: the room was closed.
- `measureLatency(playerId: string, timeoutMs = 2000): Promise<number>`: round trip in ms
  (console, server, phone, server, console) to one player. The phone answers automatically.
- `measureServerLatency(timeoutMs = 2000): Promise<number>`: round trip in ms to the server only.
- `disconnect(): void`: closes the connection.

Details of the latency methods:

- The result is a round trip time. The delay between a press and the screen is about half of it.
- They reject with `PanicControlError` `TIMEOUT` when nothing comes back within `timeoutMs`, and
  `measureLatency` also with the server error code (`NOT_IN_ROOM`, `NOT_CONSOLE`,
  `INVALID_PAYLOAD`, `PLAYER_NOT_FOUND`, `PLAYER_DISCONNECTED`) or `BAD_RESPONSE`. A player of
  another room is `PLAYER_NOT_FOUND`.
- When `disconnect()` is called, pending measures reject at once with `DISCONNECTED`, and so do
  measures started afterwards.
- No game needs to be running.
- The server accepts 20 pings per second and per connection, shared by all latency events. Extra
  pings are dropped and end as a `TIMEOUT`.

## ControllerSDK

`new ControllerSDK<A, M>(options: ControllerSDKOptions)`

### For games

| Member                                                               | Description                                                                |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `playerId: string \| null`, `roomCode: string \| null`               | Identity of this phone in the room.                                        |
| `get isHost(): boolean`                                              | Whether this player is the host.                                           |
| `get game(): GameInfo \| null`                                       | Running game, `null` in the lobby.                                         |
| `get role(): string \| null`, `get status(): string \| null`         | Current private role and status (shared with the screen).                  |
| `onConnect`, `onDisconnect`, `disconnect`                            | Same as on the console.                                                    |
| `onGameStarted(cb: (game: GameInfo) => void)`                        | A game started.                                                            |
| `onGameStopped(cb: (reason: GameStopReason) => void)`                | The game stopped, with the reason (`stopped` if missing or invalid).       |
| `onPlayerStateChanged(cb: (state: PlayerState) => void)`             | The screen changed this player's role or status.                           |
| `onPromoteToHost(cb: () => void)`                                    | This player became the host.                                               |
| `onConsoleDisconnected(cb: (message: string) => void)`               | The console lost its connection.                                           |
| `onConsoleReconnected(cb: (message: string) => void)`                | The console is back.                                                       |
| `sendAction<K>(type: K, ...data: DataArgs<A[K]>): void`              | Send an action to the screen. Fire-and-forget.                             |
| `onMessage<K>(type: K, cb: (data: M[K], meta: MessageMeta) => void)` | A broadcast or private message of that type. `meta.isPrivate` tells which. |

Details:

- `sendAction` is dropped by the server outside a running game or when invalid. It never throws.
- `onMessage` receives both broadcasts and private messages. Use `meta.isPrivate` to tell them
  apart.
- `game_started` and `game_stopped` reset `role` and `status` to `null` without calling
  `onPlayerStateChanged`.
- `disconnect()` closes the connection (not used from a game page).

```ts
pad.onPlayerStateChanged(({ role }) => {
  roleLabel.textContent = role ?? 'No role';
});
pad.onMessage('score', (data, meta) => {
  if (!meta.isPrivate) scoreLabel.textContent = String(data.value);
});
```

### Host only

The server enforces host rights and answers `NOT_HOST` otherwise. These are driven by the platform
controller page, not by game pages.

- `navigateCatalogue(direction: Direction): void`: `left` / `right` select the previous or next
  game; `up` / `down` move the focus inside the selected card (`catalogueFocus`). Fire-and-forget.
- `get catalogueFocus(): CatalogueFocus`: element of the selected card the host points at; `game`
  means OK starts the game.
- `sendCatalogueCommand(command: 'activate' | 'back'): void`: asks the console to activate the
  focused element (achievements, favourite, leaderboard) or to close what is open. Fire-and-forget.
- `startGame(): Promise<void>`: rejects with `NOT_IN_ROOM`, `NOT_HOST`, `GAME_ALREADY_RUNNING`,
  `NO_GAME_SELECTED`, `NOT_ENOUGH_PLAYERS` or `TOO_MANY_PLAYERS`.
- `stopGame(): Promise<void>`: rejects with `NOT_IN_ROOM`, `NOT_HOST` or `NO_GAME_RUNNING`. The
  host always stops with the reason `stopped`.

### Platform

Used by the platform controller page, not by games.

- `joinRoom(roomCode: string, playerName: string): Promise<string>`: resolves the `playerId`.
- `reconnectToRoom(roomCode: string, playerName: string, playerId: string): Promise<string>`:
  rejoins within the grace period. Reconnecting under another name updates the name. A `playerId` unknown to the room is not an
  error: it is accepted as the id of a new player.
- `get selectedGame(): GameInfo | null` and `onCatalogueSelection(cb)`: the game highlighted in
  the catalogue.
- `get controllerLayout(): ControllerLayout | null` and
  `onControllerLayout(cb: (layout: ControllerLayout) => void)`: the layout the game set for this
  player (`null` before any). The platform renders it with its controller components
  ([controller layouts](controller-layouts.md)).

Both reject with a plain `Error` carrying the server message (`Room not found`,
`Invalid player name`, `Room is full`,
`This player is already connected.`) or a timeout message after 5 s.

## Channel

A `Channel` is the transport between an SDK and the platform. `ConsoleSDK` uses a Socket.IO one when
given a `serverUrl`, and a `PostMessageChannel` (talks to the parent page with `postMessage`) when
`new ConsoleSDK()` runs inside an iframe with no option. The choice is automatic: the `channel`
option, else `serverUrl`, else `PostMessageChannel` in an iframe, else an error. `ControllerSDK` is
Socket.IO only (or a `channel` you pass) and has no iframe case. Pass your own with the `channel`
option to swap it.

A game's screen page loads the standalone bundle, served by the platform server at
`/sdk/panic-control-sdk.js`, with a module script. It has no Socket.IO and does not support
`serverUrl`. The server's CSP forbids inline scripts, so put your code in a file of your package:

```html
<script type="module" src="./main.js"></script>
```

```js
// main.js
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';
const sdk = new ConsoleSDK();
sdk.onGameStarted((game) => console.log(game.name));
```

Relative URLs inside the page resolve to the server, which serves the game. The bundle URL is
`/sdk/panic-control-sdk.js` on the server origin; on a server that is not on the page's origin, use
the absolute URL. The bundle (`sdk/dist/panic-control-sdk.js`) exports `ConsoleSDK`,
`PanicControlError`, the manifest constants and the screen-side types (including `GameInfo`); there
is no `ControllerSDK`. In a game, the console platform-only methods (`createRoom`,
`reconnectToRoom`) reject with a plain `Error` whose message names `NOT_ALLOWED`. The server sends
the CORS headers the sandboxed iframe needs, because its origin is opaque.

- `readonly id: string | undefined`: connection id, `undefined` while not connected.
- `emit(event: string, ...args: unknown[]): void`: sends an event, no answer awaited.
- `on(event: string, handler): () => void`: listens to an event; returns the unsubscribe function.
- `request(event: string, payload?: unknown, timeoutMs?: number): Promise<void>`: resolves on an
  `ok` answer, rejects with a `PanicControlError` otherwise (including `TIMEOUT`, `BAD_RESPONSE`).
- `waitFor<T>(successEvent: string, send: () => void, timeoutMessage: string): Promise<T>`: calls
  `send`, resolves with the data of `successEvent`, rejects with a plain `Error` carrying the server's error message, or `timeoutMessage` on a timeout.
- `onTraffic(listener: (entry: TrafficEntry) => void): () => void`: reports sent and received
  messages and connection changes.
- `disconnect(): void`: closes the connection.

Connection contract: a channel fires `'connect'` (no argument) and `'disconnect'` (the reason, a
string) through the listeners registered with `on()`.

## Debugging

Both SDKs have `onTraffic(cb: (entry: TrafficEntry) => void): () => void`. It calls `cb` with
every message the SDK sends and receives, and with connection changes. Developer mode's message
log uses it. Games should use the typed methods above; `onTraffic` is for debugging tools. Latency events (ping and pong) are not reported by `onTraffic`.

- `direction`: `'out'` for sent, `'in'` for received, `'system'` for `connect`, `disconnect`,
  `connect_error` and request timeouts.
- `event`: the socket event name, such as `send_action` or `game_message`. The answer to a request
  is `<event> (ack)`, a request without answer `<event> (timeout)`.
- `data`: the event's argument, an array when there are several, `undefined` when there is none.
- `time`: `Date.now()` when the message went through the SDK.

The socket is only watched while at least one `onTraffic` listener exists. At most 100 entries a
second are reported per SDK; the others are dropped from the reports, but every message is still
sent and received.

```ts
const off = sdk.onTraffic(({ direction, event, data }) => {
  console.debug(direction, event, data);
});
```

## Types

```ts
type MessageMap = Record<string, unknown>;
type GameInfo = GameManifest & { screenUrl: string };
type CatalogueState = { games: GameInfo[]; selectedGameId: string | null };
type PlayerState = { role: string | null; status: string | null };
type MessageMeta = { isPrivate: boolean };
type GameStopReason = 'stopped' | 'crashed' | 'timeout';
type TrafficEntry = {
  direction: 'in' | 'out' | 'system';
  event: string;
  data: unknown;
  time: number;
};
// Controller layout (details in controller-layouts.md)
type ControllerLayout = { components: ControllerComponentSpec[] };
type ControllerComponentSpec =
  ButtonSpec | DpadSpec | JoystickSpec | TouchSpec | MotionSpec | TextSpec | ChoiceSpec;
type ControllerActionMap = {
  button: { id: string };
  dpad: { id: string; direction: Direction }; /* ... */
  text: { id: string; answer: string };
  choice: { id: string; answer: string };
  motion: {
    id: string;
    acceleration: SensorValues;
    rotation: SensorValues;
    orientation: SensorValues;
  };
};
type SensorValues = { x: number | null; y: number | null; z: number | null };
type PlayerListInfo = {
  name: string;
  playerId: string;
  isConnected: boolean;
  isHost: boolean;
  role: string | null;
  status: string | null;
  avatar: AvatarId | null; // preset avatar of the linked account, null for a guest
};
```

`ControllerLayout`, the component specs and `ControllerActionMap` (to type
`ConsoleSDK<ControllerActionMap>`) are described in [controller layouts](controller-layouts.md).

Also exported: `SdkErrorCode`, `ErrorCode`, `AccessibilityFeature`, `ControllerComponent`,
`Direction`, `GameEntry`, `GameInfo`, `GameStopReason`, `GameManifest`, `ConsoleSDKOptions`, `ControllerSDKOptions`,
`TrafficDirection`.
`GameManifest` mirrors the [manifest](manifest.md). `GameInfo` is the manifest plus `screenUrl`, the
URL of the game's screen page. The server builds it (`/games/<id>/<entry.screen>`, relative to the
server) and clients never send it. The SDK resolves it with `new URL(screenUrl, serverUrl)` before
calling `onCatalogue`, `onCatalogueSelection` and `onGameStarted`, so it is absolute when the SDK was
given a `serverUrl`. Without `serverUrl` (a custom `channel`, or inside the game iframe) it stays
relative.

## Error codes

`SdkErrorCode = ErrorCode | 'TIMEOUT' | 'BAD_RESPONSE' | 'DISCONNECTED' | 'NOT_ALLOWED'`.

| Code                    | Meaning                                | Typical cause                                                       | Methods                                                                                        |
| ----------------------- | -------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `NOT_CONSOLE`           | Only the console may do this           | Controller-side call to a console-only action                       | `sendToPlayer`, role and status setters, `setControllerLayout`, `endGame`, `unlockAchievement` |
| `NOT_HOST`              | Only the host may do this              | A non-host starts or stops a game                                   | `startGame`, `stopGame`                                                                        |
| `NOT_IN_ROOM`           | The socket is not in a room            | Call before joining or after leaving                                | any room method                                                                                |
| `UNKNOWN_ACHIEVEMENT`   | Achievement not declared               | Id missing from the running game's manifest `achievements`          | `unlockAchievement`                                                                            |
| `INVALID_PAYLOAD`       | Payload rejected                       | Bad `type`, too large, role or status length                        | `sendToPlayer`, `setPlayerRole`, `setPlayerStatus`, `endGame`, `unlockAchievement`             |
| `NO_GAME_SELECTED`      | No game highlighted in the catalogue   | Start with an empty selection                                       | `startGame`                                                                                    |
| `GAME_ALREADY_RUNNING`  | A game is already running              | Start twice                                                         | `startGame`                                                                                    |
| `NO_GAME_RUNNING`       | No game is running                     | Messaging or stopping in the lobby                                  | `stopGame`, `sendToPlayer`, `endGame`, `unlockAchievement`                                     |
| `NOT_ENOUGH_PLAYERS`    | Below the game's `minPlayers`          | Too few players in the room                                         | `startGame`                                                                                    |
| `TOO_MANY_PLAYERS`      | Above the game's `maxPlayers`          | Too many players in the room                                        | `startGame`                                                                                    |
| `PLAYER_NOT_FOUND`      | Unknown player id                      | Wrong or stale `playerId`                                           | `sendToPlayer`, role and status setters, `endGame`, `unlockAchievement`                        |
| `COMPONENT_NOT_ALLOWED` | A component type is not declared       | Layout uses a type missing from the manifest `controllerComponents` | `setControllerLayout`                                                                          |
| `PLAYER_DISCONNECTED`   | The player is in the 30 s grace period | Phone lost its connection                                           | `sendToPlayer`                                                                                 |
| `TIMEOUT`               | No answer within 5000 ms               | Network or server problem                                           | any method waiting for an answer                                                               |
| `BAD_RESPONSE`          | Malformed answer from the server       | Version mismatch                                                    | any method waiting for an answer                                                               |
| `DISCONNECTED`          | The SDK was disconnected               | `disconnect()` called before the answer                             | `measureLatency`, `measureServerLatency`                                                       |
| `NOT_ALLOWED`           | Refused in a game                      | Console platform-only method called from a game                     | `createRoom`, `reconnectToRoom` (see [Channel](#channel))                                      |

`createRoom` and `reconnectToRoom` rely on `waitFor`, so they reject with a plain `Error`, not a
`PanicControlError`, whose message names `NOT_ALLOWED`, when called from a game.

## Limits

- Message `type`: 1 to 64 characters among `A-Za-z0-9_.:-`.
- Message `data`: JSON-serialisable, at most 64 KB by default (server `MAX_MESSAGE_BYTES`). Send
  drawings stroke by stroke, not as one image.
- Role and status: at most 50 characters.
- Answers are awaited for 5 seconds.
- Players per room: 8 by default (`MAX_PLAYERS_PER_ROOM`).

## Constants

- `controllerComponents`: `button`, `dpad`, `joystick`, `touch`, `text`, `choice`, `drawing`,
  `motion`.
- `accessibilityFeatures`: `colorBlind`, `textSize`, `slowDown`, `textToSpeech`, `subtitles`,
  `noFlashing`, `noVibration`.
- `directions`: `up`, `down`, `left`, `right`.
- `gameStopReasons`: `stopped`, `crashed`, `timeout`. `isGameStopReason(value)` is the type guard
  for `GameStopReason`.
- `layoutComponentTypes`: the component types a layout accepts (`drawing` is not in it yet).
- `layoutLimits`: the limits of a layout (components, labels, options...).
- `parseControllerLayout(value)` (the layout or `null`) and
  `checkControllerAction(layout, type, data)` (`'valid'`, `'invalid'` or `'custom'`): the validators
  the server uses, handy to test a layout or an action in your own tests.

## Not yet available

- Vibration (`ConsoleSDK.vibrate`) and the `drawing` component.
- Reading the player's accessibility options from the SDK.
- Pause, turns, scores, achievements and end screen helpers.
