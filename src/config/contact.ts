// How a pharmacy or doctor reaches the administrator when only a person can help, for example after a suspension.
// MISSING until the team decides on an address: set EXPO_PUBLIC_ADMIN_EMAIL (.env.local, and the EAS environments).
// With a real server nothing made up may stand in for it: the app then only says what happens next.
export const ADMIN_EMAIL = process.env.EXPO_PUBLIC_ADMIN_EMAIL?.trim() ?? '';

/** Only shown, never written to: `.test` can never be a real address. The demo has no administrator behind it. */
export const DEMO_CONTACT = process.env.EXPO_PUBLIC_DATA_SOURCE === 'supabase' ? '' : 'administratori@shembull.test';
