import type { JSX } from 'react';
import { Link, Navigate } from 'react-router-dom';
import AuthForm from './components/AuthForm';
import { useAccount } from './hooks/useAccount';
import { useFocusHeading } from './hooks/useFocusHeading';
import './styles/account.css';

export default function RegisterPage(): JSX.Element {
    const { status } = useAccount();
    const heading = useFocusHeading();

    if (status === 'signedIn') {
        return <Navigate to="/profile" replace />;
    }

    return (
        <section className="account-page">
            <h1 ref={heading} tabIndex={-1}>
                Create your account
            </h1>
            <AuthForm mode="register" />
            <p>
                Already registered? <Link to="/login">Sign in</Link>
            </p>
        </section>
    );
}
