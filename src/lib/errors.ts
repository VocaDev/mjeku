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

export type Attempt<T> =
  | { ok: true; value: Exclude<T, 'not-allowed'> }
  | ({ ok: false } & Failure);

/** Some writes answer "not allowed" instead of throwing: `'not-allowed'` or `{ ok: false, reason: 'not-allowed' }`. */
function refused(value: unknown) {
  if (value === 'not-allowed') return true;
  if (typeof value !== 'object' || value === null) return false;
  const answer = value as { ok?: unknown; reason?: unknown };
  return answer.ok === false && answer.reason === 'not-allowed';
}

/**
 * Runs a write and never throws. Other refusals (`'no-stock'`, `{ ok: false, reason: 'slot-taken' }`) come back in
 * `value`, because what to say about them depends on the screen.
 */
export async function attempt<T>(write: () => Promise<T>): Promise<Attempt<T>> {
  try {
    const value = await write();
    if (refused(value)) return { ok: false, code: 'not-allowed', message: errorMessage('not-allowed') };
    return { ok: true, value: value as Exclude<T, 'not-allowed'> };
  } catch (error) {
    return { ok: false, ...toFailure(error) };
  }
}
