# Tutorial: build a small multiplayer game (preview)

We build **Quick Vote**: the screen asks a question, phones vote, one random player is secretly the
**spy** and sees a different question, then the screen shows the results.

> **Preview.** A game is one screen page (`entry.screen`). The server validates and serves it, but
> the web app does **not display it yet**: the platform shows a waiting panel instead. What works
> today: manifest validation, the catalogue, launching a game from the host's phone, and the SDK
> messaging API (covered end to end by `server/tests/realtime/socketManager.test.ts`). In the code
> below, `sdk` is "the instance provided to your page by the platform". A game never creates a room
> or opens its own connection. The phone controller is rendered by the platform, not by the game
> ([ADR 0002](../adr/0002-game-iframes-and-postmessage-bridge.md)).

Read the [SDK reference](sdk-reference.md) for any member used here.

## 1. Create the package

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

## 2. Share the types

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

## 3. The screen

```ts
import { ConsoleSDK, PanicControlError } from 'sdk';
import type { Actions, Messages } from './types';

// Provided to your page by the platform.
declare const sdk: ConsoleSDK<Actions, Messages>;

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

## 4. The controller

You do not write a phone page. The platform renders the controller with its own components, which
you declare in the manifest (`"controllerComponents": ["choice"]`). Quick Vote needs a multiple
choice component that sends the `vote` action, and it shows the messages the screen sends (the normal
question, or the secret one for the spy). Because the platform renders it, accessibility (44 by 44 px
touch targets, screen reader announcements, text scaling) is handled once for every game. The way a
game describes its controller comes later (see below).

Page side, load the SDK and your script from your package. The server's CSP forbids inline scripts:

```html
<!-- screen.html -->
<h1 id="question" aria-live="polite"></h1>
<script type="module" src="./main.js"></script>
```

```ts
// main.js: the code of step 3, starting with the SDK import
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';
const sdk = new ConsoleSDK();
```

## 5. Test it today

1. Put the folder in `games/` and restart the server. A warning in the logs names the problem if the
   manifest or the entry file is invalid.
2. Open the console, join with three phones, and check that Quick Vote appears in the catalogue
   with its player range, duration and accessibility features.
3. From the host's phone, select it and start it. With fewer than 3 players you get
   `NOT_ENOUGH_PLAYERS`.
4. Your page is served at `/games/quick-vote/screen.html` but not shown yet. To exercise the code
   above, see how `server/tests/realtime/socketManager.test.ts` drives a console and controllers
   with the real SDK.

## What changes when game pages are displayed

- The platform will load `entry.screen` in an isolated frame and hand the page its SDK instance. The
  `declare const` line will be replaced by `new ConsoleSDK()`.
- Controllers will be rendered from `controllerComponents`.
- Games will be able to read accessibility options and use vibration and sensors with a touch
  fallback.
- The code of step 3 should not need changes.

## Not yet available

- Displaying and running your page in the platform.
- Scores, turns, pause, achievements and an end screen provided by the platform.

Until your pages run in the platform, virtual controllers and the message log already let you drive
a game and see its messages: see [Testing without phones](testing-without-phones.md).
