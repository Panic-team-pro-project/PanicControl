# Developer mode

The developer mode is a set of tools of the web app (`client_host`) for testing a game on one
computer. It answers the spec's developer-mode requirement: a **controller simulator**, a **message
log** and a **latency measurement** (goal: less than 100 ms between a press and the screen on a LAN).
For the user side, see [Testing without phones](../game-dev/testing-without-phones.md). For the
messages, see the [real-time protocol](realtime-protocol.md).

## Turning it on

- `?debug` in the URL turns it on and it is then kept for the browser tab.
- **Ctrl+Shift+D** (**Cmd+Shift+D** on a Mac) toggles it on any page.

The state is kept in `sessionStorage` (key `panic_control_dev_mode`, see `devMode.ts`). When storage
is not available, it still works on the current page. When it is off, nothing is rendered and no
measure is sent. Turning it off closes the overlay and disconnects the virtual controllers.

## Architecture

All the code is in `client_host/src/devtools/`.

- **`DevToolsProvider`** wraps the app. It owns the on/off state, the open state of the overlay, the
  message log, the virtual controllers and the latency monitor, and exposes them through
  `DevToolsContext` (`useDevTools()`). It renders the launcher button and `DevOverlay` only when the
  mode is on.
- **Console registration.** The console page calls `registerConsole(sdk)` with its `ConsoleSDK` and
  calls the returned function when it drops it (see `console/hooks/useConsoleSdk.ts`). The provider uses
  that SDK (`useConsoleLink.ts`) to feed the log (`onTraffic`), to follow the connected players (`onUpdatePlayers`) and to
  measure latency. The context only asks for the four methods it needs (`ConsoleDevSource`). The
  console page also calls `useConsoleRoom(roomCode)` so the simulator can fill in the room code.
- **Overlay** (`overlay/DevOverlay.tsx`): a draggable, non-modal `<dialog>` with three tabs. The
  simulator and the log can be moved to a separate browser window (`usePopOutWindow`, `InPage`,
  `InWindow`). The latency tab cannot.
- **Virtual controllers** (`simulator/`): each one is a real `ControllerSDK` that joins a room, so
  the server applies the same rules as for a phone. They send their traffic to the log, under their
  own name. Each one renders the controller layout chosen by the game, like a phone
  (`simulator/VirtualGameControls.tsx` renders `ControllerControls`); the server sends the current
  layout to a player who joins later or reconnects. `ActionForm` (free type + JSON) stays as a
  fallback for raw actions: the server drops an action that does not match the player's layout.
- **Message log** (`log/`): lines come from the SDK's `onTraffic`. The SDK limits each source to
  `maxRecordsPerSecond` (100) records per second (`sdk/src/channels/trafficRecorder.ts`); the log keeps the last
  500 entries (`MAX_LOG_ENTRIES`). Latency events are not reported by `onTraffic`, so the
  measures never fill the log or use this budget.
- **Game bridge traffic.** The log also shows the console to game iframe traffic (postMessage)
  under the source "Jeu" (`GAME_SOURCE_ID` = `game`, `GAME_SOURCE_NAME`, in `log/logEntries.ts`).
  `createGameBridge` (`console/logic/gameBridge/`) has an optional `onTraffic(entry: TrafficEntry)` option
  (same `TrafficEntry` shape as the SDK). It traces in `post()` (direction out, platform to game)
  and in `handleMessage()` (direction in, game to platform) after the envelope parsing and the
  source check, so messages refused with `NOT_ALLOWED` are logged too. A throwing listener never
  breaks the bridge. `GameFrame` takes an optional `onTraffic` prop; `ConsolePage.tsx` passes
  `logGameTraffic` from the context (`DevTools.logGameTraffic`), which records only while developer
  mode is on. The entry `data` is the envelope without `source`, `version` and `event`:
  `{ kind, id?, payload?, error? }`. A game action relayed to the server shows twice on purpose, as
  "Jeu" (bridge) and as "Console" (socket), to see where a message gets lost.
  - Filtering and limiting are pure logic in `console/logic/bridgeTraffic.ts`. `BRIDGE_IGNORED_EVENTS` keeps
    ping and pong out, like the SDK's `onTraffic`: `ping_server`, `ping_player`, `latency_pong` and
    the watchdog heartbeat `bridge:ping` / `bridge:pong`. `createBridgeTrafficLimiter` allows at
    most 10 entries per second per key and 100 per second overall (same global cap as the SDK).
    `trafficKey` is direction + event, plus the player and the action type for `player_action`, so
    a chatty component (gyroscope, free touch zone) is capped on its own. Entries over the limit
    are dropped silently: the game still gets every message, only the log skips them.
  - A game error reported with `bridge:error` (payload `{ message, stack? }`, sent by the SDK when
    the game throws) is recognised by `isGameError(entry)`. `log/LogLine.tsx` shows it highlighted
    (class `devtools-log-error`) with a visible "Erreur du jeu" label.
- **Latency monitor** (`latency/useLatencyMonitor.ts`) and **statistics**
  (`latency/latencyStats.ts`), described below.

## Latency measurement

The console measures the round trip time (RTT) to each connected phone. The server only relays the
ping, and the phone answers it automatically.

```mermaid
sequenceDiagram
    participant C as Console
    participant S as Server
    participant P as Controller
    Note over C: t0 = performance.now()
    C->>S: ping_player { playerId, pingId } (ack)
    S-->>C: ack { ok: true }
    S-->>P: latency_ping { pingId }
    P->>S: answer_ping { pingId }
    S-->>C: latency_pong { playerId, pingId }
    Note over C: RTT = performance.now() - t0
```

