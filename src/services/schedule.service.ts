import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getFirebaseDb } from '../config/firebase';
import { ABSENCE_TYPE_LABELS, ShiftStatus, SkillLevel, TeamType } from '../enums';
import {
  IAbsence,
  IHoliday,
  IScheduleWeek,
  IShiftEntry,
  ITechnician,
  IWeekDateItem,
  WeekWorkMode,
} from '../interfaces';
import {
  DateISO,
  HolidayApplyPayload,
  ShiftUpdatePayload,
  SwapWeekHoursPayload,
  WeekHoursPayload,
  WeekOnCallPayload,
} from '../types';
import {
  findSoloLevel1Slots,
  findUncoveredSlots,
  formatUncoveredRanges,
  getRequiredWindow,
} from '../utils/coverage.utils';
import {
  addMinutes,
  calculateNetMinutes,
  getWeekDatesFromStart,
  timeToMinutes,
} from '../utils/time.utils';
import { holidayService } from './holiday.service';
import {
  enforceLateEntryLunchRule,
  guaranteeWeekFullCoverage,
  scheduleEngineService,
} from './scheduleEngine.service';
import { technicianService } from './technician.service';

const WEEKS_COL = 'scheduleWeeks';
const ABSENCES_COL = 'absences';

function stripTechnicianFromShifts(shifts: IShiftEntry[]): IShiftEntry[] {
  return shifts.map(({ technician: _ignored, ...rest }) => rest);
}

function hydrateWeek(week: IScheduleWeek, techMap: Map<string, ITechnician>): IScheduleWeek {
  return {
    ...week,
    shifts: week.shifts
      .map((s) => ({
        ...s,
        technician: techMap.get(s.technicianId),
      }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.technicianId.localeCompare(b.technicianId)),
  };
}

function getUniqueWeekDates(week: IScheduleWeek): IWeekDateItem[] {
  const fromStart = getWeekDatesFromStart(week.startDate);
  if (fromStart.length === 7) return fromStart;
  const map = new Map<string, number>();
  for (const s of week.shifts) {
    if (!map.has(s.date)) map.set(s.date, s.dayOfWeek);
  }
  return Array.from(map.entries())
    .map(([date, dayOfWeek]) => ({ date, dayOfWeek }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function validateDayCoverageAndSkill(
  dayShifts: IShiftEntry[],
  date: DateISO,
  dayOfWeek: number,
  holidayMap: Map<string, IHoliday>,
  techMap: Map<string, ITechnician>
): void {
  const hol = holidayMap.get(date);
  if (hol?.semPlantao) return;

  const { startMin, endMin } = getRequiredWindow(dayOfWeek, Boolean(hol));
  const matrizShifts = dayShifts.filter(
    (s) => techMap.get(s.technicianId)?.team === TeamType.MATRIZ
  );

  const uncovered = findUncoveredSlots(matrizShifts, startMin, endMin);
  if (uncovered.length > 0) {
    throw new Error(
      `Alteração bloqueada: deixaria janela descoberta em ${date} (${formatUncoveredRanges(
        uncovered
      )}). Nunca um horário pode ficar descoberto.`
    );
  }

  // Regra de Nível 1 não ficar sozinho aplica-se apenas a dias úteis normais (não plantões/feriados)
  const isNormalWeekday = dayOfWeek >= 1 && dayOfWeek <= 5 && !hol;
  if (isNormalWeekday) {
    const solo1 = findSoloLevel1Slots(
      matrizShifts.map((s) => ({
        ...s,
        skillLevel: techMap.get(s.technicianId)?.skillLevel ?? SkillLevel.NIVEL_2,
        technicianName: techMap.get(s.technicianId)?.name,
      })),
      startMin,
      endMin
    );
    if (solo1.slots.length > 0) {
      throw new Error(
        `Alteração bloqueada pela regra de nível técnico: ${solo1.names.join(
          ', '
        )} (Nível 1) não pode ficar sozinho em ${date} (${formatUncoveredRanges(solo1.slots)}).`
      );
    }
  }
}

async function listAbsencesRaw(): Promise<IAbsence[]> {
  const db = getFirebaseDb();
  const snap = await getDocs(collection(db, ABSENCES_COL));
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<IAbsence, 'id'>) }));
}

function getRegularEndTime(tech: ITechnician): string {
  const start = tech.baseStartTime || '08:00';
  const end = tech.baseEndTime || '17:30';
  const ls = tech.baseLunchStart || '12:00';
  const le = tech.baseLunchEnd || '13:00';
  const net = calculateNetMinutes(start, end, ls, le);
  return net > 510 ? addMinutes(start, 570) : end;
}

