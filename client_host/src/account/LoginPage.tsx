import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import AuthForm from './components/AuthForm';
import { safeReturnTo } from './logic/returnTo';
import { useAccount } from './hooks/useAccount';
import { useFocusHeading } from './hooks/useFocusHeading';
import './styles/account.css';

export default function LoginPage(): JSX.Element {
    const { status, sessionExpired, clearSessionExpired } = useAccount();
    const heading = useFocusHeading();
    const [params] = useSearchParams();
    const returnTo = safeReturnTo(params.get('returnTo'));
    const crossLink = returnTo ? `/register?returnTo=${encodeURIComponent(returnTo)}` : '/register';
    const [expiredNotice] = useState(sessionExpired);

    useEffect(() => {
        clearSessionExpired();
    }, [clearSessionExpired]);

    if (status === 'signedIn') {
        return <Navigate to={returnTo ?? '/profile'} replace />;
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
                No account yet? <Link to={crossLink}>Create one</Link>
            </p>
        </section>
    );
}
