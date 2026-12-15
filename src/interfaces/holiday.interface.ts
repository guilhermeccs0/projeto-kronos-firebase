import { DateISO } from '../types';

export interface IHoliday {
  id: string;
  date: DateISO;
  name: string;
  remuneradoExtra: boolean;
  semPlantao: boolean;
  tech1Id?: string | null;
  tech2Id?: string | null;
  createdAt: string;
}

export interface ICreateHolidayInput {
  date: DateISO;
  name: string;
  remuneradoExtra: boolean;
  semPlantao?: boolean;
  tech1Id?: string | null;
  tech2Id?: string | null;
}

export interface IBrasilApiHoliday {
  date: DateISO;
  name: string;
  type: string;
}
