import React, { useMemo, useState } from 'react';
import { Cake, CalendarOff, Clock, Plus, Stethoscope, Trash2 } from 'lucide-react';
import { ABSENCE_TYPE_LABELS, AbsenceType, TeamType } from '../enums';
import { useKronosStore } from '../stores';
import { formatDateBR } from '../utils/time.utils';

const LEAVE_OPTIONS: { value: AbsenceType; label: string }[] = [
  { value: AbsenceType.ATESTADO, label: 'Atestado' },
  { value: AbsenceType.FOLGA_BANCO, label: 'Folga Banco' },
  { value: AbsenceType.DAY_OFF_ANIVERSARIO, label: 'Day off Aniversário' },
];

function getLeaveVisual(type: AbsenceType) {
  switch (type) {
    case AbsenceType.ATESTADO:
      return {
        icon: <Stethoscope className="w-4 h-4" />,
        iconBg: 'bg-rose-50 text-rose-600',
        badge: 'bg-rose-100 text-rose-700',
      };
    case AbsenceType.FOLGA_BANCO:
      return {
        icon: <Clock className="w-4 h-4" />,
        iconBg: 'bg-indigo-50 text-indigo-600',
        badge: 'bg-indigo-100 text-indigo-700',
      };
    case AbsenceType.DAY_OFF_ANIVERSARIO:
      return {
        icon: <Cake className="w-4 h-4" />,
        iconBg: 'bg-fuchsia-50 text-fuchsia-600',
        badge: 'bg-fuchsia-100 text-fuchsia-700',
      };
    default:
      return {
        icon: <CalendarOff className="w-4 h-4" />,
        iconBg: 'bg-amber-50 text-amber-600',
        badge: 'bg-amber-100 text-amber-700',
      };
  }
}

export const LeavesTab: React.FC = () => {
  const { technicians, absences, createAbsence, deleteAbsence } = useKronosStore();

  const [technicianId, setTechnicianId] = useState('');
  const [type, setType] = useState<AbsenceType>(AbsenceType.ATESTADO);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matrizTechs = technicians.filter((t) => t.active && t.team === TeamType.MATRIZ);

  const leaveRecords = useMemo(
    () => absences.filter((a) => a.type !== AbsenceType.FERIAS),
    [absences]
  );

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    if (!endDate || type === AbsenceType.DAY_OFF_ANIVERSARIO || type === AbsenceType.FOLGA_BANCO) {
      setEndDate(val);
    }
  };

  const handleTypeChange = (nextType: AbsenceType) => {
    setType(nextType);
    if (
      startDate &&
      (nextType === AbsenceType.DAY_OFF_ANIVERSARIO || nextType === AbsenceType.FOLGA_BANCO) &&
      !endDate
    ) {
      setEndDate(startDate);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!technicianId || !startDate || !endDate) {
      setError('Preencha técnico, data inicial e data final.');
      return;
    }
    setSaving(true);
    try {
      await createAbsence({
        technicianId,
        type,
        startDate,
        endDate,
        notes: notes.trim() || undefined,
      });
      setStartDate('');
      setEndDate('');
      setNotes('');
    } catch (err: any) {
      setError(err?.message || 'Erro ao cadastrar folga/afastamento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Folgas e Afastamentos</h2>
        <p className="text-sm text-slate-500">
          Registre atestados, folgas de banco de horas e day off de aniversário. A escala já gerada
          é atualizada automaticamente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Técnico</label>
            <select
              value={technicianId}
              onChange={(e) => setTechnicianId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            >
              <option value="">Selecione...</option>
              {matrizTechs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo</label>
            <select
              value={type}
              onChange={(e) => handleTypeChange(e.target.value as AbsenceType)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
            >
              {LEAVE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Início</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fim</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Cadastrar'}
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Observação (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Atestado médico 2 dias, compensação de horas, aniversário..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        {leaveRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Nenhuma folga ou afastamento cadastrado.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {leaveRecords.map((a) => {
              const vis = getLeaveVisual(a.type);
              const label = ABSENCE_TYPE_LABELS[a.type] || a.type;
              const dateRange =
                a.startDate === a.endDate
                  ? formatDateBR(a.startDate)
                  : `${formatDateBR(a.startDate)} até ${formatDateBR(a.endDate)}`;
              return (
                <div key={a.id} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`p-2.5 rounded-xl ${vis.iconBg}`}>{vis.icon}</div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-slate-900">
                          {a.technician?.name || 'Técnico'}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${vis.badge}`}
                        >
                          {label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {dateRange}
                        {a.notes ? ` • ${a.notes}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => deleteAbsence(a.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Remover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
