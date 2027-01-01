// Saved medicines ("Barnat e mia") for the screens: the list of the signed-in patient and the save / remove action.
import { openLogin } from '@/auth/gate';
import { usePatient } from '@/auth/AuthContext';
import { listSavedMedicines, setSavedMedicine, type SavedMedicine } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/** The signed-in patient's saved medicines. Empty for a guest. Refreshes whenever the data changes. */
export function useSavedMedicines() {
  const patient = usePatient();
  const patientId = patient?.id;
  const query = useQuery(async () => ({
    patientId,
    items: patientId ? await listSavedMedicines() : [],
  }), [patientId]);
  // Never show the previous account's list for a moment after the account changes.
  const current = query.data?.patientId === patientId ? query.data : undefined;
  const items: SavedMedicine[] = current?.items ?? [];
  return { items, ids: new Set(items.map((item) => item.medId)), loaded: !!current, failure: query.failure, refresh: query.refresh };
}

/**
 * Saves a medicine or removes it. A guest goes to the login screen first ("Hyr për të ruajtur barnat") and, after
 * signing in, lands on the info sheet of that medicine, which saves it (`save=1`). Returns what happened.
 */
export async function toggleSaved(
  signedIn: boolean,
  medId: string,
  saved: boolean,
): Promise<'login' | 'saved' | 'removed'> {
  if (!signedIn) {
    openLogin('save', { pathname: '/patient/medicine-info', params: { id: medId, save: '1' } });
    return 'login';
  }
  const result = await setSavedMedicine(medId, !saved);
  if (result !== 'ok') throw new Error('not-saved');
  return saved ? 'removed' : 'saved';
}
