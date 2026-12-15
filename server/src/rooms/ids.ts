import { randomInt } from 'node:crypto';

// No 0, O, 1 or I: players type the code on a phone, where those are easy to mix up
export const roomCodeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const roomCodeLength = 6;

export function generateRoomCode(): string {
    let code = '';
    for (let i = 0; i < roomCodeLength; i++) {
        code += roomCodeAlphabet.charAt(randomInt(roomCodeAlphabet.length));
    }

    return code;
}

export function generatePlayerId(): string {
    return Math.random().toString(36).substring(2, 10);
}
