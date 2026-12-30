# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Games: optional manifest field `achievements` (`{ id, name, description }`, up to 50); invalid entries are skipped with a server warning.
- SDK: `ConsoleSDK.unlockAchievement(playerId, achievementId)` (event `unlock_achievement`, also allowed through the game bridge), with the new error code `UNKNOWN_ACHIEVEMENT`.
- Server: an unlocked achievement is stored once per signed-in account; guests store nothing.
- Server: per-game leaderboard `GET /api/games/:gameId/leaderboard` (signed-in players only): top 10 by best score, or by wins then win rate (from 5 games) when the game records no score, plus the caller's own rank.
- Web: when the console is signed in to an account, each catalogue game card has a "Voir le classement" button that opens the game's leaderboard in a dialog, with the player's own row highlighted even outside the top 10.
- Controller: the host reaches every button of the selected catalogue card from the phone. Left and right change the game, up and down move a visible focus inside the card (game, achievements, favourite, leaderboard), OK activates the focused element (or starts the game), and a new "Retour" button closes what is open. Favourite and leaderboard act for the account signed in on the console.
- Protocol: `catalogue_selection` carries `focus`; new `catalogue_command` (host → server → console) and `set_console_account` (console). SDK: `ControllerSDK.catalogueFocus` and `sendCatalogueCommand`, `ConsoleSDK.setAccountSignedIn` and `onCatalogueCommand` (not in the game bundle), and `onCatalogueSelection` passes the focus as a second argument.
- Web: signed-in players add or remove a favourite game with a star button on each catalogue game card ("Ajouter aux favoris" / "Favori"); the profile page now only lists the favourite games.
- Web app: an Achievements section on the profile page and the achievements list on the console catalogue cards.
- Coucou Panique: two achievements, "Premier coucou" and "Coucou en folie", and an end: the first
  player to 20 coucous wins, and the results go to `endGame` (history and stats of signed-in players).

### Changed

- Controller: on the host's catalogue d-pad, up and down no longer change the game (left and right do); they move the focus inside the selected card.
- Web app: code organised by domain (`home/`, `console/`, `controller/`, `devtools/`, `shared/`), each split into `components/`, `hooks/` and `logic/`, with one folder per controller widget (`controller/widgets/<type>/`, CSS included) and tests mirroring `src/`; types in `*.types.ts`; the controls share one send rate limiter (`controller/logic/rateLimiter.ts`). No behaviour change. Unused template assets, unused CSS files and the unused `@use-gesture/react` dependency removed.
- SDK: re-exports `isPlainObject`, `isNonEmptyString` and `isStringOrNull` from `common/validation` for the platform page (the web app no longer keeps its own copies).
- Code rules: errors in the source files of every package, a new package included; the progressive setup (`cleanedPackages`, `npm run lint:cleanup`) is removed.
- SDK: code split into `channels/`, `console/`, `controller/` and `shared/` with a common `BaseSDK`; no public API change. `PlayerListInfo` is now the shared `PlayerInfo` type of `common/players` (same shape), also used by the server and the bridge.
- Server: new optional settings `CORS_ORIGIN` (default `*`), `RECONNECT_GRACE_MS` (default 30000) and `ROOM_INACTIVITY_MS` (default 900000) in `server/.env`; `PORT` is now validated like the other numbers.
- Settings: new optional `ROOM_CLEANUP_INTERVAL_MS` in `server/.env` (default 60000) and `VITE_GAME_LOAD_TIMEOUT_MS` for the web app (default 15000, build time); `SDK_BUNDLE_PATH`, `VITE_PORT` and `VITE_SDK_DEBUG` are now documented in the `.env.example` files.
- Server: code split by domain (`games/`, `rooms/`, `moderation/`, `realtime/handlers/`), no behaviour change.
- SDK (breaking): exported constants and enum-like keys are now camelCase, the protocol values do not change. `ServerEvents.JOIN_ROOM` → `ServerEvents.joinRoom`, `ErrorCodes.NOT_HOST` → `ErrorCodes.notHost` (value still `'NOT_HOST'`), `BridgeEvents.READY` → `BridgeEvents.ready`, `GAME_STOP_REASONS` → `gameStopReasons`, `CONTROLLER_COMPONENTS` → `controllerComponents`, `ACCESSIBILITY_FEATURES` → `accessibilityFeatures`, `DIRECTIONS` → `directions`, `LAYOUT_COMPONENT_TYPES` → `layoutComponentTypes`, `LAYOUT_LIMITS` → `layoutLimits`, `BRIDGE_SOURCE` / `BRIDGE_VERSION` → `bridgeSource` / `bridgeVersion`.
- Common: one folder per module (`events`, `gameStop`, `gameManifest`, `bridge`, `controllerLayout`, `validation`), each with an `index.ts` public API and its types in `*.types.ts` files; imports become `common/<module>` (`import { ServerEvents } from 'common/events'`).

