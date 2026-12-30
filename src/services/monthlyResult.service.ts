import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import { TeamType } from '../enums';
import {
  clampIndividualPoints,
  formatPointsObs,
  IExtraAwardEntry,
  IMonthlyIndividualResult,
  IMonthlyResult,
  IRaffleCooldownStatus,
  ITeamCriterion,
  ITechnician,
  normalizeRoleTier,
  TechnicianRoleTier,
} from '../interfaces';
import { MONTH_NAMES } from '../utils/time.utils';

const RESULTS_COL = 'monthlyResults';

const DEFAULT_N2_NAMES = new Set(['ELIZANGELA', 'KELTON', 'WLADIMIR']);

export function getDefaultRoleTierByName(name: string): TechnicianRoleTier {
  const normalized = name
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return DEFAULT_N2_NAMES.has(normalized) ? 'N2' : 'N1';
}

export const DEFAULT_TEAM_CRITERIA: ITeamCriterion[] = [
  { id: 'chamadas', name: 'Chamadas não atendidas', score: 20, maxScore: 20 },
  { id: 'satisfacao', name: 'Satisfação do cliente', score: 40, maxScore: 40 },
  { id: 'tme', name: 'TME (Tempo médio de espera)', score: 10, maxScore: 10 },
  { id: 'tickets', name: 'Status dos tickets', score: 30, maxScore: 30 },
];

export function getMonthDocId(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function getPreviousYearMonth(
  year: number,
  month: number,
  monthsBack: number
): { year: number; month: number; id: string; label: string } {
  const totalMonths = year * 12 + (month - 1) - monthsBack;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  return {
    year: targetYear,
    month: targetMonth,
    id: getMonthDocId(targetYear, targetMonth),
    label: `${MONTH_NAMES[targetMonth - 1]}/${targetYear}`,
  };
}

export function getTeamTotalScore(criteria: ITeamCriterion[]): number {
  return criteria.reduce((sum, item) => sum + (Number(item.score) || 0), 0);
}

export function getTeamMaxScore(criteria: ITeamCriterion[]): number {
  return criteria.reduce((sum, item) => sum + (Number(item.maxScore) || 0), 0);
}

export function computeExtraAwards(
  individuals: IMonthlyIndividualResult[],
  overrides?: Partial<Record<TechnicianRoleTier, string>>
): IExtraAwardEntry[] {
  const tiers: TechnicianRoleTier[] = ['N1', 'N2'];
  const awards: IExtraAwardEntry[] = [];

  for (const tier of tiers) {
    const group = individuals.filter((i) => i.tier === tier);
    if (group.length === 0) continue;

    const overrideId = overrides?.[tier];
    if (overrideId) {
      const manual = group.find((i) => i.technicianId === overrideId);
      if (manual) {
        awards.push({
          tier,
          technicianId: manual.technicianId,
          technicianName: manual.technicianName,
          positiveEvaluations: manual.positiveEvaluations,
        });
        continue;
      }
    }

    const sorted = [...group].sort((a, b) => b.positiveEvaluations - a.positiveEvaluations);
    const best = sorted[0];
    if (best && best.positiveEvaluations > 0) {
      awards.push({
        tier,
        technicianId: best.technicianId,
        technicianName: best.technicianName,
        positiveEvaluations: best.positiveEvaluations,
      });
    }
  }

  return awards;
}

export function drawRaffleWinners(
  eligible: IMonthlyIndividualResult[],
  count: number
): IMonthlyIndividualResult[] {
  const pool = [...eligible];
  const n = Math.min(Math.max(1, count), pool.length);

  for (let i = pool.length - 1; i > 0; i--) {
    let randIdx: number;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      randIdx = buf[0] % (i + 1);
    } else {
      randIdx = Math.floor(Math.random() * (i + 1));
    }
    [pool[i], pool[randIdx]] = [pool[randIdx], pool[i]];
  }

  return pool.slice(0, n);
}

export function createDefaultMonthlyResult(
  year: number,
  month: number,
  technicians: ITechnician[],
  previousResult?: IMonthlyResult | null
): IMonthlyResult {
  const activeMatriz = technicians.filter((t) => t.active && t.team === TeamType.MATRIZ);
  const baseList = activeMatriz.length > 0 ? activeMatriz : technicians.filter((t) => t.active);

  const prevTierMap = new Map<string, TechnicianRoleTier>();
  if (previousResult?.individuals) {
    for (const ind of previousResult.individuals) {
      prevTierMap.set(ind.technicianId, normalizeRoleTier(ind.tier));
    }
  }

  const individuals: IMonthlyIndividualResult[] = baseList.map((t) => ({
    technicianId: t.id,
    technicianName: t.name,
    tier: prevTierMap.get(t.id) || getDefaultRoleTierByName(t.name),
    points: 10,
    positiveEvaluations: 0,
    obs: 'Atingiu 100%',
  }));

  const teamCriteria: ITeamCriterion[] = previousResult?.teamCriteria?.length
    ? previousResult.teamCriteria.map((c) => ({ ...c, score: c.maxScore }))
    : DEFAULT_TEAM_CRITERIA.map((c) => ({ ...c }));

  return {
    id: getMonthDocId(year, month),
    year,
    month,
    individuals,
    teamCriteria,
    extraAwardsOverride: {},
    raffle: {
      bonusAmount: previousResult?.raffle?.bonusAmount ?? 300,
      bonusDescription: previousResult?.raffle?.bonusDescription || 'Flash ou brindes',
      winnersCount: previousResult?.raffle?.winnersCount ?? 3,
      winnerIds: [],
      winnerNames: [],
    },
    published: false,
    updatedAt: new Date().toISOString(),
  };
}

