import React, { useMemo, useState } from 'react';
import { AlertCircle, Info, X } from 'lucide-react';
import { ShiftStatus, TeamType } from '../enums';
import { IScheduleWeek, IShiftEntry } from '../interfaces';
import { useKronosStore } from '../stores';
import { formatDateBR } from '../utils/time.utils';

interface Props {
  week: IScheduleWeek;
  shift: IShiftEntry;
  onClose: () => void;
}

const STATUS_OPTIONS: { value: ShiftStatus; label: string }[] = [
  { value: ShiftStatus.TRABALHO, label: 'Trabalho Regular' },
  { value: ShiftStatus.FOLGA, label: 'Folga' },
  { value: ShiftStatus.PLANTAO_SAB, label: 'Plantão Sábado' },
  { value: ShiftStatus.PLANTAO_DOM, label: 'Plantão Domingo (08h–14h)' },
  { value: ShiftStatus.PLANTAO_FERIADO, label: 'Plantão Feriado' },
  { value: ShiftStatus.FOLGA_FERIADO, label: 'Folga Feriado' },
  { value: ShiftStatus.FERIAS, label: 'Férias / Afastamento' },
];

export const EditShiftModal: React.FC<Props> = ({ week, shift, onClose }) => {
  const { updateShift } = useKronosStore();

  const [status, setStatus] = useState<ShiftStatus>(shift.status);
  const [startTime, setStartTime] = useState(shift.startTime || '08:00');
  const [lunchStart, setLunchStart] = useState(shift.lunchStart || '12:00');
  const [lunchEnd, setLunchEnd] = useState(shift.lunchEnd || '13:00');
  const [endTime, setEndTime] = useState(shift.endTime || '17:30');
  const [notes, setNotes] = useState(shift.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isSundayAuto = shift.dayOfWeek === 0 && status === ShiftStatus.PLANTAO_DOM;
  const isSaturdayAuto = shift.dayOfWeek === 6 && status === ShiftStatus.PLANTAO_SAB;

  const currentSatShifts = useMemo(
    () =>
      week.shifts.filter(
        (s) =>
          s.dayOfWeek === 6 &&
          s.status === ShiftStatus.PLANTAO_SAB &&
          s.technician?.team === TeamType.MATRIZ
      ),
    [week.shifts]
  );

  const alreadyOnSat = currentSatShifts.some((s) => s.technicianId === shift.technicianId);
  const needsSatReplace = isSaturdayAuto && !alreadyOnSat && currentSatShifts.length >= 2;
  const [replaceTechId, setReplaceTechId] = useState<string>(
    currentSatShifts[1]?.technicianId || currentSatShifts[0]?.technicianId || ''
  );

  const isWorkingStatus =
    status === ShiftStatus.TRABALHO ||
    status === ShiftStatus.PLANTAO_SAB ||
    status === ShiftStatus.PLANTAO_DOM ||
    status === ShiftStatus.PLANTAO_FERIADO ||
    status === ShiftStatus.APOIO_ALAGOAS;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateShift(week.id, shift.id, {
        status,
        startTime: isWorkingStatus ? startTime : null,
        lunchStart: isWorkingStatus && status !== ShiftStatus.PLANTAO_DOM ? lunchStart : null,
        lunchEnd: isWorkingStatus && status !== ShiftStatus.PLANTAO_DOM ? lunchEnd : null,
        endTime: isWorkingStatus ? endTime : null,
        notes: notes.trim() || null,
        replaceTechnicianId: needsSatReplace ? replaceTechId : undefined,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao atualizar turno.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">
              Editar Turno — {shift.technician?.name || 'Técnico'}
            </h3>
            <p className="text-xs text-slate-500">{formatDateBR(shift.date)}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status do Dia</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ShiftStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          {isSundayAuto && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Regra Automática de Domingo</p>
                <p className="mt-0.5">
                  Horário fixo <strong>08:00 às 14:00</strong> (sem almoço). Segunda a Quinta será
                  recalculada para <strong>9h + 1h de almoço</strong>, Sexta e Sábado viram Folga, e
                  o plantonista anterior de Domingo será restaurado automaticamente.
                </p>
              </div>
            </div>
          )}

          {isSaturdayAuto && !alreadyOnSat && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-2">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Regra de Sábado (2 Técnicos por Sábado)</p>
                  <p className="mt-0.5">
                    O técnico assumirá o turno do substituído (07h–17h com folga Quarta ou 08h–18h
                    com folga Quinta) e a semana será rebalanceada para manter 100% de cobertura.
                  </p>
                </div>
              </div>

              {needsSatReplace && (
                <div>
                  <label className="block text-xs font-semibold text-blue-900 mb-1">
                    Qual plantonista de Sábado será substituído?
                  </label>
                  <select
                    value={replaceTechId}
                    onChange={(e) => setReplaceTechId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-blue-300 bg-white text-xs text-slate-800"
                  >
                    {currentSatShifts.map((s) => (
                      <option key={s.technicianId} value={s.technicianId}>
                        {s.technician?.name} ({s.startTime} às {s.endTime})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {isWorkingStatus && !isSundayAuto && !(isSaturdayAuto && !alreadyOnSat) && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Entrada</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Saída</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
              {status !== ShiftStatus.PLANTAO_DOM && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Início Almoço
                    </label>
                    <input
                      type="time"
                      value={lunchStart}
                      onChange={(e) => setLunchStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fim Almoço
                    </label>
                    <input
                      type="time"
                      value={lunchEnd}
                      onChange={(e) => setLunchEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observações</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opcional"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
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
              {saving ? 'Salvando...' : 'Salvar Alteração'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
