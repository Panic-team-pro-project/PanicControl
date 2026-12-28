/** Server → client events. */
export const ClientEvents = {
    // common events
    error: 'error',

    // console events
    roomCreated: 'room_created',
    roomClosed: 'room_closed',
    reconnectedToRoom: 'reconnected_to_room',
    updatePlayers: 'update_players',
    disconnectedUser: 'disconnected_user',

    // controller events
    playerJoined: 'player_joined',
    promoteToHost: 'promote_to_host',
    consoleDisconnected: 'console_disconnected',
    consoleReconnected: 'console_reconnected',

    // game events
    catalogue: 'catalogue',
    catalogueSelection: 'catalogue_selection',
    catalogueCommand: 'catalogue_command',
    gameStarted: 'game_started',
    gameStopped: 'game_stopped',
    playerAction: 'player_action',
    gameMessage: 'game_message',
    playerState: 'player_state',
    controllerLayout: 'controller_layout',

    // latency (developer mode)
    latencyPing: 'latency_ping',
    latencyPong: 'latency_pong',
} as const;

/** Client → server events. */
export const ServerEvents = {
    createRoom: 'create_room',
    joinRoom: 'join_room',
    reconnectToRoom: 'reconnect_to_room',
    navigateCatalogue: 'navigate_catalogue',
    catalogueCommand: 'catalogue_command',
    setConsoleAccount: 'set_console_account',
    startGame: 'start_game',
    stopGame: 'stop_game',
    sendAction: 'send_action',
    broadcastMessage: 'broadcast_message',
    sendPrivateMessage: 'send_private_message',
    setPlayerRole: 'set_player_role',
    setPlayerStatus: 'set_player_status',
    setControllerLayout: 'set_controller_layout',
    endGame: 'end_game',
    unlockAchievement: 'unlock_achievement',

    // latency (developer mode)
    pingServer: 'ping_server',
    pingPlayer: 'ping_player',
    answerPing: 'answer_ping',
} as const;

/** Error codes sent by the server. The values are part of the protocol and stay unchanged. */
export const ErrorCodes = {
    notConsole: 'NOT_CONSOLE',
    notHost: 'NOT_HOST',
    notInRoom: 'NOT_IN_ROOM',
    invalidPayload: 'INVALID_PAYLOAD',
    noGameSelected: 'NO_GAME_SELECTED',
    gameAlreadyRunning: 'GAME_ALREADY_RUNNING',
    noGameRunning: 'NO_GAME_RUNNING',
    notEnoughPlayers: 'NOT_ENOUGH_PLAYERS',
    tooManyPlayers: 'TOO_MANY_PLAYERS',
    playerNotFound: 'PLAYER_NOT_FOUND',
    playerDisconnected: 'PLAYER_DISCONNECTED',
    componentNotAllowed: 'COMPONENT_NOT_ALLOWED',
    unknownAchievement: 'UNKNOWN_ACHIEVEMENT',
} as const;

export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
