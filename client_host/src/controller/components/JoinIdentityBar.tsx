import type { JSX } from 'react';
import { avatarImageUrl } from '../../account/logic/avatars';
import type { JoinIdentity } from '../controller.types';

interface JoinIdentityBarProps {
    identity: JoinIdentity;
    signedIn: boolean;
    disabled: boolean;
    onPlayAsGuestChange: (value: boolean) => void;
}

export function JoinIdentityBar({
    identity,
    signedIn,
    disabled,
    onPlayAsGuestChange,
}: JoinIdentityBarProps): JSX.Element | null {
    if (identity.mode === 'account') {
        return (
            <div className="join-identity">
                {identity.avatar && (
                    <img
                        className="join-identity-avatar"
                        src={avatarImageUrl(identity.avatar)}
                        alt=""
                        width={48}
                        height={48}
                    />
                )}
                <p id="join-identity-text">
                    Connecté en tant que <strong>{identity.lockedName}</strong>
                </p>
                <button
                    className="secondary-button"
                    type="button"
                    disabled={disabled}
                    onClick={() => onPlayAsGuestChange(true)}
                >
                    Jouer en invité
                </button>
            </div>
        );
    }

    if (identity.mode === 'guest' && signedIn) {
        return (
            <div className="join-identity">
                <button
                    className="secondary-button"
                    type="button"
                    disabled={disabled}
                    onClick={() => onPlayAsGuestChange(false)}
                >
                    Utiliser mon compte
                </button>
            </div>
        );
    }

    return null;
}
