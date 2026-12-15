import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { createApp } from './api/routes.js';
import { corsOrigin, gamesDir, maxMessageBytes, mongoUrl, port, sdkBundlePath } from './config.js';
import { connectDatabase } from './database/database.js';
import { loadCatalogue } from './games/catalogueLoader.js';
import { SocketManager } from './realtime/socketManager.js';

const packetOverheadBytes = 4096;

const catalogue = await loadCatalogue(gamesDir);
console.log(`🎲 ${catalogue.list().length} jeu(x) dans le catalogue`);

if (!existsSync(sdkBundlePath)) {
    console.warn(
        `⚠️ Bundle SDK introuvable (${sdkBundlePath}) : /sdk/panic-control-sdk.js répondra 404. Lancez "cd sdk && npm run build".`,
    );
}

connectDatabase(mongoUrl)
    .then((db) => {
        if (db) {
            console.log('🗄️ MongoDB connecté, les comptes sont activés');
        }
    })
    .catch(() => undefined);

const server = createServer(createApp({ catalogue, sdkBundlePath }));
const io = new Server(server, {
    cors: { origin: corsOrigin },
    maxHttpBufferSize: maxMessageBytes + packetOverheadBytes,
});

new SocketManager(io, catalogue);

server.listen(port, () => {
    console.log(`Serveur en cours d'exécution sur le port ${port}`);
});
