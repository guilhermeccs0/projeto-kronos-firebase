import { SkillLevel, TeamType } from '../enums';
import { TimeHHMM } from '../types';

export interface ITechnician {
  id: string;
  name: string;
  team: TeamType;
  baseStartTime: TimeHHMM;
  baseLunchStart: TimeHHMM;
  baseLunchEnd: TimeHHMM;
  baseEndTime: TimeHHMM;
  skillLevel: SkillLevel;
  sundayEligible: boolean;
  active: boolean;
  createdAt: string;
}

export interface ICreateTechnicianInput {
  name: string;
  team: TeamType;
  skillLevel: SkillLevel;
  sundayEligible: boolean;
  baseStartTime?: TimeHHMM;
  baseLunchStart?: TimeHHMM;
  baseLunchEnd?: TimeHHMM;
  baseEndTime?: TimeHHMM;
}

export interface IUpdateTechnicianInput {
  name?: string;
  team?: TeamType;
  skillLevel?: SkillLevel;
  sundayEligible?: boolean;
  active?: boolean;
}
