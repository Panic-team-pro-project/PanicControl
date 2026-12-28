# ADR 0001: Game packages, catalogue and launch flow

- Status: Accepted
- Date: 2026-11-19

## Context

Spec section 02-E requires each game to be a package with a manifest: name, version, player count,
controller components and accessibility features. Adding a game to the catalogue must not require
changing the platform. A game that crashes or hangs must be stopped and the players sent back home
without losing the room. The catalogue must show each game's accessibility features. The server is
authoritative: it cannot trust what a client says about a game.

## Decision

### Packages and manifest

- Packages live in `games/<id>/` at the repository root, with one `manifest.json` per game. The
  folder name is the game `id`.
- Manifest fields:
  - `id`: kebab-case, 3 to 40 characters.
  - `name`: 1 to 50 characters.
  - `version`: semver `x.y.z`.
  - `minPlayers` / `maxPlayers`: from 1 to `MAX_PLAYERS_PER_ROOM`, `min <= max`.
  - `durationMinutes`: 1 to 180.
  - `controllerComponents`: non-empty, among `button`, `dpad`, `joystick`, `touch`, `text`,
    `choice`, `drawing`, `motion`.
  - `accessibilityFeatures`: among `colorBlind`, `textSize`, `slowDown`, `textToSpeech`,
    `subtitles`, `noFlashing`, `noVibration`.
  - `entry`: `{ "screen": "<file>.html" }`, a relative `.html` path inside the package. A game is
    one screen page; the phone controller is rendered by the platform. Unknown keys in `entry` are
    rejected.
  - `description`: optional, 200 characters at most.
- `entry` uses relative paths inside the package, not absolute URLs as some hosted platforms
  allow. The server validates them (and checks the files exist at startup) and builds the URL
  itself, so no third-party code origin is involved and the platform works offline and
  reproducibly. External URLs could come later behind an allow-list. Update (2026-12): the server
  serves the files of validated games under `/games/<id>/...` and puts the resulting `screenUrl` in
  the catalogue (see [ADR 0002](0002-game-iframes-and-postmessage-bridge.md)).
- The manifest type and the allowed lists are shared in `common/gameManifest.ts`.
- The server scans `GAMES_DIR` (default `../games`) at startup, validates each manifest, skips
  invalid packages with a warning and keeps an in-memory catalogue sorted by name. A restart
  reloads it. Docker copies `games/` into the server image.

### Launch flow

- A room has a phase: `lobby` or `playing`.
- The console receives the catalogue (`catalogue`) when the room is created or when the console
  reconnects.
- Only the host's phone drives the catalogue, as a remote: the d-pad (`navigate_catalogue`; left
  selects the previous game, right the next one, linear and clamped; up and down move the focus
  inside the selected card: game, achievements, favourite, leaderboard) and OK (`start_game` on
  the game itself, else `catalogue_command` relayed to the console). The favourite and leaderboard
  buttons act for the account signed in on the console, which reports it with
  `set_console_account`.
- The server picks the selected game from its own catalogue (the client never sends a manifest),
  checks host rights and the min/max player count, then broadcasts `game_started`.
- The host can send `stop_game` to go back to the lobby. Roles and statuses reset on start and
  stop.

### In-game messaging

- The SDK offers typed generics: actions (controller to screen), broadcast and private messages
  (screen to controllers), a private role and a public status per player, kept across
  reconnection.
- Requests and responses use Socket.IO acknowledgements with error codes.
- Message `data` is limited by `MAX_MESSAGE_BYTES` (default 64 KB, Socket.IO `maxHttpBufferSize`
  aligned). This protects the relay, because a broadcast is fanned out to every phone.

### Message channel and isolation

The SDK sends and receives every message through one internal channel (`SocketChannel` in
`sdk/src/channel.ts`, not exported). Today it is Socket.IO. The next step extracts a `Channel`
interface, adds a `PostMessageChannel`, loads the screen page of the package in an iframe and
bridges the SDK through `postMessage`. This gives the isolation required by the spec without
changing the game-facing API. The server serves `/games/<id>/...` statically for that purpose.

## Alternatives considered

- **The game sends its own manifest at runtime (`registerGame(manifest)`).** Rejected: it trusts
  the client for the game identity and the player limits.
- **Packages under `client_host/public/games`.** Rejected: two sources of truth, and the server
  still has to read the manifests.
- **Game list displayed on the host's phone instead of a remote.** Rejected by the team in favour
  of the familiar remote-style flow driving the shared screen. The phone list would have been
  easier for screen readers; to compensate, the d-pad buttons are labelled and announcements use
  `aria-live`.
- **Full iframe isolation now.** Rejected: it doubles the scope. It is planned as the next
  feature.

## Consequences

- Adding a game means dropping a folder in `games/` and restarting the server.
- The catalogue is empty until the first game ships.
- The console screen only displays the catalogue. The keyboard on the console is not used to pick
  a game, which is an open accessibility question against the spec ("keyboard on the console").
- Player-typed text inside generic message `data` is not filtered by the server. This is a gap
  against the spec golden rule, to address with a filtered `text` controller component.
- Joining during a game only checks the room limit, not the game's `maxPlayers`.
- The protocol change is breaking for SDK users.
- Reconnection is protected only by the secrecy of the player id. After an abrupt network loss, a reconnection can be refused until Socket.IO detects the dead socket (ping timeout). A secret reconnection token is the planned follow-up.
