import type { JSX, KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { LatencyBadge } from '../latency/LatencyBadge';
import MessageLog from '../log/MessageLog';
import ControllerSimulator from '../simulator/ControllerSimulator';
import { useDevTools } from '../devToolsContext';
import DevPanels from './DevPanels';
import DevTabs from './DevTabs';
import InWindow from './InWindow';
import type { DevTabId } from './overlay.types';
import { screenMargin } from './overlayPosition';
import { useOverlayDrag } from './useOverlayDrag';
import { usePopOutWindow } from './usePopOutWindow';

const simulatorTitle = 'Manettes virtuelles — Mode développeur';
const logTitle = 'Journal — Mode développeur';

export default function DevOverlay(): JSX.Element {
    const { open, setOpen } = useDevTools();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [tab, setTab] = useState<DevTabId>('simulator');
    const { position, headerHandlers, onHandleKeyDown } = useOverlayDrag(dialogRef, open);
    const simulatorWindow = usePopOutWindow('panic-control-controllers', simulatorTitle);
    const logWindow = usePopOutWindow('panic-control-log', logTitle);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && open && !dialog.open) {
            dialog.show();
        }
        if (dialog && !open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    function onDialogKeyDown(event: KeyboardEvent<HTMLDialogElement>): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            setOpen(false);
        }
    }

    const placement = position && {
        left: position.x,
        top: position.y,
        maxHeight: `calc(100vh - ${position.y + screenMargin}px)`,
    };

    return (
        <>
            <dialog
                ref={dialogRef}
                className={`devtools-dialog ${position ? 'devtools-placed' : ''}`}
                aria-labelledby="devtools-title"
                style={placement ?? undefined}
                onKeyDown={onDialogKeyDown}
            >
                <header className="devtools-header" {...headerHandlers}>
                    <button
                        type="button"
                        className="devtools-handle"
                        aria-label="Déplacer le mode développeur avec les flèches"
                        title="Glisser la barre de titre pour déplacer"
                        onKeyDown={onHandleKeyDown}
                    >
                        ⠿
                    </button>
                    <h2 id="devtools-title">🛠 Mode développeur</h2>
                    <LatencyBadge />
                    <button
                        type="button"
                        className="devtools-close"
                        aria-label="Fermer le mode développeur"
                        onClick={() => setOpen(false)}
                    >
                        ✕
                    </button>
                </header>

                <DevTabs tab={tab} onSelect={setTab} />
                <DevPanels tab={tab} simulatorWindow={simulatorWindow} logWindow={logWindow} />
            </dialog>

            {/* Outside the dialog, see InWindow */}
            <InWindow popOutWindow={simulatorWindow} title={simulatorTitle}>
                {(backButton) => <ControllerSimulator windowButton={backButton} />}
            </InWindow>
            <InWindow popOutWindow={logWindow} title={logTitle}>
                {(backButton) => <MessageLog windowButton={backButton} />}
            </InWindow>
        </>
    );
}
