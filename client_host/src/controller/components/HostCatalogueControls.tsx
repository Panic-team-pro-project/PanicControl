import type { JSX } from 'react';
import type { CatalogueFocus, ControllerSDK, GameManifest } from 'sdk';
import { dpadButtons, okButtonLabel } from '../logic/controllerUi';

interface HostCatalogueControlsProps {
    sdk: ControllerSDK;
    selectedGame: GameManifest | null;
    focus: CatalogueFocus;
    pending: boolean;
    onStart: () => void;
}

// Host remote for the console catalogue: left and right change the game, up and down move
// inside its card, OK starts the game or activates the focused element, Back closes it.
export default function HostCatalogueControls({
    sdk,
    selectedGame,
    focus,
    pending,
    onStart,
}: HostCatalogueControlsProps): JSX.Element {
    function handleOk(): void {
        if (focus === 'game') {
            onStart();
            return;
        }
        sdk.sendCatalogueCommand('activate');
    }

    return (
        <>
            <p className="selected-game">
                {selectedGame ? `Jeu sélectionné : ${selectedGame.name}` : 'Aucun jeu disponible'}
            </p>
            <p className="dpad-help" id="dpad-help">
                ◀ ▶ changent de jeu, ▲ ▼ parcourent sa carte.
            </p>
            <div
                className="dpad"
                role="group"
                aria-label="Choix du jeu"
                aria-describedby="dpad-help"
            >
                {dpadButtons.map(({ direction, label, glyph }) => (
                    <button
                        key={direction}
                        type="button"
                        className={`dpad-button dpad-${direction}`}
                        aria-label={label}
                        onClick={() => sdk.navigateCatalogue(direction)}
                    >
                        <span aria-hidden="true">{glyph}</span>
                    </button>
                ))}
            </div>
            <button
                className="primary-button action-wide"
                type="button"
                disabled={pending || !selectedGame}
                onClick={handleOk}
            >
                {okButtonLabel(focus, pending)}
            </button>
            <button
                className="secondary-button action-wide"
                type="button"
                disabled={!selectedGame}
                onClick={() => sdk.sendCatalogueCommand('back')}
            >
                Retour
            </button>
        </>
    );
}
