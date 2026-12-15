# Controller layouts

A game does not ship a phone page. Instead, the screen page describes the controller it wants, as
a **layout**, and the platform draws it on every phone with its own accessible components (44 by 44
px touch targets, labels, screen reader announcements). This page is the reference for layouts. For
the SDK methods see the [SDK reference](sdk-reference.md).

## What a layout is

A layout is a list of 1 to 8 components, shown top to bottom on the phone:

```js
sdk.setControllerLayout({
  components: [{ type: 'button', id: 'coucou', label: 'Coucou !' }],
});
```

`ConsoleSDK.setControllerLayout(layout, playerId?)` returns a `Promise<void>`. The server validates
the layout, stores it and sends it to the phones. Until a layout is set, phones show the waiting
text "En attente de la manette du jeu…".

## Components

Common rules: `id` matches `/^[A-Za-z0-9_-]{1,32}$/` and is unique in the layout. Strings are
trimmed and must not be empty afterwards. A layout with a bad format is refused with
`INVALID_PAYLOAD`.

| `type`     | Fields                         | Limits                                                                |
| ---------- | ------------------------------ | --------------------------------------------------------------------- |
| `button`   | `id`, `label`                  | `label` at most 24 characters                                         |
| `dpad`     | `id`, `label?`                 | `label` at most 24 characters                                         |
| `joystick` | `id`, `label?`                 | `label` at most 24 characters                                         |
| `touch`    | `id`, `label?`                 | `label` at most 24 characters                                         |
| `motion`   | `id`, `label?`                 | `label` at most 24 characters                                         |
| `text`     | `id`, `question`, `maxLength?` | `question` at most 120; `maxLength` integer 1 to 200 (100 by default) |
| `choice`   | `id`, `question`, `options`    | `question` at most 120; 2 to 6 options, each at most 40               |

`drawing` is listed in the manifest constants but is **not supported yet**: a layout containing it
is refused.

## Actions you receive

Controls send standard actions to the screen. Receive them with
`sdk.onAction(type, (playerId, data) => ...)`, or every type with
`sdk.onAnyAction((playerId, type, data) => ...)`. `playerId` is set by the server.

| Action type | `data`                                                                                             | When                                                     |
| ----------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `button`    | `{ id }`                                                                                           | On press                                                 |
| `dpad`      | `{ id, direction }`, `direction` is `up`, `down`, `left` or `right`                                | On each press of a direction                             |
| `joystick`  | `{ id, x, y, force, direction? }`, `x` and `y` in [-1, 1], `force` >= 0; or `{ id, action: true }` | While moved, about 20 per second; `action` on the button |
| `text`      | `{ id, answer }`, 1 to `maxLength` characters                                                      | When the player submits                                  |
| `choice`    | `{ id, answer }`, `answer` is one of the option strings                                            | When the player picks an option and submits              |
| `touch`     | `{ id, x, y, deltaX, deltaY, active }`, `x` and `y` in [0, 1] in the zone                          | About 20 per second; `active` is `true` while touching   |
| `motion`    | `{ id, acceleration, rotation, orientation }` (see below)                                          | About 20 per second                                      |

`joystick`: the `y` axis follows the nipplejs vector, so `y` positive is up. `direction` is an
optional short string (16 characters at most). On release the platform sends
`{ x: 0, y: 0, force: 0 }`. The joystick's action button sends `{ id, action: true }`.

`touch`: `active` is `true` while the finger is down. On release the platform sends
`active: false` with `deltaX` and `deltaY` at 0.

`motion` data: `acceleration`, `rotation` and `orientation` are each `{ x, y, z }` where every axis
is a finite number or `null`. Values are raw sensor values in the device's units: `acceleration` in
m/s², `rotation` in deg/s, `orientation` in degrees (`x` is alpha, `y` is beta, `z` is gamma). The
on-screen touch alternative pad sends the same shape with a simulated `orientation` and
`acceleration` and `rotation` set to `null` axes. On iOS the phone first asks the player to allow
the sensors with a button.

Experimental, `motion` layouts only: the motion component listens to a private `vibrate` message,
`sdk.sendToPlayer(playerId, 'vibrate', { pattern?: number[] })`, and calls `navigator.vibrate`.

The server checks each standard action against the player's **active layout**: the `id` must exist,
the component must be of that type, and the shape and ranges must be valid. Invalid actions are
dropped and logged, so your handler only sees well-formed data (still check the `id`, a game may
have several components of one type). Any other action type is **custom** and relayed as before.

