import { describe, expect, it } from 'vitest';
import {
    controllerAnnouncement,
    gameStopMessage,
    isGameFailure,
} from '../../../src/shared/logic/gameStopMessages';

describe('game stop messages', () => {
    it('gives a French message per reason', () => {
        expect(gameStopMessage('stopped')).toBe('Partie terminée, retour au catalogue.');
        expect(gameStopMessage('crashed')).toBe('Le jeu ne répond plus. Retour au catalogue.');
        expect(gameStopMessage('timeout')).toBe(
            "Le jeu n'a pas pu se charger. Retour au catalogue.",
        );
    });

    it('flags only crashed and timeout as failures', () => {
        expect(isGameFailure('stopped')).toBe(false);
        expect(isGameFailure('crashed')).toBe(true);
        expect(isGameFailure('timeout')).toBe(true);
    });
});

describe('controller announcement', () => {
    it('announces the running game first', () => {
        expect(
            controllerAnnouncement({
                runningGameName: 'Demo',
                stopReason: 'crashed',
                selectedGameName: 'Other',
            }),
        ).toBe('Partie lancée : Demo');
    });

    it('announces the stop message before the stale selection', () => {
        expect(
            controllerAnnouncement({
                runningGameName: null,
                stopReason: 'timeout',
                selectedGameName: 'Demo',
            }),
        ).toBe("Le jeu n'a pas pu se charger. Retour au catalogue.");
    });

    it('announces the selection when there is no stop reason', () => {
        expect(
            controllerAnnouncement({
                runningGameName: null,
                stopReason: null,
                selectedGameName: 'Demo',
            }),
        ).toBe('Jeu sélectionné : Demo');
    });

    it('announces nothing when there is nothing to say', () => {
        expect(
            controllerAnnouncement({
                runningGameName: null,
                stopReason: null,
                selectedGameName: null,
            }),
        ).toBe('');
    });
});
