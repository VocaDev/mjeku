// How a pharmacy or doctor reaches the administrator when only a person can help, for example after a suspension.
// MISSING until the team decides on an address: set EXPO_PUBLIC_ADMIN_EMAIL (.env.local, and the EAS environments).
// While it is empty the app says that there is no contact yet. Never put a made-up address here.
export const ADMIN_EMAIL = process.env.EXPO_PUBLIC_ADMIN_EMAIL?.trim() ?? '';
