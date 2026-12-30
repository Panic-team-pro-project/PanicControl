import type { JSX } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import AuthForm from './components/AuthForm';
import { safeReturnTo } from './logic/returnTo';
import { useAccount } from './hooks/useAccount';
import { useFocusHeading } from './hooks/useFocusHeading';
import './styles/account.css';

export default function RegisterPage(): JSX.Element {
    const { status } = useAccount();
    const heading = useFocusHeading();
    const [params] = useSearchParams();
    const returnTo = safeReturnTo(params.get('returnTo'));
    const crossLink = returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : '/login';

    if (status === 'signedIn') {
        return <Navigate to={returnTo ?? '/profile'} replace />;
    }

    return (
        <section className="account-page">
            <h1 ref={heading} tabIndex={-1}>
                Create your account
            </h1>
            <AuthForm mode="register" />
            <p>
                Already registered? <Link to={crossLink}>Sign in</Link>
            </p>
        </section>
    );
}
