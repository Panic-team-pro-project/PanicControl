// Coucou Panique: the example game of PanicControl.
// The screen asks the platform for a "Coucou !" button on every phone;
// each press of that button counts as one "coucou".
// The SDK bundle is served by the platform server, same origin as this file.
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

/* global document, setTimeout, console -- browser page: tells ESLint these globals exist. */

const ANNOUNCE_INTERVAL_MS = 1000;

const statusEl = document.getElementById('status');
const lastWaveEl = document.getElementById('last-wave');
const playersEl = document.getElementById('players');
const announcerEl = document.getElementById('announcer');

// playerId -> latest player info from the server (names are already filtered)
let players = new Map();
// playerId -> number of coucous
const counters = new Map();

const sdk = new ConsoleSDK();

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
    if (data?.id !== 'coucou') return;
    const player = players.get(playerId);
    // Unknown player (not in the list yet): still greet, with a neutral name
    const name = player ? player.name : 'un joueur';
    counters.set(playerId, (counters.get(playerId) ?? 0) + 1);
    const text = `Coucou de ${name} !`;
    showWave(text);
    announce(text);
    render();
});

render();
