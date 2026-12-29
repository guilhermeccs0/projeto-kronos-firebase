import React, { useState } from 'react';
import { ArrowLeftRight, Clock, X } from 'lucide-react';
import { ShiftStatus, TeamType } from '../enums';
import { IScheduleWeek, ITechnician } from '../interfaces';
import { useKronosStore } from '../stores';

interface Props {
  week: IScheduleWeek;
  technician: ITechnician;
  onClose: () => void;
}

export const EditWeekHoursModal: React.FC<Props> = ({ week, technician, onClose }) => {
  const { updateWeekTechHours, swapWeekTechHours, technicians } = useKronosStore();

  const sampleShift = week.shifts.find(
    (s) => s.technicianId === technician.id && s.status === ShiftStatus.TRABALHO
  );

  const [mode, setMode] = useState<'edit' | 'swap'>('edit');
  const [startTime, setStartTime] = useState(sampleShift?.startTime || technician.baseStartTime);
  const [lunchStart, setLunchStart] = useState(
    sampleShift?.lunchStart || technician.baseLunchStart
  );
  const [lunchEnd, setLunchEnd] = useState(sampleShift?.lunchEnd || technician.baseLunchEnd);
  const [endTime, setEndTime] = useState(sampleShift?.endTime || technician.baseEndTime);
  const [keepFri, setKeepFri] = useState(true);
  const [swapTargetId, setSwapTargetId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const swapCandidates = technicians.filter(
    (t) =>
      t.active &&
      t.team === TeamType.MATRIZ &&
      t.id !== technician.id &&
      week.shifts.some((s) => s.technicianId === t.id && s.status === ShiftStatus.TRABALHO)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (mode === 'swap') {
        if (!swapTargetId) {
          setError('Selecione um técnico para trocar os horários.');
          setSaving(false);
          return;
        }
        await swapWeekTechHours({
          weekId: week.id,
          techAId: technician.id,
          techBId: swapTargetId,
        });
      } else {
        await updateWeekTechHours({
          weekId: week.id,
          technicianId: technician.id,
          startTime,
          lunchStart,
          lunchEnd,
          endTime,
          keepFridayExtendedLunch: keepFri,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao atualizar horários da semana.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Horário Semanal — {technician.name}</h3>
            <p className="text-xs text-slate-500">Semana {week.weekNumber}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setMode('edit')}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mode === 'edit' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Ajustar Horário
            </button>
            <button
              type="button"
              onClick={() => setMode('swap')}
              className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                mode === 'swap' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Trocar com Colega
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'edit' ? (
            <>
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
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Início Almoço
                  </label>
                  <input
                    type="time"
                    value={lunchStart}
                    onChange={(e) => setLunchStart(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    required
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
                    required
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={keepFri}
                  onChange={(e) => setKeepFri(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Manter almoço de 1h30 na sexta-feira (se aplicável)
              </label>
            </>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Trocar faixa horária da semana com:
              </label>
              <select
                value={swapTargetId}
                onChange={(e) => setSwapTargetId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                required
              >
                <option value="">Selecione um técnico...</option>
                {swapCandidates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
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
              {saving ? 'Salvando...' : 'Aplicar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
