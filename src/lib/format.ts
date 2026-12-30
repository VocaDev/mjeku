const DAYS = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
const MONTHS = ['jan', 'shk', 'mar', 'pri', 'maj', 'qer', 'kor', 'gus', 'sht', 'tet', 'nën', 'dhj'];

const pad = (n: number) => String(n).padStart(2, '0');

export const hhmm = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** "E premte, 6 nën" */
export const dayLabel = (t: number) => {
  const d = new Date(t);
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

/** "Sot" / "Nesër" / "E hënë" */
/** "27.12.2026", for what can be from another year. */
export const fullDate = (time: number) => {
  const date = new Date(time);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
};

export const relativeDay = (dayStart: number, today: number) => {
  const diff = Math.round((dayStart - today) / 86_400_000);
  if (diff === 0) return 'Sot';
  if (diff === 1) return 'Nesër';
  return DAYS[new Date(dayStart).getDay()];
};

export const timeAgo = (t: number) => {
  const min = Math.floor((Date.now() - t) / 60_000);
  if (min < 1) return 'tani';
  if (min < 60) return `para ${min} min`;
  const h = Math.floor(min / 60);
  return h === 1 ? 'para 1 ore' : h < 48 ? `para ${h} orësh` : `para ${Math.floor(h / 24)} ditësh`;
};

/** How many appointments can still be booked: "1 termin i lirë", "5 termine të lira". A slot is not an hour. */
export const freeSlotsLabel = (n: number) => (n === 1 ? '1 termin i lirë' : `${n} termine të lira`);
/** "1 e lirë", "13 të lira": hours, which are feminine. */
export const freeCount = (n: number) => (n === 1 ? '1 e lirë' : `${n} të lira`);

export const km = (n: number) => `${n.toFixed(1).replace('.', ',')} km`;

/** "Arbër Demo" -> "Arbër D." (what a pharmacy or doctor sees) */
export const shortName = (name: string) => {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${last[0]}.` : first;
};

export const firstName = (name: string) => name.replace(/^(Dr\.|Farm\.)\s*/, '').split(/\s+/)[0];

export const greeting = () => {
  const h = new Date().getHours();
  if (h < 11) return 'Mirëmëngjes';
  if (h < 18) return 'Mirëdita';
  return 'Mirëmbrëma';
};

/** Time left until a deadline: "1 orë e 12 min", "45 min". */
export const timeLeft = (ms: number) => {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} orë e ${m} min` : `${h} orë`;
};

/** Minutes after midnight as "09:30" (540 -> "09:00"). */
export const minutesLabel = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
