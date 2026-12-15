import React, { useState } from 'react';
import { CalendarCheck, X } from 'lucide-react';
import { ShiftStatus, SkillLevel, TeamType } from '../enums';
import { IScheduleWeek } from '../interfaces';
import { useKronosStore } from '../stores';

interface Props {
  week: IScheduleWeek;
  onClose: () => void;
}

export const EditWeekOnCallModal: React.FC<Props> = ({ week, onClose }) => {
  const { technicians, updateWeekOnCall } = useKronosStore();

  const satShifts = week.shifts.filter(
    (s) => s.dayOfWeek === 6 && s.status === ShiftStatus.PLANTAO_SAB
  );
  const sunShift = week.shifts.find(
    (s) => s.dayOfWeek === 0 && s.status === ShiftStatus.PLANTAO_DOM
  );

  const sat1Default =
    satShifts.find((s) => s.startTime === '07:00')?.technicianId || satShifts[0]?.technicianId || '';
  const sat2Default =
    satShifts.find((s) => s.technicianId !== sat1Default)?.technicianId || '';

  const [satTech1Id, setSatTech1Id] = useState(sat1Default);
  const [satTech2Id, setSatTech2Id] = useState(sat2Default);
  const [sunTechId, setSunTechId] = useState(sunShift?.technicianId || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const eligibleSat = technicians.filter(
    (t) => t.active && t.team === TeamType.MATRIZ && t.skillLevel >= SkillLevel.NIVEL_2
  );
  const eligibleSun = eligibleSat.filter((t) => t.sundayEligible);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await updateWeekOnCall({
        weekId: week.id,
        satTech1Id,
        satTech2Id,
        sunTechId,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Erro ao atualizar plantões.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
              <CalendarCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900">Plantões da Semana {week.weekNumber}</h3>
              <p className="text-xs text-slate-500">
                Folgas e horários de cobertura são recalculados automaticamente.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sábado Turno 1 (07:00 às 17:00 • Folga Quarta)
            </label>
            <select
              value={satTech1Id}
              onChange={(e) => setSatTech1Id(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            >
              <option value="">Selecione...</option>
              {eligibleSat.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sábado Turno 2 (08:00 às 18:00 • Folga Quinta)
            </label>
            <select
              value={satTech2Id}
              onChange={(e) => setSatTech2Id(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            >
              <option value="">Selecione...</option>
              {eligibleSat.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Domingo (08:00 às 14:00 • Seg–Qui 9h • Folga Sex/Sáb)
            </label>
            <select
              value={sunTechId}
              onChange={(e) => setSunTechId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            >
              <option value="">Selecione...</option>
              {eligibleSun.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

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
              {saving ? 'Recalculando...' : 'Salvar Plantões'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
