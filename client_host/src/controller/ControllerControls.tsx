import { useEffect, useState } from 'react';
import type { ControllerSDK, Direction } from 'sdk';
import { controllerAnnouncement, gameStopMessage, isGameFailure } from '../lib/gameStopMessages';
import { DPAD, actionErrorMessage } from './controllerUi';
import ControllerLayoutView from './ControllerLayoutView';
import { useControllerState } from './useControllerState';

export default function ControllerControls({ sdk }: { sdk: ControllerSDK }) {
    const { isHost, selectedGame, game, layout, lastStopReason } = useControllerState(sdk);
    const [actionError, setActionError] = useState('');
    const [pending, setPending] = useState(false);

    useEffect(() => sdk.onCatalogueSelection(() => setActionError('')), [sdk]);

    function handleNavigate(direction: Direction) {
        sdk.navigateCatalogue(direction);
    }

    async function runAction(action: 'start' | 'stop') {
        if (pending) return;

        setPending(true);
        try {
            if (action === 'start') {
                await sdk.startGame();
            } else {
                await sdk.stopGame();
            }
            setActionError('');
        } catch (err) {
            setActionError(actionErrorMessage(err, selectedGame));
        } finally {
            setPending(false);
        }
    }

    // The stop message is kept until the host browses the catalogue or starts a game, and takes
    // precedence over the (still set) selection. The visible notice is not a live region, to
    // avoid a double announcement.
    const stopMessage = lastStopReason ? gameStopMessage(lastStopReason) : '';

    return (
        <>
            <p className="sr-only" aria-live="polite">
                {controllerAnnouncement({
                    runningGameName: game?.name ?? null,
                    stopReason: lastStopReason,
                    selectedGameName: selectedGame?.name ?? null,
                })}
            </p>
            {game ? (
                <>
                    <h2 className="controller-heading">Partie en cours : {game.name}</h2>
                    <ControllerLayoutView layout={layout} sdk={sdk} />
                    {isHost && (
                        <button
                            className="primary-button action-wide"
                            type="button"
                            disabled={pending}
                            onClick={() => runAction('stop')}
                        >
                            {pending ? 'Un instant…' : 'Quitter la partie'}
                        </button>
                    )}
                </>
            ) : isHost ? (
                <>
                    {lastStopReason && isGameFailure(lastStopReason) && (
                        <p className="error">{stopMessage}</p>
                    )}
                    <p className="selected-game">
                        {selectedGame
                            ? `Jeu sélectionné : ${selectedGame.name}`
                            : 'Aucun jeu disponible'}
                    </p>
                    <div className="dpad" role="group" aria-label="Choix du jeu">
                        {DPAD.map(({ direction, label, glyph }) => (
                            <button
                                key={direction}
                                type="button"
                                className={`dpad-button dpad-${direction}`}
                                aria-label={label}
                                onClick={() => handleNavigate(direction)}
                            >
                                <span aria-hidden="true">{glyph}</span>
                            </button>
                        ))}
                    </div>
                    <button
                        className="primary-button action-wide"
                        type="button"
                        disabled={pending || !selectedGame}
                        onClick={() => runAction('start')}
                    >
                        {pending ? 'Lancement…' : 'OK — Lancer le jeu'}
                    </button>
                </>
            ) : (
                <>
                    {lastStopReason && isGameFailure(lastStopReason) && (
                        <p className="error">{stopMessage}</p>
                    )}
                    <p className="selected-game">
                        L'hôte choisit un jeu…
                        {selectedGame ? ` Jeu sélectionné : ${selectedGame.name}` : ''}
                    </p>
                </>
            )}

            <p role="alert" className="error">
                {actionError}
            </p>
        </>
    );
}
