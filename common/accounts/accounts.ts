import type { AvatarId } from './accounts.types.js';

export const ApiErrorCodes = {
    invalidPayload: 'INVALID_PAYLOAD',
    invalidNickname: 'INVALID_NICKNAME',
    invalidPassword: 'INVALID_PASSWORD',
    nicknameTaken: 'NICKNAME_TAKEN',
    invalidCredentials: 'INVALID_CREDENTIALS',
    unauthenticated: 'UNAUTHENTICATED',
    tooManyRequests: 'TOO_MANY_REQUESTS',
    accountsUnavailable: 'ACCOUNTS_UNAVAILABLE',
    internalError: 'INTERNAL_ERROR',
    notFound: 'NOT_FOUND',
    invalidAvatar: 'INVALID_AVATAR',
    unknownGame: 'UNKNOWN_GAME',
    wrongPassword: 'WRONG_PASSWORD',
} as const;

export type ApiErrorCode = (typeof ApiErrorCodes)[keyof typeof ApiErrorCodes];

export const apiErrorMessages: Record<ApiErrorCode, string> = {
    [ApiErrorCodes.invalidPayload]: 'Requête invalide.',
    [ApiErrorCodes.invalidNickname]:
        "Ce pseudo n'est pas autorisé : 1 à 20 caractères, sans mot inapproprié.",
    [ApiErrorCodes.invalidPassword]:
        'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre, et au plus 72 octets.',
    [ApiErrorCodes.nicknameTaken]: 'Ce pseudo est déjà pris.',
    [ApiErrorCodes.invalidCredentials]: 'Pseudo ou mot de passe incorrect.',
    [ApiErrorCodes.unauthenticated]: 'Connexion requise ou session expirée.',
    [ApiErrorCodes.tooManyRequests]: 'Trop de tentatives, réessayez plus tard.',
    [ApiErrorCodes.accountsUnavailable]: 'Les comptes sont indisponibles pour le moment.',
    [ApiErrorCodes.internalError]: 'Erreur interne du serveur.',
    [ApiErrorCodes.notFound]: 'Ressource introuvable.',
    [ApiErrorCodes.invalidAvatar]: "Cet avatar n'existe pas.",
    [ApiErrorCodes.unknownGame]: "Ce jeu n'existe pas dans le catalogue.",
    [ApiErrorCodes.wrongPassword]: 'Mot de passe incorrect.',
};

export const avatarIds = [
    'avatar-01',
    'avatar-02',
    'avatar-03',
    'avatar-04',
    'avatar-05',
    'avatar-06',
    'avatar-07',
    'avatar-08',
] as const;

export function isAvatarId(value: unknown): value is AvatarId {
    return typeof value === 'string' && (avatarIds as readonly string[]).includes(value);
}
