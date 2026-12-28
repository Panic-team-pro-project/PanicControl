import { useEffect, useRef } from 'react';
import type { JSX } from 'react';
import LeaderboardTable from '../../account/components/LeaderboardTable';
import { useLeaderboard } from '../../account/hooks/useLeaderboard';

export default function LeaderboardDialog({
    game,
    open,
    onClose,
}: {
    game: { id: string; name: string };
    open: boolean;
    onClose: () => void;
}): JSX.Element {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const { data, error, loading } = useLeaderboard(game.id, open);
    const titleId = `leaderboard-title-${game.id}`;

    useEffect(() => {
        const dialog = dialogRef.current;

        if (dialog === null) {
            return;
        }
        if (open && !dialog.open) {
            dialog.showModal();
        }
        if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            className="leaderboard-dialog"
            aria-labelledby={titleId}
            onClose={onClose}
        >
            <h2 id={titleId}>Leaderboard — {game.name}</h2>
            <div aria-live="polite" className="account-status">
                {loading ? 'Loading leaderboard…' : ''}
            </div>
            <div role="alert">{error !== null && <p className="account-error">{error}</p>}</div>
            {open && data !== null && <LeaderboardTable response={data} />}
            <button type="button" className="leaderboard-dialog-close" onClick={onClose}>
                Close
            </button>
        </dialog>
    );
}
