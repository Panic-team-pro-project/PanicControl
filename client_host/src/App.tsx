import { Routes, Route, Link } from 'react-router-dom';
import Home from './pages/Home';
import Console from './pages/Console';
import Controller from './pages/Controller';
import DevToolsProvider from './devtools/DevToolsProvider';
import BasicController from './pages/BasicController';

export default function App() {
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
                    <Route path="/basic" element={<BasicController />} />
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
