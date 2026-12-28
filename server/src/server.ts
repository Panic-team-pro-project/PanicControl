import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Db } from 'mongodb';
import { Server } from 'socket.io';
import type { AccountsOptions } from './accounts/accounts.types.js';
import { createApp } from './api/routes.js';
import {
    authRateLimitMax,
    authRateLimitWindowMs,
    bcryptCost,
    corsOrigin,
    gamesDir,
    jwtSecret,
    maxMessageBytes,
    mongoUrl,
    port,
    sdkBundlePath,
    sessionTtlSeconds,
} from './config.js';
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

let database: Db | null = null;

connectDatabase(mongoUrl)
    .then((db) => {
        database = db;
        if (db) {
            console.log('🗄️ MongoDB connecté, les comptes sont activés');
        }
    })
    .catch(() => undefined);

const accounts: AccountsOptions = {
    getDb: () => database,
    jwtSecret,
    bcryptCost,
    sessionTtlSeconds,
    rateLimit: { windowMs: authRateLimitWindowMs, limit: authRateLimitMax },
    corsOrigin,
};

const server = createServer(createApp({ catalogue, sdkBundlePath, accounts }));
const io = new Server(server, {
    cors: { origin: corsOrigin },
    maxHttpBufferSize: maxMessageBytes + packetOverheadBytes,
});

new SocketManager(io, catalogue, accounts);

server.listen(port, () => {
    console.log(`Serveur en cours d'exécution sur le port ${port}`);
});
