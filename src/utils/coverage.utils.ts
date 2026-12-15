import { ShiftStatus, SkillLevel, TeamType } from '../enums';
import { minutesToTime, timeToMinutes } from './time.utils';

export interface ICoverageShiftLike {
  status: ShiftStatus | string;
  startTime: string | null;
  lunchStart: string | null;
  lunchEnd: string | null;
  endTime: string | null;
  team?: TeamType | string;
  skillLevel?: SkillLevel | number;
  technicianName?: string;
}

export const ACTIVE_COVERAGE_STATUSES: string[] = [
  ShiftStatus.TRABALHO,
  ShiftStatus.PLANTAO_SAB,
  ShiftStatus.PLANTAO_DOM,
  ShiftStatus.PLANTAO_FERIADO,
];

export function getRequiredWindow(
  dayOfWeek: number,
  isHoliday: boolean
): { startMin: number; endMin: number } {
  if (dayOfWeek === 0) return { startMin: 8 * 60, endMin: 14 * 60 };
  if (dayOfWeek === 6 || isHoliday) return { startMin: 7 * 60, endMin: 18 * 60 };
  return { startMin: 7 * 60, endMin: 19 * 60 };
}

export function isShiftCoveringSlot(
  shift: ICoverageShiftLike,
  slotStart: number,
  slotEnd: number
): boolean {
  if (shift.team && shift.team !== TeamType.MATRIZ) return false;
  if (!ACTIVE_COVERAGE_STATUSES.includes(shift.status)) return false;
  if (!shift.startTime || !shift.endTime) return false;

  const start = timeToMinutes(shift.startTime);
  const end = timeToMinutes(shift.endTime);
  if (start > slotStart || end < slotEnd) return false;

  if (shift.lunchStart && shift.lunchEnd) {
    const lStart = timeToMinutes(shift.lunchStart);
    const lEnd = timeToMinutes(shift.lunchEnd);
    const overlapsLunch = slotStart < lEnd && slotEnd > lStart;
    if (overlapsLunch) return false;
  }

  return true;
}

export function findUncoveredSlots(
  shifts: ICoverageShiftLike[],
  windowStartMin: number,
  windowEndMin: number,
  stepMinutes = 30
): number[] {
  const uncovered: number[] = [];
  for (let slot = windowStartMin; slot < windowEndMin; slot += stepMinutes) {
    const covered = shifts.some((s) => isShiftCoveringSlot(s, slot, slot + stepMinutes));
    if (!covered) uncovered.push(slot);
  }
  return uncovered;
}

export function findSoloLevel1Slots(
  shifts: ICoverageShiftLike[],
  windowStartMin: number,
  windowEndMin: number,
  stepMinutes = 30
): { slots: number[]; names: string[] } {
  const slots: number[] = [];
  const names = new Set<string>();

  for (let slot = windowStartMin; slot < windowEndMin; slot += stepMinutes) {
    const online = shifts.filter((s) => isShiftCoveringSlot(s, slot, slot + stepMinutes));
    if (online.length === 1 && online[0].skillLevel === SkillLevel.NIVEL_1) {
      slots.push(slot);
      if (online[0].technicianName) names.add(online[0].technicianName);
    }
  }

  return { slots, names: Array.from(names) };
}

export function formatUncoveredRanges(slots: number[], stepMinutes = 30): string {
  if (slots.length === 0) return '';
  const ranges: Array<{ start: number; end: number }> = [];
  for (const slot of slots) {
    const last = ranges[ranges.length - 1];
    if (last && last.end === slot) {
      last.end = slot + stepMinutes;
    } else {
      ranges.push({ start: slot, end: slot + stepMinutes });
    }
  }
  return ranges.map((r) => `${minutesToTime(r.start)}–${minutesToTime(r.end)}`).join(', ');
}
