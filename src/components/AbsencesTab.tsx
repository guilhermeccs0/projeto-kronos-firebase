import React, { useMemo, useState } from 'react';
import { Palmtree, Plus, Trash2 } from 'lucide-react';
import { ABSENCE_TYPE_LABELS, AbsenceType, TeamType } from '../enums';
import { useKronosStore } from '../stores';
import { formatDateBR } from '../utils/time.utils';

export const AbsencesTab: React.FC = () => {
  const { technicians, absences, createAbsence, deleteAbsence } = useKronosStore();

  const [technicianId, setTechnicianId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const matrizTechs = technicians.filter((t) => t.active && t.team === TeamType.MATRIZ);
  const vacationRecords = useMemo(
    () => absences.filter((a) => a.type === AbsenceType.FERIAS),
    [absences]
  );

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
        type: AbsenceType.FERIAS,
        startDate,
        endDate,
        notes: notes.trim() || undefined,
      });
      setStartDate('');
      setEndDate('');
      setNotes('');
    } catch (err: any) {
      setError(err?.message || 'Erro ao cadastrar férias.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Férias</h2>
        <p className="text-sm text-slate-500">
          Ao cadastrar ou remover férias, a escala já gerada é atualizada automaticamente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
      >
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
          <label className="block text-xs font-semibold text-slate-700 mb-1">Início</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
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

        {error && (
          <div className="md:col-span-5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
      </form>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        {vacationRecords.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Nenhuma férias cadastrada.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {vacationRecords.map((a) => (
              <div key={a.id} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                    <Palmtree className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {a.technician?.name || 'Técnico'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ABSENCE_TYPE_LABELS[a.type] || a.type} • {formatDateBR(a.startDate)} até{' '}
                      {formatDateBR(a.endDate)}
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
