# Data model

Rooms, players and the catalogue live in the server's memory (restarting the server closes every
room). Optional player accounts are stored in MongoDB, in one `users` collection (see
[ADR 0003](../adr/0003-account-storage-single-users-collection.md)). Source files are in `server/src/rooms/` and `server/src/games/`; the shared `PlayerInfo` type is in `common/players` (it carries `avatar: AvatarId | null`, null for a guest, but never the account id).

```mermaid
classDiagram
    class RoomManager {
        Map~string,Room~ rooms
        generateUniqueRoomCode()
        createRoom()
        getRoom(code)
        removeRoom(code)
    }
    class Room {
        string roomCode
        string roomSocketId
        Player[] players
        number lastActionTimestamp
        boolean isConnected
        number maxPlayers
        string phase
        string selectedGameId
        GameManifest game
    }
    class Player {
        string socketId
        string playerId
        string name
        boolean isConnected
        boolean isHost
        string role
        string status
        PlayerAccount account
    }
    class PlayerAccount {
        string userId
        string avatar
    }
    class Catalogue {
        list() GameManifest[]
        get(id) GameManifest
    }
    class GameManifest {
        string id
        string name
        string version
        number minPlayers
        number maxPlayers
        number durationMinutes
        string[] controllerComponents
        string[] accessibilityFeatures
        string description
    }
    class GameEntry {
        string screen
        string controller
    }
    RoomManager "1" o-- "*" Room
    Room "1" o-- "*" Player
    Room "0..1" --> "1" GameManifest : game
    GameManifest "1" *-- "1" GameEntry : entry
    Catalogue "1" o-- "*" GameManifest
```

## Room phase

```mermaid
stateDiagram-v2
    [*] --> lobby : create_room
    lobby --> playing : start_game
    playing --> lobby : stop_game
    lobby --> [*] : room closed
    playing --> [*] : room closed
```

There is no "closed" phase: a closed room is removed from the `RoomManager` map. A room is closed
when its console stays offline for 30 seconds or when it is inactive for 15 minutes.

## Field dictionary

### Room

| Field                 | Type                     | Meaning                                                                   |
| --------------------- | ------------------------ | ------------------------------------------------------------------------- |
| `roomCode`            | string                   | 6-character code shown on the console                                     |
| `roomSocketId`        | string                   | Socket id of the console                                                  |
| `players`             | `Player[]`               | Players in the room, including those disconnected within the grace period |
| `lastActionTimestamp` | number (ms)              | Last activity, used for inactivity cleanup                                |
| `isConnected`         | boolean                  | Whether the console is online                                             |
| `disconnectTimer`     | timer, optional          | 30-second timer started when the console disconnects                      |
| `maxPlayers`          | number, read-only        | Room capacity (`MAX_PLAYERS_PER_ROOM`, default 8)                         |
| `phase`               | `'lobby'` or `'playing'` | Current phase                                                             |
| `selectedGameId`      | string or null           | Game highlighted in the catalogue; set to the first game at creation      |
| `game`                | `GameManifest` or null   | Manifest of the running game                                              |

Methods:

| Method                          | Behaviour                                                                                                               |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `addPlayer`                     | Adds a player; returns false when the room is full                                                                      |
| `removePlayer(socketId)`        | Removes a player                                                                                                        |
| `getPlayersInfos()`             | Returns `{ name, playerId, isConnected, isHost, role, status }` for each player                                         |
| `findPlayer(playerId)`          | Finds a player by stable id                                                                                             |
| `moveSelection(direction, ids)` | Moves the selection (null goes to the first id; up/left previous, down/right next, clamped); returns whether it changed |
| `startGame(game)`               | Phase becomes `playing`, stores the `GameInfo`, resets every role and status                                            |
| `stopGame()`                    | Phase becomes `lobby`, clears the game, resets roles and statuses                                                       |
| `migrateHost()`                 | Promotes `players[0]` to host                                                                                           |

### Player

