// Favourite pharmacies ("Barnatoret e mia") of the signed-in patient.
import { usePatient } from '@/auth/AuthContext';
import { getPharmacy, listFavorites } from '@/data/api';
import { useQuery } from '@/lib/useApi';

/** Newest first. Empty for a guest. One that is no longer public is left out. */
export function useFavoritePharmacies() {
  const patientId = usePatient()?.id;
  const { data, failure, refresh } = useQuery(async () => {
    if (!patientId) return [];
    const favorites = (await listFavorites()).filter((item) => item.kind === 'pharmacy');
    const found = await Promise.all(favorites.map((item) => getPharmacy(item.targetId)));
    return found.filter((pharmacy) => pharmacy !== null);
  }, [patientId]);
  return { pharmacies: data ?? [], loaded: !!data, failure, refresh };
}
