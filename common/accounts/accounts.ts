export const AccountErrorCodes = {
    invalidPayload: 'INVALID_PAYLOAD',
    invalidNickname: 'INVALID_NICKNAME',
    invalidPassword: 'INVALID_PASSWORD',
    nicknameTaken: 'NICKNAME_TAKEN',
    invalidCredentials: 'INVALID_CREDENTIALS',
    unauthenticated: 'UNAUTHENTICATED',
    tooManyRequests: 'TOO_MANY_REQUESTS',
    accountsUnavailable: 'ACCOUNTS_UNAVAILABLE',
    internalError: 'INTERNAL_ERROR',
} as const;

export type AccountErrorCode = (typeof AccountErrorCodes)[keyof typeof AccountErrorCodes];

export const accountErrorMessages: Record<AccountErrorCode, string> = {
    [AccountErrorCodes.invalidPayload]: 'Requête invalide.',
    [AccountErrorCodes.invalidNickname]:
        "Ce pseudo n'est pas autorisé : 1 à 20 caractères, sans mot inapproprié.",
    [AccountErrorCodes.invalidPassword]:
        'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre, et au plus 72 octets.',
    [AccountErrorCodes.nicknameTaken]: 'Ce pseudo est déjà pris.',
    [AccountErrorCodes.invalidCredentials]: 'Pseudo ou mot de passe incorrect.',
    [AccountErrorCodes.unauthenticated]: 'Connexion requise ou session expirée.',
    [AccountErrorCodes.tooManyRequests]: 'Trop de tentatives, réessayez plus tard.',
    [AccountErrorCodes.accountsUnavailable]: 'Les comptes sont indisponibles pour le moment.',
    [AccountErrorCodes.internalError]: 'Erreur interne du serveur.',
};
