import React, { useState } from 'react';
import { Edit2, Plus, Shield, Trash2, UserCheck, Users, X } from 'lucide-react';
import { SKILL_LEVEL_META, SkillLevel, TeamType } from '../enums';
import { ITechnician } from '../interfaces';
import { useKronosStore } from '../stores';

export const TechniciansTab: React.FC = () => {
  const { technicians, createTechnician, updateTechnician, deleteTechnician, seedDefaultMatrizTeam } =
    useKronosStore();

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ITechnician | null>(null);
  const [name, setName] = useState('');
  const [team, setTeam] = useState<TeamType>(TeamType.MATRIZ);
  const [skillLevel, setSkillLevel] = useState<SkillLevel>(SkillLevel.NIVEL_2);
  const [sundayEligible, setSundayEligible] = useState(true);
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedFeedback, setSeedFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [error, setError] = useState('');

  const handleSeedDefault = async () => {
    setSeeding(true);
    setSeedFeedback(null);
    try {
      await seedDefaultMatrizTeam();
      setSeedFeedback({ type: 'ok', text: 'Equipe Matriz sincronizada com sucesso!' });
    } catch (err: any) {
      setSeedFeedback({
        type: 'err',
        text: err?.message || 'Erro ao gravar no Firestore. Verifique as regras e o console (F12).',
      });
    } finally {
      setSeeding(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTeam(TeamType.MATRIZ);
    setSkillLevel(SkillLevel.NIVEL_2);
    setSundayEligible(true);
    setActive(true);
    setError('');
    setShowModal(true);
  };

  const openEdit = (tech: ITechnician) => {
    setEditing(tech);
    setName(tech.name);
    setTeam(tech.team);
    setSkillLevel(tech.skillLevel ?? SkillLevel.NIVEL_2);
    setSundayEligible(tech.sundayEligible);
    setActive(tech.active);
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Informe o nome do técnico.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateTechnician(editing.id, {
          name: name.trim(),
          team,
          skillLevel,
          sundayEligible,
          active,
        });
      } else {
        await createTechnician({
          name: name.trim(),
          team,
          skillLevel,
          sundayEligible,
        });
      }
      setShowModal(false);
    } catch (err: any) {
      setError(err?.message || 'Erro ao salvar técnico.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tech: ITechnician) => {
    if (!window.confirm(`Deseja realmente remover o técnico ${tech.name}?`)) return;
    await deleteTechnician(tech.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Equipe Técnica</h2>
          <p className="text-sm text-slate-500">
            Cadastre técnicos e defina o peso de nível técnico que incide automaticamente na escala.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSeedDefault}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-sm font-semibold transition disabled:opacity-50"
          >
            <Users className="w-4 h-4" />
            {seeding ? 'Cadastrando...' : 'Cadastrar Equipe Matriz (8)'}
          </button>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Novo Técnico
          </button>
        </div>
      </div>

      {/* Legenda de Peso Técnico */}
      {seedFeedback && (
        <div
          className={`p-3.5 rounded-xl text-xs font-semibold border ${
            seedFeedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {seedFeedback.text}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[SkillLevel.NIVEL_1, SkillLevel.NIVEL_2, SkillLevel.NIVEL_3].map((lvl) => {
          const meta = SKILL_LEVEL_META[lvl];
          return (
            <div
              key={lvl}
              className="p-3.5 rounded-2xl bg-white border border-slate-200/80 flex items-start gap-3"
            >
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                  lvl === SkillLevel.NIVEL_1
                    ? 'bg-amber-100 text-amber-800'
                    : lvl === SkillLevel.NIVEL_2
                    ? 'bg-blue-100 text-blue-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {meta.shortLabel}
              </span>
              <div>
                <p className="text-xs font-bold text-slate-800">{meta.label}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{meta.description}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Grid de Técnicos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {technicians.map((tech) => {
          const meta = SKILL_LEVEL_META[tech.skillLevel ?? SkillLevel.NIVEL_2];
          return (
            <div
              key={tech.id}
              className={`p-5 rounded-2xl bg-white border transition shadow-xs ${
                tech.active ? 'border-slate-200/80' : 'border-slate-200 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white font-bold flex items-center justify-center shadow-sm">
                    {tech.name.charAt(0)}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{tech.name}</h3>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                        {tech.team === TeamType.MATRIZ ? 'Matriz' : 'Apoio Alagoas'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          tech.skillLevel === SkillLevel.NIVEL_1
                            ? 'bg-amber-100 text-amber-800'
                            : tech.skillLevel === SkillLevel.NIVEL_3
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(tech)}
                    className="p-2 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                    title="Editar"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(tech)}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                    title="Remover"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Shield className="w-3.5 h-3.5 text-blue-500" />
                  {tech.sundayEligible ? 'Elegível Domingo' : 'Sem plantão Domingo'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    tech.active ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {tech.active ? 'Ativo' : 'Inativo'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Criar/Editar (SEM campos de horário) */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto my-auto border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                {editing ? 'Editar Técnico' : 'Novo Técnico'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nome</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: JOÃO SILVA"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm uppercase"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Equipe</label>
                <select
                  value={team}
                  onChange={(e) => setTeam(e.target.value as TeamType)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                >
                  <option value={TeamType.MATRIZ}>Matriz</option>
                  <option value={TeamType.ALAGOAS}>Apoio Alagoas</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Peso de Nível Técnico (incide na escala)
                </label>
                <div className="space-y-2">
                  {[SkillLevel.NIVEL_1, SkillLevel.NIVEL_2, SkillLevel.NIVEL_3].map((lvl) => {
                    const meta = SKILL_LEVEL_META[lvl];
                    return (
                      <label
                        key={lvl}
                        className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                          skillLevel === lvl
                            ? 'border-blue-500 bg-blue-50/70'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="skillLevel"
                          checked={skillLevel === lvl}
                          onChange={() => setSkillLevel(lvl)}
                          className="mt-0.5 text-blue-600"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">{meta.label}</p>
                          <p className="text-[11px] text-slate-500">{meta.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={sundayEligible}
                    onChange={(e) => setSundayEligible(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Elegível para plantão de Domingo
                </label>
                {editing && (
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600"
                    />
                    Técnico ativo na escala
                  </label>
                )}
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