export const monthlyResultService = {
  async getByMonth(year: number, month: number): Promise<IMonthlyResult | null> {
    const db = getFirebaseDb();
    const id = getMonthDocId(year, month);
    const snap = await getDoc(doc(db, RESULTS_COL, id));
    if (!snap.exists()) return null;
    const raw = snap.data() as Omit<IMonthlyResult, 'id'>;
    const individuals = (raw.individuals || []).map((ind) => {
      const points = clampIndividualPoints(ind.points);
      return {
        ...ind,
        tier: normalizeRoleTier(ind.tier),
        points,
        obs: formatPointsObs(points),
      };
    });
    const extraAwardsOverride: Partial<Record<TechnicianRoleTier, string>> = {};
    if (raw.extraAwardsOverride?.N1) extraAwardsOverride.N1 = raw.extraAwardsOverride.N1;
    if (raw.extraAwardsOverride?.N2) extraAwardsOverride.N2 = raw.extraAwardsOverride.N2;
    return { id: snap.id, ...raw, individuals, extraAwardsOverride };
  },

  async save(result: IMonthlyResult): Promise<IMonthlyResult> {
    const db = getFirebaseDb();
    const id = getMonthDocId(result.year, result.month);
    const normalizedIndividuals = result.individuals.map((ind) => {
      const points = clampIndividualPoints(ind.points);
      return {
        ...ind,
        tier: normalizeRoleTier(ind.tier),
        points,
        obs: formatPointsObs(points),
      };
    });

    const payload: Omit<IMonthlyResult, 'id'> = {
      year: result.year,
      month: result.month,
      individuals: normalizedIndividuals,
      teamCriteria: result.teamCriteria,
      extraAwardsOverride: result.extraAwardsOverride || {},
      raffle: {
        bonusAmount: Number(result.raffle.bonusAmount) || 0,
        bonusDescription: result.raffle.bonusDescription || 'Flash ou brindes',
        winnersCount: Math.max(1, Number(result.raffle.winnersCount) || 1),
        winnerIds: result.raffle.winnerIds || [],
        winnerNames: result.raffle.winnerNames || [],
        ...(result.raffle.drawnAt ? { drawnAt: result.raffle.drawnAt } : {}),
      },
      published: result.published ?? false,
      updatedAt: new Date().toISOString(),
      ...(result.updatedBy ? { updatedBy: result.updatedBy } : {}),
    };
    await setDoc(doc(db, RESULTS_COL, id), payload);
    return { id, ...payload };
  },

  async setPublished(year: number, month: number, published: boolean): Promise<void> {
    const db = getFirebaseDb();
    const id = getMonthDocId(year, month);
    await updateDoc(doc(db, RESULTS_COL, id), { published });
  },

  async remove(year: number, month: number): Promise<void> {
    const db = getFirebaseDb();
    const id = getMonthDocId(year, month);
    await deleteDoc(doc(db, RESULTS_COL, id));
  },

  /**
   * Busca os 2 meses imediatamente anteriores para aplicar a regra:
   * Se o técnico ganhou 2 meses seguidos, fica 1 mês fora (inelegível neste mês).
   */
  async getCooldownStatus(year: number, month: number): Promise<{
    cooldown: IRaffleCooldownStatus;
    prev1Result: IMonthlyResult | null;
  }> {
    const prev1 = getPreviousYearMonth(year, month, 1);
    const prev2 = getPreviousYearMonth(year, month, 2);

    const [prev1Result, prev2Result] = await Promise.all([
      this.getByMonth(prev1.year, prev1.month),
      this.getByMonth(prev2.year, prev2.month),
    ]);

    const prev1Winners = prev1Result?.raffle?.winnerIds || [];
    const prev2Winners = prev2Result?.raffle?.winnerIds || [];
    const prev2Set = new Set(prev2Winners);
    const blockedIds = prev1Winners.filter((id) => prev2Set.has(id));

    return {
      cooldown: {
        blockedIds,
        prev1Winners,
        prev2Winners,
        prev1Label: prev1.label,
        prev2Label: prev2.label,
      },
      prev1Result,
    };
  },
};
