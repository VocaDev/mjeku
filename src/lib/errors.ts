// Turns whatever a data call throws or refuses into a code and a sentence for the person. See docs/GABIMET.md.
// No React here, so plain node can load it.
import { DataError, type DataErrorCode } from '@/data/data-contract';

export type Failure = { code: DataErrorCode; message: string };

/** The Albanian sentence for an error code. */
export const errorMessage = (code: DataErrorCode) => new DataError(code).message;

/** Anything thrown, as a code and a sentence. What is not a `DataError` is `unknown`, never a technical message. */
export function toFailure(error: unknown): Failure {
  if (error instanceof DataError) return { code: error.code, message: error.message };
  return { code: 'unknown', message: errorMessage('unknown') };
}

/** Answers that mean the server refused, for a reason the person can be told without knowing the screen. */
const REFUSALS = ['not-allowed', 'too-many-attempts', 'code-blocked'] as const satisfies DataErrorCode[];
type Refusal = (typeof REFUSALS)[number];

export type Attempt<T> =
  | { ok: true; value: Exclude<T, Refusal> }
  | ({ ok: false } & Failure);

/** Some writes answer with a refusal instead of throwing: `'not-allowed'` or `{ ok: false, reason: 'not-allowed' }`. */
function refusal(value: unknown): Refusal | undefined {
  let reason = value;
  if (typeof value === 'object' && value !== null) {
    const answer = value as { ok?: unknown; reason?: unknown };
    reason = answer.ok === false ? answer.reason : undefined;
  }
  return REFUSALS.find((code) => code === reason);
}

/**
 * Runs a write and never throws. Other refusals (`'no-stock'`, `{ ok: false, reason: 'slot-taken' }`) come back in
 * `value`, because what to say about them depends on the screen.
 */
export async function attempt<T>(write: () => Promise<T>): Promise<Attempt<T>> {
  try {
    const value = await write();
    const code = refusal(value);
    if (code) return { ok: false, code, message: errorMessage(code) };
    return { ok: true, value: value as Exclude<T, Refusal> };
  } catch (error) {
    return { ok: false, ...toFailure(error) };
  }
}
