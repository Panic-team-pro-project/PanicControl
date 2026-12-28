# Server

The server (`server/`) keeps the rooms and the players, validates every message and relays it. It is
built with Express and Socket.IO. For the protocol, see [Real-time protocol](realtime-protocol.md);
for the data it holds, see [Data model](data-model.md). Setup and scripts are in the
[README](../../README.md).

## Module map

Folders by domain: `api/` (HTTP), `games/` (catalogue and manifests), `rooms/` (domain model, no
socket), `realtime/` (Socket.IO handlers), `moderation/`, `core/` (payload checks, rate limiter).

| File                                 | Role                                                                                                                                |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/server.ts`                      | Entry point: HTTP server, Socket.IO, catalogue loading, startup                                                                     |
| `src/config.ts`                      | Reads and validates every environment variable (the only file that does)                                                            |
| `src/api/routes.ts`                  | `createApp({ catalogue, sdkBundlePath })`: `GET /` and the rest                                                                     |
| `src/api/gameFiles.ts`               | Routes `/games/<id>/...` and `/sdk/panic-control-sdk.js`                                                                            |
| `src/games/catalogue.ts`             | `Catalogue`                                                                                                                         |
| `src/games/catalogueLoader.ts`       | `loadCatalogue`: reads the game packages of a folder                                                                                |
| `src/games/manifestValidator.ts`     | Manifest validation                                                                                                                 |
| `src/rooms/room.ts`, `room.types.ts` | `Room`: players, phase, selection, game, layouts; `RoomPhase`                                                                       |
| `src/rooms/player.ts`                | `Player`                                                                                                                            |
| `src/rooms/roomManager.ts`           | Map of rooms, unique room codes, inactivity cleanup                                                                                 |
| `src/rooms/ids.ts`                   | Room code and player id generation                                                                                                  |
| `src/moderation/pseudoFilter.ts`     | Player name validation and profanity filter                                                                                         |
| `src/core/messagePayload.ts`         | Validation of message `type`, `data` and labels, `readGameMessage`                                                                  |
| `src/core/rateLimiter.ts`            | Token bucket                                                                                                                        |
| `src/realtime/socketManager.ts`      | Registers every handler group on each new socket                                                                                    |
| `src/realtime/realtimeManager.ts`    | Shared by handlers: `identify`, player list, catalogue, player view                                                                 |
| `src/realtime/guards.ts`, `acks.ts`  | Shared checks (in a room, console, game running) and acknowledgements                                                               |
| `src/realtime/handlers/*.ts`         | One file per domain: console, join, disconnect (grace timers), catalogue, game, messages, player labels, controller layout, latency |

## Startup sequence

1. `await loadCatalogue(GAMES_DIR)`. It never throws: a missing directory gives an empty catalogue.
   The number of games is logged.
2. Create the Express app with `createApp({ catalogue, sdkBundlePath })` and register the routes
   (see [HTTP routes](#http-routes)). If the SDK bundle file is missing, a warning is logged.
3. Create the HTTP server.
4. Create the Socket.IO `Server` with CORS `origin: CORS_ORIGIN` (`*` by default) and
   `maxHttpBufferSize = MAX_MESSAGE_BYTES + 4096`.
5. Create the `SocketManager` with the Socket.IO server and the catalogue.
6. Listen on `PORT`.

## HTTP routes

| Route                           | Answer                                                        |
| ------------------------------- | ------------------------------------------------------------- |
| `GET /`                         | 200 with a JSON health message                                |
| `GET /games/<id>/<path>`        | A file of a validated catalogue game (`src/api/gameFiles.ts`) |
| `GET /sdk/panic-control-sdk.js` | The standalone game bundle, read from `SDK_BUNDLE_PATH`       |

Account routes (JSON, only when MongoDB is reachable and `JWT_SECRET` is set; otherwise every one
answers 503 `ACCOUNTS_UNAVAILABLE` and guest play is unaffected). Authenticated routes read
`Authorization: Bearer <token>` (see the [data model](data-model.md#session-token-bearer)):

| Route                                   | Input                                                | Success                                                                                                                 | Errors                                                                                        |
| --------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `POST /api/auth/register`               | `{ nickname, password }`                             | 201 `{ token, expiresAt, user: { id, nickname } }`                                                                      | 400 `INVALID_PAYLOAD`, `INVALID_NICKNAME`, `INVALID_PASSWORD`; 409 `NICKNAME_TAKEN`; 429; 503 |
| `POST /api/auth/login`                  | `{ nickname, password }`                             | 200, same body as register                                                                                              | 400 `INVALID_PAYLOAD`; 401 `INVALID_CREDENTIALS`; 429; 503                                    |
| `POST /api/auth/logout`                 | Bearer token                                         | 204, every earlier token is rejected                                                                                    | 401 `UNAUTHENTICATED`; 503                                                                    |
| `GET /api/auth/me`                      | Bearer token                                         | 200 `{ user: { id, nickname, createdAt, avatar, favoriteGames } }` (`avatar` is an id or `null`)                        | 401 `UNAUTHENTICATED`; 503                                                                    |
| `PATCH /api/auth/me`                    | Bearer token, `{ avatar: AvatarId \| null }` exactly | 200, same body as `GET /me`                                                                                             | 400 `INVALID_PAYLOAD`, `INVALID_AVATAR`; 401; 503                                             |
| `PUT /api/auth/me/favorites/:gameId`    | Bearer token                                         | 200, same body as `GET /me` (idempotent)                                                                                | 401; 404 `UNKNOWN_GAME` (not in the catalogue); 503                                           |
| `DELETE /api/auth/me/favorites/:gameId` | Bearer token                                         | 200, same body as `GET /me` (accepted even if the game left the catalogue)                                              | 401; 503                                                                                      |
| `DELETE /api/auth/me`                   | Bearer token, `{ password }` exactly                 | 204, account deleted, its tokens are rejected                                                                           | 400 `INVALID_PAYLOAD`; 401; 403 `WRONG_PASSWORD`; 429; 503                                    |
| `GET /api/games/:gameId/leaderboard`    | Bearer token                                         | 200 `{ gameId, mode, entries, me }` (top 10, `me` = caller's row or `null`; only nickname and avatar identify a player) | 401; 404 `UNKNOWN_GAME`; 503                                                                  |

Public catalogue list: `GET /api/games` answers 200 `{ games: [{ id, name }] }` sorted by name (no
other manifest field). Any other `/api/*` path or method answers 404 `{ error: 'NOT_FOUND', message }`.

Leaderboard ranking: the mode is `score` as soon as one player has a best score for the game
(players without a score are then left out), otherwise `wins`. Score mode sorts by best score, wins
mode by wins, then by win rate (only from 5 games played, `winRate` is `null` below that; eligible
players come first at equal wins). Ties break by earliest last game, then nickname, so every rank is
unique. `me` keeps its true rank even outside the top 10.

- Errors always have the body `{ error: CODE, message }` with a French message; codes are `ApiErrorCodes` from `common/accounts`.
- Passwords are hashed with bcrypt (cost 12) and are never returned or logged. A password needs 8
  characters or more, a letter, a digit, and at most 72 bytes.
- Register and login are limited per IP (`AUTH_RATE_LIMIT_MAX` requests per
  `AUTH_RATE_LIMIT_WINDOW_MS`), then answer 429 `TOO_MANY_REQUESTS`.
- The body is limited to 1 kB; a malformed or oversized body gives 400 `INVALID_PAYLOAD`.
- CORS on `/api/auth` uses `CORS_ORIGIN`, allows the `Authorization` header and the methods GET, POST, PATCH, PUT, DELETE.
- Account deletion shares the login rate limiter.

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

| Variable                    | Default                                   | Validation                                         | Effect                                                                              |
| --------------------------- | ----------------------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `PORT`                      | `3000`                                    | positive integer                                   | HTTP and Socket.IO port                                                             |
| `CORS_ORIGIN`               | `*`                                       | none                                               | Origins allowed for Socket.IO and `/api/auth`                                       |
| `MONGO_URL`                 | `mongodb://localhost:27017/panic-control` | none                                               | MongoDB connection string, the database name comes from the path                    |
| `JWT_SECRET`                | none                                      | at least 32 characters                             | Signs the account session tokens; missing or too short disables accounts            |
| `AUTH_RATE_LIMIT_MAX`       | `10`                                      | positive integer                                   | Register and login requests per IP in the window                                    |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` (15 min)                         | positive integer                                   | Length of the rate limit window                                                     |
| `RECONNECT_GRACE_MS`        | `30000`                                   | positive integer                                   | How long a disconnected console or player keeps its place                           |
| `ROOM_INACTIVITY_MS`        | `900000` (15 min)                         | positive integer                                   | A room without activity for this long is closed                                     |
| `ROOM_CLEANUP_INTERVAL_MS`  | `60000` (1 min)                           | positive integer                                   | How often inactive rooms are looked for                                             |
| `MAX_PLAYERS_PER_ROOM`      | `8`                                       | positive integer                                   | Room capacity, and upper bound for a manifest's `maxPlayers`                        |
| `MAX_MESSAGE_BYTES`         | `65536`                                   | positive integer                                   | Limit for message `data` and base of the Socket.IO buffer size                      |
| `GAMES_DIR`                 | `../games`                                | resolved with `path.resolve(process.cwd(), value)` | Folder scanned for game packages; relative to the working directory                 |
| `SDK_BUNDLE_PATH`           | `../sdk/dist/panic-control-sdk.js`        | resolved with `path.resolve(process.cwd(), value)` | File served at `/sdk/panic-control-sdk.js`; build it with `npm run build` in `sdk/` |

## Database

`src/database/database.ts` connects to MongoDB (`MONGO_URL`) in the background at startup, so the
server listens without waiting for it. There is no retry: if the database is unreachable (5 s
server selection timeout) the server logs a warning, accounts stay disabled and guest play keeps
working. In Docker (`depends_on: service_started`) the server may start before MongoDB is ready:
with no retry, accounts then stay disabled until the server is restarted.

On connection it creates the indexes of the `users` collection (idempotent):

- `nickname_unique`: unique `nickname`, case-insensitive (collation `en`, strength 2).
- `stats_bestScore`: `stats.gameId` then `stats.bestScore` descending.
- `stats_wins`: `stats.gameId` then `stats.wins` descending.

The document shape is described in the [data model](data-model.md#accounts-mongodb) and
[ADR 0003](../adr/0003-account-storage-single-users-collection.md). Tests use `mongodb-memory-server-core`, which downloads a `mongod` binary on
first run, so they need network access or a cached binary (`~/.cache/mongodb-binaries`).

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
`server/src/` (for example `src/rooms/room.ts` is tested in `tests/rooms/room.test.ts`).
Socket end-to-end tests use the real SDK against a real server: one file per domain in
`server/tests/realtime/` (`connection`, `catalogue`, `gameLifecycle`, `messages`, ...), sharing
`socketHarness.ts`. Game fixtures for the catalogue are in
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
- `navigate_catalogue`, `catalogue_command`, `set_console_account`, `send_action` and
  `broadcast_message` drop invalid input silently, with a server warning only.
- Player-typed text inside generic message `data` is not filtered by the server.
- Logs are in French with emoji. HTTP has a health route and the static routes for games and the SDK bundle. CORS is open (`*`) by default (`CORS_ORIGIN`).

## Not yet available

- Accounts with hashed passwords.
- Structured logs.
- Load tests with simulated players (bots).
- Rate limiting other than the latency events.
