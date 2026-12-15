# Tutorial: build a small multiplayer game

We start from **Coucou Panique**, the sample game in `games/coucou-panique/`: each player action is
a "coucou" shown on the screen, with a counter per player. Then we sketch a bigger game, **Quick
Vote**.

> **Status.** The console displays your screen page in a sandboxed iframe and the platform gives it
> the SDK messaging API through a bridge. The phone controller is rendered by the platform, not by
> the game ([ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md)): your game describes it
> with a [controller layout](controller-layouts.md). A game never creates a room or opens its own
> connection.

Read the [SDK reference](sdk-reference.md) for any member used here.

## 1. Folder layout

```text
games/coucou-panique/
├── manifest.json
├── screen.html
├── screen.js
└── screen.css
```

The folder name must be the game `id`. The server reads `games/` at startup.

## 2. The manifest

```json
{
  "id": "coucou-panique",
  "name": "Coucou Panique",
  "version": "0.1.0",
  "description": "Chaque joueur appuie pour dire coucou : l'écran salue qui a appuyé. Le jeu d'exemple de PanicControl.",
  "minPlayers": 1,
  "maxPlayers": 8,
  "durationMinutes": 5,
  "controllerComponents": ["button"],
  "accessibilityFeatures": ["noFlashing", "noVibration"],
  "entry": { "screen": "screen.html" }
}
```

`entry.screen` is the one page the console displays. Every field and rule is in
[manifest.md](manifest.md). The game shows up in the catalogue with no change to the server or the
web app.

## 3. The screen page

```html
<!-- screen.html (excerpt) -->
<link rel="stylesheet" href="screen.css" />
<script type="module" src="screen.js"></script>
```

The server sends a strict Content-Security-Policy on game files (`script-src 'self'`): **no inline
`<script>` and no inline style**. Put your code in `screen.js` and your styles in `screen.css`, both
in the package. The page uses only the SDK bundle, served at `/sdk/panic-control-sdk.js`.

## 4. The script, step by step

```js
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

const sdk = new ConsoleSDK();
```

`new ConsoleSDK()` takes no option inside the iframe: it talks to the console page through the
bridge.

```js
sdk.onConnect(() => {
  sdk
    .setControllerLayout({
      components: [{ type: 'button', id: 'coucou', label: 'Coucou !' }],
    })
    .then(() => {
      statusEl.textContent = 'Prêt : appuyez sur « Coucou ! » sur votre manette !';
    })
    .catch((error) => {
      statusEl.textContent = 'Impossible d’afficher la manette du jeu.';
      console.error('setControllerLayout failed:', error.code ?? error);
    });
});

sdk.onUpdatePlayers((list) => {
  players = new Map(list.map((player) => [player.playerId, player]));
  render();
});
```

`setControllerLayout` tells the platform which controller to draw on every phone: here one
`button`. It also reaches players who join later. The manifest lists `"button"` in
`controllerComponents`, otherwise the call is refused with `COMPONENT_NOT_ALLOWED`. Always add a
`.catch`. See [controller layouts](controller-layouts.md).

`onUpdatePlayers` gives the player list (names are already filtered by the server).

```js
sdk.onAction('button', (playerId, data) => {
  if (data?.id !== 'coucou') return;
  const name = players.get(playerId)?.name ?? 'un joueur';
  counters.set(playerId, (counters.get(playerId) ?? 0) + 1);
  showWave(`Coucou de ${name} !`);
  render();
});
```

`onAction('button', cb)` fires when a player presses a button. The `id` tells which one, the one
declared in the layout. To listen to every action type, use `onAnyAction`.

```js
name.textContent = `🎮 ${player.name}`;
```

Show player names with `textContent`, never as HTML. The file also announces each coucou in an
`aria-live` region (throttled to one per second) and disables animation with
`prefers-reduced-motion`.

## 5. Run it

1. Start the dev stack: `docker compose -f compose.dev.yaml up --build --watch`. Games are read at
   startup, so **restart the server** after adding or changing a manifest. A warning in the logs
   names the problem if the manifest or the entry file is invalid.
2. Open the console on http://localhost:5173 and click "Créer le salon" (this opens `/console`).
3. Join from a phone: scan the QR code, or open `/controller?roomCode=<code>`.
4. On the host's phone, select Coucou Panique in the catalogue and start it. The console shows the
   game in the iframe.
5. Press "Coucou !" on the controller: each press is a coucou on the screen.

## 6. Sandbox limits

The iframe is `sandbox="allow-scripts"` without `allow-same-origin`, so your page has an opaque
origin:

- No `localStorage`, no cookies, no access to the platform's DOM.
- Only the allowlisted events pass through the bridge: `broadcast_message`,
  `send_private_message`, `set_player_role`, `set_player_status`, `set_controller_layout`,
  `ping_server`, `ping_player`.
