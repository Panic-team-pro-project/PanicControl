# Server

The server (`server/`) keeps the rooms and the players, validates every message and relays it. It is
built with Express and Socket.IO. For the protocol, see [Real-time protocol](realtime-protocol.md);
for the data it holds, see [Data model](data-model.md). Setup and scripts are in the
[README](../../README.md).

## Module map

| File                            | Role                                                            |
| ------------------------------- | --------------------------------------------------------------- |
| `src/server.ts`                 | Entry point: HTTP server, Socket.IO, catalogue loading, startup |
| `src/api/routes.ts`             | `createApp({ catalogue, sdkBundlePath })`: `GET /` and the rest |
| `src/api/gameFiles.ts`          | Routes `/games/<id>/...` and `/sdk/panic-control-sdk.js`        |
| `src/config.ts`                 | Reads and validates environment variables                       |
| `src/realtime/socketManager.ts` | All socket handlers and the grace-period timers                 |
| `src/realtime/roomManager.ts`   | Map of rooms, room codes, inactivity cleanup                    |
| `src/realtime/room.ts`          | `Room`: players, phase, selection, game                         |
| `src/realtime/player.ts`        | `Player`                                                        |
| `src/core/pseudoFilter.ts`      | Player name validation and profanity filter                     |
| `src/core/utils.ts`             | Helpers                                                         |
| `src/core/gameManifest.ts`      | Manifest validation                                             |
| `src/core/messagePayload.ts`    | Validation of message `type` and `data`                         |
| `src/games/catalogue.ts`        | `loadCatalogue` and the `Catalogue`                             |

## Startup sequence

1. `await loadCatalogue(GAMES_DIR)`. It never throws: a missing directory gives an empty catalogue.
   The number of games is logged.
