import { useContext } from 'react';
import { AccountContext } from '../accountContext';
import type { AccountContextValue } from '../account.types';

export function useAccount(): AccountContextValue {
    const value = useContext(AccountContext);
    if (value === null) {
        throw new Error('useAccount must be used inside an AccountProvider.');
    }

    return value;
}
