import type { JSX } from 'react';
import type { ReactNode } from 'react';
import type { PopOutWindow } from './overlay.types';

export default function InPage({
    popOutWindow,
    notice,
    children,
}: {
    popOutWindow: PopOutWindow;
    notice: string;
    children: (openButton: ReactNode) => ReactNode;
}): JSX.Element {
    const { popOut, blocked, open, close } = popOutWindow;

    if (popOut) {
        return (
            <div className="devtools-empty">
                <p>{notice}</p>
                <div className="devtools-toolbar">
                    <button type="button" onClick={() => popOut.win.focus()}>
                        Afficher la fenêtre
                    </button>
                    <button type="button" className="devtools-secondary" onClick={close}>
                        Ramener ici
                    </button>
                </div>
            </div>
        );
    }

    return (
        <>
            {children(
                <button type="button" className="devtools-secondary" onClick={open}>
                    ⧉ Ouvrir dans une fenêtre
                </button>,
            )}
            {blocked && (
                <p className="devtools-error" role="alert">
                    Le navigateur a bloqué la fenêtre. Autorise les fenêtres pop-up pour ce site,
                    puis réessaie.
                </p>
            )}
        </>
    );
}
