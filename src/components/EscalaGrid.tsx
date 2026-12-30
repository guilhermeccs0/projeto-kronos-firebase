import React from 'react';
import { Cake, CalendarOff, Coffee, Edit3, Palmtree, Stethoscope, Utensils } from 'lucide-react';
import { ShiftStatus, TeamType } from '../enums';
import { IScheduleWeek, IShiftEntry, ITechnician } from '../interfaces';
import {
  DAY_NAMES_SHORT,
  formatDateShort,
  formatMinutesToHours,
  getWeekDatesFromStart,
  timeToMinutes,
} from '../utils/time.utils';

interface Props {
  week: IScheduleWeek;
  technicians: ITechnician[];
  selectedTechId: string;
  canEdit: boolean;
  onSelectShift: (shift: IShiftEntry) => void;
  onEditWeekHours: (tech: ITechnician) => void;
}

export const EscalaGrid: React.FC<Props> = ({
  week,
  technicians,
  selectedTechId,
  canEdit,
  onSelectShift,
  onEditWeekHours,
}) => {
  const weekDates = getWeekDatesFromStart(week.startDate);

  const shiftMap = new Map<string, IShiftEntry>();
  for (const s of week.shifts) {
    shiftMap.set(`${s.technicianId}_${s.date}`, s);
  }

  const getEntrySortMinutes = (tech: ITechnician): number => {
    const techShifts = weekDates
      .map((d) => shiftMap.get(`${tech.id}_${d.date}`))
      .filter(Boolean) as IShiftEntry[];

    const workStarts = techShifts
      .filter((s) => s.status === ShiftStatus.TRABALHO && s.startTime)
      .map((s) => timeToMinutes(s.startTime));

    if (workStarts.length > 0) {
      // Usa o horário de entrada predominante da semana (evita que 1 dia pontual de cobertura altere a ordem)
      const freq = new Map<number, number>();
      for (const m of workStarts) {
        freq.set(m, (freq.get(m) ?? 0) + 1);
      }
      return Array.from(freq.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    }

    const anyStarts = techShifts
      .filter((s) => s.startTime)
      .map((s) => timeToMinutes(s.startTime));

    if (anyStarts.length > 0) return Math.min(...anyStarts);
    return 9999 + timeToMinutes(tech.baseStartTime);
  };

  const visibleTechs = technicians
    .filter((t) => t.active && t.team === TeamType.MATRIZ)
    .filter((t) => selectedTechId === 'ALL' || t.id === selectedTechId)
    .sort((a, b) => {
      const diff = getEntrySortMinutes(a) - getEntrySortMinutes(b);
      if (diff !== 0) return diff;
      return a.name.localeCompare(b.name);
    });

  return (
    <div className="space-y-3">
      {/* Visualização em Cards para Smartphones (< md) */}
      <div className="md:hidden space-y-3">
        {visibleTechs.map((tech) => {
          const techShifts = weekDates
            .map((d) => shiftMap.get(`${tech.id}_${d.date}`))
            .filter(Boolean) as IShiftEntry[];

          const weekTotalMin = techShifts.reduce((acc, s) => acc + s.netMinutes, 0);
          const allVacation =
            techShifts.length > 0 && techShifts.every((s) => s.status === ShiftStatus.FERIAS);
          const isSatOnCall = techShifts.some((s) => s.status === ShiftStatus.PLANTAO_SAB);
          const isSunOnCall = techShifts.some((s) => s.status === ShiftStatus.PLANTAO_DOM);
          const hasWeekendOnCall = isSatOnCall || isSunOnCall;

          return (
            <div
              key={tech.id}
              className={`bg-white rounded-2xl border shadow-xs overflow-hidden ${
                hasWeekendOnCall
                  ? 'border-red-300 ring-1 ring-red-200/70'
                  : 'border-slate-200/80'
              }`}
            >
              {/* Cabeçalho do Técnico */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                  hasWeekendOnCall
                    ? 'bg-red-50/90 border-red-200/80'
                    : 'bg-slate-50/80 border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl text-white text-sm font-bold flex items-center justify-center shrink-0 shadow-xs ${
                      hasWeekendOnCall
                        ? 'bg-gradient-to-br from-red-600 to-rose-500'
                        : 'bg-gradient-to-br from-blue-600 to-sky-500'
                    }`}
                  >
                    {tech.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p
                        className={`text-sm font-extrabold truncate ${
                          hasWeekendOnCall ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {tech.name}
                      </p>
                      {hasWeekendOnCall && (
                        <span className="px-1.5 py-0.5 rounded-md bg-red-100 border border-red-200 text-[10px] font-extrabold text-red-700 uppercase">
                          {isSatOnCall && isSunOnCall
                            ? 'Plantão Sáb/Dom'
                            : isSatOnCall
                            ? 'Plantão Sáb'
                            : 'Plantão Dom'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-emerald-600">
                      {allVacation ? (
                        <span className="text-amber-600">Férias</span>
                      ) : (
                        formatMinutesToHours(weekTotalMin)
                      )}
                    </p>
                  </div>
                </div>
                {canEdit && !allVacation && (
                  <button
                    onClick={() => onEditWeekHours(tech)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold active:bg-blue-100"
                  >
                    <Edit3 className="w-3 h-3" />
                    Horário
                  </button>
                )}
              </div>

              {/* Dias da Semana */}
              <div className="divide-y divide-slate-100">
                {weekDates.map((d) => {
                  const s = shiftMap.get(`${tech.id}_${d.date}`);
                  const isSat = d.dayOfWeek === 6;
                  const isSun = d.dayOfWeek === 0;
                  const lunchMins =
                    s?.lunchStart && s?.lunchEnd
                      ? timeToMinutes(s.lunchEnd) - timeToMinutes(s.lunchStart)
                      : 0;
                  const isExtendedLunch = lunchMins >= 90;

                  const note = (s?.notes || '').toLowerCase();
                  const isAtestado = note.startsWith('atestado');
                  const isFolgaBanco = note.startsWith('folga banco');
                  const isDayOff = note.startsWith('day off');

                  return (
                    <div
                      key={d.date}
                      onClick={() => canEdit && s && onSelectShift(s)}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                        canEdit && s ? 'active:bg-slate-50 cursor-pointer' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 shrink-0 w-20">
                        <span
                          className={`text-xs font-extrabold ${
                            isSat ? 'text-blue-700' : isSun ? 'text-amber-700' : 'text-slate-800'
                          }`}
                        >
                          {DAY_NAMES_SHORT[d.dayOfWeek]}
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">
                          {formatDateShort(d.date)}
                        </span>
                      </div>

                      {!s ? (
                        <span className="text-xs text-slate-300">—</span>
                      ) : s.status === ShiftStatus.FERIAS ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                            isAtestado
                              ? 'bg-rose-50 border-rose-200 text-rose-700'
                              : isFolgaBanco
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                              : isDayOff
                              ? 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-700'
                              : 'bg-amber-50 border-amber-200 text-amber-700'
                          }`}
                        >
                          {isAtestado ? (
                            <>
                              <Stethoscope className="w-3.5 h-3.5" /> Atestado
                            </>
                          ) : isFolgaBanco ? (
                            <>
                              <CalendarOff className="w-3.5 h-3.5" /> Folga Banco
                            </>
                          ) : isDayOff ? (
                            <>
                              <Cake className="w-3.5 h-3.5" /> Day off Aniversário
                            </>
                          ) : (
                            <>
                              <Palmtree className="w-3.5 h-3.5" /> Férias
                            </>
                          )}
                        </span>
                      ) : s.status === ShiftStatus.FOLGA ||
                        s.status === ShiftStatus.FOLGA_FERIADO ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                          <Coffee className="w-3.5 h-3.5" />
                          {s.status === ShiftStatus.FOLGA_FERIADO ? 'Folga Feriado' : 'Folga'}
                        </span>
                      ) : s.status === ShiftStatus.PLANTAO_DOM ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-xs">
                          Dom {s.startTime}–{s.endTime} (6h)
                        </span>
                      ) : s.status === ShiftStatus.PLANTAO_SAB ||
                        s.status === ShiftStatus.PLANTAO_FERIADO ? (
                        <div className="text-right">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-lg text-white text-xs font-bold ${
                              s.status === ShiftStatus.PLANTAO_FERIADO
                                ? 'bg-indigo-600'
                                : 'bg-blue-600'
                            }`}
                          >
                            {s.status === ShiftStatus.PLANTAO_FERIADO ? 'Feriado' : 'Sábado'}{' '}
                            {s.startTime}–{s.endTime}
                          </span>
                          {s.lunchStart && s.lunchEnd && (
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Almoço {s.lunchStart}–{s.lunchEnd}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="text-right">
                          <p className="text-xs font-extrabold text-slate-800">
                            {s.startTime} às {s.endTime}
                          </p>
                          {s.lunchStart && s.lunchEnd && (
                            <p
                              className={`text-[11px] font-medium ${
                                isExtendedLunch ? 'text-blue-700 font-semibold' : 'text-slate-500'
                              }`}
                            >
                              Almoço{isExtendedLunch ? ' (1h30)' : ''}: {s.lunchStart}–{s.lunchEnd}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Visualização em Grade Completa para Tablet/Desktop (>= md) */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-x-auto">
      <table className="w-full min-w-[920px] border-collapse">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/70">
            <th className="py-3.5 px-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider w-48 sticky left-0 bg-slate-50 z-10">
              Técnico
            </th>
            {weekDates.map((d) => {
              const isSat = d.dayOfWeek === 6;
              const isSun = d.dayOfWeek === 0;
              return (
                <th
                  key={d.date}
                  className={`py-3 px-2 text-center ${
                    isSat ? 'bg-blue-50/60' : isSun ? 'bg-amber-50/50' : ''
                  }`}
                >
                  <div
                    className={`text-xs font-extrabold ${
                      isSat ? 'text-blue-700' : isSun ? 'text-amber-700' : 'text-slate-800'
                    }`}
                  >
                    {DAY_NAMES_SHORT[d.dayOfWeek]}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500">
                    {formatDateShort(d.date)}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-slate-100">
          {visibleTechs.map((tech) => {
            const techShifts = weekDates
              .map((d) => shiftMap.get(`${tech.id}_${d.date}`))
              .filter(Boolean) as IShiftEntry[];

            const weekTotalMin = techShifts.reduce((acc, s) => acc + s.netMinutes, 0);
            const allVacation =
              techShifts.length > 0 && techShifts.every((s) => s.status === ShiftStatus.FERIAS);
            const isSatOnCall = techShifts.some((s) => s.status === ShiftStatus.PLANTAO_SAB);
            const isSunOnCall = techShifts.some((s) => s.status === ShiftStatus.PLANTAO_DOM);
            const hasWeekendOnCall = isSatOnCall || isSunOnCall;

            return (
              <tr
                key={tech.id}
                className={`transition ${
                  hasWeekendOnCall
                    ? 'bg-red-50/55 hover:bg-red-50/85'
                    : 'hover:bg-slate-50/40'
                }`}
              >
                <td
                  className={`py-3 px-4 align-middle sticky left-0 z-10 border-r ${
                    hasWeekendOnCall
                      ? 'bg-red-50/95 border-red-200/80 border-l-4 border-l-red-500'
                      : 'bg-white border-slate-100/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl text-white text-sm font-bold flex items-center justify-center shrink-0 shadow-xs ${
                        hasWeekendOnCall
                          ? 'bg-gradient-to-br from-red-600 to-rose-500'
                          : 'bg-gradient-to-br from-blue-600 to-sky-500'
                      }`}
                    >
                      {tech.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-extrabold truncate ${
                          hasWeekendOnCall ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {tech.name}
                      </p>
                      {hasWeekendOnCall && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded-md bg-red-100 border border-red-200 text-[9px] font-extrabold text-red-700 uppercase tracking-wide">
                          {isSatOnCall && isSunOnCall
                            ? 'Plantão Sáb/Dom'
                            : isSatOnCall
                            ? 'Plantão Sábado'
                            : 'Plantão Domingo'}
                        </span>
                      )}
                      <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                        {allVacation ? (
                          <span className="font-semibold text-amber-600">Férias</span>
                        ) : (
                          <>
                            <span className="font-semibold text-emerald-600">
                              {formatMinutesToHours(weekTotalMin)}
                            </span>
                            {canEdit && (
                              <button
                                onClick={() => onEditWeekHours(tech)}
                                className="inline-flex items-center gap-0.5 text-blue-600 hover:underline font-semibold"
                              >
                                • <Edit3 className="w-2.5 h-2.5" /> Editar
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </td>

                {weekDates.map((d) => {
                  const s = shiftMap.get(`${tech.id}_${d.date}`);
                  if (!s) {
                    return (
                      <td key={d.date} className="p-2 text-center text-xs text-slate-300">
                        —
                      </td>
                    );
                  }

                  const lunchMins =
                    s.lunchStart && s.lunchEnd
                      ? timeToMinutes(s.lunchEnd) - timeToMinutes(s.lunchStart)
                      : 0;
                  const isExtendedLunch = lunchMins >= 90;

                  const clickable = canEdit
                    ? 'cursor-pointer hover:scale-[1.02] hover:shadow-md transition'
                    : '';

                  if (s.status === ShiftStatus.FERIAS) {
                    const note = (s.notes || '').toLowerCase();
                    const isAtestado = note.startsWith('atestado');
                    const isFolgaBanco = note.startsWith('folga banco');
                    const isDayOff = note.startsWith('day off');

                    const boxStyle = isAtestado
                      ? 'bg-rose-50/90 border-rose-200 text-rose-700'
                      : isFolgaBanco
                      ? 'bg-indigo-50/90 border-indigo-200 text-indigo-700'
                      : isDayOff
                      ? 'bg-fuchsia-50/90 border-fuchsia-200 text-fuchsia-700'
                      : 'bg-amber-50/90 border-amber-200 text-amber-700';

                    return (
                      <td key={d.date} className="p-1.5">
                        <div
                          onClick={() => canEdit && onSelectShift(s)}
                          title={s.notes || 'Férias'}
                          className={`h-[86px] rounded-xl border flex flex-col items-center justify-center text-center px-1 ${boxStyle} ${clickable}`}
                        >
                          {isAtestado ? (
                            <>
                              <Stethoscope className="w-4 h-4 mb-1 text-rose-500" />
                              <span className="text-xs font-bold">Atestado</span>
                            </>
                          ) : isFolgaBanco ? (
                            <>
                              <CalendarOff className="w-4 h-4 mb-1 text-indigo-500" />
                              <span className="text-xs font-bold leading-tight">Folga Banco</span>
                            </>
                          ) : isDayOff ? (
                            <>
                              <Cake className="w-4 h-4 mb-1 text-fuchsia-500" />
                              <span className="text-xs font-bold leading-tight">Day off</span>
                              <span className="text-[10px] opacity-85">Aniversário</span>
                            </>
                          ) : (
                            <>
                              <Palmtree className="w-4 h-4 mb-1 text-amber-500" />
                              <span className="text-xs font-bold">Férias</span>
                            </>
                          )}
                        </div>
                      </td>
                    );
                  }

                  if (s.status === ShiftStatus.FOLGA || s.status === ShiftStatus.FOLGA_FERIADO) {
                    const isHol = s.status === ShiftStatus.FOLGA_FERIADO;
                    return (
                      <td key={d.date} className="p-1.5">
                        <div
                          onClick={() => canEdit && onSelectShift(s)}
                          className={`h-[86px] rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col items-center justify-center text-emerald-700 ${clickable}`}
                        >
                          <Coffee className="w-4 h-4 mb-1 text-emerald-500" />
                          <span className="text-xs font-bold">{isHol ? 'Feriado' : 'Folga'}</span>
                          {isHol && (
                            <span className="text-[10px] text-emerald-600/90">Folga</span>
                          )}
                        </div>
                      </td>
                    );
                  }

                  if (s.status === ShiftStatus.PLANTAO_DOM) {
                    return (
                      <td key={d.date} className="p-1.5">
                        <div
                          onClick={() => canEdit && onSelectShift(s)}
                          className={`h-[86px] rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white p-2 flex flex-col items-center justify-center text-center shadow-sm ${clickable}`}
                        >
                          <span className="text-[9px] font-bold tracking-wider uppercase opacity-90">
                            PLANTÃO DOMINGO
                          </span>
                          <span className="text-xs font-extrabold mt-0.5">
                            {s.startTime} às {s.endTime}
                          </span>
                          <span className="text-[10px] opacity-90 mt-1">Sem almoço (6h)</span>
                        </div>
                      </td>
                    );
                  }

                  if (
                    s.status === ShiftStatus.PLANTAO_SAB ||
                    s.status === ShiftStatus.PLANTAO_FERIADO
                  ) {
                    const isHol = s.status === ShiftStatus.PLANTAO_FERIADO;
                    return (
                      <td key={d.date} className="p-1.5">
                        <div
                          onClick={() => canEdit && onSelectShift(s)}
                          className={`h-[86px] rounded-xl p-2 flex flex-col items-center justify-center text-center text-white shadow-sm ${
                            isHol
                              ? 'bg-gradient-to-br from-indigo-600 to-blue-700'
                              : 'bg-gradient-to-br from-blue-600 to-blue-700'
                          } ${clickable}`}
                        >
                          <span className="text-[9px] font-bold tracking-wider uppercase opacity-90">
                            {isHol ? 'PLANTÃO FERIADO' : 'PLANTÃO SÁBADO'}
                          </span>
                          <span className="text-xs font-extrabold mt-0.5">
                            {s.startTime} às {s.endTime}
                          </span>
                          {s.lunchStart && s.lunchEnd && (
                            <span className="text-[10px] opacity-90 mt-1 flex items-center gap-1">
                              <Utensils className="w-2.5 h-2.5" />
                              {s.lunchStart}–{s.lunchEnd}
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  }

                  // Trabalho Regular
                  return (
                    <td key={d.date} className="p-1.5">
                      <div
                        onClick={() => canEdit && onSelectShift(s)}
                        className={`h-[86px] rounded-xl bg-sky-50/50 border border-sky-200/80 p-1.5 flex flex-col justify-between text-center ${clickable}`}
                      >
                        <div>
                          <div className="text-[9px] font-bold uppercase tracking-wider text-blue-600">
                            EXPEDIENTE
                          </div>
                          <div className="text-xs font-extrabold text-slate-800">
                            {s.startTime} às {s.endTime}
                          </div>
                        </div>

                        {s.lunchStart && s.lunchEnd && (
                          <div className="pt-1 border-t border-sky-200/60">
                            <div
                              className={`text-[9px] font-bold uppercase flex items-center justify-center gap-0.5 ${
                                isExtendedLunch ? 'text-blue-700' : 'text-slate-500'
                              }`}
                            >
                              <Utensils className="w-2.5 h-2.5" />
                              {isExtendedLunch ? 'ALMOÇO (1H30)' : 'ALMOÇO'}
                            </div>
                            <div className="text-[11px] font-semibold text-slate-600">
                              {s.lunchStart} às {s.lunchEnd}
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Legenda inferior */}
      <div className="px-5 py-3 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-100 border border-sky-300" />
            Trabalho
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-300" />
            Folga
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
            Plantão Sábado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" />
            Plantão Domingo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-indigo-600" />
            Plantão Feriado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-100 border border-amber-300" />
            Férias
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-700 font-semibold">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-500" />
            Destaque: Plantão Sáb/Dom
          </span>
        </div>
        {canEdit && (
          <span className="text-blue-600 font-semibold">
            Clique em qualquer dia para ajustar o turno
          </span>
        )}
      </div>
      </div>
    </div>
  );
};
