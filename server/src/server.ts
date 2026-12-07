import { existsSync } from 'node:fs';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createApp } from './api/routes.js';
import { GAMES_DIR, MAX_MESSAGE_BYTES, SDK_BUNDLE_PATH } from './config.js';
import { loadCatalogue } from './games/catalogue.js';
import { SocketManager } from './realtime/socketManager.js';

const PORT = process.env.PORT || 3000;

const catalogue = await loadCatalogue(GAMES_DIR);
console.log(`🎲 ${catalogue.list().length} jeu(x) dans le catalogue`);

if (!existsSync(SDK_BUNDLE_PATH)) {
    console.warn(
        `⚠️ Bundle SDK introuvable (${SDK_BUNDLE_PATH}) : /sdk/panic-control-sdk.js répondra 404. Lancez "cd sdk && npm run build".`,
    );
}

const server = createServer(createApp({ catalogue, sdkBundlePath: SDK_BUNDLE_PATH }));
const io = new Server(server, {
    cors: {
        origin: '*',
    },
    maxHttpBufferSize: MAX_MESSAGE_BYTES + 4096,
});

new SocketManager(io, catalogue);

server.listen(PORT, () => {
    console.log(`Serveur en cours d'exécution sur le port ${PORT}`);
});
