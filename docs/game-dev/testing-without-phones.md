# Testing without phones

Developer mode lets you test a game on one computer: **virtual controllers** join a room like
phones, so you don't need to hold several phones, and a **message log** shows what goes through
the room.

## Turning developer mode on

Developer mode works the same with the Vite dev server and in the production build.

- Add `?debug` to the address, for example `http://localhost:5173/console?debug`. Developer
  mode stays on in that browser tab, even when you change page or reload.
- Or press **Ctrl+Shift+D** (**Cmd+Shift+D** on a Mac) on any page. The same shortcut turns it off.

While it's on, a **🛠 Dev** button sits in the bottom-right corner of every page. It opens the
developer overlay, and shows how many virtual controllers are connected. While it's off, nothing
shows, so players never see it.

The overlay is a small see-through window that floats over the page. The page behind stays usable:
you can create a room or watch the player list while the overlay is open.

- **Move it** by dragging its title bar, with the mouse or a finger. With the keyboard, focus the ⠿
  handle and use the arrow keys (Shift + arrow for bigger steps). It stays inside the window, and
  comes back where you left it, in the same tab.
- **⧉ Ouvrir dans une fenêtre**, in the virtual controllers' toolbar and in the log's, moves that
  tool to a separate browser window that updates live, to keep it beside the page or on another
  screen. The controllers stay connected when they move. "Ramener dans la page", or closing the
  window, brings the tool back. The windows close with the page, and when developer mode is turned
  off. If the browser blocks them, allow pop-up windows for the site.
- **Close it** with ✕ or Escape. The virtual controllers stay connected when it's closed, and when
  you change page.

Turning developer mode off disconnects every virtual controller, so no hidden player stays in a
room.

## Virtual controllers

Each virtual controller is a real `ControllerSDK` connected to the server, exactly like a phone.
The server can't tell the difference, so it applies the same rules:

- it appears in the console's player list;
- it counts toward the room limit (`MAX_PLAYERS_PER_ROOM`);
- the first player to join is the host, whether a phone or a virtual controller.

### Choosing the room

- **On the console page**, "Code du salon" is filled with the page's room as soon as the page has
  one: create a room, then open the overlay. It's filled again when the page creates another room.
- **On any page**, type a room code in "Code du salon". The controllers join that room, for example
  a console open in another tab or on another computer.

### Adding and removing

"Ajouter une manette virtuelle" adds a controller with the name you typed, or `Bot 1`, `Bot 2`...
when the field is empty. Each controller gets a box showing:

- its name, a 👑 badge when it's the host, and its state: Connexion…, En ligne, Connexion coupée
  or Refusée;
- the room it joined;
- "La console est déconnectée" while the room's console is offline;
- why the server refused it, for example `Room is full` or `Room not found`.

"Retirer" disconnects one controller for good, and "Tout retirer" disconnects them all.

### Testing a lost connection

1. "Couper la connexion" closes the controller's socket, like a phone losing the network. The
   console shows the player as disconnected.
2. "Reconnecter" comes back with the same player ID. Within 30 seconds, the player gets the same
   place back. After that, the server has removed the player, so the controller comes back as a new
   player.

Virtual controllers live in the browser tab: they disappear when you reload the page.

## Driving the game

Once a controller has joined, its box shows **the same controls as the phone controller page**,
from the same component, so they behave exactly the same. In a running game, that includes the
controller layout your game chose with `ConsoleSDK.setControllerLayout`. A virtual controller that
joins later or reconnects gets the current layout, like a phone. You can play a whole game, for
example Coucou Panique with 3 virtual controllers, without any phone.

| Room phase   | Host                                                                            | Other players                                  |
| ------------ | ------------------------------------------------------------------------------- | ---------------------------------------------- |
| Lobby        | The selected game, the d-pad to move in the catalogue, and "OK — Lancer le jeu" | "L'hôte choisit un jeu…" and the selected game |
| Game running | "Partie en cours" and "Quitter la partie"                                       | "Partie en cours"                              |

A refusal shows the same French message as on a phone, for example "Il faut au moins 2 joueurs
pour ce jeu."

The catalogue lists the games of the server's `GAMES_DIR` folder. The root `games/` folder has no
game yet; to try the controls, start the server with the sample games of the tests:

```
GAMES_DIR=tests/fixtures/games
```

in `server/.env`. The server skips the sample packages that are broken on purpose, with a warning.

Two helpers exist only in the boxes, for developers:

- **Role and status**: the player's secret role and status, when the screen sets them.
- **Sending an action**, while a game runs, as a fallback to the layout's controls: type an action
  name, such as `jump`, and optional JSON data, such as `{ "x": 1 }`, then "Envoyer l'action". The
  screen receives it with `onAction('jump', ...)`, from this player. The last 5 action names stay as
  buttons, to send them again without data. The server drops an action that does not match the
  player's layout, so use it for raw actions your layout allows.

Each box also lists the **last 5 game messages it received**: 🔒 for a message sent to this player
only (`sendToPlayer`), 📢 for a message sent to everyone (`broadcast`).

## Message log

The overlay's **Journal** tab lists the messages sent and received by:

- the console page (source "Console"), while it's open in this tab;
- each virtual controller (source: its name);
- the game itself (source "Jeu"): the messages between the console and the game's iframe
  (postMessage), while a game runs.

