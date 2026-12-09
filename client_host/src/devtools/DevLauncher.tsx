import type { JSX } from 'react';

interface DevLauncherProps {
    open: boolean;
    controllerCount: number;
    onOpen: () => void;
}

export default function DevLauncher({
    open,
    controllerCount,
    onOpen,
}: DevLauncherProps): JSX.Element {
    return (
        <button
            type="button"
            className="devtools-launcher"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={onOpen}
        >
            🛠 Dev
            {controllerCount > 0 && (
                <span className="devtools-count">
                    {controllerCount}
                    <span className="devtools-sr-only"> manettes virtuelles</span>
                </span>
            )}
        </button>
    );
}
