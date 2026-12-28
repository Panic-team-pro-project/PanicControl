import { avatarIds } from 'common/accounts';
import type { AvatarId } from 'common/accounts';

export interface AvatarOption {
    id: AvatarId;
    label: string;
    url: string;
}

const avatarLabels: Record<AvatarId, string> = {
    'avatar-01': 'Blue circle',
    'avatar-02': 'Orange triangle',
    'avatar-03': 'Green square',
    'avatar-04': 'Yellow star',
    'avatar-05': 'Pink diamond',
    'avatar-06': 'Purple hexagon',
    'avatar-07': 'Red heart',
    'avatar-08': 'Teal cross',
};

export function avatarImageUrl(id: AvatarId): string {
    return `/avatars/${id}.svg`;
}

export const avatarOptions: AvatarOption[] = avatarIds.map((id) => ({
    id,
    label: avatarLabels[id],
    url: avatarImageUrl(id),
}));
