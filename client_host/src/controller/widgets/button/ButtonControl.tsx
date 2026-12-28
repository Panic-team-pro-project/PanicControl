import type { JSX } from 'react';
import type { ButtonSpec, ControllerActionMap } from 'sdk';
import './ButtonControl.css';

interface ButtonControlProps {
    spec: ButtonSpec;
    onAction: (data: ControllerActionMap['button']) => void;
    disabled?: boolean;
}

export function ButtonControl({ spec, onAction, disabled }: ButtonControlProps): JSX.Element {
    return (
        <button
            type="button"
            className="button-control"
            disabled={disabled ?? false}
            onClick={() => onAction({ id: spec.id })}
        >
            {spec.label}
        </button>
    );
}
