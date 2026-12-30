import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Dices,
  Eye,
  EyeOff,
  Gift,
  Image as ImageIcon,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { UserRole } from '../enums';
import {
  clampIndividualPoints,
  formatPointsObs,
  IMonthlyIndividualResult,
  IMonthlyResult,
  ITeamCriterion,
  TechnicianRoleTier,
} from '../interfaces';
import {
  computeExtraAwards,
  createDefaultMonthlyResult,
  DEFAULT_TEAM_CRITERIA,
  drawRaffleWinners,
  exportService,
  getDefaultRoleTierByName,
  getTeamMaxScore,
  getTeamTotalScore,
} from '../services';
import { useAuthStore, useKronosStore } from '../stores';
import { MONTH_NAMES } from '../utils/time.utils';
import { MonthYearPicker } from './MonthYearPicker';

export const ResultsTab: React.FC = () => {
  const { user } = useAuthStore();
  const {
    year,
    month,
    technicians,
    monthlyResult,
    prevMonthResult,
    raffleCooldown,
    loadingResult,
    savingResult,
    publishingResult,
    setPeriod,
    loadMonthlyResult,
    saveMonthlyResult,
    setMonthlyResultPublished,
    deleteMonthlyResult,
    showToast,
  } = useKronosStore();

  const isAdmin = user?.role === UserRole.ADMIN;
  const canEdit = user?.role === UserRole.ADMIN || user?.role === UserRole.GESTOR;
  const isResultPublished = Boolean(monthlyResult && monthlyResult.published !== false);

  const [draft, setDraft] = useState<IMonthlyResult | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isRolling, setIsRolling] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [addTechId, setAddTechId] = useState('');

  useEffect(() => {
    loadMonthlyResult(year, month);
  }, [year, month, loadMonthlyResult]);

  useEffect(() => {
    if (loadingResult) return;
    if (monthlyResult && monthlyResult.year === year && monthlyResult.month === month) {
      setDraft(structuredClone(monthlyResult));
      setIsDirty(false);
    } else if (technicians.length > 0) {
      setDraft(createDefaultMonthlyResult(year, month, technicians, prevMonthResult));
      setIsDirty(false);
    } else {
      setDraft(null);
    }
  }, [monthlyResult, prevMonthResult, loadingResult, year, month, technicians]);

  const blockedSet = useMemo(
    () => new Set(raffleCooldown?.blockedIds || []),
    [raffleCooldown]
  );
  const prev1Set = useMemo(
    () => new Set(raffleCooldown?.prev1Winners || []),
    [raffleCooldown]
  );

  const totalTeam = useMemo(
    () => (draft ? getTeamTotalScore(draft.teamCriteria) : 0),
    [draft]
  );
  const maxTeam = useMemo(
    () => (draft ? getTeamMaxScore(draft.teamCriteria) : 100),
    [draft]
  );
  const teamGoalMet = totalTeam >= 100;

  const extraAwards = useMemo(
    () => (draft ? computeExtraAwards(draft.individuals, draft.extraAwardsOverride) : []),
    [draft]
  );

  const eligibleForRaffle = useMemo(() => {
    if (!draft) return [];
    return draft.individuals.filter((ind) => !blockedSet.has(ind.technicianId));
  }, [draft, blockedSet]);

  const availableTechsToAdd = useMemo(() => {
    if (!draft) return [];
    const presentIds = new Set(draft.individuals.map((i) => i.technicianId));
    return technicians.filter((t) => t.active && !presentIds.has(t.id));
  }, [draft, technicians]);

  const tiersPresent = useMemo(() => {
    if (!draft) return [] as TechnicianRoleTier[];
    const set = new Set(draft.individuals.map((i) => i.tier));
    return (['N1', 'N2'] as const).filter((t) => set.has(t));
  }, [draft]);

  const updateDraft = (updater: (prev: IMonthlyResult) => IMonthlyResult) => {
    setDraft((prev) => {
      if (!prev) return prev;
      setIsDirty(true);
      return updater(prev);
    });
  };

  const handleUpdateIndividual = (
    techId: string,
    patch: Partial<IMonthlyIndividualResult>
  ) => {
    updateDraft((prev) => ({
      ...prev,
      individuals: prev.individuals.map((ind) => {
        if (ind.technicianId !== techId) return ind;
        const next = { ...ind, ...patch };
        if (patch.points !== undefined) {
          const safePoints = clampIndividualPoints(patch.points);
          next.points = safePoints;
          next.obs = formatPointsObs(safePoints);
        }
        return next;
      }),
    }));
  };

  const handleRemoveIndividual = (techId: string) => {
    updateDraft((prev) => ({
      ...prev,
      individuals: prev.individuals.filter((i) => i.technicianId !== techId),
      raffle: {
        ...prev.raffle,
        winnerIds: prev.raffle.winnerIds.filter((id) => id !== techId),
        winnerNames: prev.individuals
          .filter((i) => i.technicianId !== techId && prev.raffle.winnerIds.includes(i.technicianId))
          .map((i) => i.technicianName),
      },
    }));
  };

  const handleAddTechnician = () => {
    if (!addTechId) return;
    const tech = technicians.find((t) => t.id === addTechId);
    if (!tech) return;
    updateDraft((prev) => ({
      ...prev,
      individuals: [
        ...prev.individuals,
        {
          technicianId: tech.id,
          technicianName: tech.name,
          tier: getDefaultRoleTierByName(tech.name),
          points: 10,
          positiveEvaluations: 0,
          obs: 'Atingiu 100%',
        },
      ],
    }));
    setAddTechId('');
  };

  const handleUpdateCriterion = (id: string, patch: Partial<ITeamCriterion>) => {
    updateDraft((prev) => ({
      ...prev,
      teamCriteria: prev.teamCriteria.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  };

  const handleAddCriterion = () => {
    updateDraft((prev) => ({
      ...prev,
      teamCriteria: [
        ...prev.teamCriteria,
        {
          id: `crit_${Date.now()}`,
          name: 'Novo critério',
          score: 0,
          maxScore: 10,
        },
      ],
    }));
  };

  const handleRemoveCriterion = (id: string) => {
    updateDraft((prev) => ({
      ...prev,
      teamCriteria: prev.teamCriteria.filter((c) => c.id !== id),
    }));
  };

  const handleRestoreDefaultCriteria = () => {
    updateDraft((prev) => ({
      ...prev,
      teamCriteria: DEFAULT_TEAM_CRITERIA.map((c) => ({ ...c })),
    }));
  };

  const handleRunRaffle = () => {
    if (!draft || !teamGoalMet || eligibleForRaffle.length === 0) return;
    setIsRolling(true);

    let ticks = 0;
    const interval = setInterval(() => {
      ticks += 1;
      const preview = drawRaffleWinners(eligibleForRaffle, draft.raffle.winnersCount);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              raffle: {
                ...prev.raffle,
                winnerIds: preview.map((w) => w.technicianId),
                winnerNames: preview.map((w) => w.technicianName),
              },
            }
          : prev
      );

      if (ticks >= 10) {
        clearInterval(interval);
        const finalWinners = drawRaffleWinners(eligibleForRaffle, draft.raffle.winnersCount);
        setDraft((prev) =>
          prev
            ? {
                ...prev,
                raffle: {
                  ...prev.raffle,
                  winnerIds: finalWinners.map((w) => w.technicianId),
                  winnerNames: finalWinners.map((w) => w.technicianName),
                  drawnAt: new Date().toISOString(),
                },
              }
            : prev
        );
        setIsDirty(true);
        setIsRolling(false);
        showToast(
          'success',
          `Sorteio realizado! Ganhadores: ${finalWinners.map((w) => w.technicianName).join(', ')}`
        );
      }
    }, 65);
  };

  const handleToggleManualWinner = (ind: IMonthlyIndividualResult) => {
    if (!canEdit || !teamGoalMet || blockedSet.has(ind.technicianId)) return;
    updateDraft((prev) => {
      const exists = prev.raffle.winnerIds.includes(ind.technicianId);
      const nextIds = exists
        ? prev.raffle.winnerIds.filter((id) => id !== ind.technicianId)
        : [...prev.raffle.winnerIds, ind.technicianId];
      const nextNames = prev.individuals
        .filter((i) => nextIds.includes(i.technicianId))
        .map((i) => i.technicianName);

      return {
        ...prev,
        raffle: {
          ...prev.raffle,
          winnerIds: nextIds,
          winnerNames: nextNames,
          drawnAt: nextIds.length > 0 ? new Date().toISOString() : undefined,
        },
      };
    });
  };

  const handleClearWinners = () => {
    updateDraft((prev) => ({
      ...prev,
      raffle: {
        ...prev.raffle,
        winnerIds: [],
        winnerNames: [],
        drawnAt: undefined,
      },
    }));
  };

  const handleSave = async () => {
    if (!draft) return;
    await saveMonthlyResult({
      ...draft,
      updatedBy: user?.name || user?.username,
    });
    setIsDirty(false);
  };

  const handleDeleteSaved = async () => {
    if (
      !window.confirm(
        `Deseja limpar/excluir o resultado salvo de ${MONTH_NAMES[month - 1]}/${year}?`
      )
    ) {
      return;
    }
    await deleteMonthlyResult(year, month);
  };

  const handleCopyMessage = async () => {
    if (!draft) return;
    const text = exportService.formatMonthlyResultForMessage(draft);
    await navigator.clipboard.writeText(text);
    showToast('success', 'Mensagem do resultado copiada para o Teams / WhatsApp!');
  };

  const handleExportPng = async () => {
    if (!draft) return;
    await exportService.exportMonthlyResultToImage(draft);
    showToast('success', 'Imagem PNG do resultado baixada!');
  };

  const formatBRL = (value: number) =>
    value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  const perWinnerAmount =
    draft && draft.raffle.winnerIds.length > 0
      ? draft.raffle.bonusAmount / draft.raffle.winnerIds.length
      : draft && draft.raffle.winnersCount > 0
      ? draft.raffle.bonusAmount / draft.raffle.winnersCount
      : 0;

  return (
    <div className="space-y-5">
      {/* Cabeçalho com seletor de Mês/Ano e ações */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0B1E3D] to-[#1D4ED8] text-white flex items-center justify-center shadow-sm">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">
              Resultado & Premiação — {MONTH_NAMES[month - 1]}/{year}
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              {monthlyResult ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Salvo no Firebase
                </span>
              ) : (
                <span className="text-amber-600 font-semibold">Ainda não salvo neste mês</span>
              )}
              {isDirty && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                  Alterações não salvas
                </span>
              )}
            </div>
          </div>

          <div className="ml-1">
            <MonthYearPicker year={year} month={month} onChange={setPeriod} align="left" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && monthlyResult && (
            <button
              onClick={() => setMonthlyResultPublished(!isResultPublished)}
              disabled={publishingResult}
              title={
                isResultPublished
                  ? 'Resultado visível para todos — clique para ocultar para revisão'
                  : 'Resultado oculto — clique para liberar para todos os usuários'
              }
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition disabled:opacity-50 ${
                isResultPublished
                  ? 'border-slate-200 bg-slate-50/80 hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-800'
                  : 'border-emerald-500 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/25'
              }`}
            >
              {isResultPublished ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span>{publishingResult ? 'Ocultando...' : 'Publicado'}</span>
                  <span className="text-slate-300">|</span>
                  <EyeOff className="w-3.5 h-3.5 opacity-75" />
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4" />
                  <span>{publishingResult ? 'Liberando...' : 'Liberar Resultado'}</span>
                </>
              )}
            </button>
          )}

          {(isAdmin || isResultPublished) && (
            <>
              <button
                onClick={() => setShowPreview((v) => !v)}
                disabled={!draft}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition disabled:opacity-50"
              >
                <Eye className="w-4 h-4" />
                {showPreview ? 'Ocultar Prévia' : 'Prévia Texto'}
              </button>

              <button
                onClick={handleCopyMessage}
                disabled={!draft}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition disabled:opacity-50"
              >
                <Copy className="w-4 h-4" />
                Copiar Mensagem
              </button>

              <button
                onClick={handleExportPng}
                disabled={!draft}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition disabled:opacity-50"
              >
                <ImageIcon className="w-4 h-4" />
                Baixar PNG
              </button>
            </>
          )}

          {canEdit && monthlyResult && (isAdmin || isResultPublished) && (
            <button
              onClick={handleDeleteSaved}
              disabled={savingResult}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-transparent text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 text-xs font-semibold transition disabled:opacity-50"
              title="Excluir resultado salvo deste mês"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {canEdit && (isAdmin || isResultPublished) && (
            <button
              onClick={handleSave}
              disabled={!draft || savingResult}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingResult ? 'Salvando...' : 'Salvar Resultado'}
            </button>
          )}
        </div>
      </div>

      {/* Aviso de revisão para Administradores quando o resultado está oculto */}
      {isAdmin && monthlyResult && !isResultPublished && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-900 font-semibold">
          <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Este resultado está <strong>oculto</strong> para os demais usuários (visível apenas para
            Administradores).
          </span>
        </div>
      )}

      {/* Bloqueio de visualização para não-Administradores enquanto oculto ou não liberado */}
      {!isAdmin && !isResultPublished ? (
        <div className="bg-white rounded-2xl border border-amber-200/80 p-10 sm:p-12 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <EyeOff className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            Resultado de {MONTH_NAMES[month - 1]}/{year} em revisão
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            O resultado e a premiação deste mês ainda estão ocultos para revisão da administração e
            serão liberados para visualização em breve.
          </p>
        </div>
      ) : (
        <>

      {/* Prévia da Mensagem (Teams / WhatsApp) */}
      {showPreview && draft && (
        <div className="bg-[#1E1F22] text-slate-100 rounded-2xl p-4 border border-slate-700 shadow-inner">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-300">
              Prévia da Mensagem (Teams / WhatsApp)
            </span>
            <button
              onClick={handleCopyMessage}
              className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar
            </button>
          </div>
          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
            {exportService.formatMonthlyResultForMessage(draft)}
          </pre>
        </div>
      )}

      {loadingResult || !draft ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
          {loadingResult
            ? 'Carregando resultados do mês...'
            : 'Cadastre técnicos ativos para lançar os resultados do mês.'}
        </div>
      ) : (
        <>
          {/* Grid Principal: Esquerda (Individual) + Direita (Equipe + Premiação Extra) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Resultado Geral Individual */}
            <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
              <div className="px-5 py-3.5 bg-amber-300/80 border-b border-amber-400/50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-900" />
                  <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                    Resultado Geral Individual
                  </h3>
                </div>
                {canEdit && availableTechsToAdd.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={addTechId}
                      onChange={(e) => setAddTechId(e.target.value)}
                      className="text-xs bg-white border border-amber-500/40 rounded-lg px-2 py-1 text-slate-800 focus:outline-none"
                    >
                      <option value="">Adicionar técnico...</option>
                      {availableTechsToAdd.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.team})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleAddTechnician}
                      disabled={!addTechId}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B1E3D] text-white text-xs font-semibold hover:bg-blue-900 disabled:opacity-40 transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Incluir
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-blue-50 text-blue-900 text-xs uppercase tracking-wider border-b border-slate-200">
                      <th className="py-2.5 px-3 text-left font-bold w-28">Cargo</th>
                      <th className="py-2.5 px-3 text-left font-bold">Técnico</th>
                      <th className="py-2.5 px-3 text-center font-bold w-24">Pontos</th>
                      <th className="py-2.5 px-3 text-center font-bold w-32">Aval. Positivas</th>
                      <th className="py-2.5 px-3 text-left font-bold">OBS</th>
                      {canEdit && <th className="py-2.5 px-2 w-10" />}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {draft.individuals.map((ind, idx) => (
                      <tr
                        key={ind.technicianId}
                        className={idx % 2 === 0 ? 'bg-emerald-50/40' : 'bg-white'}
                      >
                        <td className="py-2 px-3">
                          {canEdit ? (
                            <select
                              value={ind.tier}
                              onChange={(e) =>
                                handleUpdateIndividual(ind.technicianId, {
                                  tier: e.target.value as TechnicianRoleTier,
                                })
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            >
                              <option value="N1">Técnico N1</option>
                              <option value="N2">Técnico N2</option>
                            </select>
                          ) : (
                            <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-xs font-bold text-slate-700">
                              {ind.tier}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 font-bold text-slate-900">
                          {ind.tier} - {ind.technicianName}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {canEdit ? (
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={1}
                              value={ind.points}
                              onChange={(e) =>
                                handleUpdateIndividual(ind.technicianId, {
                                  points: Number(e.target.value),
                                })
                              }
                              className="w-16 text-center px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                          ) : (
                            <span className="font-bold text-emerald-700">{ind.points}</span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {canEdit ? (
                            <input
                              type="number"
                              min={0}
                              value={ind.positiveEvaluations}
                              onChange={(e) =>
                                handleUpdateIndividual(ind.technicianId, {
                                  positiveEvaluations: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-20 text-center px-2 py-1 rounded-lg border border-slate-200 bg-white font-semibold text-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                            />
                          ) : (
                            <span className="font-semibold text-teal-700">
                              {ind.positiveEvaluations}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold ${
                              ind.points >= 10
                                ? 'bg-emerald-100 text-emerald-800'
                                : ind.points >= 7
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {formatPointsObs(ind.points)}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="py-2 px-2 text-right">
                            <button
                              onClick={() => handleRemoveIndividual(ind.technicianId)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                              title="Remover técnico deste mês"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Coluna Direita: Resultado por Equipe + Premiação Extra */}
            <div className="xl:col-span-5 space-y-5">
              {/* Resultado Por Equipe */}
              <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-amber-100 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-800" />
                    <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
                      Resultado Por Equipe
                    </h3>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleRestoreDefaultCriteria}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-amber-300 text-[11px] font-semibold text-amber-900 hover:bg-amber-50 transition"
                        title="Restaurar os 4 critérios padrão"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Padrão
                      </button>
                      <button
                        onClick={handleAddCriterion}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0B1E3D] text-white text-[11px] font-semibold hover:bg-blue-900 transition"
                      >
                        <Plus className="w-3 h-3" />
                        Critério
                      </button>
                    </div>
                  )}
                </div>

                <div className="divide-y divide-slate-100">
                  {draft.teamCriteria.map((c, idx) => (
                    <div
                      key={c.id}
                      className={`px-4 py-2.5 flex items-center gap-2 ${
                        idx % 2 === 0 ? 'bg-emerald-50/40' : 'bg-white'
                      }`}
                    >
                      {canEdit ? (
                        <input
                          type="text"
                          value={c.name}
                          onChange={(e) => handleUpdateCriterion(c.id, { name: e.target.value })}
                          className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                      ) : (
                        <span className="flex-1 text-xs font-semibold text-slate-800">
                          {c.name}
                        </span>
                      )}

                      <div className="flex items-center gap-1 shrink-0">
                        {canEdit ? (
                          <>
                            <input
                              type="number"
                              min={0}
                              value={c.score}
                              onChange={(e) =>
                                handleUpdateCriterion(c.id, {
                                  score: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-16 text-center px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                            />
                            <span className="text-[11px] text-slate-400">/</span>
                            <input
                              type="number"
                              min={0}
                              value={c.maxScore}
                              onChange={(e) =>
                                handleUpdateCriterion(c.id, {
                                  maxScore: Math.max(0, Number(e.target.value)),
                                })
                              }
                              title="Pontuação máxima do critério"
                              className="w-14 text-center px-1.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 focus:outline-none"
                            />
                            <button
                              onClick={() => handleRemoveCriterion(c.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                              title="Remover critério"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="font-extrabold text-sm text-emerald-700">
                            {c.score}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total Geral */}
                <div
                  className={`px-5 py-3.5 flex items-center justify-between border-t ${
                    teamGoalMet
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-amber-500 text-white border-amber-600'
                  }`}
                >
                  <div>
                    <span className="text-xs uppercase tracking-wider font-bold opacity-90">
                      Total Geral da Equipe
                    </span>
                    <p className="text-[11px] opacity-90">
                      {teamGoalMet
                        ? 'Meta atingida! Sorteio de bônus liberado.'
                        : `Faltam ${Math.max(0, 100 - totalTeam)} pts para liberar o sorteio (meta: 100).`}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-2xl font-black">{totalTeam}</span>
                    <span className="text-xs opacity-85 ml-1">/ {maxTeam}</span>
                  </div>
                </div>
              </section>

              {/* Premiação Extra (Avaliações Positivas) */}
              <section className="bg-gradient-to-br from-teal-700 to-emerald-800 text-white rounded-2xl p-5 shadow-md space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-amber-300" />
                    <h3 className="text-sm font-extrabold uppercase tracking-wide">
                      Premiação Extra (Avaliações Positivas)
                    </h3>
                  </div>
                </div>

                {extraAwards.length === 0 ? (
                  <p className="text-xs text-teal-100/90">
                    Informe o número de <strong>Avaliações Positivas</strong> na tabela individual
                    para calcular automaticamente o destaque de cada cargo (Técnico N1 e Técnico N2).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {extraAwards.map((award) => (
                      <div
                        key={award.tier}
                        className="flex items-center justify-between gap-2 bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-xs font-black">
                            {award.tier}
                          </span>
                          <span className="font-extrabold text-sm">{award.technicianName}</span>
                        </div>
                        <span className="text-xs font-bold text-teal-100">
                          {award.positiveEvaluations} avaliações positivas 🏅
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {canEdit && tiersPresent.length > 0 && (
                  <div className="pt-2 border-t border-white/15 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-teal-100/80 font-semibold">
                      Desempate / ajuste manual:
                    </span>
                    {tiersPresent.map((tier) => {
                      const group = draft.individuals.filter((i) => i.tier === tier);
                      return (
                        <select
                          key={tier}
                          value={draft.extraAwardsOverride?.[tier] || ''}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              extraAwardsOverride: {
                                ...(prev.extraAwardsOverride || {}),
                                [tier]: e.target.value || undefined,
                              },
                            }))
                          }
                          className="text-[11px] bg-white/15 border border-white/25 rounded-lg px-2 py-1 text-white focus:outline-none"
                        >
                          <option value="" className="text-slate-900">
                            {tier}: Automático
                          </option>
                          {group.map((g) => (
                            <option
                              key={g.technicianId}
                              value={g.technicianId}
                              className="text-slate-900"
                            >
                              {tier}: {g.technicianName} ({g.positiveEvaluations})
                            </option>
                          ))}
                        </select>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Bônus & Sorteio */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-[#0B1E3D] via-[#13326B] to-[#1D4ED8] text-white flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Gift className="w-5 h-5 text-amber-300" />
                <div>
                  <h3 className="text-sm font-extrabold uppercase tracking-wide">
                    Bônus & Sorteio da Equipe
                  </h3>
                  <p className="text-xs text-blue-200">
                    Todos os técnicos participam quando a equipe atinge 100 pts • Regra: 2 vitórias
                    seguidas = 1 mês fora
                  </p>
                </div>
              </div>

              {teamGoalMet ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Sorteio Liberado (100+ pts)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  Bloqueado ({totalTeam}/100 pts)
                </span>
              )}
            </div>

            <div className="p-5 space-y-5">
              {/* Configuração do Bônus */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Descrição do Bônus
                  </label>
                  {canEdit ? (
                    <input
                      type="text"
                      value={draft.raffle.bonusDescription}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          raffle: { ...prev.raffle, bonusDescription: e.target.value },
                        }))
                      }
                      placeholder="Flash ou brindes"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  ) : (
                    <p className="text-sm font-bold text-slate-900">
                      {draft.raffle.bonusDescription}
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Valor Total (R$)
                  </label>
                  {canEdit ? (
                    <input
                      type="number"
                      min={0}
                      step="10"
                      value={draft.raffle.bonusAmount}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          raffle: { ...prev.raffle, bonusAmount: Math.max(0, Number(e.target.value)) },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-extrabold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  ) : (
                    <p className="text-sm font-extrabold text-emerald-700">
                      {formatBRL(draft.raffle.bonusAmount)}
                    </p>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                    Qtd. de Ganhadores
                  </label>
                  {canEdit ? (
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, eligibleForRaffle.length)}
                      value={draft.raffle.winnersCount}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          raffle: {
                            ...prev.raffle,
                            winnersCount: Math.max(1, Number(e.target.value)),
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  ) : (
                    <p className="text-sm font-bold text-slate-900">{draft.raffle.winnersCount}</p>
                  )}
                </div>

                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-col justify-center">
                  <span className="text-[11px] font-bold uppercase text-emerald-700">
                    Valor por Ganhador
                  </span>
                  <span className="text-xl font-black text-emerald-800 mt-0.5">
                    {formatBRL(perWinnerAmount)}
                  </span>
                </div>
              </div>

              {/* Elegibilidade e Cooldown (2 meses seguidos = 1 mês fora) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Participantes do Sorteio ({eligibleForRaffle.length} elegível(is) de{' '}
                    {draft.individuals.length})
                  </h4>
                  {raffleCooldown && (
                    <span className="text-[11px] text-slate-500">
                      Histórico verificado: <strong>{raffleCooldown.prev2Label}</strong> e{' '}
                      <strong>{raffleCooldown.prev1Label}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {draft.individuals.map((ind) => {
                    const isBlocked = blockedSet.has(ind.technicianId);
                    const isWinner = draft.raffle.winnerIds.includes(ind.technicianId);
                    const wonPrev1 = prev1Set.has(ind.technicianId);

                    return (
                      <button
                        key={ind.technicianId}
                        type="button"
                        onClick={() => handleToggleManualWinner(ind)}
                        disabled={!canEdit || !teamGoalMet || isBlocked}
                        title={
                          isBlocked
                            ? `Inelegível neste mês: ganhou em ${raffleCooldown?.prev2Label} e ${raffleCooldown?.prev1Label}`
                            : canEdit && teamGoalMet
                            ? 'Clique para marcar/desmarcar manualmente como ganhador'
                            : ''
                        }
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition ${
                          isBlocked
                            ? 'bg-rose-50 border-rose-200 text-rose-600 cursor-not-allowed opacity-85'
                            : isWinner
                            ? 'bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/20 scale-[1.02]'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-blue-50 hover:border-blue-300'
                        }`}
                      >
                        {isBlocked ? (
                          <Lock className="w-3.5 h-3.5 text-rose-500" />
                        ) : isWinner ? (
                          <Trophy className="w-3.5 h-3.5 text-amber-300" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        )}
                        <span>{ind.technicianName}</span>
                        {isBlocked ? (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px]">
                            1 mês fora (2x seguidas)
                          </span>
                        ) : wonPrev1 ? (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              isWinner
                                ? 'bg-white/20 text-white'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            Ganhou mês anterior
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ações de Sorteio + Resultado */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
                <div className="space-y-1">
                  {draft.raffle.winnerNames.length > 0 ? (
                    <>
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        Ganhadores do Sorteio ({draft.raffle.winnerNames.length})
                      </p>
                      <p className="text-base font-extrabold text-slate-900">
                        🎉{' '}
                        {draft.raffle.winnerNames.length === 1
                          ? draft.raffle.winnerNames[0]
                          : `${draft.raffle.winnerNames.slice(0, -1).join(', ')} e ${
                              draft.raffle.winnerNames[draft.raffle.winnerNames.length - 1]
                            }`}{' '}
                        <span className="text-sm font-semibold text-emerald-700">
                          — {formatBRL(perWinnerAmount)} cada
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-500">
                      {teamGoalMet
                        ? 'Nenhum ganhador definido ainda. Clique em "Realizar Sorteio" ou selecione manualmente acima.'
                        : 'A equipe precisa atingir 100 pontos para liberar o sorteio.'}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2">
                    {draft.raffle.winnerIds.length > 0 && (
                      <button
                        onClick={handleClearWinners}
                        disabled={isRolling}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold transition"
                      >
                        Limpar Sorteio
                      </button>
                    )}
                    <button
                      onClick={handleRunRaffle}
                      disabled={!teamGoalMet || eligibleForRaffle.length === 0 || isRolling}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-extrabold shadow-md shadow-blue-600/25 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Dices className={`w-4 h-4 ${isRolling ? 'animate-spin' : ''}`} />
                      {isRolling ? 'Sorteando...' : 'Realizar Sorteio'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}
        </>
      )}
    </div>
  );
};