function applyRegularMonFriToTech(
  week: IScheduleWeek,
  tech: ITechnician,
  weekDates: IWeekDateItem[],
  holidayMap: Map<string, IHoliday>,
  absences: IAbsence[]
): void {
  const regularEnd = getRegularEndTime(tech);
  for (const d of weekDates) {
    const s = week.shifts.find((x) => x.technicianId === tech.id && x.date === d.date);
    if (!s) continue;

    const isAbsent = absences.some(
      (a) => a.technicianId === tech.id && d.date >= a.startDate && d.date <= a.endDate
    );
    if (isAbsent || s.status === ShiftStatus.FERIAS) continue;

    const hol = holidayMap.get(d.date);
    if (
      hol &&
      (s.status === ShiftStatus.PLANTAO_FERIADO || s.status === ShiftStatus.FOLGA_FERIADO)
    ) {
      continue;
    }

    if (d.dayOfWeek === 6 || d.dayOfWeek === 0) {
      s.status = ShiftStatus.FOLGA;
      s.startTime = null;
      s.lunchStart = null;
      s.lunchEnd = null;
      s.endTime = null;
      s.netMinutes = 0;
      s.isPaidHoliday = false;
      s.notes = 'Folga Sáb/Dom';
    } else {
      const isFri = d.dayOfWeek === 5;
      const ls = tech.baseLunchStart || '12:00';
      const le = isFri ? addMinutes(tech.baseLunchEnd || '13:00', 30) : tech.baseLunchEnd || '13:00';
      s.status = ShiftStatus.TRABALHO;
      s.startTime = tech.baseStartTime || '08:00';
      s.lunchStart = ls;
      s.lunchEnd = le;
      s.endTime = regularEnd;
      s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, ls, le);
      s.isPaidHoliday = false;
      s.notes = isFri ? 'Sexta: Almoço 1h30' : null;
      enforceLateEntryLunchRule(s);
    }
  }
}

function applySundayRuleToTech(
  week: IScheduleWeek,
  tech: ITechnician,
  weekDates: IWeekDateItem[],
  holidayMap: Map<string, IHoliday>,
  absences: IAbsence[]
): void {
  for (const d of weekDates) {
    const s = week.shifts.find((x) => x.technicianId === tech.id && x.date === d.date);
    if (!s) continue;

    const isAbsent = absences.some(
      (a) => a.technicianId === tech.id && d.date >= a.startDate && d.date <= a.endDate
    );
    if (isAbsent || s.status === ShiftStatus.FERIAS) continue;

    const hol = holidayMap.get(d.date);
    if (
      hol &&
      (s.status === ShiftStatus.PLANTAO_FERIADO || s.status === ShiftStatus.FOLGA_FERIADO)
    ) {
      continue;
    }

    if (d.dayOfWeek === 0) {
      s.status = ShiftStatus.PLANTAO_DOM;
      s.startTime = '08:00';
      s.lunchStart = null;
      s.lunchEnd = null;
      s.endTime = '14:00';
      s.netMinutes = 360;
      s.isPaidHoliday = false;
      s.notes = 'Plantão Domingo (6h)';
    } else if (d.dayOfWeek === 5 || d.dayOfWeek === 6) {
      s.status = ShiftStatus.FOLGA;
      s.startTime = null;
      s.lunchStart = null;
      s.lunchEnd = null;
      s.endTime = null;
      s.netMinutes = 0;
      s.isPaidHoliday = false;
      s.notes = 'Folga (Sex/Sáb)';
    } else {
      const ls = tech.baseLunchStart || '12:00';
      const le = addMinutes(ls, 60);
      s.status = ShiftStatus.TRABALHO;
      s.startTime = '08:00';
      s.lunchStart = ls;
      s.lunchEnd = le;
      s.endTime = '18:00';
      s.netMinutes = 540;
      s.isPaidHoliday = false;
      s.notes = 'Semana de Domingo (9h/dia)';
    }
  }
}

function applySaturdayRuleToTech(
  week: IScheduleWeek,
  tech: ITechnician,
  slot: 1 | 2,
  weekDates: IWeekDateItem[],
  holidayMap: Map<string, IHoliday>,
  absences: IAbsence[]
): void {
  const offDow = slot === 1 ? 3 : 4; // Turno 1 folga Quarta; Turno 2 folga Quinta
  const regularEnd = getRegularEndTime(tech);

  for (const d of weekDates) {
    const s = week.shifts.find((x) => x.technicianId === tech.id && x.date === d.date);
    if (!s) continue;

    const isAbsent = absences.some(
      (a) => a.technicianId === tech.id && d.date >= a.startDate && d.date <= a.endDate
    );
    if (isAbsent || s.status === ShiftStatus.FERIAS) continue;

    const hol = holidayMap.get(d.date);
    if (
      hol &&
      (s.status === ShiftStatus.PLANTAO_FERIADO || s.status === ShiftStatus.FOLGA_FERIADO)
    ) {
      continue;
    }

    if (d.dayOfWeek === 6) {
      s.status = ShiftStatus.PLANTAO_SAB;
      s.startTime = slot === 1 ? '07:00' : '08:00';
      s.lunchStart = slot === 1 ? '11:00' : '12:00';
      s.lunchEnd = slot === 1 ? '12:00' : '13:00';
      s.endTime = slot === 1 ? '17:00' : '18:00';
      s.netMinutes = 540;
      s.isPaidHoliday = false;
      s.notes = slot === 1 ? 'Plantão Sábado 07h–17h' : 'Plantão Sábado 08h–18h';
    } else if (d.dayOfWeek === 0 || d.dayOfWeek === offDow) {
      s.status = ShiftStatus.FOLGA;
      s.startTime = null;
      s.lunchStart = null;
      s.lunchEnd = null;
      s.endTime = null;
      s.netMinutes = 0;
      s.isPaidHoliday = false;
      s.notes = d.dayOfWeek === 0 ? 'Folga Domingo' : slot === 1 ? 'Folga Comp. (Sáb)' : 'Folga Comp. (Sáb)';
    } else {
      const isFri = d.dayOfWeek === 5;
      const baseStart = tech.baseStartTime || '08:00';
      const startTime = isFri ? addMinutes(baseStart, 30) : baseStart;
      const ls = tech.baseLunchStart || '12:00';
      const le = isFri
        ? addMinutes(tech.baseLunchEnd || '13:00', 30)
        : tech.baseLunchEnd || '13:00';
      s.status = ShiftStatus.TRABALHO;
      s.startTime = startTime;
      s.lunchStart = ls;
      s.lunchEnd = le;
      s.endTime = regularEnd;
      s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, ls, le);
      s.isPaidHoliday = false;
      s.notes = isFri ? 'Sexta: Entrada +30min e Almoço 1h30 (ajuste 42h)' : null;
      enforceLateEntryLunchRule(s);
    }
  }
}

