import { ShiftStatus, TeamType } from '../enums';
import { IHrPaidHolidayItem, IHrReportRow, IScheduleWeek, ITechnician } from '../interfaces';
import { formatMinutesToHours } from '../utils/time.utils';

export const hrReportService = {
  buildMonthlyReport(
    weeks: IScheduleWeek[],
    technicians: ITechnician[],
    year: number,
    month: number
  ): IHrReportRow[] {
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

    return technicians
      .filter((t) => t.team === TeamType.MATRIZ)
      .map((tech) => {
        let totalMinutes = 0;
        let paidHolidayMinutes = 0;
        let saturdays = 0;
        let sundays = 0;
        const paidHolidays: IHrPaidHolidayItem[] = [];

        for (const w of weeks) {
          for (const s of w.shifts) {
            if (s.technicianId !== tech.id) continue;
            if (!s.date.startsWith(monthPrefix)) continue;

            totalMinutes += s.netMinutes;
            if (s.status === ShiftStatus.PLANTAO_SAB) saturdays++;
            if (s.status === ShiftStatus.PLANTAO_DOM) sundays++;
            if (s.status === ShiftStatus.PLANTAO_FERIADO && s.isPaidHoliday) {
              paidHolidayMinutes += s.netMinutes;
              paidHolidays.push({
                date: s.date,
                notes: s.notes ?? 'Feriado Pago',
                minutes: s.netMinutes,
                formattedHours: formatMinutesToHours(s.netMinutes),
              });
            }
          }
        }

        return {
          technicianId: tech.id,
          name: tech.name,
          totalMinutes,
          formattedHours: formatMinutesToHours(totalMinutes),
          paidHolidayMinutes,
          formattedPaidHours: formatMinutesToHours(paidHolidayMinutes),
          saturdays,
          sundays,
          paidHolidays,
        };
      });
  },
};
