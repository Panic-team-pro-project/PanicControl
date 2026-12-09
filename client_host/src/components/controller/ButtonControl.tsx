import type { ButtonSpec, ControllerActionMap } from 'sdk';
import '../../css/ButtonControl.css';

interface ButtonControlProps {
    spec: ButtonSpec;
    onAction: (data: ControllerActionMap['button']) => void;
    disabled?: boolean;
}

export function ButtonControl({ spec, onAction, disabled }: ButtonControlProps) {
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
