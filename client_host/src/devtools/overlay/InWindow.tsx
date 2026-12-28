import type { JSX } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { PopOutWindow } from './overlay.types';

export default function InWindow({
    popOutWindow,
    title,
    children,
}: {
    popOutWindow: PopOutWindow;
    title: string;
    children: (backButton: ReactNode) => ReactNode;
}): JSX.Element | null {
    const { popOut, close } = popOutWindow;
    if (!popOut) return null;

    return createPortal(
        <div className="devtools devtools-popout">
            <h1>{title}</h1>
            {children(
                <button type="button" className="devtools-secondary" onClick={close}>
                    Ramener dans la page
                </button>,
            )}
        </div>,
        popOut.container,
    );
}