`ConsoleSDK.measureLatency(playerId, timeoutMs = 2000)` does this and resolves with the RTT in
milliseconds. It rejects with a `PanicControlError`: `TIMEOUT`, a server error code, or
`BAD_RESPONSE`. `ConsoleSDK.measureServerLatency(timeoutMs = 2000)` measures console to server only
(`ping_server`, acknowledged at once). `ControllerSDK` answers `latency_ping` by itself, games do
nothing. The server sets `playerId` in the pong, a controller cannot spoof it. No game has to run.

The server limits each socket to 20 latency events per second (shared by the three incoming events).
Extra events are dropped without answer, so they appear as a loss. Nothing is logged for latency.

### The monitor

`useLatencyMonitor` runs only while developer mode is on, the overlay is **open** and a console is
registered:

- every second, it measures the server and the connected players;
- at most 18 players per tick, rotating from tick to tick, to stay under the rate limit;
- a key whose previous measure has not finished is skipped;
- a measure that fails or exceeds 2 s counts as a **loss**;
- the statistics are reset when the overlay closes or the console changes, and players who left are
  removed.

### The numbers

`latencyStats.ts` keeps the last 10 attempts per player (losses included):

| Value                | Meaning                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Aller-retour         | Last RTT, or "perdu"                                                                                                                                         |
| Appui → écran (est.) | Average RTT over the window divided by 2                                                                                                                     |
| Moyenne, Max         | Over the successful measures of the window                                                                                                                   |
| Pertes               | Number of lost attempts among the last 10                                                                                                                    |
| Statut               | **OK** if the estimate is under 100 ms. **Lent** if it is 100 ms or more, if the latest attempt was lost, or if no attempt succeeded. "—" before any attempt |

The header badge shows the worst player (players only, never the "Serveur" row): "slow" before
"ok", then the highest estimate. It reads "Latence —" before any measure and "Latence perdu · Lent"
when that player's latest attempt was lost. A hidden "(joueur le plus lent)" gives the context to
screen readers. The "Serveur" row of the table is the console to server RTT and has no status.

Why RTT / 2: a one-way delay cannot be measured without synchronised clocks. Halving the RTT assumes
the way there and back take the same time. It also leaves out the rendering and the game loop, so
the real delay from press to screen is a little higher.

How to read it:

- a high **Serveur** row means a problem on the console's network;
- a high value for **one player** means that phone's Wi-Fi;
- **losses** mean an unstable link, or the rate limit.

### Limitations

- Values are measured at the SDK level. They do not include the browser's rendering time.

## Adding a tab

1. Add the id to `DevTabId` (`overlay/overlay.types.ts`) and an entry to `devTabs` in
   `overlay/tabNavigation.ts` (`id`, `label`). Arrow keys, Home and End already move between tabs,
   whatever the number of entries.
2. Add a `<TabPanel id="<id>" tab={tab}>` with the panel component in `overlay/DevPanels.tsx`. All
   panels stay mounted, so keep their effects cheap or tied to `open`.
3. Get the data from `useDevTools()`. If the tab needs state that must survive closing the overlay,
   put it in `DevToolsProvider`, not in the panel.
4. Accessibility: touch targets of at least 44 x 44 px, keyboard access for everything, a text
   label with any colour (as "OK" / "Lent" next to the dot), a table with `<caption>` and
   `scope`, and no `aria-live` on values that change every second.
5. Add tests for the logic in `client_host/tests/` (for example `latencyStats.test.ts`).

## File map

| Path (in `client_host/src/devtools/`)          | Role                                                                                            |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `DevToolsProvider.tsx`                         | State, launcher (`DevLauncher.tsx`), overlay                                                    |
| `useConsoleLink.ts`, `useDevShortcut.ts`       | Console registration and its log/players; Ctrl+Shift+D                                          |
| `devToolsContext.ts`, `devTools.types.ts`      | Context, `useDevTools`, `useConsoleRoom`; `ConsoleDevSource`                                    |
| `devMode.ts`                                   | URL flag, `sessionStorage`, shortcut test                                                       |
| `overlay/`                                     | Dialog, tabs (`DevTabs`, `DevPanels`), drag (`useOverlayDrag`), pop-out windows                 |
| `simulator/`                                   | Virtual controllers (`useControllerConnections`: one real `ControllerSDK` each) and their boxes |
| `log/`                                         | Message log, filters (`LogFilters`), pause, export, game error line                             |
| `simulator/VirtualGameControls.tsx`            | Game-chosen controller layout in a virtual controller                                           |
| `latency/useLatencyMonitor.ts`                 | Measure loop (1 s tick, timeout, rotation)                                                      |
| `latency/latencyStats.ts`                      | Window, average, estimate, status, worst player                                                 |
| `latency/LatencyPanel.tsx`, `LatencyBadge.tsx` | Table and header badge                                                                          |

Outside `devtools/`: `client_host/src/console/logic/gameBridge/` (`onTraffic` hook on `createGameBridge`,
traced in `bridgePoster.ts`),
`client_host/src/console/logic/bridgeTraffic.ts` (ignored events, `trafficKey`, rate limiter) and
`client_host/src/console/components/GameFrame.tsx` (`onTraffic` prop, passed by `console/ConsolePage.tsx`).

Server side: `handleLatency` in `server/src/realtime/socketManager.ts` and
`server/src/core/rateLimiter.ts`. SDK side: `sdk/src/console/latencyMeter.ts`, `sdk/src/controller/controllerSDK.ts`,
`sdk/src/channels/trafficRecorder.ts` (latency events left out of the traffic log).
