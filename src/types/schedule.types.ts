import { ShiftStatus } from '../enums';
import { DateISO, TimeHHMM } from './common.types';

export type ShiftUpdatePayload = {
  status?: ShiftStatus;
  startTime?: TimeHHMM | null;
  lunchStart?: TimeHHMM | null;
  lunchEnd?: TimeHHMM | null;
  endTime?: TimeHHMM | null;
  notes?: string | null;
  replaceTechnicianId?: string;
};

export type WeekHoursPayload = {
  weekId: string;
  technicianId: string;
  startTime: TimeHHMM;
  lunchStart: TimeHHMM;
  lunchEnd: TimeHHMM;
  endTime: TimeHHMM;
  keepFridayExtendedLunch?: boolean;
};

export type SwapWeekHoursPayload = {
  weekId: string;
  techAId: string;
  techBId: string;
};

export type WeekOnCallPayload = {
  weekId: string;
  satTech1Id: string;
  satTech2Id: string;
  sunTechId: string;
};

export type HolidayApplyPayload = {
  date: DateISO;
  name: string;
  remuneradoExtra?: boolean;
  semPlantao?: boolean;
  tech1Id?: string | null;
  tech2Id?: string | null;
};