| Field             | Type                    | Meaning                                                                                                  |
| ----------------- | ----------------------- | -------------------------------------------------------------------------------------------------------- |
| `socketId`        | string                  | Current socket id; changes on reconnection                                                               |
| `playerId`        | string                  | Stable id: supplied by the client when rejoining, otherwise generated                                    |
| `name`            | string                  | Player name, validated by the profanity filter                                                           |
| `isConnected`     | boolean                 | False during the grace period after a disconnection                                                      |
| `isHost`          | boolean                 | The host starts and stops games and moves the catalogue selection                                        |
| `role`            | string or null          | Private: visible to that player and to the console only                                                  |
| `status`          | string or null          | Shared with the console (player list) and that player                                                    |
| `account`         | `PlayerAccount` or null | Server only, never sent to clients: `userId` and preset `avatar` of the linked account, null for a guest |
| `disconnectTimer` | timer, optional         | 30-second timer started when the player disconnects                                                      |

### RoomManager

| Field / behaviour          | Meaning                                                                             |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `Map<roomCode, Room>`      | All open rooms                                                                      |
| Cleanup interval           | Every 60 s, closes rooms idle for more than 15 min and sends `room_closed`          |
| `generateUniqueRoomCode`   | Draws 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unique among open rooms |
| `createRoom`, `removeRoom` | Add and remove a room                                                               |
| `getRoom`                  | Returns a room and refreshes its activity timestamp on every read                   |

### Catalogue

| Member    | Meaning                                               |
| --------- | ----------------------------------------------------- |
| `list()`  | All valid manifests, sorted by name (`localeCompare`) |
| `get(id)` | One manifest by id                                    |

`loadCatalogue(dir)` reads each subfolder of `GAMES_DIR`. A game is kept only if its
`manifest.json` parses and validates, its `id` equals the folder name, and both entry files exist.
Otherwise it is skipped with one warning.

### GameManifest and GameEntry

Field meaning, constraints and examples are in the [manifest reference](../game-dev/manifest.md). In
short: `id`, `name`, `version`, `minPlayers`, `maxPlayers`, `durationMinutes`,
`controllerComponents`, `accessibilityFeatures`, `entry` (`GameEntry` with `screen` and
`controller` paths) and an optional `description`.

## Accounts (MongoDB)

