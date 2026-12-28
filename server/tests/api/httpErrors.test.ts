import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { ApiErrorCodes, apiErrorMessages } from 'common/accounts';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { sendError, statusByCode } from '../../src/api/httpErrors.js';

const servers: http.Server[] = [];

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
});

describe('error codes mapping', () => {
    it('gives every code an HTTP error status and a message', () => {
        for (const code of Object.values(ApiErrorCodes)) {
            expect(statusByCode[code]).toBeGreaterThanOrEqual(400);
            expect(statusByCode[code]).toBeLessThanOrEqual(599);
            expect(apiErrorMessages[code].trim().length).toBeGreaterThan(0);
        }
    });
});

describe('sendError', () => {
    it('writes the status and the { error, message } body', async () => {
        const app = express();
        app.get('/e', (_req, res) => sendError(res, ApiErrorCodes.wrongPassword));
        const server = http.createServer(app);
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const port = (server.address() as AddressInfo).port;

        const res = await fetch(`http://127.0.0.1:${port}/e`);

        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({
            error: ApiErrorCodes.wrongPassword,
            message: apiErrorMessages[ApiErrorCodes.wrongPassword],
        });
    });
});
