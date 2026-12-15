import type { JSX } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import Home from './home/HomePage';
import Console from './console/ConsolePage';
import Controller from './controller/ControllerPage';
import DevToolsProvider from './devtools/DevToolsProvider';

export default function App(): JSX.Element {
    return (
        <DevToolsProvider>
            <header className="navbar">
                <Link to="/" className="brand">
                    🎮 PanicControl
                </Link>
                <Link to="/" className="nav-link">
                    Home
                </Link>
            </header>

            <main className="container">
                <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/console" element={<Console />} />
                    <Route path="/controller" element={<Controller />} />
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
    );
}
