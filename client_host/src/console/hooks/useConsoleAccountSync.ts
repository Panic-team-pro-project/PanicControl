import { useEffect } from 'react';
import type { RefObject } from 'react';
import type { ConsoleSDK } from 'sdk';
import { useAccount } from '../../account/hooks/useAccount';

// Tells the server whether the console is signed in, so the host's controller can reach the
// favourite and leaderboard buttons of the catalogue cards.
export function useConsoleAccountSync(
    sdkRef: RefObject<ConsoleSDK | null>,
    roomCode: string,
): void {
    const { status } = useAccount();

    useEffect(() => {
        if (roomCode === '' || status === 'loading') {
            return;
        }
        sdkRef.current?.setAccountSignedIn(status === 'signedIn');
    }, [sdkRef, roomCode, status]);
}