- Anything else (create or close a room, change the host, start, stop or select a game) is refused
  with `NOT_ALLOWED`.
- The server validates every payload anyway.

## Going further: Quick Vote

The rest sketches a game with roles and private messages: the screen asks a question, phones vote,
one random player is secretly the **spy** and sees a different question, then the screen shows the
results. In the code below, `sdk` is `new ConsoleSDK()` as in Coucou Panique.

### Package

```text
games/quick-vote/
├── manifest.json
├── screen.html
└── main.js
```

`games/quick-vote/manifest.json`:

```json
{
  "id": "quick-vote",
  "name": "Quick Vote",
  "version": "1.0.0",
  "minPlayers": 3,
  "maxPlayers": 8,
  "durationMinutes": 5,
  "controllerComponents": ["choice"],
  "accessibilityFeatures": ["textSize"],
  "entry": { "screen": "screen.html" },
  "description": "Vote on a question. One of you has a different one."
}
```

See [manifest.md](manifest.md) for every rule.

### Share the types

A small file shared by the screen code and the platform's controller:

```ts
// types.ts
export type Actions = { vote: { choice: number } };

export type Messages = {
  question: { text: string; choices: string[] };
  secretQuestion: { text: string; choices: string[] };
  results: { counts: number[] };
};
```

`vote` is an action (phone to screen). The three others are messages (screen to phones).

### The screen

```ts
import { ConsoleSDK, PanicControlError } from '/sdk/panic-control-sdk.js';
import type { Actions, Messages } from './types';

const sdk = new ConsoleSDK<Actions, Messages>();

const choices = ['Pizza', 'Burger', 'Salad'];
const question = { text: 'Best meal?', choices };
const secret = { text: 'Which meal would you hide?', choices };

let players: { playerId: string; isConnected: boolean }[] = [];
let votes = new Map<string, number>();

sdk.onUpdatePlayers((list) => {
  players = list;
});

sdk.onGameStarted(async () => {
  votes = new Map();
  const connected = players.filter((p) => p.isConnected);
  const spy = connected[Math.floor(Math.random() * connected.length)];
  if (!spy) return;

  try {
    await sdk.setPlayerRole(spy.playerId, 'spy');
    sdk.broadcast('question', question);
    await sdk.sendToPlayer(spy.playerId, 'secretQuestion', secret);
  } catch (e) {
    if (e instanceof PanicControlError) {
      console.warn(`Could not brief the spy: ${e.code}`);
    }
  }
});

sdk.onAction('vote', (playerId, data) => {
  if (!Number.isInteger(data.choice) || data.choice < 0 || data.choice >= choices.length) return;
  votes.set(playerId, data.choice);

  const connected = players.filter((p) => p.isConnected).length;
  if (votes.size >= connected) {
    const counts = choices.map(() => 0);
    for (const choice of votes.values()) counts[choice] = (counts[choice] ?? 0) + 1;
    sdk.broadcast('results', { counts });
  }
});
```

Points to note:

- The server sets `playerId` on actions, but the `data` comes from the phone: validate it again
  (the check on `data.choice`).
- `broadcast` also reaches the spy. The spy's phone ignores the normal question (next step).
- The spy role is private: the other phones never see it. Do not print it on the shared screen.
- Draw the question and the results with the library you like, in large readable text.

### The controller

You do not write a phone page. The platform renders the controller with its own components, which
you declare in the manifest (`"controllerComponents": ["choice"]`) and describe with a layout.
Quick Vote needs a `choice` component, set when the game starts:

```js
sdk.setControllerLayout({
  components: [{ type: 'choice', id: 'vote', question: question.text, options: choices }],
});

sdk.onAction('choice', (playerId, data) => {
  if (data.id === 'vote') votes.set(playerId, data.answer);
});
```

The platform sends the action `{ id, answer }` (the option string) when a player picks an option, after the server
checked it against the layout. The spy gets a different question with a per-player layout:
`sdk.setControllerLayout(secretLayout, spy.playerId)`. Because the platform renders it,
accessibility (44 by 44 px touch targets, screen reader announcements, text scaling) is handled
once for every game. This replaces the custom `vote` action of the sketch above.

Page side, load the SDK and your script from your package. The server's CSP forbids inline scripts:

```html
<!-- screen.html -->
<h1 id="question" aria-live="polite"></h1>
<script type="module" src="./main.js"></script>
```

```ts
// main.js: the screen code above, starting with the SDK import
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';
const sdk = new ConsoleSDK();
```

## Not yet available

- The `drawing` controller component, and vibration.
- Scores, turns, pause, achievements and an end screen provided by the platform.

Virtual controllers and the message log already let you drive a game and see its messages: see
[Testing without phones](testing-without-phones.md).
