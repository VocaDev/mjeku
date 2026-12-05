import type { VerificationKind } from '@/data/api';

/** The key a waiting approve or refuse carries in Toast.tsx, so the queue hides that request until the write is done. */
export const verificationKey = (kind: VerificationKind, id: string) => `admin-verification:${kind}:${id}`;
