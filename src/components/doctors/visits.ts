// What a doctor can do with a visit or an hour. Shared by the day and the visit screen.
import { showToast } from '@/components/Toast';
import { addTimeOff, listDoctorAppointments, removeTimeOff, setAppointmentStatus, type Appointment, type TimeOff } from '@/data/api';
import { attempt } from '@/lib/errors';
import { hhmm } from '@/lib/format';
import { haptic } from '@/lib/haptics';

export type Mark = 'arrived' | 'noshow' | 'done';

const MARKS: Mark[] = ['arrived', 'noshow', 'done'];
const SAID: Record<Mark, string> = { arrived: ' erdhi', noshow: ' nuk erdhi', done: ', vizita përfundoi' };
const keyOf = (mark: Mark, id: string) => `doctor:${mark}:${id}`;

/** The visit as the doctor just marked it, also while "Zhbëj" is still on screen. */
export function withPending<T extends Appointment>(visit: T, pending: ReadonlySet<string>): T & { saving: boolean } {
  const mark = MARKS.find((status) => pending.has(keyOf(status, visit.id)));
  return { ...visit, status: mark ?? visit.status, saving: !!mark };
}

/** Marks a visit, with five seconds to undo. `over`: the visit has passed, so one that came is finished at once. */
export function markVisit(visit: Appointment, mark: Mark, refresh: () => Promise<unknown>, over = false) {
  const shown = mark === 'arrived' && over ? 'done' : mark;
  if (shown === 'done') haptic.success();
  else if (shown === 'noshow') haptic.warning();
  else haptic.tick();
  showToast({
    message: `${visit.patientName}${SAID[mark]}`,
    pendingKeys: [keyOf(shown, visit.id)],
    commit: async () => {
      const result = await attempt(async () => {
        const first = await setAppointmentStatus(visit.id, mark);
        return first === 'ok' && shown !== mark ? setAppointmentStatus(visit.id, shown) : first;
      });
      await refresh();
      if (result.ok) return;
      haptic.error();
      return result.code === 'not-allowed'
        ? 'Termini ka ndryshuar. Shiko gjendjen para se të provosh përsëri.'
        : `Nuk u ruajt për ${visit.patientName}. ${result.message}`;
    },
  });
}

const said = (start: number, end: number) => `${hhmm(start)} deri ${hhmm(end)}`;

/** Closes a free stretch at once, so nobody books it meanwhile. "Zhbëj" opens it again. */
export async function closeTime(doctorId: string, start: number, end: number) {
  haptic.tick();
  const result = await attempt(() => addTimeOff(doctorId, start, end));
  if (!result.ok || !result.value.ok) {
    haptic.error();
    showToast({ message: result.ok ? 'Një pacient sapo e caktoi këtë orë.' : result.message });
    return;
  }
  const { id } = result.value;
  showToast({
    message: `${said(start, end)} u bllokua`,
    undo: async () => {
      const undone = await attempt(() => removeTimeOff(id));
      if (!undone.ok) return undone.message;
    },
  });
}

/** Opens a closed stretch again. "Zhbëj" closes it as it was. */
export async function openTime(off: TimeOff) {
  haptic.tick();
  const result = await attempt(() => removeTimeOff(off.id));
  if (!result.ok) {
    haptic.error();
    showToast({ message: result.message });
    return;
  }
  showToast({
    message: `${said(off.start, off.end)} u hap`,
    undo: async () => {
      const again = await attempt(() => addTimeOff(off.doctorId, off.start, off.end, off.note));
      if (!again.ok) return again.message;
      if (!again.value.ok) return 'Një pacient sapo e caktoi këtë orë. Mbeti e hapur.';
    },
  });
}

/**
 * The finished visits of the same patient in the last year, newest first. The database does not tell a doctor who the
 * patient is yet (`patientId` is empty there), and a list by name could mix two people: then there is no history.
 */
export async function earlierVisits(visit: Pick<Appointment, 'doctorId' | 'patientId' | 'start'>) {
  if (!visit.patientId) return null;
  const from = new Date(visit.start);
  from.setFullYear(from.getFullYear() - 1);
  const list = await listDoctorAppointments(visit.doctorId, from.getTime(), visit.start);
  return list.filter((a) => a.patientId === visit.patientId && a.status === 'done').reverse();
}

export const visitCount = (n: number) => (n === 1 ? '1 vizitë' : `${n} vizita`);
