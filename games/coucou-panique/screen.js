// Coucou Panique: the example game of PanicControl.
// The screen asks the platform for a "Coucou !" button on every phone;
// each press of that button counts as one "coucou".
// The SDK bundle is served by the platform server, same origin as this file.
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

/* global document, setTimeout, console -- browser page: tells ESLint these globals exist. */

const ANNOUNCE_INTERVAL_MS = 1000;
// The first player to reach this number of coucous wins the game.
const WINNING_COUNT = 20;

const statusEl = document.getElementById('status');
const lastWaveEl = document.getElementById('last-wave');
const playersEl = document.getElementById('players');
const announcerEl = document.getElementById('announcer');

// playerId -> latest player info from the server (names are already filtered)
let players = new Map();
// playerId -> number of coucous
const counters = new Map();
// Set once a player has won: later presses are ignored until the host restarts the game.
let finished = false;

const sdk = new ConsoleSDK();

// Unlocks an achievement for a player; a failure must never break the game.
function unlock(playerId, achievementId) {
    sdk.unlockAchievement(playerId, achievementId).catch((error) => {
        console.warn('unlockAchievement failed:', error.code ?? error);
    });
}

// Sends the results to the platform (history and stats of players with an account).
// Only players still in the room are listed: the server refuses unknown ids.
function finish(winnerId, winnerName) {
    finished = true;
    const ids = new Set([...players.keys(), winnerId]);
    const results = [...ids].map((playerId) => ({
        playerId,
        won: playerId === winnerId,
        score: counters.get(playerId) ?? 0,
    }));
    sdk.endGame({ results }).catch((error) => {
        console.warn('endGame failed:', error.code ?? error);
    });
    const text = `🏆 ${winnerName} gagne avec ${WINNING_COUNT} coucous !`;
    statusEl.textContent = `${text} L’hôte peut relancer une partie.`;
    showWave(text);
    announce(text);
}

function render() {
    playersEl.replaceChildren();
    if (players.size === 0) {
        const empty = document.createElement('li');
        empty.className = 'empty';
        empty.textContent = 'Aucun joueur pour l’instant';
        playersEl.append(empty);
        return;
    }
    for (const player of players.values()) {
        const item = document.createElement('li');
        // textContent only: never inject player text as HTML
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = `🎮 ${player.name}`;
        item.append(name);

        if (player.isHost) {
            const badge = document.createElement('span');
            badge.className = 'badge';
            badge.textContent = '👑 Hôte';
            item.append(badge);
        }

        const state = document.createElement('span');
        state.className = player.isConnected ? 'state online' : 'state lost';
        state.textContent = player.isConnected ? '● En ligne' : '⏳ Connexion perdue...';
        item.append(state);

        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = `${counters.get(player.playerId) ?? 0} coucou(s)`;
        item.append(count);

        playersEl.append(item);
    }
}

// Screen reader announcements: at most one per second, keeping the latest.
let pendingAnnouncement = null;
let announceTimer = null;

function announce(message) {
    pendingAnnouncement = message;
    if (announceTimer !== null) return;
    const flush = () => {
        announceTimer = null;
        if (pendingAnnouncement === null) return;
        announcerEl.textContent = pendingAnnouncement;
        pendingAnnouncement = null;
        announceTimer = setTimeout(flush, ANNOUNCE_INTERVAL_MS);
    };
    flush();
}

function showWave(text) {
    lastWaveEl.textContent = text;
    // Restart the small "pop" animation (disabled by prefers-reduced-motion in CSS)
    lastWaveEl.classList.remove('pop');
    void lastWaveEl.offsetWidth;
    lastWaveEl.classList.add('pop');
}

sdk.onConnect(() => {
    // Declare the controller: one button. The platform draws it on every phone
    // (also for players who join later). The manifest must list "button".
    sdk.setControllerLayout({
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

sdk.onDisconnect(() => {
    statusEl.textContent = 'Connexion à la console…';
});

sdk.onUpdatePlayers((list) => {
    players = new Map(list.map((player) => [player.playerId, player]));
    render();
});

// A press of the "coucou" button, from any player.
sdk.onAction('button', (playerId, data) => {
    if (data?.id !== 'coucou' || finished) {
        return;
    }
    const player = players.get(playerId);
    // Unknown player (not in the list yet): still greet, with a neutral name
    const name = player ? player.name : 'un joueur';
    const count = (counters.get(playerId) ?? 0) + 1;
    counters.set(playerId, count);
    if (count === 1) {
        unlock(playerId, 'premier-coucou');
    }
    if (count === 10) {
        unlock(playerId, 'coucou-en-folie');
    }
    if (count === WINNING_COUNT) {
        render();
        finish(playerId, name);
        return;
    }
    const text = `Coucou de ${name} !`;
    showWave(text);
    announce(text);
    render();
});

render();
