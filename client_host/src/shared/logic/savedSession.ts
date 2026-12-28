const roomCodeKey = 'console_room_code';
const playerIdKey = 'player_id';

export function loadRoomCode(): string {
    return localStorage.getItem(roomCodeKey) ?? '';
}

export function saveRoomCode(code: string): void {
    localStorage.setItem(roomCodeKey, code);
}

export function forgetRoomCode(): void {
    localStorage.removeItem(roomCodeKey);
}

export function loadPlayerId(): string | null {
    return localStorage.getItem(playerIdKey);
}

export function savePlayerId(playerId: string): void {
    localStorage.setItem(playerIdKey, playerId);
}

export function forgetPlayerId(): void {
    localStorage.removeItem(playerIdKey);
}
