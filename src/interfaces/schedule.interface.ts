import { ShiftStatus } from '../enums';
import { DateISO, TimeHHMM } from '../types';
import { ITechnician } from './technician.interface';

export interface IShiftEntry {
  id: string;
  weekId: string;
  technicianId: string;
  date: DateISO;
  dayOfWeek: number; // 0=Dom..6=Sab
  status: ShiftStatus;
  startTime: TimeHHMM | null;
  lunchStart: TimeHHMM | null;
  lunchEnd: TimeHHMM | null;
  endTime: TimeHHMM | null;
  netMinutes: number;
  isPaidHoliday: boolean;
  notes: string | null;
  technician?: ITechnician;
}

export type WeekWorkMode = 'HOME_OFFICE' | 'PRESENCIAL';

export interface IScheduleWeek {
  id: string;
  year: number;
  month: number;
  weekNumber: number;
  startDate: DateISO;
  endDate: DateISO;
  workMode?: WeekWorkMode;
  published?: boolean;
  shifts: IShiftEntry[];
}

export interface IWeekDateItem {
  date: DateISO;
  dayOfWeek: number;
}
