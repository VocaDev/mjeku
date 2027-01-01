// Small texts that repeat on many screens.

/** "350 m", "1,3 km", never broken over two lines. Under a kilometre it is rounded to 50 m: the phone doesn't know better. */
export function distanceLabel(km: number): string {
  if (km < 0.975) return `${Math.max(50, Math.round(km * 20) * 50)}\u00a0m`;
  return `${km.toFixed(1).replace('.', ',').replace(',0', '')}\u00a0km`;
}

/** "Barnatorja Ibri" -> "Ibri", for a button or a title: "Rezervo te Ibri". */
export const shortPharmacy = (name: string) => name.replace(/^barnatorja\s+/i, '').trim() || name;

/**
 * Whether the medicine needs a prescription, in words. "Unknown" comes with the official catalogue (`rxKnown: false`): then
 * never say "pa recetë".
 */
export function rxLabel(medicine: { rx: boolean; rxKnown?: boolean }): string {
  if (medicine.rxKnown === false) return 'Pyet farmacistin nëse duhet recetë';
  return medicine.rx ? 'Me recetë' : 'Pa recetë';
}
