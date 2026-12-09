import type { JSX } from 'react';

const steps = [
    { title: 'Create a room', text: 'Start your multiplayer session.' },
    { title: 'Connect your phones', text: 'Scan the QR code to join.' },
    { title: 'Choose a game', text: 'Play together on one screen.' },
];

export default function HomeFeatures(): JSX.Element {
    return (
        <div className="hero-features">
            {steps.map((step, index) => (
                <div key={step.title}>
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <strong>{step.title}</strong>
                    <p>{step.text}</p>
                </div>
            ))}
        </div>
    );
}
