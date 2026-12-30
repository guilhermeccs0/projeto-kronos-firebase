export type TechnicianRoleTier = 'N1' | 'N2';

export interface IMonthlyIndividualResult {
  technicianId: string;
  technicianName: string;
  tier: TechnicianRoleTier;
  points: number;
  positiveEvaluations: number;
  obs: string;
}

export interface ITeamCriterion {
  id: string;
  name: string;
  score: number;
  maxScore: number;
}

export interface IExtraAwardEntry {
  tier: TechnicianRoleTier;
  technicianId: string;
  technicianName: string;
  positiveEvaluations: number;
}

export interface IRaffleResult {
  bonusAmount: number;
  bonusDescription: string;
  winnersCount: number;
  winnerIds: string[];
  winnerNames: string[];
  drawnAt?: string;
}

export interface IMonthlyResult {
  id: string; // YYYY-MM
  year: number;
  month: number;
  individuals: IMonthlyIndividualResult[];
  teamCriteria: ITeamCriterion[];
  extraAwardsOverride?: Partial<Record<TechnicianRoleTier, string>>;
  raffle: IRaffleResult;
  published?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export interface IRaffleCooldownStatus {
  blockedIds: string[];
  prev1Winners: string[];
  prev2Winners: string[];
  prev1Label: string;
  prev2Label: string;
}

export function normalizeRoleTier(value?: string): TechnicianRoleTier {
  return value === 'N2' ? 'N2' : 'N1';
}

export function clampIndividualPoints(value: number): number {
  const num = Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(10, num));
}

export function formatPointsObs(points: number): string {
  const safe = clampIndividualPoints(points);
  return `Atingiu ${safe * 10}%`;
}
