import React, { useMemo, useState } from 'react';
import { CalendarDays, DownloadCloud, Edit2, Palmtree, Plus, Trash2, Users, X } from 'lucide-react';
import { TeamType } from '../enums';
import { IHoliday } from '../interfaces';
import { useKronosStore } from '../stores';
import { formatDateBR } from '../utils/time.utils';

export const HolidaysTab: React.FC = () => {
  const {
    holidays,
    technicians,
    absences,
    upsertHoliday,
    updateHoliday,
    deleteHoliday,
    importNationalHolidays,
    importingHolidays,
  } = useKronosStore();

  const [importYear, setImportYear] = useState<number>(2027);

  // Form de novo feriado
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [semPlantao, setSemPlantao] = useState(false);
  const [remuneradoExtra, setRemuneradoExtra] = useState(true);
  const [tech1Id, setTech1Id] = useState('');
  const [tech2Id, setTech2Id] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Modal de edição
  const [editing, setEditing] = useState<IHoliday | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editName, setEditName] = useState('');
  const [editSemPlantao, setEditSemPlantao] = useState(false);
  const [editRemunerado, setEditRemunerado] = useState(true);
  const [editTech1Id, setEditTech1Id] = useState('');
  const [editTech2Id, setEditTech2Id] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const matrizTechs = useMemo(
    () =>
      technicians
        .filter((t) => t.active && t.team === TeamType.MATRIZ)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [technicians]
  );

  const techNameById = useMemo(
    () => new Map(technicians.map((t) => [t.id, t.name])),
    [technicians]
  );

  const getAbsentIdsOn = (targetDate: string) => {
    const ids = new Set<string>();
    if (!targetDate) return ids;
    for (const a of absences) {
      if (targetDate >= a.startDate && targetDate <= a.endDate) ids.add(a.technicianId);
    }
    return ids;
  };

  const formAbsentIds = useMemo(() => getAbsentIdsOn(date), [absences, date]);
  const editAbsentIds = useMemo(() => getAbsentIdsOn(editDate), [absences, editDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!date || !name.trim()) return;
    if (!semPlantao && ((tech1Id && !tech2Id) || (!tech1Id && tech2Id))) {
      setFormError('Selecione os 2 técnicos do plantão ou deixe ambos em branco.');
      return;
    }
    if (!semPlantao && tech1Id && tech1Id === tech2Id) {
      setFormError('Selecione 2 técnicos distintos para o Turno 1 e Turno 2.');
      return;
    }

    setSaving(true);
    try {
      await upsertHoliday({
        date,
        name: name.trim(),
        semPlantao,
        remuneradoExtra: semPlantao ? false : remuneradoExtra,
        tech1Id: semPlantao ? null : tech1Id || null,
        tech2Id: semPlantao ? null : tech2Id || null,
      });
      setDate('');
      setName('');
      setSemPlantao(false);
      setRemuneradoExtra(true);
      setTech1Id('');
      setTech2Id('');
    } catch (err: any) {
      setFormError(err?.message || 'Erro ao salvar feriado.');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (h: IHoliday) => {
    setEditing(h);
    setEditDate(h.date);
    setEditName(h.name);
    setEditSemPlantao(Boolean(h.semPlantao));
    setEditRemunerado(Boolean(h.remuneradoExtra));
    setEditTech1Id(h.tech1Id || '');
    setEditTech2Id(h.tech2Id || '');
    setEditError('');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditError('');

    if (!editSemPlantao && ((editTech1Id && !editTech2Id) || (!editTech1Id && editTech2Id))) {
      setEditError('Selecione os 2 técnicos do plantão ou deixe ambos em branco.');
      return;
    }
    if (!editSemPlantao && editTech1Id && editTech1Id === editTech2Id) {
      setEditError('Selecione 2 técnicos distintos para o Turno 1 e Turno 2.');
      return;
    }

    setEditSaving(true);
    try {
      await updateHoliday(editing.id, {
        date: editDate,
        name: editName.trim(),
        semPlantao: editSemPlantao,
        remuneradoExtra: editSemPlantao ? false : editRemunerado,
        tech1Id: editSemPlantao ? null : editTech1Id || null,
        tech2Id: editSemPlantao ? null : editTech2Id || null,
      });
      setEditing(null);
    } catch (err: any) {
      setEditError(err?.message || 'Erro ao atualizar feriado.');
    } finally {
      setEditSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Feriados</h2>
          <p className="text-sm text-slate-500">
            Cadastre e edite feriados com os técnicos escalados (regra sábado) ou sem expediente.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={importYear}
            onChange={(e) => setImportYear(Number(e.target.value))}
            className="px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            title="Ano para importar feriados nacionais"
          >
            {[2026, 2027, 2028, 2029, 2030].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            onClick={() => importNationalHolidays(importYear)}
            disabled={importingHolidays}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-sm font-semibold transition disabled:opacity-50"
          >
            <DownloadCloud className="w-4 h-4" />
            {importingHolidays ? 'Importando...' : `Importar Feriados BR (${importYear})`}
          </button>
        </div>
      </div>

      {/* Formulário de Novo Feriado */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Data</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm"
              required
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Feriado
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Confraternização Universal"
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
            {saving ? 'Salvando...' : 'Salvar Feriado'}
          </button>
        </div>

        {!semPlantao && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-blue-700 mb-1">
                Turno 1 (07:00 às 17:00 • Almoço 11:00–12:00)
              </label>
              <select
                value={tech1Id}
                onChange={(e) => setTech1Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="">Definir depois / Automático</option>
                {matrizTechs.map((t) => {
                  const absent = formAbsentIds.has(t.id);
                  return (
                    <option key={t.id} value={t.id} disabled={absent}>
                      {t.name}
                      {absent ? ' (Férias)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-blue-700 mb-1">
                Turno 2 (08:00 às 18:00 • Almoço 12:00–13:00)
              </label>
              <select
                value={tech2Id}
                onChange={(e) => setTech2Id(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="">Definir depois / Automático</option>
                {matrizTechs.map((t) => {
                  const absent = formAbsentIds.has(t.id);
                  return (
                    <option key={t.id} value={t.id} disabled={absent}>
                      {t.name}
                      {absent ? ' (Férias)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-5 pt-1">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={semPlantao}
              onChange={(e) => setSemPlantao(e.target.checked)}
              className="rounded border-slate-300 text-rose-600"
            />
            Sem expediente (nenhum técnico trabalha — ex: 01/01)
          </label>

          {!semPlantao && (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={remuneradoExtra}
                onChange={(e) => setRemuneradoExtra(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Feriado pago (contabilizar em Horas Pagas no RH)
            </label>
          )}
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {formError}
          </div>
        )}
      </form>

      {/* Lista de Feriados */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        {holidays.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Nenhum feriado cadastrado. Use o botão acima para importar os feriados nacionais do ano.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {holidays.map((h) => {
              const t1Name = h.tech1Id ? techNameById.get(h.tech1Id) : null;
              const t2Name = h.tech2Id ? techNameById.get(h.tech2Id) : null;

              return (
                <div
                  key={h.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/50 transition"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 ${
                        h.semPlantao ? 'bg-rose-50 text-rose-600' : 'bg-indigo-50 text-indigo-600'
                      }`}
                    >
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900">{h.name}</p>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-xs font-semibold text-slate-500">
                          {formatDateBR(h.date)}/{h.date.slice(0, 4)}
                        </span>
                        {h.semPlantao ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-semibold">
                            Sem expediente (Ninguém trabalha)
                          </span>
                        ) : h.remuneradoExtra ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold">
                            Plantão Pago (RH)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                            Plantão Normal
                          </span>
                        )}

                        {!h.semPlantao && (t1Name || t2Name) && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/80 text-blue-800 text-[11px] font-semibold">
                            <Users className="w-3 h-3 text-blue-600" />
                            {t1Name ? `07h–17h: ${t1Name}` : 'Turno 1: —'}
                            {' • '}
                            {t2Name ? `08h–18h: ${t2Name}` : 'Turno 2: —'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(h)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:bg-blue-50 transition"
                      title="Editar Feriado e Técnicos"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    <button
                      onClick={() => deleteHoliday(h.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                      title="Remover"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Editar Feriado */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">Editar Feriado</h3>
                  <p className="text-xs text-slate-500">
                    Defina os técnicos do plantão ou marque sem expediente.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setEditing(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setEditSemPlantao(false)}
                  className={`py-2 rounded-lg text-xs font-semibold transition ${
                    !editSemPlantao ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Com Plantão (Regra Sábado)
                </button>
                <button
                  type="button"
                  onClick={() => setEditSemPlantao(true)}
                  className={`py-2 rounded-lg text-xs font-semibold transition ${
                    editSemPlantao ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Sem Expediente (Ninguém trabalha)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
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
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    required
                  />
                </div>
              </div>

              {editAbsentIds.size > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <Palmtree className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Em férias nesta data:{' '}
                    <strong>
                      {Array.from(editAbsentIds)
                        .map((id) => techNameById.get(id))
                        .filter(Boolean)
                        .join(', ')}
                    </strong>
                    .
                  </span>
                </div>
              )}

              {!editSemPlantao && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                      <p className="text-xs font-bold text-blue-700">Turno 1 (07:00 às 17:00)</p>
                      <p className="text-[11px] text-slate-500 mb-2">Almoço: 11:00 às 12:00</p>
                      <select
                        value={editTech1Id}
                        onChange={(e) => setEditTech1Id(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                      >
                        <option value="">Sem técnico definido</option>
                        {matrizTechs.map((t) => {
                          const absent = editAbsentIds.has(t.id);
                          return (
                            <option key={t.id} value={t.id} disabled={absent}>
                              {t.name}
                              {absent ? ' (Férias)' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60">
                      <p className="text-xs font-bold text-blue-700">Turno 2 (08:00 às 18:00)</p>
                      <p className="text-[11px] text-slate-500 mb-2">Almoço: 12:00 às 13:00</p>
                      <select
                        value={editTech2Id}
                        onChange={(e) => setEditTech2Id(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                      >
                        <option value="">Sem técnico definido</option>
                        {matrizTechs.map((t) => {
                          const absent = editAbsentIds.has(t.id);
                          return (
                            <option key={t.id} value={t.id} disabled={absent}>
                              {t.name}
                              {absent ? ' (Férias)' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={editRemunerado}
                      onChange={(e) => setEditRemunerado(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Feriado pago (contabilizado em Horas Pagas no Resumo RH)
                  </label>
                </>
              )}

              {editError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {editSaving ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
