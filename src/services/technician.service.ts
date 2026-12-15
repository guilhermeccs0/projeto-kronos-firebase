import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  updateDoc,
} from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import { SkillLevel, TeamType } from '../enums';
import {
  ICreateTechnicianInput,
  ITechnician,
  IUpdateTechnicianInput,
} from '../interfaces';

const TECHS_COL = 'technicians';

const INITIAL_TEAM: Array<Omit<ITechnician, 'id' | 'createdAt'>> = [
  {
    name: 'BIONOR',
    team: TeamType.MATRIZ,
    baseStartTime: '07:00',
    baseLunchStart: '11:00',
    baseLunchEnd: '12:00',
    baseEndTime: '16:30',
    skillLevel: SkillLevel.NIVEL_3,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'ELIZÂNGELA',
    team: TeamType.MATRIZ,
    baseStartTime: '08:00',
    baseLunchStart: '11:00',
    baseLunchEnd: '12:00',
    baseEndTime: '17:30',
    skillLevel: SkillLevel.NIVEL_2,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'WLADIMIR',
    team: TeamType.MATRIZ,
    baseStartTime: '08:30',
    baseLunchStart: '12:30',
    baseLunchEnd: '13:30',
    baseEndTime: '18:00',
    skillLevel: SkillLevel.NIVEL_2,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'GUILHERME',
    team: TeamType.MATRIZ,
    baseStartTime: '09:30',
    baseLunchStart: '13:00',
    baseLunchEnd: '14:00',
    baseEndTime: '19:00',
    skillLevel: SkillLevel.NIVEL_3,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'DEIVIDSON',
    team: TeamType.MATRIZ,
    baseStartTime: '08:00',
    baseLunchStart: '11:00',
    baseLunchEnd: '12:00',
    baseEndTime: '17:30',
    skillLevel: SkillLevel.NIVEL_2,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'PAULO',
    team: TeamType.MATRIZ,
    baseStartTime: '08:30',
    baseLunchStart: '12:30',
    baseLunchEnd: '13:30',
    baseEndTime: '18:00',
    skillLevel: SkillLevel.NIVEL_2,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'KELTON',
    team: TeamType.MATRIZ,
    baseStartTime: '08:00',
    baseLunchStart: '12:00',
    baseLunchEnd: '13:00',
    baseEndTime: '17:30',
    skillLevel: SkillLevel.NIVEL_2,
    sundayEligible: true,
    active: true,
  },
  {
    name: 'PAIVA',
    team: TeamType.MATRIZ,
    baseStartTime: '08:00',
    baseLunchStart: '12:00',
    baseLunchEnd: '13:00',
    baseEndTime: '17:30',
    skillLevel: SkillLevel.NIVEL_1,
    sundayEligible: false,
    active: true,
  },
];

export const technicianService = {
  async seedInitialTeamIfEmpty(): Promise<void> {
    const db = getFirebaseDb();
    const colRef = collection(db, TECHS_COL);
    const countSnap = await getCountFromServer(colRef);
    if (countSnap.data().count > 0) return;

    const now = new Date().toISOString();
    await Promise.all(
      INITIAL_TEAM.map((t) => addDoc(colRef, { ...t, createdAt: now }))
    );
  },

  async ensureDefaultMatrizTeam(): Promise<number> {
    const db = getFirebaseDb();
    const colRef = collection(db, TECHS_COL);
    const existing = await this.list();
    const existingNames = new Set(existing.map((t) => t.name.trim().toUpperCase()));
    const missing = INITIAL_TEAM.filter((t) => !existingNames.has(t.name.trim().toUpperCase()));
    if (missing.length === 0) return 0;

    const now = new Date().toISOString();
    await Promise.all(missing.map((t) => addDoc(colRef, { ...t, createdAt: now })));
    return missing.length;
  },

  async list(): Promise<ITechnician[]> {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, TECHS_COL));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ITechnician, 'id'>) }))
      .sort((a, b) => {
        if (a.team !== b.team) return a.team === TeamType.MATRIZ ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
  },

  async create(input: ICreateTechnicianInput): Promise<ITechnician> {
    const name = input.name.trim().toUpperCase();
    if (!name) throw new Error('Informe o nome do técnico.');

    const db = getFirebaseDb();
    const data: Omit<ITechnician, 'id'> = {
      name,
      team: input.team,
      baseStartTime: input.baseStartTime || '08:00',
      baseLunchStart: input.baseLunchStart || '12:00',
      baseLunchEnd: input.baseLunchEnd || '13:00',
      baseEndTime: input.baseEndTime || '17:30',
      skillLevel: input.skillLevel,
      sundayEligible: input.skillLevel === SkillLevel.NIVEL_1 ? false : input.sundayEligible,
      active: true,
      createdAt: new Date().toISOString(),
    };
    const ref = await addDoc(collection(db, TECHS_COL), data);
    return { id: ref.id, ...data };
  },

  async update(id: string, input: IUpdateTechnicianInput): Promise<void> {
    const db = getFirebaseDb();
    const payload: Record<string, unknown> = {};
    if (input.name !== undefined) payload.name = input.name.trim().toUpperCase();
    if (input.team !== undefined) payload.team = input.team;
    if (input.skillLevel !== undefined) {
      payload.skillLevel = input.skillLevel;
      if (input.skillLevel === SkillLevel.NIVEL_1) payload.sundayEligible = false;
    }
    if (input.sundayEligible !== undefined && input.skillLevel !== SkillLevel.NIVEL_1) {
      payload.sundayEligible = input.sundayEligible;
    }
    if (input.active !== undefined) payload.active = input.active;

    await updateDoc(doc(db, TECHS_COL, id), payload);
  },

  async remove(id: string): Promise<void> {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, TECHS_COL, id));
  },
};
