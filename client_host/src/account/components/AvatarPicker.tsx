import type { JSX } from 'react';
import type { AvatarId } from 'common/accounts';
import { avatarOptions } from '../logic/avatars';

interface AvatarPickerProps {
    value: AvatarId | null;
    disabled: boolean;
    onSelect: (avatar: AvatarId) => void;
}

export default function AvatarPicker({
    value,
    disabled,
    onSelect,
}: AvatarPickerProps): JSX.Element {
    return (
        <fieldset className="avatar-picker" disabled={disabled}>
            <legend>Choose your avatar</legend>
            <div className="avatar-grid">
                {avatarOptions.map((option) => (
                    <div key={option.id} className="avatar-option">
                        <input
                            type="radio"
                            name="avatar"
                            id={`avatar-choice-${option.id}`}
                            value={option.id}
                            checked={value === option.id}
                            onChange={() => onSelect(option.id)}
                        />
                        <label htmlFor={`avatar-choice-${option.id}`}>
                            <img src={option.url} alt="" width={48} height={48} />
                            <span>{option.label}</span>
                            <span className="avatar-check" aria-hidden="true">
                                ✓
                            </span>
                        </label>
                    </div>
                ))}
            </div>
        </fieldset>
    );
}