### Added

- SDK: `ConsoleSDK.endGame({ results })` reports a finished match (`EndGamePayload`, `GameResult`, `parseEndGamePayload`); new socket event `end_game`, allowed from a game screen page.
- Server: records match history (last 50) and per-game statistics for signed-in players on `end_game`; `GET /api/auth/me` returns `user.history` and `user.stats`.
- Web app: the profile page shows statistics (games played, wins, win rate, most played game, per-game table) and the match history.
- Controller linked to a signed-in account: the phone join form uses the account nickname and avatar, lets the player choose "Jouer en invité" instead, and guests get a sign-in link that returns to the room (`returnTo`). The console player chips show avatars. `PlayerInfo.avatar` (`AvatarId | null`) and the `ControllerSDK` `token` option (sent in the Socket.IO handshake) are new.
- Server: profile routes under `/api/auth/me` (preset avatar, favourite games, account deletion with password), public `GET /api/games`, JSON 404 for unknown `/api/*`; account error codes renamed `ApiErrorCodes`.
- Web app: sign-up, sign-in and profile pages (avatar, favourite games, account deletion) at `/register`, `/login`, `/profile`.
- Server: account registration, login and logout under `/api/auth` with bearer tokens (bcrypt passwords, 24 hour JWT, rate limited, disabled without `JWT_SECRET` or MongoDB), with `GET /api/auth/me`.
- Settings: `JWT_SECRET`, `AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`.
- Server: MongoDB connection (`MONGO_URL`) with the `users` indexes, and a `mongo` service with a persistent volume in both Docker stacks.
- Docs: ADR 0003 (player accounts in a single MongoDB `users` collection: options, choice, consequences) and the account data model (users document, history, stats, achievements, field dictionary, spec entities mapping).
- Web app: developer mode virtual controllers show the controller layout chosen by the game, like a phone (a late or reconnecting controller gets the current layout), so a full game can be played without phones; the manual action form stays as a fallback.
- Web app: the developer mode message log shows the console to game iframe (postMessage) traffic under the source "Jeu", included in the JSON export; ping/pong are left out, entries are rate-limited (10 per second per kind, 100 per second overall), and game errors (`bridge:error`) are highlighted with an "Erreur du jeu" label.
- Console: game watchdog. A game that does not send `bridge:ready` within 15 s of the iframe load is stopped with reason `timeout`; once ready, the platform sends `bridge:ping` every 5 s and the SDK answers `bridge:pong` by itself, and 3 missed answers stop the game with reason `crashed`. Uncaught errors and unhandled rejections of the game page are reported with `bridge:error` and logged on the console page. Known limit (process isolation) documented in ADR 0002.
- Protocol: `STOP_GAME` takes an optional `reason` (`stopped`, `crashed`, `timeout`) and `GAME_STOPPED` carries `{ reason }`. The room console can stop the game, the host may only send `stopped`; a game cannot stop itself (`STOP_GAME` is not in the bridge allowlist). New `GameStopReason`, `GAME_STOP_REASONS` and `isGameStopReason`.
- SDK: `ConsoleSDK.stopGame(reason?)`, and `onGameStopped` on `ConsoleSDK` and `ControllerSDK` now receives the reason (callbacks that ignore it keep working).
- Console and controllers: a message per stop reason, announced to screen readers, with a visible notice for `crashed` and `timeout`; the console focus returns to the catalogue.
- Tests: watchdog test games `frozen-game` and `no-ready-game` in `server/tests/fixtures/watchdog-games/`, documented in `docs/game-dev/testing-without-phones.md`.
- Controller layouts: a game describes its controller with `ConsoleSDK.setControllerLayout(layout, playerId?)` and the phone renders it (`ControllerSDK.controllerLayout` / `onControllerLayout`). New protocol events `set_controller_layout` and `controller_layout`, new `COMPONENT_NOT_ALLOWED` error code, server validation of the layout against the manifest `controllerComponents`, and platform controller components `button`, `dpad`, `joystick`, `text`, `choice`, `touch` and `motion` (sensors with iOS permission and a touch alternative). Documented in `docs/game-dev/controller-layouts.md` and `docs/technical/controller-components.md`.
- Games: Coucou Panique shows a "Coucou !" button on the phones through a controller layout.
- Console: the running game is shown in a sandboxed iframe (`sandbox="allow-scripts"`, opaque origin) with a postMessage bridge that relays allowlisted events to the platform and refuses everything else with `NOT_ALLOWED`; focus moves into the game and `aria-live` announcements tell when it starts and stops.
- SDK: `ConsoleSDK.onAnyAction` (every player action, whatever its type), and bridge protocol re-exports (`parseBridgeMessage`, `isGameAllowedEvent`, `BridgeEvents`, ...) for the platform page.
- Games: sample game Coucou Panique (`games/coucou-panique/`), documented in the tutorial.
- Web app: "Latence" tab in the console developer mode, with a live latency table and a summary badge in the overlay header.
- SDK: `ConsoleSDK.measureLatency` and `measureServerLatency` measure the round trip time to a player or to the server (ping relayed by the server, controllers answer automatically, rate-limited); pending measures reject with the new `DISCONNECTED` error code when `disconnect()` is called.
- Server: room creation with a 6-character code, joining with a player name, player list updates.
- Server: reconnection within 30 seconds after a player loses the connection.
- Server: automatic closing of rooms inactive for 15 minutes.
- Server: player name validation and profanity filter.
- SDK: `ConsoleSDK` and `ControllerSDK` client libraries, with event names shared through `common`.
- Web app: home page, "Bonjour Martin" test game with a console page (room code, QR code, player
  list) and a phone controller page.
