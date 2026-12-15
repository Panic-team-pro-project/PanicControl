# ADR 0003: Accounts stored in a single MongoDB `users` collection

- Status: Accepted
- Date: 2026-12-15

## Context

Spec section 02-G requires playing as a guest, without an account, with a nickname and an avatar
chosen at connection. An account is optional and adds game history, statistics, avatar, favourite
games, per-game leaderboards and achievements to unlock. Section 03-B requires hashed passwords and
secure sessions for accounts, and the golden rule is minimal data: nobody must have to create an
account to play. Section 03-C asks for a data model covering room, player, account, game, match,
score and achievement.

The constraints of the project today:

- MongoDB is already added to the server and to the Docker stacks. It runs as a standalone `mongod`
  (no replica set), so there are no multi-document transactions.
- The games catalogue lives in files (`games/<id>/manifest.json`) and is loaded in memory.
- Rooms and players live in memory and are not persisted.
- The load is school scale: a few rooms and a few dozen accounts.
- Deleting an account must remove all of its data.

## Options considered

### 1. Relational SQL (for example PostgreSQL)

Tables `users`, `matches`, `match_players`, `game_stats` and `user_achievements`.

- Pros: integrity constraints and joins, ranking directly in SQL, a real match record that lists all
  the players.
- Cons: another server in the Docker stacks and in CI, schema migrations and an ORM or query layer to
  maintain, no foreign key to games anyway (they are files), and more machinery than the queries we
  need.

### 2. MongoDB, several collections (`users`, `matches`, `achievements`, `sessions`)

- Pros: normalized data, a match document lists all its players, unbounded history.
- Cons: the end of a match writes several documents, which is atomic only with multi-document
  transactions, and those need a replica set (our `mongod` is standalone). Profile pages need
  `$lookup`. Deleting an account needs a cascade. Guest participants would need placeholder entries
  in match documents.

### 3. MongoDB, a single `users` collection with embedded history, stats and achievements

