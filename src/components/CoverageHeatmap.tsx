import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Users } from 'lucide-react';
import { TeamType } from '../enums';
import { IHoliday, IScheduleWeek } from '../interfaces';
import {
  ACTIVE_COVERAGE_STATUSES,
  getRequiredWindow,
  isShiftCoveringSlot,
} from '../utils/coverage.utils';
import { DAY_NAMES_SHORT, formatDateShort, getWeekDatesFromStart, minutesToTime } from '../utils/time.utils';

interface Props {
  week: IScheduleWeek;
  holidays: IHoliday[];
}

export const CoverageHeatmap: React.FC<Props> = ({ week, holidays }) => {
  const weekDates = useMemo(() => getWeekDatesFromStart(week.startDate), [week.startDate]);
  const [selectedDate, setSelectedDate] = useState(weekDates[0]?.date || week.startDate);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  const holidayMap = useMemo(() => new Map(holidays.map((h) => [h.date, h])), [holidays]);

  const selectedDay = weekDates.find((d) => d.date === selectedDate) || weekDates[0];
  const selectedHoliday = selectedDay ? holidayMap.get(selectedDay.date) : undefined;
  const selectedDayClosed = Boolean(selectedHoliday?.semPlantao);

  const { startMin, endMin } = selectedDay
    ? getRequiredWindow(selectedDay.dayOfWeek, Boolean(selectedHoliday))
    : { startMin: 420, endMin: 1140 };

  const slots = useMemo(() => {
    const arr: number[] = [];
    for (let t = startMin; t < endMin; t += 30) arr.push(t);
    return arr;
  }, [startMin, endMin]);

  const dayMatrizShifts = useMemo(
    () =>
      week.shifts.filter(
        (s) =>
          s.date === selectedDay?.date &&
          s.technician?.team === TeamType.MATRIZ &&
          ACTIVE_COVERAGE_STATUSES.includes(s.status)
      ),
    [week.shifts, selectedDay?.date]
  );

  const slotOnlineMap = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const slot of slots) {
      const names = dayMatrizShifts
        .filter((s) => isShiftCoveringSlot(s, slot, slot + 30))
        .map((s) => s.technician?.name || 'Técnico');
      map.set(slot, names);
    }
    return map;
  }, [slots, dayMatrizShifts]);

  const activeSlot = selectedSlot ?? slots[0] ?? 480;
  const activeOnline = slotOnlineMap.get(activeSlot) || [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 sm:p-6 space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Mapa de Cobertura Horária</h3>
          <p className="text-xs text-slate-500">
            Toque em um dia e em qualquer faixa de 30 minutos para ver quem está online.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible">
          {weekDates.map((d) => {
            const hol = holidayMap.get(d.date);
            const active = d.date === selectedDay?.date;
            return (
              <button
                key={d.date}
                onClick={() => {
                  setSelectedDate(d.date);
                  setSelectedSlot(null);
                }}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {DAY_NAMES_SHORT[d.dayOfWeek]} {formatDateShort(d.date)}
                {hol?.semPlantao ? ' • Fechado' : hol ? ' • Fer.' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDayClosed ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center">
          <p className="text-sm font-bold text-slate-800">
            Feriado sem expediente — {selectedHoliday?.name}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Nenhum técnico escalado nesta data. Dia dispensado de cobertura obrigatória.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-12 gap-2">
            {slots.map((slot) => {
              const online = slotOnlineMap.get(slot) || [];
              const count = online.length;
              const isSelected = activeSlot === slot;

              const colorClass =
                count === 0
                  ? 'bg-red-100 border-red-300 text-red-800'
                  : count === 1
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : count <= 3
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-blue-600 border-blue-700 text-white';

              return (
                <button
                  key={slot}
                  onClick={() => setSelectedSlot(slot)}
                  className={`p-2.5 rounded-xl border text-center transition ${colorClass} ${
                    isSelected ? 'ring-2 ring-offset-1 ring-blue-500 scale-[1.02]' : ''
                  }`}
                >
                  <div className="text-[11px] font-bold">{minutesToTime(slot)}</div>
                  <div className="text-xs font-extrabold mt-0.5">{count}</div>
                </button>
              );
            })}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-blue-100 text-blue-700">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500">Faixa Selecionada</p>
                <p className="text-sm font-bold text-slate-900">
                  {minutesToTime(activeSlot)} às {minutesToTime(activeSlot + 30)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {activeOnline.length === 0 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Horário Descoberto!
                </span>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 mr-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <Users className="w-3.5 h-3.5" />
                    {activeOnline.length} online:
                  </span>
                  {activeOnline.map((name) => (
                    <span
                      key={name}
                      className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-xs"
                    >
                      {name}
                    </span>
                  ))}
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
