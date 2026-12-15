// Watchdog test game: throws an error after 1 s, then freezes the page after 5 s.
// Manual test: start the server with GAMES_DIR pointing to this folder.
import { ConsoleSDK } from '/sdk/panic-control-sdk.js';

/* global setTimeout -- browser page: tells ESLint this global exists. */

new ConsoleSDK();

setTimeout(() => {
    throw new Error('Erreur de test du watchdog');
}, 1000);

setTimeout(() => {
    for (;;) {
        // infinite loop on purpose
    }
}, 5000);
