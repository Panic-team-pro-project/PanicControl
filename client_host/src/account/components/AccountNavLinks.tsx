import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../hooks/useAccount';

export default function AccountNavLinks(): JSX.Element | null {
    const { status, user } = useAccount();

    if (status === 'loading') {
        return null;
    }
    if (status === 'signedIn') {
        return (
            <Link to="/profile" className="nav-link">
                Profile{user === null ? '' : ` (${user.nickname})`}
            </Link>
        );
    }

    return (
        <>
            <Link to="/login" className="nav-link">
                Sign in
            </Link>
            <Link to="/register" className="nav-link">
                Create account
            </Link>
        </>
    );
}
