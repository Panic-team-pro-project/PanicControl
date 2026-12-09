import { describe, expect, it } from 'vitest';
import type { ControllerComponentSpec } from 'sdk';
import {
    layoutWaitingMessage,
    componentKey,
    componentLabel,
    layoutAnnouncement,
} from '../../../src/controller/logic/controllerLayoutUi';

describe('controllerLayoutUi', () => {
    it("donne un message d'attente en français", () => {
        expect(layoutWaitingMessage).toBe('En attente de la manette du jeu…');
    });

    it('décrit chaque type de composant', () => {
        expect(componentLabel({ type: 'button', id: 'a', label: 'Coucou !' })).toBe(
            'bouton « Coucou ! »',
        );
        expect(componentLabel({ type: 'dpad', id: 'a' })).toBe('croix directionnelle');
        expect(componentLabel({ type: 'joystick', id: 'a' })).toBe('joystick');
        expect(componentLabel({ type: 'text', id: 'a', question: 'Ton nom ?' })).toBe(
            'réponse libre : Ton nom ?',
        );
        expect(
            componentLabel({ type: 'choice', id: 'a', question: 'Qui ?', options: ['A', 'B'] }),
        ).toBe('choix : Qui ?');
        expect(componentLabel({ type: 'touch', id: 'a' })).toBe('zone tactile');
        expect(componentLabel({ type: 'motion', id: 'a' })).toBe('mouvement du téléphone');
    });

    it("utilise l'étiquette fournie quand elle existe", () => {
        expect(componentLabel({ type: 'dpad', id: 'a', label: 'Déplacer' })).toBe(
            'croix directionnelle « Déplacer »',
        );
        expect(componentLabel({ type: 'joystick', id: 'a', label: 'Viser' })).toBe(
            'joystick « Viser »',
        );
        expect(componentLabel({ type: 'touch', id: 'a', label: 'Dessin' })).toBe(
            'zone tactile « Dessin »',
        );
        expect(componentLabel({ type: 'motion', id: 'a', label: 'Secouer' })).toBe(
            'mouvement du téléphone « Secouer »',
        );
    });

    it("annonce une manette d'un seul composant", () => {
        expect(layoutAnnouncement({ components: [{ type: 'button', id: 'a', label: 'Go' }] })).toBe(
            'Nouvelle manette : bouton « Go »',
        );
    });

    it('annonce plusieurs composants séparés par des virgules', () => {
        expect(
            layoutAnnouncement({
                components: [
                    { type: 'dpad', id: 'd' },
                    { type: 'button', id: 'b', label: 'Go' },
                ],
            }),
        ).toBe('Nouvelle manette : croix directionnelle, bouton « Go »');
    });

    it('fabrique des clés distinctes selon le type et l’id', () => {
        const specs: ControllerComponentSpec[] = [
            { type: 'button', id: 'a', label: 'x' },
            { type: 'button', id: 'b', label: 'x' },
            { type: 'dpad', id: 'a' },
        ];
        expect(new Set(specs.map(componentKey)).size).toBe(3);
    });

    it('change la clé quand la question change', () => {
        const before = componentKey({ type: 'text', id: 'q', question: 'Un ?' });
        const after = componentKey({ type: 'text', id: 'q', question: 'Deux ?' });
        expect(before).not.toBe(after);
        expect(
            componentKey({ type: 'choice', id: 'q', question: 'A', options: ['1', '2'] }),
        ).not.toBe(componentKey({ type: 'choice', id: 'q', question: 'B', options: ['1', '2'] }));
    });

    it('change la clé quand les options du choix changent', () => {
        const key = (options: string[]) =>
            componentKey({ type: 'choice', id: 'q', question: 'A', options });
        expect(key(['1', '2'])).not.toBe(key(['1', '3']));
        expect(key(['1', '2'])).toBe(key(['1', '2']));
    });

    it('change la clé quand maxLength change', () => {
        const key = (maxLength?: number) =>
            componentKey({ type: 'text', id: 'q', question: 'A', ...(maxLength && { maxLength }) });
        expect(key(10)).not.toBe(key(20));
        expect(key(10)).not.toBe(key());
    });

    it('change la clé de text et choice à chaque génération de manette, pas les autres', () => {
        const text: ControllerComponentSpec = { type: 'text', id: 'q', question: 'A' };
        const choice: ControllerComponentSpec = {
            type: 'choice',
            id: 'c',
            question: 'A',
            options: ['1', '2'],
        };
        expect(componentKey(text, 0)).not.toBe(componentKey(text, 1));
        expect(componentKey(choice, 0)).not.toBe(componentKey(choice, 1));
        for (const spec of [
            { type: 'button', id: 'b', label: 'x' },
            { type: 'dpad', id: 'd' },
            { type: 'joystick', id: 'j' },
            { type: 'touch', id: 't' },
            { type: 'motion', id: 'm' },
        ] as ControllerComponentSpec[]) {
            expect(componentKey(spec, 0)).toBe(componentKey(spec, 1));
        }
    });
});
