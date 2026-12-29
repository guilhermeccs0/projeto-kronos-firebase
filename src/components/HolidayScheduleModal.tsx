import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Palmtree, ShieldCheck, X } from 'lucide-react';
import { ShiftStatus, TeamType } from '../enums';
import { IScheduleWeek } from '../interfaces';
import { useKronosStore } from '../stores';
import { formatDateBR } from '../utils/time.utils';

interface Props {
  week: IScheduleWeek;
  onClose: () => void;
}

const CUSTOM_HOLIDAY_VALUE = '__CUSTOM__';

export const HolidayScheduleModal: React.FC<Props> = ({ week, onClose }) => {
  const { technicians, absences, holidays, weeks, applyHolidaySchedule } = useKronosStore();

  const sortedHolidays = useMemo(() => {
    const inWeek = holidays.filter((h) => h.date >= week.startDate && h.date <= week.endDate);
    const others = holidays.filter((h) => h.date < week.startDate || h.date > week.endDate);
    return {
      inWeek: [...inWeek].sort((a, b) => a.date.localeCompare(b.date)),
      others: [...others].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }, [holidays, week.startDate, week.endDate]);

  const initialHoliday = sortedHolidays.inWeek[0] || sortedHolidays.others[0] || null;

  const [selectedHolidayId, setSelectedHolidayId] = useState<string>(
    initialHoliday ? initialHoliday.id : CUSTOM_HOLIDAY_VALUE
  );
  const [date, setDate] = useState(initialHoliday?.date || week.startDate);
  const [name, setName] = useState(initialHoliday?.name || '');
  const [semPlantao, setSemPlantao] = useState(Boolean(initialHoliday?.semPlantao));
  const [remuneradoExtra, setRemuneradoExtra] = useState(
    initialHoliday ? Boolean(initialHoliday.remuneradoExtra) : true
  );
  const [tech1Id, setTech1Id] = useState('');
  const [tech2Id, setTech2Id] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSelectHoliday = (id: string) => {
    setSelectedHolidayId(id);
    if (id === CUSTOM_HOLIDAY_VALUE) {
      setDate(week.startDate);
      setName('');
      setSemPlantao(false);
      setRemuneradoExtra(true);
      return;
    }
    const found = holidays.find((h) => h.id === id);
    if (found) {
      setDate(found.date);
      setName(found.name);
      setSemPlantao(Boolean(found.semPlantao));
      setRemuneradoExtra(Boolean(found.remuneradoExtra));
    }
  };

  // Sincroniza plantonistas já escalados na data selecionada (em qualquer semana do mês)
  useEffect(() => {
    const targetWeek =
      weeks.find((w) => date >= w.startDate && date <= w.endDate) || week;

    const existingOnDate = targetWeek.shifts.filter(
      (s) =>
        s.date === date &&
        s.status === ShiftStatus.PLANTAO_FERIADO &&
        s.technician?.team === TeamType.MATRIZ
    );
    const t1 = existingOnDate.find((s) => s.startTime === '07:00') || existingOnDate[0];
    const t2 = existingOnDate.find((s) => s.technicianId !== t1?.technicianId);

    const matchedHoliday = holidays.find((h) => h.date === date);
    setTech1Id(t1?.technicianId || matchedHoliday?.tech1Id || '');
    setTech2Id(t2?.technicianId || matchedHoliday?.tech2Id || '');
  }, [date, weeks, week, holidays]);

  const absentOnDate = useMemo(() => {
    const ids = new Set<string>();
    for (const a of absences) {
      if (date >= a.startDate && date <= a.endDate) ids.add(a.technicianId);
    }
    return ids;
  }, [absences, date]);

  const absentNames = useMemo(
    () => technicians.filter((t) => absentOnDate.has(t.id)).map((t) => t.name),
    [technicians, absentOnDate]
  );

  const allMatrizTechs = useMemo(
    () =>
      technicians
        .filter((t) => t.active && t.team === TeamType.MATRIZ)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [technicians]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Informe o nome do feriado.');
      return;
    }
    setSaving(true);
    try {
      await applyHolidaySchedule({
        date,
        name: name.trim(),
        semPlantao,
        remuneradoExtra: semPlantao ? false : remuneradoExtra,
        tech1Id: semPlantao ? null : tech1Id,
        tech2Id: semPlantao ? null : tech2Id,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao aplicar escala de feriado.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Escala de Feriado</h3>
              <p className="text-xs text-slate-500">
                Selecione um feriado cadastrado ou informe uma nova data.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSemPlantao(false)}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                !semPlantao ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              Com Plantão (Regra Sábado)
            </button>
            <button
              type="button"
              onClick={() => setSemPlantao(true)}
              className={`py-2 rounded-lg text-xs font-semibold transition ${
                semPlantao ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              Sem Expediente (Ninguém trabalha)
            </button>
          </div>

          {!semPlantao ? (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900 space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Regra de Sábado aplicada automaticamente:
              </p>
              <ul className="list-disc pl-5 space-y-0.5 text-blue-800">
                <li>Turno 1: 07:00 às 17:00 (Almoço 11:00 às 12:00)</li>
                <li>Turno 2: 08:00 às 18:00 (Almoço 12:00 às 13:00)</li>
                <li>Demais técnicos da Matriz ficam de Folga Feriado</li>
              </ul>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900">
              <strong>Feriado sem expediente:</strong> nenhum técnico será escalado nesta data (ex:
              1º de Janeiro). Todos ficam em Folga Feriado e o dia é dispensado de cobertura.
            </div>
          )}

          {absentNames.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <Palmtree className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Em férias/afastamento nesta data: <strong>{absentNames.join(', ')}</strong>{' '}
                (bloqueados para plantão e mantidos como Férias).
              </span>
            </div>
          )}

          {/* Lista selecionável dos feriados já cadastrados */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Feriado Cadastrado
            </label>
            <select
              value={selectedHolidayId}
              onChange={(e) => handleSelectHoliday(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {sortedHolidays.inWeek.length > 0 && (
                <optgroup label="Nesta semana">
                  {sortedHolidays.inWeek.map((h) => (
                    <option key={h.id} value={h.id}>
                      {formatDateBR(h.date)} — {h.name}
                      {h.semPlantao ? ' (Sem expediente)' : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              {sortedHolidays.others.length > 0 && (
                <optgroup label="Outros feriados cadastrados">
                  {sortedHolidays.others.map((h) => (
                    <option key={h.id} value={h.id}>
                      {formatDateBR(h.date)} ({h.date.slice(0, 4)}) — {h.name}
                      {h.semPlantao ? ' (Sem expediente)' : ''}
                    </option>
                  ))}
                </optgroup>
              )}
              <option value={CUSTOM_HOLIDAY_VALUE}>+ Outro feriado (informar manualmente)</option>
            </select>
          </div>

          {/* Campos manuais exibidos se escolher "+ Outro feriado" */}
          {selectedHolidayId === CUSTOM_HOLIDAY_VALUE && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Data do Feriado
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome do Feriado
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Natal"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
            </div>
          )}

          {!semPlantao && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                  <p className="text-xs font-bold text-blue-700">Turno 1 (07:00 às 17:00)</p>
                  <p className="text-[11px] text-slate-500 mb-2">Almoço: 11:00 às 12:00</p>
                  <select
                    value={tech1Id}
                    onChange={(e) => setTech1Id(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                    required
                  >
                    <option value="">Selecione...</option>
                    {allMatrizTechs.map((t) => {
                      const isAbsent = absentOnDate.has(t.id);
                      return (
                        <option key={t.id} value={t.id} disabled={isAbsent}>
                          {t.name}
                          {isAbsent ? ' (Férias)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                  <p className="text-xs font-bold text-blue-700">Turno 2 (08:00 às 18:00)</p>
                  <p className="text-[11px] text-slate-500 mb-2">Almoço: 12:00 às 13:00</p>
                  <select
                    value={tech2Id}
                    onChange={(e) => setTech2Id(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                    required
                  >
                    <option value="">Selecione...</option>
                    {allMatrizTechs.map((t) => {
                      const isAbsent = absentOnDate.has(t.id);
                      return (
                        <option key={t.id} value={t.id} disabled={isAbsent}>
                          {t.name}
                          {isAbsent ? ' (Férias)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={remuneradoExtra}
                  onChange={(e) => setRemuneradoExtra(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Feriado pago (contabilizado em Horas Pagas no Resumo RH)
              </label>
            </>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {saving ? 'Aplicando...' : 'Aplicar Escala de Feriado'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
