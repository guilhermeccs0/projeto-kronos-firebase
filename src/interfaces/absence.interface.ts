import { AbsenceType } from '../enums';
import { DateISO } from '../types';
import { ITechnician } from './technician.interface';

export interface IAbsence {
  id: string;
  technicianId: string;
  startDate: DateISO;
  endDate: DateISO;
  type: AbsenceType;
  notes?: string | null;
  createdAt: string;
  technician?: ITechnician;
}

export interface ICreateAbsenceInput {
  technicianId: string;
  startDate: DateISO;
  endDate: DateISO;
  type: AbsenceType;
  notes?: string;
}
