import { useState } from 'react';
import type { ReactNode, SubmitEvent } from 'react';
import { useDevTools } from '../devToolsContext';
import { nextBotName, normalizeRoomCode } from './virtualControllers';
import VirtualPhone from './VirtualPhone';

// `windowButton` opens or closes the separate window showing the controllers
export default function ControllerSimulator({ windowButton }: { windowButton?: ReactNode }) {
    const { consoleRoom, simulator } = useDevTools();
    const { controllers, add, removeAll } = simulator;
    const [roomInput, setRoomInput] = useState(consoleRoom ?? '');
    const [seenConsoleRoom, setSeenConsoleRoom] = useState(consoleRoom);
    if (consoleRoom !== seenConsoleRoom) {
        setSeenConsoleRoom(consoleRoom);
        if (consoleRoom) setRoomInput(consoleRoom);
    }
    const [name, setName] = useState('');

    const targetRoom = normalizeRoomCode(roomInput);
    const placeholderName = nextBotName(controllers.map((c) => c.name));

    function handleAdd(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!targetRoom) return;
        add(name.trim() || placeholderName, targetRoom);
        setName('');
    }

    return (
        <div className="devtools-simulator">
            <form className="devtools-toolbar" onSubmit={handleAdd}>
                <div className="devtools-field">
                    <label htmlFor="devtools-room">Code du salon</label>
                    <input
                        id="devtools-room"
                        type="text"
                        maxLength={8}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="ABC123"
                        value={roomInput}
                        onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                    />
                </div>
                <div className="devtools-field">
                    <label htmlFor="devtools-name">Pseudo</label>
                    <input
                        id="devtools-name"
                        type="text"
                        maxLength={15}
                        autoComplete="off"
                        placeholder={placeholderName}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </div>
                <button type="submit" disabled={!targetRoom}>
                    Ajouter une manette virtuelle
                </button>
                <button
                    type="button"
                    className="devtools-secondary"
                    disabled={controllers.length === 0}
                    onClick={removeAll}
                >
                    Tout retirer
                </button>
                {windowButton}
            </form>

            <p className="devtools-note" aria-live="polite">
                {targetRoom ? (
                    <>
                        Salon visé : <strong>{targetRoom}</strong>
                        {targetRoom === consoleRoom && ' (celui de cette page)'}
                    </>
                ) : (
                    'Aucun salon : crée-en un sur la page console ou saisis un code.'
                )}
            </p>

            {controllers.length === 0 ? (
                <p className="devtools-empty">
                    Aucune manette virtuelle. Chacune rejoint le salon comme un vrai téléphone et
                    compte dans la limite de joueurs.
                </p>
            ) : (
                <ul className="devtools-grid">
                    {controllers.map((controller) => (
                        <VirtualPhone key={controller.id} controller={controller} />
                    ))}
                </ul>
            )}
        </div>
    );
}