Real phones aren't in the log from their side: you see their actions as `player_action` received by
the console. The log is in the browser tab, not on the server.

For "Jeu" lines, **Reçu** (↓) is a message from the game to the platform and **Envoyé** (↑) is a
message from the platform to the game. The data is `{ kind, id?, payload?, error? }`. A game action
sent to the server appears twice on purpose: once as "Jeu" and once as "Console", which helps you
see where a message gets lost. If the game throws an error, the log shows a highlighted line with
the label "Erreur du jeu" (message and stack in the data).

Each line shows the time, the direction, the source, the socket event and the start of its data.
Click a line to see the full data.

| Symbol | Direction | Examples                                                  |
| ------ | --------- | --------------------------------------------------------- |
| ↑      | Sent      | `send_action`, `navigate_catalogue`, `broadcast_message`  |
| ↓      | Received  | `player_action`, `game_message`, `update_players`         |
| ●      | Connexion | `connect`, `disconnect`, `connect_error`, request timeout |

The answer to a request that waits for one is logged as `<event> (ack)`, for example
`start_game (ack)` with `{ "ok": false, "error": { "code": "NOT_ENOUGH_PLAYERS", ... } }`. When the
server doesn't answer within 5 seconds, `<event> (timeout)` is logged.

For example, a box sending `jump` shows `↑ send_action` from that box, then
`↓ player_action` from the console. A `broadcast` shows `↑ broadcast_message` from the console,
then `↓ game_message` on every box.

- **Filter** by source (including "Jeu"), direction, or part of the event name.
- **Pause** freezes the list so you can read or open a line while the game goes on. Recording
  continues behind it: the count of new messages shows, and "Reprendre" shows them.
- **Vider** empties the log, and **Exporter en JSON**
  downloads the messages currently shown, to attach to a bug report.
- **⧉ Ouvrir dans une fenêtre** moves the log to its own window, as for the virtual controllers.
- Each source reports at most 100 messages a second: during a burst, the others are not in the log.
- "Jeu" lines have extra limits to keep the log readable: pings and pongs are never logged
  (`ping_server`, `ping_player`, `latency_pong`, and the watchdog's `bridge:ping` / `bridge:pong`),
  at most 10 lines a second for the same kind of message (a chatty control such as the gyroscope or
  the free touch zone is limited on its own), and at most 100 a second in all. The game still
  receives every message: only the log skips the extra ones.
- The log keeps the last 500 messages and shows the 200 most recent of the filtered ones. It
  survives page changes, and empties when the tab is reloaded.

Your game can read the same messages from its own SDK with `onTraffic`: see the
[SDK reference](sdk-reference.md#debugging).

## Testing the watchdog

The console stops a game that never loads or that freezes (see
[the life of a game](README.md#the-life-of-a-game)). Two test games in
`server/tests/fixtures/watchdog-games/` trigger it on purpose:

- `no-ready-game` throws before creating the SDK, so the game never sends `bridge:ready`: the
  console stops it after 15 seconds with the reason `timeout`.
- `frozen-game` throws an uncaught error after 1 second (logged in the browser console as
  `[PanicControl] Erreur du jeu`, the game goes on), then loops forever after 5 seconds: the
  console stops it after about 15 to 20 seconds with the reason `crashed`.

Start the server with `GAMES_DIR` pointing to that folder (it is resolved from the server's working
directory), then the web app:

```
cd server && GAMES_DIR=tests/fixtures/watchdog-games npm run dev
cd client_host && npm run dev
```

Create a room, join with a virtual controller, select the game and start it. The console goes back
to the catalogue with a message, and the controllers get the same message.

The watchdog cannot fire if the browser runs the game in the console's own process: an infinite loop
then freezes the console too. See
[process isolation limit](../adr/0002-game-iframes-and-postmessage-bridge.md#process-isolation-limit).

## Latency

The overlay's **Latence** tab measures how long messages take between the screen and each phone, to
check the goal of **less than 100 ms** between a press and the screen on a local network. It works
with real phones. Virtual controllers are measured too, but they are in the same browser, so their
numbers say nothing about a real network.

Open the overlay and choose the **Latence** tab. Measures start when the overlay is open and a
console page is on screen, and repeat every second. The header badge ("Latence 24 ms · OK") shows
the slowest player, so you can read it from any tab. The table has one row for the server and one
per connected player:

- **Aller-retour**: the last round trip, screen to phone and back, or "perdu" if it was lost;
- **Appui → écran (estimé)**: half of the average round trip. A one-way delay can't be measured
  without synchronised clocks, so this is an estimate, and the real delay is a little higher because
  it leaves out drawing and your game loop;
- **Moyenne**, **Max**: over the last 10 measures;
- **Pertes (10 dernières)**: measures that got no answer within 2 seconds;
- **Statut**: **OK** under 100 ms, **Lent** from 100 ms, or when the last measure was lost.

The "Serveur" row is the round trip between the screen and the server. If it is high, look at the
screen's network. If only one player is high, look at that phone's Wi-Fi.

To measure from your own code, use `measureLatency` in the [SDK reference](sdk-reference.md). How it
works is in [Developer mode](../technical/developer-mode.md).
