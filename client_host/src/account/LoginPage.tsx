import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, Navigate } from 'react-router-dom';
import AuthForm from './components/AuthForm';
import { useAccount } from './hooks/useAccount';
import { useFocusHeading } from './hooks/useFocusHeading';
import './styles/account.css';

export default function LoginPage(): JSX.Element {
    const { status, sessionExpired, clearSessionExpired } = useAccount();
    const heading = useFocusHeading();
    // The notice is shown once: kept for this visit, cleared in the provider right away.
    const [expiredNotice] = useState(sessionExpired);

    useEffect(() => {
        clearSessionExpired();
    }, [clearSessionExpired]);

    if (status === 'signedIn') {
        return <Navigate to="/profile" replace />;
    }

    return (
        <section className="account-page">
            <h1 ref={heading} tabIndex={-1}>
                Sign in
            </h1>
            <div role="status">
                {expiredNotice && <p>Your session has expired. Please sign in again.</p>}
            </div>
            <AuthForm mode="login" />
            <p>
                No account yet? <Link to="/register">Create one</Link>
            </p>
        </section>
    );
}
