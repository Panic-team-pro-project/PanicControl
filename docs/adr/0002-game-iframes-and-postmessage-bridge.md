# ADR 0002: Games in sandboxed iframes with a postMessage bridge

- Status: Accepted
- Date: 2026-12-07

## Context

The spec requires that a game package can be added without touching the platform code, and that a
game cannot harm the platform: it must not read other players' data, break the interface or open
its own channel to the server. The server stays authoritative and cannot trust game code.
[ADR 0001](0001-game-packages-and-launch.md) declared the page of a package (`entry.screen`) and
announced this step: load the game's screen page in an iframe and bridge the SDK through
`postMessage`. The phone controller is not a game page: the platform renders it (see below), so
only the screen page needs isolation.

## Decision

### Iframe and sandbox

- The game's screen page (`entry.screen`) is a plain HTML page loaded in
  `<iframe sandbox="allow-scripts">` on the console. Nothing from the game runs on the phone.
- `allow-scripts` is the only flag. Without `allow-same-origin` the iframe has an opaque origin: no
  access to the platform's cookies, storage or DOM, and no way to reach into the parent. With
  `allow-same-origin`, a game served from the platform origin could remove its own sandbox or
  script the parent directly, which defeats the point.
- No `allow-top-navigation`, `allow-popups` or `allow-forms`: a game cannot navigate the platform
  away, open windows or submit forms.

### The controller is rendered by the platform

- There is no iframe on the phone. The platform renders the controller with its own components
  (button, d-pad, joystick, text, multiple choice, drawing, ...). The game enables or disables them
  through a controller description (later, step 5). A game package ships only a screen page.
- Why: accessibility is handled in one place (44 px touch targets, screen readers, text scaling, a
  touch alternative to every sensor input) instead of once per game. Vibration and motion sensors
  work without iframe restrictions (permission policy, `allow` attributes), and the iOS motion
  permission prompt must come from a user gesture in the top page.
- Controllers use Socket.IO through the platform (`ControllerSDK`); they never go through the
  bridge.

### Bridge envelope and handshake

- A game screen page has no socket. The SDK inside it talks to the console page through
  `postMessage`, and the platform relays to the server. The format lives in `common/bridge.ts`, shared by the SDK and the
  web app: `{ source: 'panic-control', version: 1, kind, id?, event, payload?, error? }`.
