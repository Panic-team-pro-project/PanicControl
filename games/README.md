# Games

Each game is a package: a folder `games/<id>/` that holds a `manifest.json` and the screen page of the
game with its files. The phone controller is rendered by the platform, not by the game.

```text
games/color-rush/
├── manifest.json
└── screen.html
```

- The folder name must be the game `id`.
- The server serves the files of valid packages at `/games/<id>/...`, with a strict
  Content-Security-Policy (no inline scripts, no external network).
- The server reads every package at startup. Restart it to reload the catalogue.
- A package with a missing or invalid manifest is skipped, with one warning in the server logs.

Sample game: `coucou-panique`, each player action is a "coucou" on the screen (see the
[tutorial](../docs/game-dev/tutorial.md)).

Full reference: [docs/game-dev/manifest.md](../docs/game-dev/manifest.md). To build a game, follow
the [tutorial](../docs/game-dev/tutorial.md).