- Configuration through environment variables, documented in `.env.example` files.
- Lint and formatting (ESLint, Prettier) and Git hooks checking commit messages (Husky, commitlint).
- Contribution rules, good practice guide, code of conduct, issue and pull request templates.
- Docker images for the server and the web app, and a Compose file that runs the whole platform.
- GitHub Actions pipeline running lint, format, build and unit tests on every pull request.
- Unit tests for the server, SDK and web app (Vitest), run from the repository root with `npm test`.
- Server tests for rooms, players, room codes and room cleanup, and tests of the socket connections
  and messages between the server, the console and the controllers, through the real SDK.
- Development stack with Compose Watch (`compose.dev.yaml`), checked on every pull request.
- Games: game packages in `games/<id>/manifest.json`, discovered and validated by the server at
  startup (`GAMES_DIR`); manifests declare `entry.screen` (one screen page, a relative `.html` path
  checked at startup; the phone controller is rendered by the platform); the server serves the
  files of validated games at `/games/<id>/...` with CORS, `nosniff` and a strict CSP; format
  documented in `games/README.md` and ADR 0001.
- Server: `/sdk/panic-control-sdk.js` route serving the standalone game bundle (`SDK_BUNDLE_PATH`,
  built into the Docker image).
- Protocol/SDK: the catalogue, the catalogue selection and `game_started` carry a `GameInfo` (the
  manifest plus a server-built `screenUrl`), exported by the SDK.
- Console/Controller: the host's phone drives the game catalogue shown on the screen with a d-pad
  and starts or stops a game; the server checks host rights and the game's player count.
