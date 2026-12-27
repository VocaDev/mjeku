const hoursRange = /^((?:[01]\d|2[0-3]):[0-5]\d)–((?:[01]\d|2[0-3]):[0-5]\d)$/;

function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

/**
 * Interpret daily pharmacy hours in the supplied date's local time. A pharmacy on duty is open at any hour,
 * like in the database.
 */
export function openStatus(hours: string, now: Date, onDuty = false): { open: boolean; known: boolean; label: string } {
  const status = statusOf(hours, now);
  return onDuty && !status.open ? { open: true, known: true, label: 'kujdestare, e hapur tani' } : status;
}

function statusOf(hours: string, now: Date): { open: boolean; known: boolean; label: string } {
  if (hours === '24 orë') return { open: true, known: true, label: hours };

  const range = hoursRange.exec(hours);
  if (!range || range[0] !== hours) return { open: false, known: false, label: hours };

  const [, from, until] = range;
  const current = now.getHours() * 60 + now.getMinutes();
  const start = minutes(from);
  const end = minutes(until);
  const open = end < start ? current >= start || current < end : current >= start && current < end;
  return { open, known: true, label: open ? `hapur deri ${until}` : `mbyllur tani · ${hours}` };
}
