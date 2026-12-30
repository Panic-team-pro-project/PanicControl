# Game manifest reference

Every game is a package: a folder in `games/` with a `manifest.json`, one screen page and the files
that page uses. The phone controller is rendered by the platform, not by the game.

## Package layout

```text
games/color-rush/
├── manifest.json
├── screen.html
└── main.js
```

- The folder name must equal the manifest `id`.
- The server reads the folder given by `GAMES_DIR` (default `../games` from the server's working
  directory) at startup. Restart the server to reload.
- Adding a game never changes platform code.

## Fields

| Field                   | Type     | Constraints                                                                                                                             |
| ----------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                    | string   | kebab-case (`a-z`, `0-9`, single dashes), 3 to 40 characters, equal to the folder name                                                  |
| `name`                  | string   | 1 to 50 characters (trimmed)                                                                                                            |
| `version`               | string   | `x.y.z`, digits only                                                                                                                    |
| `minPlayers`            | integer  | from 1 to the room limit (`MAX_PLAYERS_PER_ROOM`, default 8), not greater than `maxPlayers`                                             |
| `maxPlayers`            | integer  | from 1 to the room limit                                                                                                                |
| `durationMinutes`       | integer  | from 1 to 180                                                                                                                           |
| `controllerComponents`  | string[] | non-empty, no duplicates, among `button`, `dpad`, `joystick`, `touch`, `text`, `choice`, `drawing`, `motion`                            |
| `accessibilityFeatures` | string[] | may be empty, no duplicates, among `colorBlind`, `textSize`, `slowDown`, `textToSpeech`, `subtitles`, `noFlashing`, `noVibration`       |
| `entry`                 | object   | `{ "screen": "<file>.html" }`, `screen` required, no other key                                                                          |
| `description`           | string   | optional, at most 200 characters                                                                                                        |
| `achievements`          | object[] | optional, at most 50 entries `{ id, name, description }`: `id` kebab-case up to 64 characters, `name` up to 60, `description` up to 200 |

Unknown fields are ignored (dropped).

### Why each field exists

- `id`: stable identifier used by the server and the SDK (`game.id`); the folder name keeps packages
  and ids in sync.
- `name`, `description`: shown on the catalogue card.
- `version`: lets you tell releases of your game apart.
- `minPlayers`, `maxPlayers`: the server refuses to start the game outside this range (error
  `NOT_ENOUGH_PLAYERS` or `TOO_MANY_PLAYERS`). Every player in the room counts.
- `durationMinutes`: shown on the card, informative only.
- `controllerComponents`: which controls the platform renders on the phones for your game. Shown in
  the catalogue and enforced: a [controller layout](controller-layouts.md) that uses a type not
  listed here is refused with `COMPONENT_NOT_ALLOWED`. `drawing` can be declared but layouts do not
  support it yet.
- `accessibilityFeatures`: which accessibility options your game supports. Shown in the catalogue.
- `achievements`: the achievements your game can unlock with `sdk.unlockAchievement`. Shown in the
  catalogue and on the profile of signed-in players.
- `entry`: the screen page of the game.

### `entry`

- `entry.screen` is the page for the shared screen. The file name is free.
- The value is a relative POSIX path inside the game folder, ending with `.html`, 1 to 200
  characters (for example `screen.html` or `dist/screen.html`). A leading `./` is removed.
- Rejected: absolute paths (leading `/`), backslashes, `:`, `?`, `#`, empty segments, `.` and `..`
  segments. Unknown keys inside `entry` are rejected too.
- The file must exist when the server starts, otherwise the package is skipped.

Paths are relative, not URLs: the server validates them and builds the URL itself. External URLs
could come later behind an allow-list (see
[ADR 0001](../adr/0001-game-packages-and-launch.md)).

### How your files are served

- The server serves the files of every valid package at `/games/<id>/...`. Your screen page is
  `/games/<id>/<entry.screen>`, for example `/games/color-rush/screen.html`. The catalogue gives it
  to the platform as `screenUrl`.
- Only files inside your package are served. A path with `..`, or a symlink leaving the package, is
  a 404. A package that failed validation is not served at all.
- Relative URLs in your page (`./main.js`, `img/logo.png`) resolve to the server, so ship every
  file in the package.
- Load the SDK from the server with an absolute path on its origin:
  `import { ConsoleSDK } from '/sdk/panic-control-sdk.js';` (see the
  [SDK reference](sdk-reference.md#channel)).
- Your page runs in a sandboxed iframe, so every file is sent with CORS and `nosniff` headers and
  this Content-Security-Policy:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:;
object-src 'none'; base-uri 'none'; form-action 'none'
```

What this means for your code:

- No inline `<script>` and no `eval`: put scripts in files (`<script type="module" src="./main.js">`).
- No external network and no external assets (CDN, web fonts, remote images): everything ships in
  the package.
- Inline styles (`<style>`, `style="..."`) are allowed. Images, audio and fonts can be files of the
  package or `data:` / `blob:` URLs.

## Full example

`games/color-rush/manifest.json`:

```json
{
  "id": "color-rush",
  "name": "Color Rush",
  "version": "1.0.0",
  "minPlayers": 2,
  "maxPlayers": 6,
  "durationMinutes": 10,
  "controllerComponents": ["button", "dpad"],
  "accessibilityFeatures": ["colorBlind", "noFlashing"],
  "entry": { "screen": "screen.html" },
  "description": "Race to tap the right colour before the others."
}
```

## How the catalogue uses it

The console shows one card per valid game with its name, description, player range, duration and
accessibility features, plus the list of achievements when the game declares some. The catalogue is sorted by game name (`localeCompare`), so the initially selected game is the
first by name. The host navigates with the d-pad on their phone. Games receive their own
manifest, plus its `screenUrl`, through `sdk.game` and `onGameStarted`.

## Validation

At startup the server checks every folder of `games/`. A package with a missing or invalid manifest,
or a missing entry file, is skipped (and not served). The server logs one warning naming the folder and the reason;
it does not crash and the other games stay available.

Invalid `achievements` entries (wrong shape, id not kebab-case, text too long, duplicate id after
the first) are skipped with a server warning, and entries beyond 50 are dropped; the game stays in
the catalogue.

## Add a game

1. Create `games/<id>/` with `manifest.json` and the screen page.
2. Restart the server.
3. Check the server logs for a warning, and the game in the catalogue.

## Not yet available

- Displaying `entry.screen` in the web app: the server serves it, but the platform does not load it
  in an iframe yet.
- The `drawing` controller component.
- Applying or exposing `accessibilityFeatures` to games.
- External entry URLs and hot reload of the catalogue.
