import { createContext } from 'react';

/**
 * Counts the accounts that have been left on this run of the app (sign-out, or a switch to another account).
 * `useQuery` drops everything it loaded when this changes, so nothing of the previous person stays on screen.
 */
export const AccountContext = createContext(0);
