import { useId, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useAccount } from '../hooks/useAccount';

interface AuthFormProps {
    mode: 'login' | 'register';
}

export default function AuthForm({ mode }: AuthFormProps): JSX.Element {
    const { api, signIn } = useAccount();
    const [nickname, setNickname] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const id = useId();
    const isRegister = mode === 'register';

    async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        setSending(true);
        setError(null);
        try {
            const auth = isRegister
                ? await api.register(nickname, password)
                : await api.login(nickname, password);
            signIn(auth);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Something went wrong.');
            setSending(false);
        }
    }

    return (
        <form className="account-form" onSubmit={(event) => void submit(event)}>
            <div className="account-field">
                <label htmlFor={`${id}-nickname`}>Nickname</label>
                <input
                    id={`${id}-nickname`}
                    type="text"
                    autoComplete="username"
                    maxLength={20}
                    required
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                />
            </div>
            <div className="account-field">
                <label htmlFor={`${id}-password`}>Password</label>
                <input
                    id={`${id}-password`}
                    type="password"
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    required
                    aria-describedby={isRegister ? `${id}-hint` : undefined}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                />
                {isRegister && (
                    <p id={`${id}-hint`} className="account-hint">
                        At least 8 characters, with a letter and a digit.
                    </p>
                )}
            </div>
            <div role="alert">{error !== null && <p className="account-error">{error}</p>}</div>
            <button type="submit" className="neon-button account-submit" disabled={sending}>
                {sending
                    ? isRegister
                        ? 'Creating account…'
                        : 'Signing in…'
                    : isRegister
                      ? 'Create account'
                      : 'Sign in'}
            </button>
        </form>
    );
}
