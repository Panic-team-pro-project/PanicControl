import type { JSX } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import Home from './home/HomePage';
import Console from './console/ConsolePage';
import Controller from './controller/ControllerPage';
import DevToolsProvider from './devtools/DevToolsProvider';
import AccountProvider from './account/AccountProvider';
import AccountNavLinks from './account/components/AccountNavLinks';
import LoginPage from './account/LoginPage';
import RegisterPage from './account/RegisterPage';
import ProfilePage from './account/ProfilePage';

export default function App(): JSX.Element {
    return (
        <AccountProvider>
            <DevToolsProvider>
                <header className="navbar">
                    <Link to="/" className="brand">
                        🎮 PanicControl
                    </Link>
                    <Link to="/" className="nav-link">
                        Home
                    </Link>
                    <AccountNavLinks />
                </header>

                <main className="container">
                    <Routes>
                        <Route path="/" element={<Home />} />
                        <Route path="/console" element={<Console />} />
                        <Route path="/controller" element={<Controller />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/profile" element={<ProfilePage />} />
                        <Route
                            path="*"
                            element={
                                <section className="page">
                                    <h1>404 - Page not found</h1>
                                    <Link className="button" to="/">
                                        Back to home
                                    </Link>
                                </section>
                            }
                        />
                    </Routes>
                </main>
            </DevToolsProvider>
        </AccountProvider>
    );
}
