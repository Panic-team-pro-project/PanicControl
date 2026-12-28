import type { JSX } from 'react';
import { Link } from 'react-router-dom';

export default function HostLogo(): JSX.Element {
    return (
        <Link to="/" className="host-logo">
            <span className="logo-icon" aria-hidden="true">
                P
            </span>
            PANIC<span>CONTROL</span>
        </Link>
    );
}