In TypeScript, type the actions with the exported map:

```ts
import { ConsoleSDK, type ControllerActionMap } from 'sdk';
const sdk = new ConsoleSDK<ControllerActionMap>();
```

## Global or per player

- `setControllerLayout(layout)`: the layout of **every** player, including players who join later.
  It also clears any per-player layout.
- `setControllerLayout(layout, playerId)`: the layout of **that player only**, over the global one.

The platform sends the layout again when a player reconnects or joins late, you do not need to
track it. Layouts are cleared when the game stops or a new game starts, so set yours again each
time the game starts.

## When to call it

- Once the SDK is connected (`onConnect`) or when your game starts: the platform is then ready.
- Again at each phase of the game that needs another controller (lobby, question, results...).
  Replacing a layout is allowed at any time; the phone announces the change to screen readers.
- A `choice` or `text` answer is final: once sent, the phone shows a confirmation and cannot send
  another one. Every new layout you set, **even an identical one**, resets `text` and `choice`
  components, so send the layout again to open a new round.
- A phone that reconnects receives its layout again, which also resets `text` and `choice`: a
  player can then answer a second time. Keep only the first answer per player and per round.

## Manifest

Every `type` you use must be listed in the manifest `controllerComponents` (see
[manifest.md](manifest.md)). Otherwise the call is refused with `COMPONENT_NOT_ALLOWED`.

## Errors

`setControllerLayout` rejects with a `PanicControlError`:

| Code                     | Cause                                                          |
| ------------------------ | -------------------------------------------------------------- |
| `NOT_CONSOLE`            | The caller is not the console                                  |
| `NOT_IN_ROOM`            | The console is not in a room                                   |
| `NO_GAME_RUNNING`        | No game is running                                             |
| `INVALID_PAYLOAD`        | Bad layout format, or a `playerId` with a bad format           |
| `COMPONENT_NOT_ALLOWED`  | A component type is not in the manifest `controllerComponents` |
| `PLAYER_NOT_FOUND`       | Unknown `playerId`                                             |
| `NOT_ALLOWED`, `TIMEOUT` | Bridge refusal or no answer, as for other requests             |

Always add a `.catch`, a rejected promise that nobody handles is noisy and the phones stay on the
previous layout.

## Examples

### Coucou Panique: one button

Manifest `"controllerComponents": ["button"]`.

```js
sdk.onConnect(() => {
  sdk
    .setControllerLayout({
      components: [{ type: 'button', id: 'coucou', label: 'Coucou !' }],
    })
    .catch((error) => console.error(error.code));
});

sdk.onAction('button', (playerId, data) => {
  if (data?.id === 'coucou') greet(playerId);
});
```

### Quiz: a different choice per player

Manifest `"controllerComponents": ["choice"]`.

```js
async function askEveryone(players, questions) {
  await Promise.all(
    players.map((player) =>
      sdk.setControllerLayout(
        {
          components: [
            {
              type: 'choice',
              id: 'answer',
              question: questions[player.playerId].text,
              options: questions[player.playerId].options,
            },
          ],
        },
        player.playerId,
      ),
    ),
  );
}

sdk.onAction('choice', (playerId, data) => {
  if (data.id === 'answer') recordAnswer(playerId, data.answer);
});
```

### Text answer

Manifest `"controllerComponents": ["text"]`.

```js
sdk.setControllerLayout({
  components: [{ type: 'text', id: 'word', question: 'Un mot sur le thème ?', maxLength: 20 }],
});

sdk.onAction('text', (playerId, data) => {
  if (data.id === 'word') showWord(playerId, data.answer);
});
```

## Accessibility

- Give every control a clear `label` or `question`: it is the accessible name read by screen
  readers.
- The platform handles touch target size (at least 44 by 44 px), focus, contrast and announcing
  layout changes (`aria-live`). Do not try to replace them.
- Do not rely on sensors alone: the `motion` component offers an on-screen touch alternative
  (a pad sending the same shape with simulated values). Handle both the same way.
- Do not make a game depend on speed of input only, and do not show answers only by colour.

## Text answers are not filtered

Unlike player names, texts typed in a `text` component are **not** filtered by the server. Your
game decides what to do with them: show them with `textContent` (never as HTML), and offer a way
to hide or skip an answer if you display it to everybody.
