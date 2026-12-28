import type { JSX } from 'react';
import { Navigate } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import DeleteAccountDialog from './components/DeleteAccountDialog';
import AvatarPicker from './components/AvatarPicker';
import PlayerAchievements from './components/PlayerAchievements';
import FavoriteGames from './components/FavoriteGames';
import MatchHistory from './components/MatchHistory';
import PlayerStats from './components/PlayerStats';
import { useAccount } from './hooks/useAccount';
import { useFocusHeading } from './hooks/useFocusHeading';
import { useProfile } from './hooks/useProfile';
import { avatarImageUrl, avatarOptions } from './logic/avatars';
import './styles/account.css';

export default function ProfilePage(): JSX.Element | null {
    const { status, user, signOut } = useAccount();
    const profile = useProfile();
    const heading = useFocusHeading(status === 'signedIn' && user !== null);

    if (status === 'loading') {
        return null;
    }
    if (status === 'guest' || user === null) {
        return <Navigate to="/login" replace />;
    }

    const current = avatarOptions.find((option) => option.id === user.avatar);

    return (
        <section className="account-page">
            <div className="profile-header">
                {user.avatar === null ? (
                    <UserRound className="profile-avatar" aria-hidden="true" />
                ) : (
                    <img
                        className="profile-avatar"
                        src={avatarImageUrl(user.avatar)}
                        alt={current?.label ?? ''}
                    />
                )}
                <h1 ref={heading} tabIndex={-1}>
                    {user.nickname}
                </h1>
            </div>
            <AvatarPicker
                value={user.avatar}
                disabled={profile.pending}
                onSelect={(avatar) => void profile.selectAvatar(avatar)}
            />
            <h2>Favourite games</h2>
            <FavoriteGames
                games={profile.games}
                error={profile.gamesError}
                favorites={user.favoriteGames}
                disabled={profile.pending}
                onToggle={(game, favorite) => void profile.toggleFavorite(game, favorite)}
            />
            <h2>Statistics</h2>
            <PlayerStats stats={user.stats} games={profile.games} />
            <h2>Achievements</h2>
            <PlayerAchievements games={profile.games} achievements={user.achievements} />
            <h2>Match history</h2>
            <MatchHistory history={user.history} games={profile.games} />
            <div aria-live="polite" className="account-status">
                {profile.message}
            </div>
            <div role="alert">
                {profile.error !== null && <p className="account-error">{profile.error}</p>}
            </div>
            <div className="account-actions">
                <button type="button" className="account-button" onClick={() => void signOut()}>
                    Sign out
                </button>
                <DeleteAccountDialog />
            </div>
        </section>
    );
}
