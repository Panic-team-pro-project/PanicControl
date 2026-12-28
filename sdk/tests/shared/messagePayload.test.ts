import { describe, expect, it } from 'vitest';
import { messagePayload } from '../../src/shared/messagePayload.js';

describe('messagePayload', () => {
    it('leaves data out when there is none', () => {
        expect(messagePayload('jump', [])).toEqual({ type: 'jump' });
        expect(messagePayload('jump', [undefined])).toEqual({ type: 'jump' });
    });

    it('keeps falsy data', () => {
        expect(messagePayload('score', [0])).toEqual({ type: 'score', data: 0 });
        expect(messagePayload('ready', [false])).toEqual({ type: 'ready', data: false });
    });
});
