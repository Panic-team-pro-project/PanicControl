import { Filter } from 'glin-profanity';

const profanityFilter = new Filter({
    languages: ['french', 'english'],
    detectLeetspeak: true,
    leetspeakLevel: 'aggressive',
    normalizeUnicode: true,
    customWords: [
        'hitler',
        'nazi',
        'fasciste',
        'dictateur',
        'tyran',
        'stalin',
        'mao',
        'lenin',
        'fdp',
    ],
});

const maxNameLength = 20;

export function validatePlayerName(name: string): boolean {
    const trimmed = name.trim();

    return (
        trimmed.length > 0 &&
        trimmed.length <= maxNameLength &&
        !profanityFilter.isProfane(trimmed.toLowerCase())
    );
}