2. Create the Express app with `createApp({ catalogue, sdkBundlePath })` and register the routes
   (see [HTTP routes](#http-routes)). If the SDK bundle file is missing, a warning is logged.
3. Create the HTTP server.
4. Create the Socket.IO `Server` with CORS open (`origin: '*'`) and
   `maxHttpBufferSize = MAX_MESSAGE_BYTES + 4096`.
5. Create the `SocketManager` with the Socket.IO server and the catalogue.
6. Listen on `PORT` (`process.env.PORT || 3000`, read in `server.ts` and not validated).

## HTTP routes

| Route                           | Answer                                                        |
| ------------------------------- | ------------------------------------------------------------- |
| `GET /`                         | 200 with a JSON health message                                |
| `GET /games/<id>/<path>`        | A file of a validated catalogue game (`src/api/gameFiles.ts`) |
| `GET /sdk/panic-control-sdk.js` | The standalone game bundle, read from `SDK_BUNDLE_PATH`       |

Game files:

- Only games that passed validation are served (a skipped package is a 404). The catalogue keeps
  each game's real directory, so the route never maps a URL to an arbitrary folder.
- A path with `..` segments, a file outside the package, or a symlink leaving the package gives 404.
- Every game file answers with `Access-Control-Allow-Origin: *` (the game iframe is sandboxed
  without `allow-same-origin`, so its origin is the opaque `null` and module scripts, `fetch` and
  XHR are cross-origin), `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy:
cross-origin` and a Content-Security-Policy:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:;
object-src 'none'; base-uri 'none'; form-action 'none'
```

A game page therefore has no inline script, no `eval`, no external network or assets. Inline
styles are allowed. See the [manifest reference](../game-dev/manifest.md).

SDK bundle: `/sdk/panic-control-sdk.js` has the same CORS and `nosniff` headers plus
`Cache-Control: no-cache`. If the file is missing, the route answers 404 and the server logs a
warning at startup.

The catalogue entries are `GameInfo` objects: the manifest plus `screenUrl`, built by the server as
`/games/<id>/<entry.screen>` (relative to the server). Clients never send URLs.

## Configuration

Defined in `src/config.ts`. A missing or blank value uses the default. A value that is not an integer
or is lower than 1 logs a warning and uses the default. The example file is `server/.env.example`.

| Variable               | Default                            | Validation                                         | Effect                                                                              |
| ---------------------- | ---------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `PORT`                 | `3000`                             | none                                               | HTTP and Socket.IO port                                                             |
| `MAX_PLAYERS_PER_ROOM` | `8`                                | positive integer                                   | Room capacity, and upper bound for a manifest's `maxPlayers`                        |
| `MAX_MESSAGE_BYTES`    | `65536`                            | positive integer                                   | Limit for message `data` and base of the Socket.IO buffer size                      |
| `GAMES_DIR`            | `../games`                         | resolved with `path.resolve(process.cwd(), value)` | Folder scanned for game packages; relative to the working directory                 |
| `SDK_BUNDLE_PATH`      | `../sdk/dist/panic-control-sdk.js` | resolved with `path.resolve(process.cwd(), value)` | File served at `/sdk/panic-control-sdk.js`; build it with `npm run build` in `sdk/` |

## Validation rules

| Input        | Rule                                                                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Room code    | 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, `crypto.randomInt`, unique                                                                                                 |
| Player name  | `validatePlayerName`: trimmed 1 to 20 characters, glin-profanity (French and English), aggressive leetspeak detection, unicode normalisation, custom list. Accept or reject only |
| Message type | `/^[A-Za-z0-9_.:-]+$/`, 1 to 64 characters                                                                                                                                       |
| Message data | JSON-serialisable, UTF-8 at most `MAX_MESSAGE_BYTES`                                                                                                                             |
| Role, status | `null` or trimmed 1 to 50 characters                                                                                                                                             |
| Manifest     | [Manifest reference](../game-dev/manifest.md)                                                                                                                                    |

Catalogue loading keeps a game only if its `manifest.json` parses and validates, its `id` equals the
folder name, and its entry file exists (`fs.stat` and `isFile`). Otherwise it is skipped with one
warning. The catalogue is read once: restart the server to pick up a new game. The bundle served at
`/sdk/panic-control-sdk.js` must be built first (`cd sdk && npm run build`); the Docker image builds
it.

## Logging

The server logs with `console` (info, warnings, errors). Messages are in French and use emoji. There
are no structured logs or log levels yet.

## Running and testing

Setup and the `.env` files are described in the [README](../../README.md). In `server/`:

| Command         | What it does                               |
| --------------- | ------------------------------------------ |
| `npm run dev`   | Start the server in watch mode             |
| `npm run build` | Type-check and bundle to `dist/server.mjs` |
| `npm test`      | Run the Vitest tests of the package        |

`npm test` at the repository root runs every package. Tests live in `server/tests/`, mirroring
`server/src/` (for example `src/realtime/room.ts` is tested in `tests/realtime/room.test.ts`).
Socket end-to-end tests use the real SDK against a real server:
`server/tests/realtime/socketManager.test.ts`. Game fixtures for the catalogue are in
`server/tests/fixtures/games`.

## Known limitations

- The player name is checked trimmed but stored untrimmed.
- `playerId` is generated with `Math.random` (not crypto) and an unknown client-supplied `playerId`
  is accepted as the new player's id. Reconnection relies on the secrecy of the id (a secret
  reconnection token is planned, see [ADR 0001](../adr/0001-game-packages-and-launch.md)). After an
  abrupt network loss, a reconnection can be refused until Socket.IO detects the dead socket.
- An offline console can be reclaimed by anyone who knows the room code.
- `getRoom` refreshes activity on reads, which weakens inactivity cleanup. Cleanup does not
  disconnect sockets.
- `migrateHost` picks `players[0]` even if offline (no `promote_to_host` then).
- Only the host player can start or stop a game. The console cannot.
- `navigate_catalogue`, `send_action` and `broadcast_message` drop invalid input silently, with a
  server warning only.
- Player-typed text inside generic message `data` is not filtered by the server.
- Logs are in French with emoji. HTTP has a health route and the static routes for games and the SDK bundle. CORS is open (`*`).
- `PORT` is not validated.

## Not yet available

- Accounts with hashed passwords.
- Structured logs.
- Load tests with simulated players (bots).
- Rate limiting other than the latency events.
