// The addresses the links in our emails open: `mjeku://login` in a build, `https://<host>/login` in a browser.
import { createURL } from 'expo-linking';

/**
 * Two slashes, as listed under "Redirect URLs" in Supabase (docs/BACKEND.md, part 5). `createURL('/login')` alone gives
 * `mjeku:///login` in a build, and Supabase answers an address it doesn't know with the Site URL, without an error.
 */
export const emailLink = (screen: 'login' | 'reset-password') => createURL(`/${screen}`).replace(':///', '://');
