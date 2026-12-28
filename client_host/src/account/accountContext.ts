import { createContext } from 'react';
import type { AccountContextValue } from './account.types';

export const AccountContext = createContext<AccountContextValue | null>(null);
