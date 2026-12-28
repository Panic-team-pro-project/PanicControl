import type { JSX } from 'react';
import { useState } from 'react';
import type { ControllerSDK } from 'sdk';
import './MultipleChoiceControls.css';

interface MultipleChoiceControlsProps {
    id: string;
    question: string;
    options: string[];
    sdk: ControllerSDK<{ choice: { id: string; answer: string } }>;
    disabled?: boolean;
}

export function MultipleChoiceControls({
    id,
    question,
    options,
    sdk,
    disabled = false,
}: MultipleChoiceControlsProps): JSX.Element {
    const [selectedAnswer, setSelectedAnswer] = useState('');
    const [sent, setSent] = useState(false);

    const handleSubmit = () => {
        if (!selectedAnswer || disabled || sent) return;

        sdk.sendAction('choice', {
            id,
            answer: selectedAnswer,
        });

        setSent(true);
    };

    return (
        <section className="multiple-choice-controls">
            <header className="multiple-choice-question">
                <h2>{question}</h2>
            </header>

            <div className="multiple-choice-options">
                {options.map((option, index) => (
                    <button
                        key={index}
                        type="button"
                        className={`multiple-choice-option ${
                            selectedAnswer === option ? 'selected' : ''
                        }`}
                        onClick={() => setSelectedAnswer(option)}
                        disabled={disabled || sent}
                    >
                        <span className="option-letter">{String.fromCharCode(65 + index)}</span>

                        <span className="option-text">{option}</span>

                        {selectedAnswer === option && <span className="option-check">✓</span>}
                    </button>
                ))}
            </div>

            {!sent && (
                <button
                    className="primary-button"
                    type="button"
                    onClick={handleSubmit}
                    disabled={disabled || !selectedAnswer}
                    hidden={disabled || !selectedAnswer}
                >
                    ENVOYER
                </button>
            )}

            {sent && <p className="text-answer-success">Ta réponse a bien été envoyée !</p>}
        </section>
    );
}
