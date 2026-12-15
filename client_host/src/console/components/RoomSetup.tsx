import type { JSX, RefObject } from 'react';
import { Link } from 'react-router-dom';

interface RoomSetupProps {
    titleRef: RefObject<HTMLHeadingElement | null>;
    busy: boolean;
    onCreateRoom: () => void;
}

export default function RoomSetup({ titleRef, busy, onCreateRoom }: RoomSetupProps): JSX.Element {
    return (
        <section className="console-loading" aria-labelledby="console-title">
            <h1 ref={titleRef} tabIndex={-1} id="console-title">
                Console PanicControl
            </h1>

            {busy ? (
                <p>Connexion au salon en cours...</p>
            ) : (
                <>
                    <p>Aucun salon actif. Créez un salon pour lancer une partie.</p>
                    <button type="button" className="neon-button" onClick={onCreateRoom}>
                        Créer le salon
                    </button>
                </>
            )}

            <Link to="/" className="console-back">
                Retour à l'accueil
            </Link>
        </section>
    );
}
