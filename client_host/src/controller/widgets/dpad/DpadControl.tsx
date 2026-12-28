import type { JSX } from 'react';
import { dpadButtons } from '../../logic/controllerUi';
import type { ControllerActionMap, DpadSpec } from 'sdk';
import './DpadControl.css';

interface DpadControlProps {
    spec: DpadSpec;
    onAction: (data: ControllerActionMap['dpad']) => void;
    disabled?: boolean;
}

export function DpadControl({ spec, onAction, disabled }: DpadControlProps): JSX.Element {
    return (
        <div
            className="dpad-control"
            role="group"
            aria-label={spec.label ?? 'Croix directionnelle'}
        >
            {dpadButtons.map(({ direction, label, glyph }) => (
                <button
                    key={direction}
                    type="button"
                    className={`dpad-control-button dpad-control-${direction}`}
                    aria-label={label}
                    disabled={disabled ?? false}
                    onClick={() => onAction({ id: spec.id, direction })}
                >
                    <span aria-hidden="true">{glyph}</span>
                </button>
            ))}
        </div>
    );
}