export const scheduleService = {
  async getMonthWeeks(year: number, month: number): Promise<IScheduleWeek[]> {
    const db = getFirebaseDb();
    const [snap, technicians] = await Promise.all([
      getDocs(
        query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
      ),
      technicianService.list(),
    ]);

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    return snap.docs
      .map((d) => hydrateWeek({ id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) }, techMap))
      .sort((a, b) => a.weekNumber - b.weekNumber);
  },

  async generateMonth(year: number, month: number): Promise<IScheduleWeek[]> {
    const db = getFirebaseDb();
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;

    const [technicians, absences, holidays, prevSnap] = await Promise.all([
      technicianService.list(),
      listAbsencesRaw(),
      holidayService.list(),
      getDocs(
        query(
          collection(db, WEEKS_COL),
          where('year', '==', prevYear),
          where('month', '==', prevMonth)
        )
      ),
    ]);

    const previousMonthWeeks: IScheduleWeek[] = prevSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) }))
      .sort((a, b) => a.weekNumber - b.weekNumber);

    const generated = scheduleEngineService.buildMonthScheduleWeeks({
      year,
      month,
      technicians,
      absences,
      holidays,
      previousMonthWeeks,
    });

    const existingSnap = await getDocs(
      query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
    );

    const batch = writeBatch(db);
    existingSnap.docs.forEach((d) => batch.delete(d.ref));
    for (const week of generated) {
      const ref = doc(db, WEEKS_COL, week.id);
      batch.set(ref, {
        year: week.year,
        month: week.month,
        weekNumber: week.weekNumber,
        startDate: week.startDate,
        endDate: week.endDate,
        workMode: week.workMode ?? 'HOME_OFFICE',
        published: false,
        shifts: stripTechnicianFromShifts(week.shifts),
      });
    }
    await batch.commit();

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    return generated.map((w) => hydrateWeek({ ...w, published: false }, techMap));
  },

  async setMonthPublished(year: number, month: number, published: boolean): Promise<void> {
    const db = getFirebaseDb();
    const snap = await getDocs(
      query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.update(d.ref, { published }));
    await batch.commit();
  },

  async updateWeekWorkMode(weekId: string, workMode: WeekWorkMode): Promise<void> {
    const db = getFirebaseDb();
    await updateDoc(doc(db, WEEKS_COL, weekId), { workMode });
  },

  async deleteWeek(weekId: string, year: number, month: number): Promise<IScheduleWeek[]> {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, WEEKS_COL, weekId));

    const [snap, technicians] = await Promise.all([
      getDocs(
        query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
      ),
      technicianService.list(),
    ]);

    const remaining = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const batch = writeBatch(db);
    let needsRenumber = false;
    remaining.forEach((w, idx) => {
      const nextNum = idx + 1;
      if (w.weekNumber !== nextNum) {
        w.weekNumber = nextNum;
        batch.update(doc(db, WEEKS_COL, w.id), { weekNumber: nextNum });
        needsRenumber = true;
      }
    });
    if (needsRenumber) {
      await batch.commit();
    }

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    return remaining.map((w) => hydrateWeek(w, techMap));
  },

  async applyLate1830ToMonth(year: number, month: number): Promise<IScheduleWeek[]> {
    const db = getFirebaseDb();
    const [snap, technicians, holidays] = await Promise.all([
      getDocs(
        query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
      ),
      technicianService.list(),
      holidayService.list(),
    ]);

    if (snap.empty) {
      throw new Error('Nenhuma escala encontrada para este mês.');
    }

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));
    const matrizTechs = technicians.filter((t) => t.active && t.team === TeamType.MATRIZ);

    const weeks: IScheduleWeek[] = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) }))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    const lateCount = new Map<string, number>();
    const lastLateIdx = new Map<string, number>();
    for (const t of matrizTechs) {
      lateCount.set(t.id, 0);
      lastLateIdx.set(t.id, -10);
    }

    const batch = writeBatch(db);
    let updatedWeeks = 0;

    weeks.forEach((week, wIdx) => {
      // Verifica se já existe alguém no horário 18:30 nesta semana
      const existingLateIds = new Set(
        week.shifts
          .filter(
            (s) =>
              s.status === ShiftStatus.TRABALHO &&
              s.endTime === '18:30' &&
              techMap.get(s.technicianId)?.team === TeamType.MATRIZ
          )
          .map((s) => s.technicianId)
      );
      if (existingLateIds.size > 0) {
        existingLateIds.forEach((id) => {
          lateCount.set(id, (lateCount.get(id) ?? 0) + 1);
          lastLateIdx.set(id, wIdx);
        });
        return;
      }

      const sunIds = new Set(
        week.shifts
          .filter((s) => s.dayOfWeek === 0 && s.status === ShiftStatus.PLANTAO_DOM)
          .map((s) => s.technicianId)
      );
      const satIds = new Set(
        week.shifts
          .filter((s) => s.dayOfWeek === 6 && s.status === ShiftStatus.PLANTAO_SAB)
          .map((s) => s.technicianId)
      );

      const candidates = matrizTechs
        .filter((t) => {
          if (t.skillLevel < SkillLevel.NIVEL_2) return false;
          if (sunIds.has(t.id)) return false;
          const workShifts = week.shifts.filter(
            (s) =>
              s.technicianId === t.id &&
              s.dayOfWeek >= 1 &&
              s.dayOfWeek <= 5 &&
              s.status === ShiftStatus.TRABALHO &&
              s.startTime &&
              s.endTime
          );
          if (workShifts.length < 3) return false;
          // Não desloca quem abre às 07:00 nem quem fecha às 19:00 nesta semana
          const opens = workShifts.some((s) => timeToMinutes(s.startTime) < 8 * 60);
          const closes = workShifts.some((s) => timeToMinutes(s.endTime) >= 19 * 60);
          return !opens && !closes;
        })
        .sort((a, b) => {
          const aSat = satIds.has(a.id) ? 1 : 0;
          const bSat = satIds.has(b.id) ? 1 : 0;
          if (aSat !== bSat) return aSat - bSat;

          const aConsec = wIdx - (lastLateIdx.get(a.id) ?? -10) === 1 ? 1 : 0;
          const bConsec = wIdx - (lastLateIdx.get(b.id) ?? -10) === 1 ? 1 : 0;
          if (aConsec !== bConsec) return aConsec - bConsec;

          const ca = lateCount.get(a.id) ?? 0;
          const cb = lateCount.get(b.id) ?? 0;
          if (ca !== cb) return ca - cb;

          const la = lastLateIdx.get(a.id) ?? -10;
          const lb = lastLateIdx.get(b.id) ?? -10;
          if (la !== lb) return la - lb;

          const startDiff = timeToMinutes(b.baseStartTime) - timeToMinutes(a.baseStartTime);
          if (startDiff !== 0) return startDiff;
          return a.name.localeCompare(b.name);
        });

      for (const candidate of candidates) {
        const isSatWorker = satIds.has(candidate.id);
        const backup = week.shifts.map((s) => ({ ...s }));
        const affectedDates = new Set<string>();

        for (const s of week.shifts) {
          if (
            s.technicianId === candidate.id &&
            s.dayOfWeek >= 1 &&
            s.dayOfWeek <= 5 &&
            s.status === ShiftStatus.TRABALHO
          ) {
            const isFri = s.dayOfWeek === 5;
            s.startTime = isFri && isSatWorker ? '09:30' : '09:00';
            s.endTime = '18:30';
            s.lunchStart = '13:00';
            s.lunchEnd = isFri ? '14:30' : '14:00';
            s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, s.lunchStart, s.lunchEnd);
            s.notes = isFri
              ? isSatWorker
                ? 'Sexta: Entrada +30min e Almoço 1h30 (ajuste 42h)'
                : 'Sexta: Almoço 1h30'
              : null;
            affectedDates.add(s.date);
          }
        }

        let valid = true;
        for (const date of affectedDates) {
          const dayShifts = week.shifts.filter((s) => s.date === date);
          const dow = dayShifts[0]?.dayOfWeek ?? 1;
          try {
            validateDayCoverageAndSkill(dayShifts, date, dow, holidayMap, techMap);
          } catch {
            valid = false;
            break;
          }
        }

        if (valid) {
          lateCount.set(candidate.id, (lateCount.get(candidate.id) ?? 0) + 1);
          lastLateIdx.set(candidate.id, wIdx);
          batch.update(doc(db, WEEKS_COL, week.id), {
            shifts: stripTechnicianFromShifts(week.shifts),
          });
          updatedWeeks++;
          break;
        } else {
          week.shifts = backup;
        }
      }
    });

    if (updatedWeeks > 0) {
      await batch.commit();
    }

    return weeks.map((w) => hydrateWeek(w, techMap));
  },

  async deleteMonth(year: number, month: number): Promise<void> {
    const db = getFirebaseDb();
    const snap = await getDocs(
      query(collection(db, WEEKS_COL), where('year', '==', year), where('month', '==', month))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  },

  async updateShift(
    weekId: string,
    shiftId: string,
    payload: ShiftUpdatePayload
  ): Promise<IScheduleWeek> {
    const db = getFirebaseDb();
    const weekRef = doc(db, WEEKS_COL, weekId);
    const [weekSnap, technicians, absences, holidays] = await Promise.all([
      getDoc(weekRef),
      technicianService.list(),
      listAbsencesRaw(),
      holidayService.list(),
    ]);

    if (!weekSnap.exists()) throw new Error('Semana da escala não encontrada.');

    const week: IScheduleWeek = {
      id: weekSnap.id,
      ...(weekSnap.data() as Omit<IScheduleWeek, 'id'>),
    };
    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));
    const weekDates = getUniqueWeekDates(week);

    const target = week.shifts.find((s) => s.id === shiftId);
    if (!target) throw new Error('Turno não encontrado nesta semana.');

    const targetTech = techMap.get(target.technicianId);
    if (!targetTech) throw new Error('Técnico não encontrado.');

    const nextStatus = payload.status ?? target.status;

    // 1. REGRA AUTOMÁTICA DE DOMINGO: 08:00-14:00, Seg-Qui 9h + 1h almoço, Sex/Sáb Folga, retira anterior
    if (target.dayOfWeek === 0 && nextStatus === ShiftStatus.PLANTAO_DOM) {
      if (!targetTech.sundayEligible) {
        throw new Error(`${targetTech.name} não está elegível para plantão de Domingo.`);
      }

      const prevSunShift = week.shifts.find(
        (s) =>
          s.dayOfWeek === 0 &&
          s.status === ShiftStatus.PLANTAO_DOM &&
          s.technicianId !== targetTech.id
      );

      if (prevSunShift) {
        const prevTech = techMap.get(prevSunShift.technicianId);
        if (prevTech) {
          applyRegularMonFriToTech(week, prevTech, weekDates, holidayMap, absences);
        }
      }

      applySundayRuleToTech(week, targetTech, weekDates, holidayMap, absences);
      guaranteeWeekFullCoverage(week.shifts, techMap, holidayMap, weekDates);

      await setDoc(weekRef, {
        ...week,
        shifts: stripTechnicianFromShifts(week.shifts),
      });
      return hydrateWeek(week, techMap);
    }

    // 2. REGRA AUTOMÁTICA DE SÁBADO: sempre 2 técnicos (07h-17h folga Qua / 08h-18h folga Qui)
    if (target.dayOfWeek === 6 && nextStatus === ShiftStatus.PLANTAO_SAB) {
      const currentSatShifts = week.shifts.filter(
        (s) =>
          s.dayOfWeek === 6 &&
          s.status === ShiftStatus.PLANTAO_SAB &&
          techMap.get(s.technicianId)?.team === TeamType.MATRIZ
      );

      const alreadyOnSat = currentSatShifts.find((s) => s.technicianId === targetTech.id);
      if (!alreadyOnSat) {
        let replaceShift = payload.replaceTechnicianId
          ? currentSatShifts.find((s) => s.technicianId === payload.replaceTechnicianId)
          : undefined;

        if (!replaceShift && currentSatShifts.length >= 2) {
          replaceShift = currentSatShifts[1];
        }

        let slot: 1 | 2 = 1;
        if (replaceShift) {
          slot = replaceShift.startTime === '07:00' ? 1 : 2;
          const replacedTech = techMap.get(replaceShift.technicianId);
          if (replacedTech) {
            applyRegularMonFriToTech(week, replacedTech, weekDates, holidayMap, absences);
          }
        } else if (currentSatShifts.length === 1) {
          slot = currentSatShifts[0].startTime === '07:00' ? 2 : 1;
        }

        applySaturdayRuleToTech(week, targetTech, slot, weekDates, holidayMap, absences);
        guaranteeWeekFullCoverage(week.shifts, techMap, holidayMap, weekDates);

        await setDoc(weekRef, {
          ...week,
          shifts: stripTechnicianFromShifts(week.shifts),
        });
        return hydrateWeek(week, techMap);
      }
    }

    // 3. Edição padrão de turno com validação rígida de 100% cobertura e regra N1
    const isWorking =
      nextStatus === ShiftStatus.TRABALHO ||
      nextStatus === ShiftStatus.PLANTAO_SAB ||
      nextStatus === ShiftStatus.PLANTAO_DOM ||
      nextStatus === ShiftStatus.PLANTAO_FERIADO ||
      nextStatus === ShiftStatus.APOIO_ALAGOAS;

    target.status = nextStatus;
    if (!isWorking) {
      target.startTime = null;
      target.lunchStart = null;
      target.lunchEnd = null;
      target.endTime = null;
      target.netMinutes = 0;
    } else {
      target.startTime = payload.startTime ?? target.startTime ?? '08:00';
      target.endTime = payload.endTime ?? target.endTime ?? '17:30';
      target.lunchStart =
        payload.lunchStart !== undefined ? payload.lunchStart : target.lunchStart;
      target.lunchEnd = payload.lunchEnd !== undefined ? payload.lunchEnd : target.lunchEnd;
      target.netMinutes = calculateNetMinutes(
        target.startTime,
        target.endTime,
        target.lunchStart,
        target.lunchEnd
      );
    }
    if (payload.notes !== undefined) {
      target.notes = payload.notes;
    }

    const dayShifts = week.shifts.filter((s) => s.date === target.date);
    validateDayCoverageAndSkill(dayShifts, target.date, target.dayOfWeek, holidayMap, techMap);

    await setDoc(weekRef, {
      ...week,
      shifts: stripTechnicianFromShifts(week.shifts),
    });
    return hydrateWeek(week, techMap);
  },

  async updateWeekTechHours(payload: WeekHoursPayload): Promise<IScheduleWeek> {
    const db = getFirebaseDb();
    const weekRef = doc(db, WEEKS_COL, payload.weekId);
    const [weekSnap, technicians, holidays] = await Promise.all([
      getDoc(weekRef),
      technicianService.list(),
      holidayService.list(),
    ]);

    if (!weekSnap.exists()) throw new Error('Semana não encontrada.');
    const week: IScheduleWeek = {
      id: weekSnap.id,
      ...(weekSnap.data() as Omit<IScheduleWeek, 'id'>),
    };
    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));

    if (timeToMinutes(payload.endTime) <= timeToMinutes(payload.startTime)) {
      throw new Error('O horário de saída deve ser posterior ao de entrada.');
    }

    const isSatWorker = week.shifts.some(
      (x) =>
        x.technicianId === payload.technicianId &&
        x.dayOfWeek === 6 &&
        x.status === ShiftStatus.PLANTAO_SAB
    );

    const affectedDates = new Set<string>();
    for (const s of week.shifts) {
      if (
        s.technicianId === payload.technicianId &&
        s.dayOfWeek >= 1 &&
        s.dayOfWeek <= 5 &&
        s.status === ShiftStatus.TRABALHO
      ) {
        const isExtendedFri =
          payload.keepFridayExtendedLunch !== false &&
          s.dayOfWeek === 5 &&
          (s.notes?.includes('1h30') ||
            (s.lunchStart &&
              s.lunchEnd &&
              timeToMinutes(s.lunchEnd) - timeToMinutes(s.lunchStart) >= 90));

        const le = isExtendedFri ? addMinutes(payload.lunchEnd, 30) : payload.lunchEnd;
        s.startTime =
          isExtendedFri && isSatWorker ? addMinutes(payload.startTime, 30) : payload.startTime;
        s.lunchStart = payload.lunchStart;
        s.lunchEnd = le;
        s.endTime = payload.endTime;
        s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, s.lunchStart, s.lunchEnd);
        enforceLateEntryLunchRule(s);
        affectedDates.add(s.date);
      }
    }

    for (const date of affectedDates) {
      const dayShifts = week.shifts.filter((s) => s.date === date);
      const dow = dayShifts[0]?.dayOfWeek ?? 1;
      validateDayCoverageAndSkill(dayShifts, date, dow, holidayMap, techMap);
    }

    await setDoc(weekRef, {
      ...week,
      shifts: stripTechnicianFromShifts(week.shifts),
    });
    return hydrateWeek(week, techMap);
  },

  async swapWeekTechHours(payload: SwapWeekHoursPayload): Promise<IScheduleWeek> {
    const db = getFirebaseDb();
    const weekRef = doc(db, WEEKS_COL, payload.weekId);
    const [weekSnap, technicians, holidays] = await Promise.all([
      getDoc(weekRef),
      technicianService.list(),
      holidayService.list(),
    ]);

    if (!weekSnap.exists()) throw new Error('Semana não encontrada.');
    const week: IScheduleWeek = {
      id: weekSnap.id,
      ...(weekSnap.data() as Omit<IScheduleWeek, 'id'>),
    };
    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));

    const shiftA = week.shifts.find(
      (s) => s.technicianId === payload.techAId && s.status === ShiftStatus.TRABALHO
    );
    const shiftB = week.shifts.find(
      (s) => s.technicianId === payload.techBId && s.status === ShiftStatus.TRABALHO
    );
    if (!shiftA || !shiftB) {
      throw new Error('Ambos os técnicos precisam ter turnos regulares nesta semana para trocar.');
    }

    const templateA = {
      startTime: shiftA.startTime!,
      lunchStart: shiftA.lunchStart!,
      lunchEnd: shiftA.lunchEnd!,
      endTime: shiftA.endTime!,
    };
    const templateB = {
      startTime: shiftB.startTime!,
      lunchStart: shiftB.lunchStart!,
      lunchEnd: shiftB.lunchEnd!,
      endTime: shiftB.endTime!,
    };

    const affectedDates = new Set<string>();
    for (const s of week.shifts) {
      if (s.dayOfWeek < 1 || s.dayOfWeek > 5 || s.status !== ShiftStatus.TRABALHO) continue;
      if (s.technicianId === payload.techAId) {
        s.startTime = templateB.startTime;
        s.lunchStart = templateB.lunchStart;
        s.lunchEnd = templateB.lunchEnd;
        s.endTime = templateB.endTime;
        s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, s.lunchStart, s.lunchEnd);
        affectedDates.add(s.date);
      } else if (s.technicianId === payload.techBId) {
        s.startTime = templateA.startTime;
        s.lunchStart = templateA.lunchStart;
        s.lunchEnd = templateA.lunchEnd;
        s.endTime = templateA.endTime;
        s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, s.lunchStart, s.lunchEnd);
        affectedDates.add(s.date);
      }
    }

    for (const date of affectedDates) {
      const dayShifts = week.shifts.filter((s) => s.date === date);
      const dow = dayShifts[0]?.dayOfWeek ?? 1;
      validateDayCoverageAndSkill(dayShifts, date, dow, holidayMap, techMap);
    }

    await setDoc(weekRef, {
      ...week,
      shifts: stripTechnicianFromShifts(week.shifts),
    });
    return hydrateWeek(week, techMap);
  },

  async updateWeekOnCall(payload: WeekOnCallPayload): Promise<IScheduleWeek> {
    const { weekId, satTech1Id, satTech2Id, sunTechId } = payload;
    if (satTech1Id === satTech2Id || satTech1Id === sunTechId || satTech2Id === sunTechId) {
      throw new Error('Os 3 plantonistas (Sábado 1, Sábado 2 e Domingo) devem ser técnicos distintos.');
    }

    const db = getFirebaseDb();
    const weekRef = doc(db, WEEKS_COL, weekId);
    const [weekSnap, technicians, absences, holidays] = await Promise.all([
      getDoc(weekRef),
      technicianService.list(),
      listAbsencesRaw(),
      holidayService.list(),
    ]);

    if (!weekSnap.exists()) throw new Error('Semana não encontrada.');
    const week: IScheduleWeek = {
      id: weekSnap.id,
      ...(weekSnap.data() as Omit<IScheduleWeek, 'id'>),
    };
    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));
    const weekDates = getUniqueWeekDates(week);

    for (const id of [satTech1Id, satTech2Id, sunTechId]) {
      const t = techMap.get(id);
      if (!t) throw new Error('Técnico selecionado não encontrado.');
    }
    const sunTech = techMap.get(sunTechId)!;
    if (!sunTech.sundayEligible) {
      throw new Error(`${sunTech.name} não está elegível para plantão de Domingo.`);
    }

    const matrizTechs = technicians.filter((t) => t.active && t.team === TeamType.MATRIZ);
    for (const t of matrizTechs) {
      if (t.id === sunTechId) {
        applySundayRuleToTech(week, t, weekDates, holidayMap, absences);
      } else if (t.id === satTech1Id) {
        applySaturdayRuleToTech(week, t, 1, weekDates, holidayMap, absences);
      } else if (t.id === satTech2Id) {
        applySaturdayRuleToTech(week, t, 2, weekDates, holidayMap, absences);
      } else {
        applyRegularMonFriToTech(week, t, weekDates, holidayMap, absences);
      }
    }

    guaranteeWeekFullCoverage(week.shifts, techMap, holidayMap, weekDates);

    await setDoc(weekRef, {
      ...week,
      shifts: stripTechnicianFromShifts(week.shifts),
    });
    return hydrateWeek(week, techMap);
  },

  async applyHolidaySchedule(payload: HolidayApplyPayload): Promise<IHoliday> {
    const savedHoliday = await holidayService.upsertByDate({
      date: payload.date,
      name: payload.name,
      remuneradoExtra: payload.semPlantao ? false : Boolean(payload.remuneradoExtra ?? true),
      semPlantao: Boolean(payload.semPlantao),
      tech1Id: payload.semPlantao ? null : payload.tech1Id || null,
      tech2Id: payload.semPlantao ? null : payload.tech2Id || null,
    });

    const db = getFirebaseDb();
    const [weeksSnap, technicians, absences] = await Promise.all([
      getDocs(collection(db, WEEKS_COL)),
      technicianService.list(),
      listAbsencesRaw(),
    ]);

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const targetWeeks = weeksSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) }))
      .filter((w) => payload.date >= w.startDate && payload.date <= w.endDate);

    if (!payload.semPlantao) {
      if (!payload.tech1Id || !payload.tech2Id || payload.tech1Id === payload.tech2Id) {
        throw new Error('Selecione 2 técnicos distintos para o plantão de feriado.');
      }
      for (const tid of [payload.tech1Id, payload.tech2Id]) {
        const tech = techMap.get(tid);
        const absent = absences.some(
          (a) => a.technicianId === tid && payload.date >= a.startDate && payload.date <= a.endDate
        );
        if (absent) {
          throw new Error(`${tech?.name || 'Técnico'} está de férias/afastamento nesta data.`);
        }
      }
    }

    for (const week of targetWeeks) {
      const alagoasTech = technicians.find((t) => t.active && t.team === TeamType.ALAGOAS);
      for (const s of week.shifts) {
        if (s.date !== payload.date) continue;
        const tech = techMap.get(s.technicianId);
        if (!tech) continue;

        const isAbsent = absences.some(
          (a) => a.technicianId === tech.id && payload.date >= a.startDate && payload.date <= a.endDate
        );
        if (isAbsent || s.status === ShiftStatus.FERIAS) continue;

        if (payload.semPlantao) {
          s.status = ShiftStatus.FOLGA_FERIADO;
          s.startTime = null;
          s.lunchStart = null;
          s.lunchEnd = null;
          s.endTime = null;
          s.netMinutes = 0;
          s.isPaidHoliday = false;
          s.notes = `Feriado (Sem expediente): ${savedHoliday.name}`;
        } else if (tech.team === TeamType.MATRIZ) {
          if (tech.id === payload.tech1Id) {
            s.status = ShiftStatus.PLANTAO_FERIADO;
            s.startTime = '07:00';
            s.lunchStart = '11:00';
            s.lunchEnd = '12:00';
            s.endTime = '17:00';
            s.netMinutes = 540;
            s.isPaidHoliday = savedHoliday.remuneradoExtra;
            s.notes = `Feriado: ${savedHoliday.name}`;
          } else if (tech.id === payload.tech2Id) {
            s.status = ShiftStatus.PLANTAO_FERIADO;
            s.startTime = '08:00';
            s.lunchStart = '12:00';
            s.lunchEnd = '13:00';
            s.endTime = '18:00';
            s.netMinutes = 540;
            s.isPaidHoliday = savedHoliday.remuneradoExtra;
            s.notes = `Feriado: ${savedHoliday.name}`;
          } else {
            s.status = ShiftStatus.FOLGA_FERIADO;
            s.startTime = null;
            s.lunchStart = null;
            s.lunchEnd = null;
            s.endTime = null;
            s.netMinutes = 0;
            s.isPaidHoliday = false;
            s.notes = `Feriado: ${savedHoliday.name}`;
          }
        }
      }

      if (alagoasTech) {
        const hasAlagoasShift = week.shifts.some(
          (s) => s.technicianId === alagoasTech.id && s.date === payload.date
        );
        if (payload.semPlantao) {
          week.shifts = week.shifts.filter(
            (s) => !(s.technicianId === alagoasTech.id && s.date === payload.date)
          );
        } else if (!hasAlagoasShift) {
          const d = new Date(`${payload.date}T12:00:00Z`);
          week.shifts.push({
            id: `${week.id}_${alagoasTech.id}_${payload.date}`,
            weekId: week.id,
            technicianId: alagoasTech.id,
            date: payload.date,
            dayOfWeek: d.getUTCDay(),
            status: ShiftStatus.APOIO_ALAGOAS,
            startTime: '08:00',
            lunchStart: '12:00',
            lunchEnd: '13:00',
            endTime: '17:00',
            netMinutes: 480,
            isPaidHoliday: false,
            notes: `Apoio Alagoas Feriado (${savedHoliday.name})`,
          });
        }
      }

      await setDoc(doc(db, WEEKS_COL, week.id), {
        ...week,
        shifts: stripTechnicianFromShifts(week.shifts),
      });
    }

    return savedHoliday;
  },

  async syncAbsenceToWeeks(absence: IAbsence): Promise<void> {
    const db = getFirebaseDb();
    const [weeksSnap, technicians, holidays] = await Promise.all([
      getDocs(collection(db, WEEKS_COL)),
      technicianService.list(),
      holidayService.list(),
    ]);

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));

    for (const d of weeksSnap.docs) {
      const week: IScheduleWeek = { id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) };
      if (week.endDate < absence.startDate || week.startDate > absence.endDate) continue;

      let touched = false;
      for (const s of week.shifts) {
        if (
          s.technicianId === absence.technicianId &&
          s.date >= absence.startDate &&
          s.date <= absence.endDate
        ) {
          s.status = ShiftStatus.FERIAS;
          s.startTime = null;
          s.lunchStart = null;
          s.lunchEnd = null;
          s.endTime = null;
          s.netMinutes = 0;
          s.isPaidHoliday = false;
          const absLabel = ABSENCE_TYPE_LABELS[absence.type] || absence.type;
          s.notes = absence.notes ? `${absLabel}: ${absence.notes}` : absLabel;
          touched = true;
        }
      }

      if (touched) {
        const weekDates = getUniqueWeekDates(week);
        try {
          guaranteeWeekFullCoverage(week.shifts, techMap, holidayMap, weekDates);
        } catch {
          // Mantém marcação de férias mesmo se a semana precisar de ajuste manual posterior
        }
        await setDoc(doc(db, WEEKS_COL, week.id), {
          ...week,
          shifts: stripTechnicianFromShifts(week.shifts),
        });
      }
    }
  },

  async restoreShiftsAfterAbsenceRemoved(absence: IAbsence): Promise<void> {
    const db = getFirebaseDb();
    const [weeksSnap, technicians, holidays] = await Promise.all([
      getDocs(collection(db, WEEKS_COL)),
      technicianService.list(),
      holidayService.list(),
    ]);

    const techMap = new Map(technicians.map((t) => [t.id, t]));
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));
    const tech = techMap.get(absence.technicianId);
    if (!tech) return;

    for (const d of weeksSnap.docs) {
      const week: IScheduleWeek = { id: d.id, ...(d.data() as Omit<IScheduleWeek, 'id'>) };
      if (week.endDate < absence.startDate || week.startDate > absence.endDate) continue;

      let touched = false;
      for (const s of week.shifts) {
        if (
          s.technicianId === absence.technicianId &&
          s.status === ShiftStatus.FERIAS &&
          s.date >= absence.startDate &&
          s.date <= absence.endDate
        ) {
          const hol = holidayMap.get(s.date);
          if (hol) {
            s.status = ShiftStatus.FOLGA_FERIADO;
            s.notes = `Feriado: ${hol.name}`;
          } else if (s.dayOfWeek === 0 || s.dayOfWeek === 6) {
            s.status = ShiftStatus.FOLGA;
            s.notes = 'Folga Sáb/Dom';
          } else {
            const isFri = s.dayOfWeek === 5;
            const ls = tech.baseLunchStart || '12:00';
            const le = isFri
              ? addMinutes(tech.baseLunchEnd || '13:00', 30)
              : tech.baseLunchEnd || '13:00';
            s.status = ShiftStatus.TRABALHO;
            s.startTime = tech.baseStartTime || '08:00';
            s.lunchStart = ls;
            s.lunchEnd = le;
            s.endTime = tech.baseEndTime || '17:30';
            s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, ls, le);
            s.notes = isFri ? 'Sexta: Almoço 1h30' : null;
            enforceLateEntryLunchRule(s);
          }
          touched = true;
        }
      }

      if (touched) {
        await setDoc(doc(db, WEEKS_COL, week.id), {
          ...week,
          shifts: stripTechnicianFromShifts(week.shifts),
        });
      }
    }
  },
};
