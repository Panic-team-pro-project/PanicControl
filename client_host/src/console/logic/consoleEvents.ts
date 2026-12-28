import type { ConsoleSDK } from 'sdk';
import type { ConsoleEventHandlers } from '../console.types';
import { focusAnnouncement } from './catalogueRemote';

export function listenToConsole(sdk: ConsoleSDK, on: ConsoleEventHandlers): void {
    sdk.onConnect(() => {
        on.setConnected(true);
        on.onConnected();
    });
    sdk.onDisconnect((reason) => {
        on.setConnected(false);
        on.announce(`Connexion au serveur perdue (${reason}), reconnexion en cours`);
    });
    sdk.onUpdatePlayers((updated) => on.setPlayers(Array.isArray(updated) ? updated : []));
    sdk.onCatalogue((catalogue) => {
        on.setGames(catalogue.games);
        on.setSelectedGameId(catalogue.selectedGameId);
    });
    sdk.onCatalogueSelection((selectedGame, focus) => {
        on.setSelectedGameId(selectedGame?.id ?? null);
        on.setCatalogueFocus(focus);
        if (selectedGame) {
            on.announce(
                focusAnnouncement(focus, selectedGame.name) ??
                    `Jeu sélectionné : ${selectedGame.name}`,
            );
        }
    });
    sdk.onGameStarted(on.gameStarted);
    sdk.onGameStopped((reason) => {
        on.setCatalogueFocus('game');
        on.gameStopped(reason);
    });
    sdk.onRoomClosed(on.roomClosed);
    sdk.onDisconnectedUser((playerId) => {
        on.setPlayers((prev) => prev.filter((player) => player.playerId !== playerId));
    });
}
