import type { ControllerComponentSpec } from 'sdk';

export const LAYOUT_WAITING_MESSAGE = 'En attente de la manette du jeu…';

export function componentLabel(spec: ControllerComponentSpec): string {
    switch (spec.type) {
        case 'button':
            return `bouton « ${spec.label} »`;
        case 'dpad':
            return spec.label ? `croix directionnelle « ${spec.label} »` : 'croix directionnelle';
        case 'joystick':
            return spec.label ? `joystick « ${spec.label} »` : 'joystick';
        case 'text':
            return `réponse libre : ${spec.question}`;
        case 'choice':
            return `choix : ${spec.question}`;
        case 'touch':
            return spec.label ? `zone tactile « ${spec.label} »` : 'zone tactile';
        case 'motion':
            return spec.label
                ? `mouvement du téléphone « ${spec.label} »`
                : 'mouvement du téléphone';
    }
}

export function layoutAnnouncement(layout: { components: ControllerComponentSpec[] }): string {
    return `Nouvelle manette : ${layout.components.map(componentLabel).join(', ')}`;
}

export function componentKey(spec: ControllerComponentSpec, generation = 0): string {
    if (spec.type === 'text') {
        return `text:${spec.id}:${generation}:${spec.maxLength ?? ''}:${spec.question}`;
    }
    if (spec.type === 'choice') {
        return `choice:${spec.id}:${generation}:${JSON.stringify(spec.options)}:${spec.question}`;
    }
    return `${spec.type}:${spec.id}`;
}
