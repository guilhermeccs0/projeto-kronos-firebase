import { DateISO } from '../types';

export interface IHrPaidHolidayItem {
  date: DateISO;
  notes: string;
  minutes: number;
  formattedHours: string;
}

export interface IHrReportRow {
  technicianId: string;
  name: string;
  totalMinutes: number;
  formattedHours: string;
  paidHolidayMinutes: number;
  formattedPaidHours: string;
  saturdays: number;
  sundays: number;
  paidHolidays: IHrPaidHolidayItem[];
}
