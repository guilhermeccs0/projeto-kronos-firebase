import { SkillLevel } from '../enums';

export interface IMonthlyIndividualResult {
  technicianId: string;
  technicianName: string;
  tier: 'N1' | 'N2' | 'N3';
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
  tier: 'N1' | 'N2' | 'N3';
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
  extraAwardsOverride?: Partial<Record<'N1' | 'N2' | 'N3', string>>;
  raffle: IRaffleResult;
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

export function skillLevelToTier(level: SkillLevel): 'N1' | 'N2' | 'N3' {
  if (level === SkillLevel.NIVEL_2) return 'N2';
  if (level === SkillLevel.NIVEL_3) return 'N3';
  return 'N1';
}