- SDK: typed messaging with generics (`ControllerSDK.sendAction` / `ConsoleSDK.onAction`,
  `ConsoleSDK.broadcast`, `ConsoleSDK.sendToPlayer` for private messages, `ControllerSDK.onMessage`);
  per-player private role and public status (`setPlayerRole`, `setPlayerStatus`,
  `onPlayerStateChanged`), kept across reconnection; catalogue and game lifecycle listeners
  (`onCatalogue`, `onCatalogueSelection`, `onGameStarted`, `onGameStopped`); `PanicControlError`
  with an error `code` (the server's codes, plus `TIMEOUT` and `BAD_RESPONSE` raised by the SDK).
- Server: `MAX_MESSAGE_BYTES` setting (default 64 KB) limiting game message size.
- Web: `VITE_SDK_DEBUG=true` turns on the SDK debug logs on the console and controller pages
  (`client_host/.env.example`, Docker build argument).
- Web: developer mode, to test a game without phones. `?debug` or Ctrl+Shift+D turns it on, in
  development and production builds. A 🛠 Dev button opens a small see-through window that can be
  dragged anywhere on the screen, on every page. Its virtual controllers join a room like phones:
  each one is a real `ControllerSDK`, so the server applies the same rules (player limit, host,
  reconnection), and they stay connected across pages. They drive the catalogue and the game with
  the same controls as the phone page, show the player's role and status, send game actions, and
  list the last game messages they received. A message log tab lists what the console page and
  the virtual controllers send and receive, with filters, pause, clearing and JSON export. The virtual controllers and the log can each be
  moved to a separate window that updates live.
- SDK: `onTraffic` on `ConsoleSDK` and `ControllerSDK` reports every message sent and received and
  the connection changes (`TrafficEntry`), for debugging tools.
- Docs: technical documentation (architecture, data model, real-time protocol, server, SDK architecture) and a game developer guide (SDK reference, manifest, tutorial preview) in `docs/`.
- SDK: `ConsoleSDK` and `ControllerSDK` accept a `channel` option instead of `serverUrl` to plug another transport; the `Channel` interface (and `TransportOptions`) is exported.
- SDK: `PostMessageChannel`, selected automatically by `new ConsoleSDK()` inside an iframe, lets a game's screen page talk to the console page through `postMessage`; events reserved to the platform are refused without being posted: new `NOT_ALLOWED` error code on requests, and `createRoom` / `reconnectToRoom` reject with an `Error` whose message starts with `NOT_ALLOWED`. `ControllerSDK` is unchanged (Socket.IO only).
- SDK: standalone game bundle `dist/panic-control-sdk.js` (ESM, no Socket.IO, exports `ConsoleSDK` only) for game screen pages, with example pages in `sdk/examples/`.
- Protocol: postMessage bridge between the console page and the game's screen page in `common/bridge.ts` (`parseBridgeMessage`, `bridge:ready` / `bridge:snapshot` with snapshot `{ game, players }`, allowlist of events a game may use). The controller is rendered by the platform, not in an iframe.
- Docs: ADR 0002 (games in sandboxed iframes with a postMessage bridge), bridge section in the real-time protocol, SDK architecture and SDK reference updated.

### Changed

- Server: standard action types (`button`, `dpad`, `joystick`, `text`, `choice`, `touch`, `motion`) are validated against the player's active layout; invalid ones are dropped. Other types are relayed as before.
- Web: the console page is now `/console` (catalogue received from the server, game shown in a
  sandboxed iframe) and the phone controller page is `/controller`.
- Console: the "loading soon" placeholder is replaced by the game iframe when a game is running.
- **BREAKING** SDK: constructors take an options object (`new ConsoleSDK({ serverUrl, debug })`,
  `new ControllerSDK({ serverUrl, playerId, debug })`); no console logs unless `debug` is true.
- SDK: every `onXxx` method returns an unsubscribe function.
- SDK: `onCatalogue`, `onCatalogueSelection` and `onGameStarted` receive a `GameInfo` whose
  `screenUrl` is resolved against `serverUrl`.
- SDK: `ConsoleSDKOptions` is optional (`new ConsoleSDK()` in a game screen page).
- **BREAKING** Protocol: `player_joined` now carries `isHost`; `update_players` is sent to the
  console only and includes `role` and `status`.
- **BREAKING** Protocol: `disconnected_user` is sent to the console only.
- Server: reconnecting with the id of a player who is still connected is refused.
- Web: the phone controller page's in-room controls (d-pad, start and stop, waiting text, French
  refusal messages) are a shared component, also used by developer mode's virtual controllers.

### Removed

- Web: the hard-coded `/basic` controller page.
- Web: the Bonjour Martin demo pages and the `/airconsole` hard-coded catalogue (routes
  `/bonjour-martin`, `/bonjour-martin-controller` and `/airconsole`).
- **BREAKING** Protocol/SDK: placeholder `game_info` event and `ConsoleSDK.onGameInfo`.

### Fixed

- Controller: the host sees the game controls again (browse the catalogue, start and stop a game);
  the page was stuck on the waiting screen. Removed the non-working decorative D-pad and the
  duplicated status message.
- `join_room` and `reconnect_to_room` refuse arguments of the wrong type with `Invalid payload`
  instead of crashing the handler.
- A console that disconnects, comes back and disconnects again gets the full 30 seconds the second
  time: the first timer no longer closes the room early.
- `ConsoleSDK.onReconnectedToRoom` receives the room code instead of `undefined`.
- A player who reconnects under another name is shown with the new name on the console (the name
  still goes through the filter).
- Errors from the server reach the user as readable text instead of "[object Object]".
- The player list sent to the console uses each player's ID instead of their connection ID.
- The console receives the ID of a player who disconnects instead of an object.
- A room accepts 8 players instead of 2. `MAX_PLAYERS_PER_ROOM` in `server/.env` changes the limit,
  for example to test a full room.
- Room codes always have 6 characters, leave out characters that look alike (0, O, 1, I) and are
  never shared by two open rooms.
