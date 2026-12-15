# Adding a controller component

A controller component is a control the platform draws on the phone (button, d-pad, choice...). Games
choose components through a [layout](../game-dev/controller-layouts.md). This page is for platform
developers who add a new type.

## Data flow

1. The game's screen page calls `ConsoleSDK.setControllerLayout(layout, playerId?)`.
2. The postMessage bridge relays `set_controller_layout` (it is in the allowlist
   `gameAllowedEvents` of `common/bridge/bridge.ts`) to the console page, which sends it to the server.
3. The server (`handleSetControllerLayout`) validates the format with `parseControllerLayout`,
   checks the types against the manifest `controllerComponents`, stores the global layout and the
   per-player overrides, and sends `controller_layout` `{ layout }` to the phones. It sends it
   again after `player_state` on reconnection or late join, and clears everything when the game
   stops or another one starts.
4. `ControllerSDK` exposes `controllerLayout` and `onControllerLayout(cb)`.
5. `client_host/src/controller/components/ControllerLayoutView.tsx` renders the layout through the registry
   (`controllerRegistry.tsx`, `type` to component) and announces changes in an `aria-live` region.
6. The registry builds each component's own props from the spec. The component sends its action,
   either itself with `sdk.sendAction(<type>, { id, ... })` or through a callback.
7. The server (`handleSendAction`) checks standard actions against the player's active layout with
   `checkControllerAction` (id exists, same type, valid shape and range) and drops invalid ones.
   Other types are custom and relayed unchanged.
8. The console receives it in `onAction` / `onAnyAction`, and the bridge forwards it to the game.

## Procedure

1. **Common**: add the type to `layoutComponentTypes` (`common/controllerLayout/controllerLayout.ts`), its spec type
   and its action type in `ControllerActionMap` (`common/controllerLayout/controllerLayout.types.ts`), its format
   checks in `parseControllerLayout` (`common/controllerLayout/controllerLayoutParser.ts`) and its action checks in
   `checkControllerAction` (`common/controllerLayout/controllerActionCheck.ts`). Add tests in the matching
   `common/tests/controllerLayout/*.test.ts` files (valid, each limit, wrong type, wrong shape).
2. **Manifest**: the type must exist in `controllerComponents` (`common/gameManifest/gameManifest.ts`), or games
   cannot declare it.
3. **Server**: no change. `handleSetControllerLayout` and `handleSendAction` use the common
   validators, so the new type is checked as soon as step 1 is done.
4. **SDK**: types are re-exported in `sdk/src/index.ts`; add the new exports if any, then rebuild
   (`cd sdk && npm run build`).
5. **Component**: create a folder `client_host/src/controller/widgets/<type>/` holding the
   component, its hooks, its pure logic and its CSS (no sub-folders). It may take the
   `ControllerSDK` and call `sdk.sendAction(<type>, { id, ... })` itself, or expose callbacks.
   Continuous inputs go through `createRateLimiter` (`controller/logic/rateLimiter.ts`).
6. **Registry**: add a per-type render function in `client_host/src/controller/logic/controllerRegistry.tsx`
   receiving `{ spec, sdk, disabled }` and building the component's props (the map is
   typed to be exhaustive: it does not compile while a type is missing) and add its label in
   `client_host/src/controller/logic/controllerLayoutUi.ts`, with a test.
7. **Docs**: document it in [controller layouts](../game-dev/controller-layouts.md) (format and
   action tables), the [SDK reference](../game-dev/sdk-reference.md) if needed, and the CHANGELOG.

## Accessibility checklist

Spec section 03-A applies to every component (WCAG 2.2 AA):

- Touch targets at least 44 by 44 px.
- A visible label and an accessible name for each control; real `button`, `input`, `fieldset`
  elements when possible.
- `aria-live` for state the player cannot see changing (value sent, sensor permission result).
- Keyboard and focus: every control is reachable and visible when focused.
- Contrast of at least 4.5:1 for text and 3:1 for control borders; no information by colour alone.
- A touch alternative for every sensor input (the `motion` component has a touch pad sending the same shape).
- Respect `prefers-reduced-motion`, and the "no vibration" option for anything that vibrates.
- Continuous inputs (joystick, touch moves, motion) are throttled to about 20 per second.