- Pros: one read for a profile, each write is atomic on a single document (one player's account), so
  no transaction is needed, nothing to store for guests, and it fits the indexes that already
  exist.
- Cons: leaderboards need an aggregation with `$unwind` over users, the history must be capped, and
  there is no global match record.

## Decision

Option 3. Accounts live in one `users` collection; the field dictionary is in
[data model](../technical/data-model.md#accounts-mongodb). Summary of a `users` document:

- `nickname`: 1 to 20 characters after trim, same rules and same filter as guest nicknames
  (`pseudoFilter`), unique case-insensitive (index `nickname_unique`). Lookups by nickname must pass the same
  collation, otherwise they are case-sensitive and do not use the index.
- `passwordHash`: bcrypt, cost 12, never returned by the API nor logged. bcrypt only uses the first 72
  bytes of the password, so registration must reject longer passwords.
- `sessionVersion`: integer starting at 0, the version of the tokens, see authentication below.
- `avatar`: id of a preset avatar shipped by the platform (the list guests use too), no upload.
- `favoriteGames`: game ids without duplicates (`$addToSet` / `$pull`).
- `history`: the last 50 matches, oldest first.
- `stats`: one cumulative entry per game (`played`, `wins`, optional `bestScore`, `lastPlayedAt`).
- `achievements`: unlocked achievements (`gameId`, `achievementId`, `unlockedAt`).
- `createdAt`, `updatedAt`.

Authentication: on register and login the server sets a cookie (`pc_session`) whose value is a JWT
signed with HS256, with the claims `{ sub: userId, ver: sessionVersion, iat, exp }`. The secret is
read only in `server/src/config.ts` (`JWT_SECRET`) and the expiry duration is decided in #84. The
cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production, with `Max-Age` equal to the token
expiry. The server reads it on the account HTTP routes and in the Socket.IO handshake
(`socket.handshake.headers.cookie`) so it links the room player to the account on join (#86), never
from a user id sent by the client. The web app and the SDK connect with `withCredentials: true` and
`fetch` uses `credentials: 'include'`: the client never reads the token and sends no `Authorization`
header. On each authenticated request the server verifies the signature and `exp`, loads the user and
compares `ver` with `sessionVersion`. Logout increments `sessionVersion` and clears the cookie;
account deletion also increments it. Every token issued before is rejected (logout signs out every
device). The JWT is the cookie value rather than an opaque session id, so no `sessions` collection is
needed: `ver` against `sessionVersion` handles logout. A Socket.IO connection already linked to the
account keeps its link until it disconnects: unlinking live sockets on logout is decided in #86
(known limit).

With credentials, CORS must name explicit origins: `CORS_ORIGIN` cannot be `*`, for HTTP and for
Socket.IO. CSRF is handled by `SameSite=Lax`, JSON-only mutating routes (POST and DELETE require
`Content-Type: application/json`), strict CORS origins, and a check of the `Origin` header against
the same allowlist in the Socket.IO handshake (`allowRequest`), because WebSocket handshakes are not
covered by CORS (the Socket.IO `cors` option only covers polling).

Deployment requirements: `SameSite=Lax` requires the web app and the server to be same-site (same
registrable domain or same host, ports are ignored). `Secure` cookies are dropped over plain HTTP
except on localhost, so production must be served over HTTPS, or #84 adds a setting read in
`server/src/config.ts` to turn `Secure` off for a plain-HTTP LAN deployment.

Update patterns, race-safe without transactions because each write touches one account only and
no cross-document consistency is needed:

- Every write also does `$set: { updatedAt: now }`.
- History: `$push: { history: { $each: [entry], $slice: -50 } }`, folded into whichever stats update
  succeeds (same `updateOne`, different paths).
- Stats, in two steps. First `updateOne({ _id, 'stats.gameId': g }, ...)` with `$inc` on `played` and
  `wins`, `$max` on `bestScore` (only when the game sent a score) and `$set` on `lastPlayedAt`. If
  nothing matched, `updateOne({ _id, 'stats.gameId': { $ne: g } }, { $push: { stats: ... } })`. If
  that matches nothing either, a concurrent insert happened: retry the first update once. If
  neither filter matches because the `_id` no longer exists (account deleted meanwhile), it is a
  no-op.
- Achievements: a conditional push, `updateOne({ _id, achievements: { $not: { $elemMatch: { gameId,
achievementId } } } }, { $push: ... })`. Issue #88 mentions `$addToSet`, but `unlockedAt` differs
  on each call, so `$addToSet` would never see a duplicate: the conditional push replaces it.
  Definitions (name, description) stay in the game manifest, only ids are stored.

Leaderboards are not stored. They are computed by aggregation: `$match` on `stats.gameId` (uses the
index to narrow the candidate users), `$unwind`, `$match` again (for a score board also requiring
`stats.bestScore` to exist), `$sort` by `stats.bestScore` (games with a score) or `stats.wins` (in
memory, fine at school scale), `$limit: 10`, `$project` of `nickname`, `avatar` and the value. The own position is the number of
users with a better value, plus one.

Guests are never stored.

## Consequences

- Leaderboards are computed by aggregation on `users.stats` (indexes `stats_bestScore` and
  `stats_wins`). Only the first `$match` uses an index, the sort runs in memory: this is fine at
  school scale and could be cached later.
- The history keeps only the last 50 matches, while `stats` stay cumulative since the account was
  created.
- A guest has no data at all: its match is not recorded, and a guest who unlocks an achievement only
  gets an invitation to create an account.
- There is no global list of matches: who played against whom is not kept.
- The document size is bounded: 50 history entries, one stats entry per game and achievements limited
  to the declared ones make a few KB, far under the 16 MB MongoDB limit.
- There is no password recovery: no email is collected, by design (minimal data).
- Logout signs out every device, because of `sessionVersion`.
- The token is not readable by page scripts (`httpOnly`). The remaining risk is CSRF, mitigated by
  `SameSite=Lax`, JSON-only mutating routes and strict CORS origins.
- A game or an achievement removed from the catalogue leaves its ids in the documents. The display
  falls back to the raw id or hides the entry.
- The server still starts without a database: accounts are disabled and guest play works.
- Account deletion is a single `deleteOne`, with no orphan data.
