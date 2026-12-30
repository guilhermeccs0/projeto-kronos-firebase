import { IWeekDateItem } from '../interfaces';

export function timeToMinutes(time?: string | null): number {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutes(time: string, delta: number): string {
  return minutesToTime(timeToMinutes(time) + delta);
}

export function calculateNetMinutes(
  startTime?: string | null,
  endTime?: string | null,
  lunchStart?: string | null,
  lunchEnd?: string | null
): number {
  if (!startTime || !endTime) return 0;
  const total = timeToMinutes(endTime) - timeToMinutes(startTime);
  const lunch =
    lunchStart && lunchEnd
      ? Math.max(0, timeToMinutes(lunchEnd) - timeToMinutes(lunchStart))
      : 0;
  return Math.max(0, total - lunch);
}

export function formatMinutesToHours(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(dateStr: string, days: number): string {
  const d = parseISODate(dateStr);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateISO(d);
}

export function formatDateBR(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${d}/${m}`;
}

export const formatDateShort = formatDateBR;

export const MONTH_NAMES: string[] = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const DAY_NAMES_SHORT: string[] = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function getWeekDatesFromStart(startDate: string): IWeekDateItem[] {
  const dates: IWeekDateItem[] = [];
  for (let i = 0; i < 7; i++) {
    const dStr = addDays(startDate, i);
    const dObj = parseISODate(dStr);
    dates.push({ date: dStr, dayOfWeek: dObj.getUTCDay() });
  }
  return dates;
}

export function getMonthWeeks(year: number, month: number): Array<{
  weekNumber: number;
  startDate: string;
  endDate: string;
  dates: IWeekDateItem[];
}> {
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const dow = firstDay.getUTCDay();
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;

  const currentMonday = new Date(firstDay);
  currentMonday.setUTCDate(firstDay.getUTCDate() + offsetToMonday);

  // Regra de pertencimento (ISO): a semana pertence ao mês em que cai a Quinta-feira (>= 4 dias no mês).
  // Se o dia 1º cair na Sexta, Sábado ou Domingo, a semana anterior já pertence ao mês anterior.
  const firstThu = new Date(currentMonday);
  firstThu.setUTCDate(currentMonday.getUTCDate() + 3);
  if (firstThu.getUTCMonth() + 1 !== month) {
    currentMonday.setUTCDate(currentMonday.getUTCDate() + 7);
  }

  const weeks: Array<{
    weekNumber: number;
    startDate: string;
    endDate: string;
    dates: IWeekDateItem[];
  }> = [];

  let weekNumber = 1;
  while (true) {
    const startStr = formatDateISO(currentMonday);
    const dates: IWeekDateItem[] = [];
    for (let i = 0; i < 7; i++) {
      const dStr = addDays(startStr, i);
      const dObj = parseISODate(dStr);
      dates.push({ date: dStr, dayOfWeek: dObj.getUTCDay() });
    }
    const endStr = dates[6].date;
    const thuMonth = parseISODate(dates[3].date).getUTCMonth() + 1;

    if (thuMonth !== month) break;

    weeks.push({ weekNumber, startDate: startStr, endDate: endStr, dates });
    weekNumber++;
    currentMonday.setUTCDate(currentMonday.getUTCDate() + 7);
    if (weekNumber > 5) break;
  }

  return weeks;
}
