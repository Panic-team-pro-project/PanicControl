import type { JSX } from 'react';
import { useState } from 'react';
import type { ControllerSDK } from 'sdk';
import './TextAnswerControls.css';

interface TextAnswerControlsProps {
    id: string;
    question: string;
    sdk: ControllerSDK<{ text: { id: string; answer: string } }>;
    characterLimit?: number;
    disabled?: boolean;
}

export function TextAnswerControls({
    id,
    question,
    sdk,
    characterLimit = 75,
    disabled = false,
}: TextAnswerControlsProps): JSX.Element {
    const [answer, setAnswer] = useState('');
    const [sent, setSent] = useState(false);

    const handleSubmit = () => {
        const trimmedAnswer = answer.trim();

        if (!trimmedAnswer || disabled) return;

        sdk.sendAction('text', {
            id,
            answer: trimmedAnswer,
        });

        setSent(true);
        setAnswer('');
    };

    return (
        <section className="text-answer-controls">
            <header className="text-answer-question">
                <h2>{question}</h2>
            </header>

            <div className="text-answer-input-container" hidden={disabled || sent}>
                <label htmlFor={`player-answer-${id}`}>Ta réponse</label>

                <input
                    id={`player-answer-${id}`}
                    value={answer}
                    onChange={(e) => {
                        setAnswer(e.target.value);
                        setSent(false);
                    }}
                    placeholder="Écris ta réponse ici..."
                    disabled={disabled || sent}
                    maxLength={characterLimit}
                />

                <span className="text-answer-counter">
                    {answer.length}/{characterLimit}
                </span>
            </div>

            <button
                className="primary-button"
                type="submit"
                onClick={handleSubmit}
                disabled={disabled || !answer.trim() || sent}
                hidden={disabled || sent}
            >
                {sent ? 'ENVOYÉ ✓' : 'ENVOYER'}
            </button>

            {sent && <p className="text-answer-success">Ta réponse a bien été envoyée !</p>}
        </section>
    );
}
