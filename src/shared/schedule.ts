/** A weekly reminder in the user's local time. Days run from 0 (Sunday) to 6. */
export type Reminder = { days: number[]; time: string };

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function decodeReminder(value: unknown): Reminder | undefined {
  if (!value || typeof value !== 'object') return;
  const { days, time } = value as Record<string, unknown>;
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Array.isArray(days)) return;
  const valid = [...new Set(days.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6))].sort();
  return valid.length ? { days: valid, time } : undefined;
}

/** The first reminder strictly after `now`. Built from calendar fields, so it survives clock changes. */
export function nextReminder(reminder: Reminder, now: number): number {
  const [hours, minutes] = reminder.time.split(':').map(Number);
  const from = new Date(now);
  for (let offset = 0; offset <= 7; offset += 1) {
    const at = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset, hours, minutes);
    if (reminder.days.includes(at.getDay()) && at.getTime() > now) return at.getTime();
  }
  throw new Error('A reminder needs at least one day.');
}

export function reminderLabel({ days, time }: Reminder): string {
  const key = days.join();
  const which = key === '0,1,2,3,4,5,6' ? 'Every day' : key === '1,2,3,4,5' ? 'Weekdays'
    : days.length === 1 ? `Every ${DAY_NAMES[days[0]]}` : days.map((day) => DAY_NAMES[day].slice(0, 3)).join(', ');
  return `${which} at ${time}`;
}
