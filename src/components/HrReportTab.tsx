import React, { useMemo } from 'react';
import {
  CalendarCheck2,
  CalendarDays,
  Coins,
  Copy,
  FileSpreadsheet,
  Send,
} from 'lucide-react';
import { exportService } from '../services';
import { useKronosStore } from '../stores';
import { formatDateBR, formatMinutesToHours, MONTH_NAMES } from '../utils/time.utils';

export const HrReportTab: React.FC = () => {
  const { hrRows, weeks, technicians, year, month, setPeriod, showToast } = useKronosStore();

  const techMap = useMemo(
    () => new Map(technicians.map((t) => [t.id, t])),
    [technicians]
  );

  const overtimeEntries = useMemo(
    () => exportService.buildPaidHolidayOvertimeEntries(weeks, techMap, year, month),
    [weeks, techMap, year, month]
  );

  const totalPaidMin = overtimeEntries.reduce((acc, e) => acc + e.minutes, 0);
  const totalSats = hrRows.reduce((acc, r) => acc + r.saturdays, 0);
  const totalSuns = hrRows.reduce((acc, r) => acc + r.sundays, 0);

  const handleCopyForHr = async () => {
    const text = exportService.formatHrPaidHolidaysText(weeks, techMap, year, month);
    await navigator.clipboard.writeText(text);
    showToast('success', 'Relatório de horas extras em feriados copiado para envio ao RH!');
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho com seletor de mês/ano */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Relatórios — {MONTH_NAMES[month - 1]}/{year}
          </h2>
          <p className="text-sm text-slate-500">
            Horas extras pagas em feriados para envio ao RH e resumo mensal da equipe.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-xs">
            <select
              value={month}
              onChange={(e) => setPeriod(year, Number(e.target.value))}
              className="bg-transparent text-sm font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>
                  {m}
                </option>
              ))}
            </select>
            <span className="text-slate-300">/</span>
            <input
              type="number"
              value={year}
              onChange={(e) => setPeriod(Number(e.target.value), month)}
              className="w-16 bg-transparent text-sm font-bold text-slate-800 focus:outline-none"
              min={2024}
              max={2035}
            />
          </div>

          <button
            onClick={() => exportService.exportMonthToExcel(weeks, techMap, year, month)}
            disabled={weeks.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold shadow-xs disabled:opacity-40"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel Completo
          </button>
        </div>
      </div>

      {/* Cards KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-emerald-50/80 border border-emerald-200 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Coins className="w-4 h-4 text-emerald-600" />
            Horas Extras Pagas (Feriados)
          </div>
          <p className="text-2xl font-extrabold text-emerald-800 mt-2">
            {formatMinutesToHours(totalPaidMin)}
          </p>
          <p className="text-[11px] text-emerald-700/80 mt-0.5">
            {overtimeEntries.length} plantão(ões) de feriado pago
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <CalendarCheck2 className="w-4 h-4 text-sky-600" />
            Plantões Sábado
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{totalSats}</p>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <CalendarCheck2 className="w-4 h-4 text-amber-600" />
            Plantões Domingo
          </div>
          <p className="text-2xl font-extrabold text-slate-900 mt-2">{totalSuns}</p>
        </div>
      </div>

      {/* Relatório Dedicado — Horas Extras Pagas em Feriados (Envio ao RH) */}
      <div className="bg-white rounded-2xl border border-emerald-200/80 overflow-hidden shadow-xs">
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-white/15">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">
                Horas Extras Pagas em Feriados — Envio ao RH ({MONTH_NAMES[month - 1]}/{year})
              </h3>
              <p className="text-xs text-emerald-100">
                Listagem pronta para encaminhar ao RH com data, feriado, expediente e horas extras.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopyForHr}
              disabled={overtimeEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-semibold transition disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar p/ RH
            </button>
            <button
              onClick={() => exportService.exportHrPaidHolidaysExcel(weeks, techMap, year, month)}
              disabled={overtimeEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-bold shadow-xs transition disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Exportar Excel RH (Feriados)
            </button>
          </div>
        </div>

        {overtimeEntries.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <CalendarDays className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-600">
              Nenhuma hora extra paga em feriado registrada em {MONTH_NAMES[month - 1]}/{year}.
            </p>
            <p className="text-xs text-slate-400">
              Os plantões de feriado marcados como &quot;Feriado pago&quot; aparecem automaticamente
              aqui.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-emerald-50/50 border-b border-emerald-100 text-xs font-bold text-emerald-900 uppercase">
                  <th className="py-3 px-5">Técnico</th>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Feriado</th>
                  <th className="py-3 px-4 text-center">Expediente</th>
                  <th className="py-3 px-4 text-center">Almoço</th>
                  <th className="py-3 px-5 text-right">Horas Extras Pagas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {overtimeEntries.map((entry) => (
                  <tr
                    key={`${entry.technicianId}-${entry.date}`}
                    className="hover:bg-emerald-50/30"
                  >
                    <td className="py-3.5 px-5 font-bold text-slate-900">
                      {entry.technicianName}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      {formatDateBR(entry.date)}/{entry.date.slice(0, 4)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">{entry.holidayName}</td>
                    <td className="py-3.5 px-4 text-center font-medium text-slate-600">
                      {entry.startTime} às {entry.endTime}
                    </td>
                    <td className="py-3.5 px-4 text-center text-xs text-slate-500">
                      {entry.lunch}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <span className="inline-flex px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                        {entry.formattedHours}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-50/70 border-t border-emerald-200 font-bold text-sm">
                  <td colSpan={5} className="py-3 px-5 text-emerald-900">
                    Total de Horas Extras Pagas em Feriados ({MONTH_NAMES[month - 1]}/{year})
                  </td>
                  <td className="py-3 px-5 text-right text-emerald-800 text-base font-extrabold">
                    {formatMinutesToHours(totalPaidMin)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Resumo Geral da Equipe */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-800">Resumo Geral Mensal por Técnico</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600 uppercase">
                <th className="py-3.5 px-5">Técnico</th>
                <th className="py-3.5 px-4 text-center">Horas Extras Feriado</th>
                <th className="py-3.5 px-4 text-center">Sábados</th>
                <th className="py-3.5 px-4 text-center">Domingos</th>
                <th className="py-3.5 px-5">Feriados Pagos (Detalhes)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {hrRows.map((row) => (
                <tr key={row.technicianId} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-5 font-bold text-slate-900">{row.name}</td>
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${
                        row.paidHolidayMinutes > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {row.formattedPaidHours}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-center font-semibold text-blue-700">
                    {row.saturdays}
                  </td>
                  <td className="py-3.5 px-4 text-center font-semibold text-amber-700">
                    {row.sundays}
                  </td>
                  <td className="py-3.5 px-5 text-xs text-slate-600">
                    {row.paidHolidays.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {row.paidHolidays.map((h) => (
                          <span
                            key={`${row.technicianId}-${h.date}`}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium"
                          >
                            {formatDateBR(h.date)} ({h.formattedHours})
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
