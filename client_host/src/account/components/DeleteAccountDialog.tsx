import { useId, useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccountApiError } from '../logic/accountApiError';
import { useAccount } from '../hooks/useAccount';

export default function DeleteAccountDialog(): JSX.Element {
    const { api, token, forget } = useAccount();
    const navigate = useNavigate();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const id = useId();

    function handleClosed(): void {
        setPassword('');
        setError(null);
        triggerRef.current?.focus();
    }

    async function confirm(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        if (token === null) {
            return;
        }

        setSending(true);
        setError(null);
        try {
            await api.deleteAccount(token, password);
            dialogRef.current?.close();
            forget();
            void navigate('/');
        } catch (e: unknown) {
            if (e instanceof AccountApiError && e.status === 401) {
                dialogRef.current?.close();
                forget('expired');
                return;
            }
            if (dialogRef.current?.open !== true) {
                return;
            }
            setError(e instanceof Error ? e.message : 'Something went wrong.');
        } finally {
            setSending(false);
        }
    }

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                className="account-button account-danger"
                onClick={() => dialogRef.current?.showModal()}
            >
                Delete account
            </button>
            <dialog
                ref={dialogRef}
                className="account-dialog"
                aria-labelledby={`${id}-title`}
                onClose={handleClosed}
                onCancel={(event) => {
                    if (sending) {
                        event.preventDefault();
                    }
                }}
            >
                <form onSubmit={(event) => void confirm(event)}>
                    <h2 id={`${id}-title`}>Delete your account?</h2>
                    <p>All your data is deleted. This cannot be undone.</p>
                    <div className="account-field">
                        <label htmlFor={`${id}-password`}>Password</label>
                        <input
                            id={`${id}-password`}
                            type="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                        />
                    </div>
                    <div role="alert">
                        {error !== null && <p className="account-error">{error}</p>}
                    </div>
                    <div className="account-actions">
                        <button
                            type="button"
                            className="account-button"
                            disabled={sending}
                            onClick={() => dialogRef.current?.close()}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="account-button account-danger"
                            disabled={sending}
                        >
                            {sending ? 'Deleting…' : 'Delete my account'}
                        </button>
                    </div>
                </form>
            </dialog>
        </>
    );
}