Account fields, history and stats are implemented (#84 to #87); achievements (#88) are
implemented; leaderboards are still to come (#89). Guests are never stored. The choice is explained in
[ADR 0003](../adr/0003-account-storage-single-users-collection.md).

```mermaid
classDiagram
    class User {
        ObjectId _id
        string nickname
        string passwordHash
        number sessionVersion
        string avatar
        string[] favoriteGames
        HistoryEntry[] history
        GameStats[] stats
        UnlockedAchievement[] achievements
        Date createdAt
        Date updatedAt
    }
    class HistoryEntry {
        string gameId
        Date endedAt
        boolean won
        number score
    }
    class GameStats {
        string gameId
        number played
        number wins
        number bestScore
        Date lastPlayedAt
    }
    class UnlockedAchievement {
        string gameId
        string achievementId
        Date unlockedAt
    }
    User "1" *-- "0..50" HistoryEntry : history
    User "1" *-- "*" GameStats : stats
    User "1" *-- "*" UnlockedAchievement : achievements
    User ..> GameManifest : favoriteGames
    HistoryEntry ..> GameManifest : gameId
    GameStats ..> GameManifest : gameId
    UnlockedAchievement ..> GameManifest : gameId
```

### User

| Field            | Type     | Rules                                                                                                              | Meaning                                        |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `_id`            | ObjectId | Generated by MongoDB                                                                                               | Account id (`sub` claim of the token)          |
| `nickname`       | string   | 1 to 20 characters after trim, `pseudoFilter`, unique case-insensitive                                             | Public name, same rules as a guest name (#84)  |
| `passwordHash`   | string   | bcrypt, cost 12; never returned by the API nor logged; password capped at 72 bytes                                 | Password check (#84)                           |
| `sessionVersion` | integer  | Starts at 0; incremented on logout (deleting the account removes the document, so its tokens fail the user lookup) | Token version: older tokens are rejected (#84) |
| `avatar`         | string   | `avatar-01` to `avatar-08` or null (absent = null), no upload                                                      | Avatar, same list as guests (#85)              |
| `favoriteGames`  | string[] | Game ids, no duplicates (`$addToSet` / `$pull`)                                                                    | Favourite games (#85)                          |
| `history`        | array    | `HistoryEntry`, oldest first, last 50 only                                                                         | Recent matches (#87)                           |
| `stats`          | array    | `GameStats`, one entry per game                                                                                    | Cumulative statistics (#87)                    |
| `achievements`   | array    | `UnlockedAchievement`, each at most once                                                                           | Unlocked achievements (#88)                    |
| `createdAt`      | Date     | Set at registration                                                                                                | Creation date (#84)                            |
| `updatedAt`      | Date     | Set on each write                                                                                                  | Last modification (#84)                        |

### HistoryEntry

| Field     | Type    | Rules                                     | Meaning                      |
| --------- | ------- | ----------------------------------------- | ---------------------------- |
| `gameId`  | string  | Id of a game of the catalogue             | Game played (#87)            |
| `endedAt` | Date    | Server time at the end of the match       | When the match ended (#87)   |
| `won`     | boolean | From the `results` sent by the game       | Whether the player won (#87) |
| `score`   | number  | Optional, absent when the game sends none | Score of the match (#87)     |

### GameStats

| Field          | Type    | Rules                                                      | Meaning              |
| -------------- | ------- | ---------------------------------------------------------- | -------------------- |
| `gameId`       | string  | One entry per game                                         | Game concerned (#87) |
| `played`       | integer | Incremented at each recorded match                         | Matches played       |
| `wins`         | integer | Incremented when `won` is true                             | Matches won          |
| `bestScore`    | number  | Optional, absent until a score is reported; only increases | Best score           |
| `lastPlayedAt` | Date    | Server time of the last recorded match                     | Last match date      |

Cumulative since the account was created (not limited to the 50 history entries). The win rate
(`wins / played`) and the most played game (max `played`) are computed, not stored.

### UnlockedAchievement

| Field           | Type   | Rules                                      | Meaning                                  |
| --------------- | ------ | ------------------------------------------ | ---------------------------------------- |
| `gameId`        | string | Id of a game of the catalogue              | Game that declares the achievement (#88) |
| `achievementId` | string | Id declared in the manifest `achievements` | Achievement unlocked (#88)               |
| `unlockedAt`    | Date   | Server time of the unlock                  | Unlock date (#88)                        |

Only ids are stored. The name and description live in the game manifest.

### Indexes

Created at connection (`server/src/database/database.ts`):

- `nickname_unique`: unique `nickname`, case-insensitive (collation `en`, strength 2).
- `stats_bestScore`: `stats.gameId` then `stats.bestScore` descending.
- `stats_wins`: `stats.gameId` then `stats.wins` descending.

Nickname lookups (login, uniqueness check) must pass the index collation, for example
`findOne({ nickname }, { collation: { locale: 'en', strength: 2 } })`. Without it they are
case-sensitive and do not use the index.

### Writes

MongoDB runs as a standalone `mongod`, so there are no multi-document transactions. Every write is
atomic on a single document (one player's account) and no cross-document consistency is needed, so
no transaction is used. The history `$push` is folded into whichever stats update succeeds (same
`updateOne`, different paths). Every write also does `$set: { updatedAt: now }`: history and stats,
achievements and profile edits.

- History: `$push: { history: { $each: [entry], $slice: -50 } }` keeps the last 50 entries.
- Stats, in two steps. First `updateOne({ _id, 'stats.gameId': g }, { $inc: { 'stats.$.played': 1,
'stats.$.wins': won ? 1 : 0 }, $max: { 'stats.$.bestScore': score }, $set: {
'stats.$.lastPlayedAt': now, updatedAt: now } })`, with `$max` only when a score is given. If `matchedCount` is 0,
  `updateOne({ _id, 'stats.gameId': { $ne: g } }, { $push: { stats: { gameId: g, played: 1, wins,
bestScore?, lastPlayedAt } } })`. If that also matches 0 (a concurrent insert), retry the first
  update once. If neither filter matches because the `_id` no longer exists (account deleted
  meanwhile), it is a no-op. When the stats entry exists, the history push and the stats update can be one `updateOne`.
- Achievements, a conditional push so that an achievement is unlocked at most once:
  `updateOne({ _id, achievements: { $not: { $elemMatch: { gameId, achievementId } } } }, { $push: {
achievements: { gameId, achievementId, unlockedAt: now } }, $set: { updatedAt: now } })`. Issue #88 mentions `$addToSet`,
  but `unlockedAt` differs on each call, so `$addToSet` would never detect a duplicate: the
  conditional push replaces it.
- Leaderboard (#89), not stored: aggregation `$match { 'stats.gameId': g }` (the only stage that uses an index: it narrows the candidate users),
  `$unwind: '$stats'`, `$match { 'stats.gameId': g }` (for a score board `{ 'stats.gameId': g, 'stats.bestScore': { $exists: true } }`), `$sort` by `stats.bestScore` descending (games
  with a score) or `stats.wins` descending (in memory, fine at school scale), `$limit: 10`, `$project { nickname, avatar, value }`. The
  own position is the number of users with a better value, plus one. Tie-break and minimum games
  played are decided in #89.
- Account deletion (#85): one `deleteOne({ _id })` removes all the data of the user, no orphans.

### Session token (Bearer)

On register and login (#84) the server returns a JWT in the JSON body (`token`, plus `expiresAt`).
It is signed with HS256 and carries the claims `{ sub: userId, ver: sessionVersion, iat, exp }`,
with a 24 hour lifetime. The secret (`JWT_SECRET`) is read only in `server/src/config.ts`. The client
stores the token (where is decided in #85) and sends it in the `Authorization: Bearer <token>` header
of every authenticated request. On each one the server verifies the signature and `exp`, loads the
user and compares `ver` with `sessionVersion`; any failure answers 401. Logout bumps `sessionVersion`,
so every token issued before is rejected; a Socket.IO connection already linked to the account keeps
its link until it disconnects (unlinking live sockets on logout is decided in #86, known limit).
There is no sessions collection.

### Link with room players

The in-memory `Player` has an optional `account` (`{ userId, avatar }`), set by the server from the session token received in the
Socket.IO handshake `auth` payload (decided in #86) when the player joins, never from an id sent by the client. It is not
persisted and guests have none. The game only learns the preset avatar (null for a guest or an account without avatar), never the account id.

## Spec entities and where they live

| Entity                   | Where                                                                                                                                       | Notes                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Room (salon)             | Memory, `Room`                                                                                                                              | Lost when the server restarts                                                                            |
| Player (joueur)          | Memory, `Player`                                                                                                                            | Plus `account` when logged in (#86)                                                                      |
| Account (compte)         | `users` document                                                                                                                            | See [Accounts](#accounts-mongodb) and [ADR 0003](../adr/0003-account-storage-single-users-collection.md) |
| Game (jeu)               | Manifest files, `Catalogue`                                                                                                                 | Not in the database, referenced by `gameId`                                                              |
| Match (partie)           | While running: `Room.phase` `playing` and `Room.game`; after it ends: one `HistoryEntry` in each participant's account, plus a stats update | Nothing for guests, no match document                                                                    |
| Score                    | `HistoryEntry.score` and `GameStats.bestScore`                                                                                              | Reported by the game at the end of the match (#87)                                                       |
| Achievement (succès)     | Definition in the game manifest `achievements` (#88); unlocks in `User.achievements`                                                        | Only ids are stored                                                                                      |
| Leaderboard (classement) | Computed by aggregation on `users.stats` (#89)                                                                                              | Not stored                                                                                               |