- Besides the game events, the bridge has three control events (`BridgeEvents`): `bridge:ready`
  (game to platform), `bridge:ping` (platform to game) and `bridge:pong` (game to platform, the
  answer to a ping), plus `bridge:error` (game to platform, an error report, see
  [Heartbeat and watchdog](#heartbeat-and-watchdog)).
- Four kinds: `emit` (game to platform, fire-and-forget), `event` (platform to game), `request`
  (game to platform, waits for an answer) and `response` (platform to game, same `id` and `event`
  as the request, with an `error` on failure). `id` is required on requests and responses only.
- `parseBridgeMessage` is a pure validator. It checks the envelope, not the payload: the server
  validates every payload anyway.
- The iframe loads after `game_started`, so it missed the earlier events. On start the SDK sends
  `bridge:ready`; the platform answers with `bridge:snapshot` = `{ game, players }` (each player
  carries `playerId`, `name`, `isConnected`, `isHost`, `role`, `status`). There is no `self` and no
  per-controller state. The SDK turns it into the usual events (`connect`, `bridge:snapshot`,
  `game_started`, `update_players`), so `onGameStarted` and the other callbacks work with no new
  public API. A later snapshot is a full resync (same events, no second `connect`).

### Allowlist enforced by the platform

- A game screen page may only use: `broadcast_message`, `send_private_message`,
  `set_player_role`, `set_player_status`, `ping_server`, `ping_player`, `bridge:ready`,
  `bridge:pong` and `bridge:error`. `send_action` and `answer_ping` are controller-only and not
  allowed. Everything else (room and flow events such as `create_room`, `reconnect_to_room`,
  `stop_game`, and all controller events) is refused with the bridge error code `NOT_ALLOWED`: a
  game cannot stop the game itself.
- The platform side of the bridge enforces the list, because the iframe is untrusted and can call
  `postMessage` without the SDK. The SDK checks it too, only to fail fast with a clear error.

### Sensitive APIs stay on the platform side

Vibration, motion and orientation sensors, wake lock and fullscreen are not available to the game
screen page. They belong to the phone, which the platform renders: the game uses them through the
controller description (step 5) and the platform acts. This keeps
permission prompts (such as the iOS motion permission) under platform control, and lets the
platform offer a touch alternative to every sensor input and honour the "no vibration" preference,
as the accessibility rules require.

### Channel selection and game bundle

- The SDK picks its channel: the `channel` option if given, else Socket.IO if `serverUrl` is given,
  else `PostMessageChannel` when `new ConsoleSDK()` runs inside an iframe. In a game screen page,
  `new ConsoleSDK()` is enough. `ControllerSDK` is Socket.IO only, used by the platform, and has no
  iframe case.
- `PostMessageChannel` posts with target origin `'*'` by default, because a sandboxed game cannot
  reliably know the parent origin. The risk is low since games send no secret; the `parentOrigin`
  option pins it. It only accepts messages whose source is `window.parent`. Its `id` is always `undefined`.
- `npm run build` in `sdk/` also produces `dist/panic-control-sdk.js`, a standalone ESM file with
  no Socket.IO and `common` inlined. It exports `ConsoleSDK` only (plus `PanicControlError`,
  manifest constants and screen-side types), no `ControllerSDK`. A game screen page loads it with `<script type="module">`. Whatever serves
  it must send CORS headers, because module scripts of an opaque-origin iframe are fetched in CORS
  mode.

### Heartbeat and watchdog

Added on 2026-12-09. The console runs a pure watchdog (`client_host/src/console/logic/gameWatchdog.ts`,
plugged into `GameFrame.tsx`):

- If the game does not send `bridge:ready` within 15 s after the iframe `load` event, it is stopped
  with reason `timeout`.
- Once ready, the platform sends `bridge:ping` every 5 s and the SDK answers `bridge:pong` by itself.
  With 3 pings unanswered at the next tick, the game is stopped with reason `crashed` (a frozen game
  is detected in about 15 to 20 s). The heartbeat pauses while the tab is hidden and restarts with a
  fresh count.
- The SDK reports `error` and `unhandledrejection` of the game page as `bridge:error { message,
stack? }` (message at most 500 characters, stack at most 4000, 10 reports per 10 s). The platform
  logs them; an error alone does not stop the game.
- On failure the console removes the iframe, goes back to the catalogue and calls
  `ConsoleSDK.stopGame(reason)`. `STOP_GAME` takes an optional reason (`stopped`, `crashed`,
  `timeout`); only the room console may send `crashed` or `timeout`, the host may only send
  `stopped`. The server broadcasts `GAME_STOPPED { reason }` and keeps the room and the players.

### Process isolation limit

A sandboxed iframe without `allow-same-origin` has an opaque origin, but browsers do not guarantee
that it runs in a separate process. If the game shares the console's renderer process, an infinite
loop also freezes the console page: no JavaScript timer runs, so the watchdog cannot fire until the
loop ends (the browser may show its own "page unresponsive" dialog).

- Chrome desktop usually isolates sandboxed iframes in their own process (recent versions). Chrome
  Android, Firefox and Safari do not guarantee it.
- The console (`:8080` or `:5173`) and the game server (`:3000`) are on the same site (site
  isolation ignores the port), so site isolation does not separate them either.
- Possible mitigation, not done: serve the games from a different site or domain.

For now the limit is documented. The behaviour is checked manually in Chromium; Firefox and Safari
are to be verified by the team.

## Alternatives considered

- **Game inside the platform page.** Rejected: no isolation. A game could read the room code and
  the player identity, break the interface, and collide with the platform's global CSS and
  JavaScript.
- **Web Worker.** Rejected: no DOM or canvas UI for the game, it still needs a bridge, and
  `OffscreenCanvas` support is uneven.
- **Controller page in an iframe too.** Rejected: accessibility would be duplicated in every game,
  sensors and vibration face iframe restrictions and permission prompts, and controllers would be
  inconsistent from one game to another.
- **Direct socket per game.** Rejected: each game would hold its own server connection and
  identity, so trust and authentication are duplicated and the server must authenticate untrusted
  game code. It also multiplies connections, while the platform already owns the player's
  connection, reconnection and grace periods.
- **Full origin isolation, games served from a separate domain.** Not done now, kept as future
  hardening: it needs a second domain and deployment, and the sandbox already gives an opaque
  origin.

## Consequences

- Game screen pages are plain HTML plus one script, and the `ConsoleSDK` API is the same in both
  modes. Games no longer ship a phone page.
- The platform keeps authority and the sensitive APIs; a game cannot reach the platform's data.
- The bridge adds one hop. `postMessage` within one page is fast enough to be negligible.
- A snapshot is needed on load, because the iframe starts after the events.
- Serving the bundle and the game files needs CORS headers (`Access-Control-Allow-Origin`).
- The `'*'` target origin is accepted by default, with `parentOrigin` to restrict it.
- The platform must validate every message coming from the iframe: check the sender, parse the
  envelope, apply the allowlist, then let the server validate the payload.
- Accessibility needs care: the iframe needs a descriptive `title`, and on the console the
  keyboard focus must move into the game and be able to come back.
- The server serves the files of validated games at `/games/<id>/...` and the bundle at
  `/sdk/panic-control-sdk.js`, with CORS, `nosniff` and a strict CSP (no inline scripts, no
  external network: everything ships in the package). The catalogue carries a server-built
  `screenUrl` for each game.
- A game that freezes or never loads is stopped by the watchdog and the room goes back to the
  lobby (see [Heartbeat and watchdog](#heartbeat-and-watchdog)), within the limit described in
  [Process isolation limit](#process-isolation-limit).

## What is left

Done: the platform-side bridge and iframe display, the heartbeat and watchdog (2026-12-09), and
controller layouts. A game sets the controller with `ConsoleSDK.setControllerLayout`
(`SET_CONTROLLER_LAYOUT` is in the bridge allowlist), the server validates it against the manifest
and the platform renders it with its own components.

Still to do:

- Vibration (`ConsoleSDK.vibrate`).
- The `drawing` component.
- Server rate limiting of continuous actions (joystick, touch, motion).
- Per-player accessibility options readable by games.
- Text filtering of texts and answers typed in controller components (decided out of scope for now).
- Serving games from a different site, to isolate their process (see the limit above).
