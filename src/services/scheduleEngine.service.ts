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
  ACTIVE_COVERAGE_STATUSES,
  findSoloLevel1Slots,
  findUncoveredSlots,
  formatUncoveredRanges,
  getRequiredWindow,
} from '../utils/coverage.utils';
import {
  addMinutes,
  calculateNetMinutes,
  getMonthWeeks,
  minutesToTime,
  parseISODate,
  timeToMinutes,
} from '../utils/time.utils';

interface IRotationStats {
  monthSat: number;
  monthSun: number;
  monthHol: number;
  prevSat: number;
  prevSun: number;
  prevHol: number;
  lastWeekendIdx: number;
  late1830Count: number;
  lastLate1830Idx: number;
}

function appendNote(existing: string | null, extra: string): string {
  if (!existing) return extra;
  if (existing.includes(extra)) return existing;
  return `${existing} • ${extra}`;
}

export function enforceLateEntryLunchRule(shift: IShiftEntry): void {
  if (
    shift.status !== ShiftStatus.TRABALHO ||
    !shift.startTime ||
    !shift.endTime ||
    !shift.lunchStart ||
    !shift.lunchEnd
  ) {
    return;
  }
  if (timeToMinutes(shift.startTime) >= 9 * 60) {
    const lunchDur = Math.max(60, timeToMinutes(shift.lunchEnd) - timeToMinutes(shift.lunchStart));
    shift.lunchStart = '13:00';
    shift.lunchEnd = minutesToTime(13 * 60 + lunchDur);
    shift.netMinutes = calculateNetMinutes(
      shift.startTime,
      shift.endTime,
      shift.lunchStart,
      shift.lunchEnd
    );
  }
}

export function shiftScheduleByDelta(shift: IShiftEntry, deltaMin: number): void {
  if (!shift.startTime || !shift.endTime) return;
  shift.startTime = minutesToTime(timeToMinutes(shift.startTime) + deltaMin);
  shift.endTime = minutesToTime(timeToMinutes(shift.endTime) + deltaMin);
  if (shift.lunchStart && shift.lunchEnd) {
    shift.lunchStart = minutesToTime(timeToMinutes(shift.lunchStart) + deltaMin);
    shift.lunchEnd = minutesToTime(timeToMinutes(shift.lunchEnd) + deltaMin);
  }
  enforceLateEntryLunchRule(shift);
  shift.netMinutes = calculateNetMinutes(
    shift.startTime,
    shift.endTime,
    shift.lunchStart,
    shift.lunchEnd
  );
}

/**
 * Garante 100% de cobertura horária + respeito ao peso técnico (Nível 1 nunca sozinho,
 * Nível 3 priorizado nas janelas solo de abertura/fechamento/domingo).
 */
export function guaranteeWeekFullCoverage(
  shifts: IShiftEntry[],
  techById: Map<string, ITechnician>,
  holidayMap: Map<string, IHoliday>,
  weekDates: IWeekDateItem[]
): void {
  const getSkill = (id: string): SkillLevel =>
    techById.get(id)?.skillLevel ?? SkillLevel.NIVEL_2;

  const satTechIds = new Set(
    shifts
      .filter((s) => s.dayOfWeek === 6 && s.status === ShiftStatus.PLANTAO_SAB)
      .map((s) => s.technicianId)
  );

  for (const d of weekDates) {
    const hol = holidayMap.get(d.date);
    if (hol?.semPlantao) continue;

    const isHoliday = Boolean(hol);
    const { startMin, endMin } = getRequiredWindow(d.dayOfWeek, isHoliday);

    const dayMatrizShifts = shifts.filter(
      (s) => s.date === d.date && techById.get(s.technicianId)?.team === TeamType.MATRIZ
    );
    const getActiveShifts = () =>
      dayMatrizShifts.filter((s) => ACTIVE_COVERAGE_STATUSES.includes(s.status));

    // No Sábado com 2 plantonistas: garante horários fixos (Turno 1: 07h–17h almoço 11h–12h | Turno 2: 08h–18h almoço 12h–13h)
    if (d.dayOfWeek === 6) {
      const satActive = getActiveShifts().filter((s) => s.status === ShiftStatus.PLANTAO_SAB);
      if (satActive.length >= 2) {
        const sorted = [...satActive].sort((a, b) =>
          (a.startTime || '08:00').localeCompare(b.startTime || '08:00')
        );
        const s1 = sorted[0];
        const s2 = sorted[1];

        s1.startTime = '07:00';
        s1.lunchStart = '11:00';
        s1.lunchEnd = '12:00';
        s1.endTime = '17:00';
        s1.netMinutes = 540;

        s2.startTime = '08:00';
        s2.lunchStart = '12:00';
        s2.lunchEnd = '13:00';
        s2.endTime = '18:00';
        s2.netMinutes = 540;
      }
    }

    // Em dias úteis: Nível 1 sempre no miolo acompanhado; Nível 2 cede pontas solo se houver Nível 3
    if (d.dayOfWeek >= 1 && d.dayOfWeek <= 5 && !isHoliday) {
      const activeDay = getActiveShifts();
      const hasLevel3Today = activeDay.some((s) => getSkill(s.technicianId) === SkillLevel.NIVEL_3);

      for (const s of activeDay) {
        const lvl = getSkill(s.technicianId);
        if (!s.startTime || !s.endTime) continue;
        const st = timeToMinutes(s.startTime);
        const en = timeToMinutes(s.endTime);

        if (lvl === SkillLevel.NIVEL_1) {
          if (st < 8 * 60) {
            shiftScheduleByDelta(s, 8 * 60 - st);
          } else if (en > 18 * 60) {
            shiftScheduleByDelta(s, 18 * 60 - en);
          }
        } else if (lvl === SkillLevel.NIVEL_2 && hasLevel3Today) {
          // Nível 2 cede apenas as pontas solo (abertura 07h e fechamento 19h); permite horário 09:00–18:30 acompanhado
          if (st < 8 * 60) {
            shiftScheduleByDelta(s, 8 * 60 - st);
          } else if (en > 18 * 60 + 30) {
            shiftScheduleByDelta(s, 18 * 60 + 30 - en);
          }
        }
      }
    }

    // Se não houver ninguém trabalhando no dia, aciona um técnico em FOLGA (N3 > N2, nunca N1)
    if (getActiveShifts().length === 0) {
      const offCandidate = dayMatrizShifts
        .filter((s) => {
          const tech = techById.get(s.technicianId);
          return (
            (s.status === ShiftStatus.FOLGA || s.status === ShiftStatus.FOLGA_FERIADO) &&
            getSkill(s.technicianId) >= SkillLevel.NIVEL_2 &&
            (d.dayOfWeek !== 0 || tech?.sundayEligible)
          );
        })
        .sort((a, b) => getSkill(b.technicianId) - getSkill(a.technicianId))[0];

      if (offCandidate) {
        offCandidate.status =
          d.dayOfWeek === 0
            ? ShiftStatus.PLANTAO_DOM
            : d.dayOfWeek === 6
            ? ShiftStatus.PLANTAO_SAB
            : isHoliday
            ? ShiftStatus.PLANTAO_FERIADO
            : ShiftStatus.TRABALHO;
        offCandidate.startTime = minutesToTime(startMin);
        offCandidate.endTime = minutesToTime(endMin);
        offCandidate.lunchStart = null;
        offCandidate.lunchEnd = null;
        offCandidate.netMinutes = endMin - startMin;
        offCandidate.notes = appendNote(
          offCandidate.notes,
          'Cobertura obrigatória (sem janelas descobertas)'
        );
      }
    }

    let uncovered = findUncoveredSlots(dayMatrizShifts, startMin, endMin);

    // 1. Cobrir abertura (07:00) priorizando Nível 3 > Nível 2
    if (uncovered.includes(startMin)) {
      const opener = getActiveShifts()
        .filter((s) => s.startTime && s.endTime && getSkill(s.technicianId) >= SkillLevel.NIVEL_2)
        .sort((a, b) => {
          const aCloses = timeToMinutes(a.endTime) >= endMin ? 1 : 0;
          const bCloses = timeToMinutes(b.endTime) >= endMin ? 1 : 0;
          if (aCloses !== bCloses) return aCloses - bCloses;
          const skillDiff = getSkill(b.technicianId) - getSkill(a.technicianId);
          if (skillDiff !== 0) return skillDiff;
          if (d.dayOfWeek === 5) {
            const aSat = satTechIds.has(a.technicianId) ? 1 : 0;
            const bSat = satTechIds.has(b.technicianId) ? 1 : 0;
            if (aSat !== bSat) return aSat - bSat;
          }
          return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
        })[0];

      if (opener && opener.startTime) {
        const delta = startMin - timeToMinutes(opener.startTime);
        if (delta < 0) {
          shiftScheduleByDelta(opener, delta);
          opener.notes = appendNote(opener.notes, `Cobertura abertura (${minutesToTime(startMin)})`);
        }
      }
    }

    uncovered = findUncoveredSlots(dayMatrizShifts, startMin, endMin);

    // 2. Cobrir fechamento (19:00) priorizando Nível 3 > Nível 2
    if (uncovered.includes(endMin - 30)) {
      const closer = getActiveShifts()
        .filter((s) => s.startTime && s.endTime && getSkill(s.technicianId) >= SkillLevel.NIVEL_2)
        .sort((a, b) => {
          const aOpens = timeToMinutes(a.startTime) <= startMin ? 1 : 0;
          const bOpens = timeToMinutes(b.startTime) <= startMin ? 1 : 0;
          if (aOpens !== bOpens) return aOpens - bOpens;
          const skillDiff = getSkill(b.technicianId) - getSkill(a.technicianId);
          if (skillDiff !== 0) return skillDiff;
          return timeToMinutes(b.endTime) - timeToMinutes(a.endTime);
        })[0];

      if (closer && closer.endTime) {
        const delta = endMin - timeToMinutes(closer.endTime);
        if (delta > 0) {
          shiftScheduleByDelta(closer, delta);
          closer.notes = appendNote(closer.notes, `Cobertura fechamento (${minutesToTime(endMin)})`);
        }
      }
    }

    // 3. Escalonar almoços para resolver lacunas (ou Nível 1 sozinho apenas em dias úteis normais)
    const isNormalWeekday = d.dayOfWeek >= 1 && d.dayOfWeek <= 5 && !isHoliday;
    let safety = 0;
    while (safety < 14) {
      safety++;
      uncovered = findUncoveredSlots(dayMatrizShifts, startMin, endMin);
      const solo1 = isNormalWeekday
        ? findSoloLevel1Slots(
            dayMatrizShifts.map((s) => ({
              ...s,
              skillLevel: getSkill(s.technicianId),
            })),
            startMin,
            endMin
          )
        : { slots: [], names: [] };
      const problemSlots = uncovered.length > 0 ? uncovered : solo1.slots;
      if (problemSlots.length === 0) break;

      const gapSlot = problemSlots[0];
      let fixed = false;

      const lunching = getActiveShifts()
        .filter((s) => {
          if (!s.lunchStart || !s.lunchEnd) return false;
          return gapSlot >= timeToMinutes(s.lunchStart) && gapSlot < timeToMinutes(s.lunchEnd);
        })
        .sort((a, b) => {
          // Prioriza manter almoço às 13:00 para quem entra a partir das 09:00
          const aLate = a.status === ShiftStatus.TRABALHO && timeToMinutes(a.startTime) >= 9 * 60 ? 1 : 0;
          const bLate = b.status === ShiftStatus.TRABALHO && timeToMinutes(b.startTime) >= 9 * 60 ? 1 : 0;
          if (aLate !== bLate) return aLate - bLate;
          return getSkill(b.technicianId) - getSkill(a.technicianId);
        });

      for (const techShift of lunching) {
        const sStart = timeToMinutes(techShift.startTime);
        const sEnd = timeToMinutes(techShift.endTime);
        const lStart = timeToMinutes(techShift.lunchStart);
        const lEnd = timeToMinutes(techShift.lunchEnd);
        const lunchDur = lEnd - lStart;

        let bestStart: number | null = null;
        let bestScore = uncovered.length * 10 + solo1.slots.length;

        for (const delta of [60, -60, 90, -90, 30, -30, 120, -120]) {
          const newLs = lStart + delta;
          const newLe = newLs + lunchDur;
          if (newLs < sStart + 120 || newLe > sEnd - 120) continue;

          const origLs = techShift.lunchStart;
          const origLe = techShift.lunchEnd;
          techShift.lunchStart = minutesToTime(newLs);
          techShift.lunchEnd = minutesToTime(newLe);

          const nextUnc = findUncoveredSlots(dayMatrizShifts, startMin, endMin);
          const nextSolo1 = isNormalWeekday
            ? findSoloLevel1Slots(
                dayMatrizShifts.map((s) => ({ ...s, skillLevel: getSkill(s.technicianId) })),
                startMin,
                endMin
              )
            : { slots: [], names: [] };
          const score = nextUnc.length * 10 + nextSolo1.slots.length;
          if (score < bestScore) {
            bestScore = score;
            bestStart = newLs;
          }
          techShift.lunchStart = origLs;
          techShift.lunchEnd = origLe;
        }

        if (bestStart !== null) {
          techShift.lunchStart = minutesToTime(bestStart);
          techShift.lunchEnd = minutesToTime(bestStart + lunchDur);
          techShift.notes = appendNote(techShift.notes, 'Almoço escalonado p/ cobertura');
          fixed = true;
          break;
        }
      }

      if (fixed) continue;
      if (uncovered.length === 0) break;

      const active = getActiveShifts().sort(
        (a, b) => getSkill(b.technicianId) - getSkill(a.technicianId)
      );
      if (active.length > 0) {
        const s = active[0];
        if (gapSlot < timeToMinutes(s.startTime)) {
          s.startTime = minutesToTime(gapSlot);
          fixed = true;
        } else if (gapSlot + 30 > timeToMinutes(s.endTime)) {
          s.endTime = minutesToTime(gapSlot + 30);
          fixed = true;
        } else if (s.lunchStart && s.lunchEnd) {
          s.lunchStart = null;
          s.lunchEnd = null;
          fixed = true;
        }
        s.netMinutes = calculateNetMinutes(s.startTime, s.endTime, s.lunchStart, s.lunchEnd);
      }
      if (!fixed) break;
    }

    const finalUncovered = findUncoveredSlots(dayMatrizShifts, startMin, endMin);
    if (finalUncovered.length > 0) {
      throw new Error(
        `Não foi possível cobrir 100% do dia ${d.date} (janelas descobertas: ${formatUncoveredRanges(
          finalUncovered
        )}). Verifique as férias cadastradas.`
      );
    }

    if (isNormalWeekday) {
      const finalSolo1 = findSoloLevel1Slots(
        dayMatrizShifts.map((s) => ({
          ...s,
          skillLevel: getSkill(s.technicianId),
          technicianName: techById.get(s.technicianId)?.name,
        })),
        startMin,
        endMin
      );
      if (finalSolo1.slots.length > 0) {
        throw new Error(
          `Regra de nível técnico: em ${d.date}, ${finalSolo1.names.join(', ')} (Nível 1) ficaria sozinho em ${formatUncoveredRanges(
            finalSolo1.slots
          )}.`
        );
      }
    }
  }
}

export const scheduleEngineService = {
  buildMonthScheduleWeeks(params: {
    year: number;
    month: number;
    technicians: ITechnician[];
    absences: IAbsence[];
    holidays: IHoliday[];
    previousMonthWeeks?: IScheduleWeek[];
  }): IScheduleWeek[] {
    const { year, month, technicians, absences, holidays, previousMonthWeeks = [] } = params;
    const activeTechs = technicians.filter((t) => t.active);
    const matrizTechs = activeTechs.filter((t) => t.team === TeamType.MATRIZ);
    const alagoasTech = activeTechs.find((t) => t.team === TeamType.ALAGOAS);

    if (matrizTechs.length < 3) {
      throw new Error('São necessários pelo menos 3 técnicos ativos na Matriz para gerar a escala.');
    }

    const weeksDef = getMonthWeeks(year, month);
    const holidayMap = new Map(holidays.map((h) => [h.date, h]));
    const techById = new Map(activeTechs.map((t) => [t.id, t]));

    const stats = new Map<string, IRotationStats>();
    for (const t of matrizTechs) {
      stats.set(t.id, {
        monthSat: 0,
        monthSun: 0,
        monthHol: 0,
        prevSat: 0,
        prevSun: 0,
        prevHol: 0,
        lastWeekendIdx: -10,
        late1830Count: 0,
        lastLate1830Idx: -10,
      });
    }

    // Incorpora histórico do mês anterior para rotação justa e evitar fins de semana seguidos na virada do mês
    if (previousMonthWeeks.length > 0 && weeksDef.length > 0) {
      const firstWeekStartMs = parseISODate(weeksDef[0].startDate).getTime();
      const sortedPrevWeeks = [...previousMonthWeeks].sort((a, b) =>
        a.startDate.localeCompare(b.startDate)
      );

      for (const prevWeek of sortedPrevWeeks) {
        const relWeekIdx = Math.round(
          (parseISODate(prevWeek.startDate).getTime() - firstWeekStartMs) / (7 * 86400000)
        );
        if (relWeekIdx >= 0) continue;

        const prevLateTechs = new Set<string>();
        for (const s of prevWeek.shifts) {
          const st = stats.get(s.technicianId);
          if (!st) continue;

          if (s.status === ShiftStatus.PLANTAO_SAB) {
            st.prevSat++;
            if (relWeekIdx > st.lastWeekendIdx) st.lastWeekendIdx = relWeekIdx;
          } else if (s.status === ShiftStatus.PLANTAO_DOM) {
            st.prevSun++;
            if (relWeekIdx > st.lastWeekendIdx) st.lastWeekendIdx = relWeekIdx;
          } else if (s.status === ShiftStatus.PLANTAO_FERIADO) {
            st.prevHol++;
          } else if (s.status === ShiftStatus.TRABALHO && s.endTime === '18:30') {
            prevLateTechs.add(s.technicianId);
          }
        }
        for (const tid of prevLateTechs) {
          const st = stats.get(tid);
          if (st) {
            st.late1830Count++;
            if (relWeekIdx > st.lastLate1830Idx) st.lastLate1830Idx = relWeekIdx;
          }
        }
      }
    }

    const isAbsentOn = (techId: string, date: string) =>
      absences.some((a) => a.technicianId === techId && date >= a.startDate && date <= a.endDate);

    // Técnicos que nunca fazem domingo (ex.: Paiva) têm meta mínima de 2 sábados no mês (limitado à disponibilidade)
    const minSatTargetById = new Map<string, number>();
    for (const t of matrizTechs) {
      if (!t.sundayEligible) {
        const availableSats = weeksDef.filter((w) => !isAbsentOn(t.id, w.dates[5].date)).length;
        minSatTargetById.set(t.id, Math.min(2, availableSats));
      } else {
        minSatTargetById.set(t.id, 0);
      }
    }

    // Alternância semanal Home Office / Presencial considerando a última semana do mês anterior
    let firstWeekMode: WeekWorkMode = 'HOME_OFFICE';
    if (previousMonthWeeks.length > 0 && weeksDef.length > 0) {
      const sortedPrev = [...previousMonthWeeks].sort((a, b) =>
        a.startDate.localeCompare(b.startDate)
      );
      const lastPrev = sortedPrev[sortedPrev.length - 1];
      const lastPrevMode: WeekWorkMode =
        lastPrev.workMode ?? ((sortedPrev.length - 1) % 2 === 0 ? 'HOME_OFFICE' : 'PRESENCIAL');
      if (lastPrev.startDate === weeksDef[0].startDate) {
        firstWeekMode = lastPrevMode;
      } else {
        firstWeekMode = lastPrevMode === 'HOME_OFFICE' ? 'PRESENCIAL' : 'HOME_OFFICE';
      }
    }

    return weeksDef.map((w, wIdx) => {
      const weekId = `${year}-${String(month).padStart(2, '0')}-W${w.weekNumber}`;
      const workMode: WeekWorkMode =
        wIdx % 2 === 0
          ? firstWeekMode
          : firstWeekMode === 'HOME_OFFICE'
          ? 'PRESENCIAL'
          : 'HOME_OFFICE';
      const satDate = w.dates[5].date;
      const sunDate = w.dates[6].date;

      // 1. Domingo (rotação justa entre todos os elegíveis a domingo, considerando mês anterior)
      const eligibleSun = matrizTechs.filter(
        (t) => t.sundayEligible && !isAbsentOn(t.id, sunDate)
      );
      const sundayTech =
        [...eligibleSun].sort((a, b) => {
          const sa = stats.get(a.id)!;
          const sb = stats.get(b.id)!;

          const aConsec = wIdx - sa.lastWeekendIdx === 1 ? 1 : 0;
          const bConsec = wIdx - sb.lastWeekendIdx === 1 ? 1 : 0;
          if (aConsec !== bConsec) return aConsec - bConsec;

          if (sa.monthSun !== sb.monthSun) return sa.monthSun - sb.monthSun;

          const aCumSun = sa.prevSun + sa.monthSun;
          const bCumSun = sb.prevSun + sb.monthSun;
          if (aCumSun !== bCumSun) return aCumSun - bCumSun;

          const aMonthTotal = sa.monthSat + sa.monthSun;
          const bMonthTotal = sb.monthSat + sb.monthSun;
          if (aMonthTotal !== bMonthTotal) return aMonthTotal - bMonthTotal;

          const aCumTotal = sa.prevSat + sa.prevSun + aMonthTotal;
          const bCumTotal = sb.prevSat + sb.prevSun + bMonthTotal;
          if (aCumTotal !== bCumTotal) return aCumTotal - bCumTotal;

          if (sa.lastWeekendIdx !== sb.lastWeekendIdx) return sa.lastWeekendIdx - sb.lastWeekendIdx;
          if (b.skillLevel !== a.skillLevel) return b.skillLevel - a.skillLevel;
          return a.name.localeCompare(b.name);
        })[0] ?? null;

      if (sundayTech) {
        const st = stats.get(sundayTech.id)!;
        st.monthSun++;
        st.lastWeekendIdx = wIdx;
      }

      // 2. Sábado (2 técnicos, rotação justa considerando mês anterior + mínimo 2 sábados para quem não faz domingo)
      const satCandidates = matrizTechs
        .filter((t) => t.id !== sundayTech?.id && !isAbsentOn(t.id, satDate))
        .sort((a, b) => {
          const sa = stats.get(a.id)!;
          const sb = stats.get(b.id)!;

          const aNeeded = Math.max(0, (minSatTargetById.get(a.id) ?? 0) - sa.monthSat);
          const bNeeded = Math.max(0, (minSatTargetById.get(b.id) ?? 0) - sb.monthSat);

          const aRemAvail =
            aNeeded > 0
              ? weeksDef.slice(wIdx).filter((wk) => !isAbsentOn(a.id, wk.dates[5].date)).length
              : 0;
          const bRemAvail =
            bNeeded > 0
              ? weeksDef.slice(wIdx).filter((wk) => !isAbsentOn(b.id, wk.dates[5].date)).length
              : 0;

          // Prioridade máxima: garantir mínimo de 2 sábados para não-elegíveis a domingo quando restam poucas semanas
          const aMustNow = aNeeded > 0 && aRemAvail <= aNeeded ? 1 : 0;
          const bMustNow = bNeeded > 0 && bRemAvail <= bNeeded ? 1 : 0;
          if (aMustNow !== bMustNow) return bMustNow - aMustNow;

          // Evitar fins de semana consecutivos (inclusive virada de mês)
          const aConsec = wIdx - sa.lastWeekendIdx === 1 ? 1 : 0;
          const bConsec = wIdx - sb.lastWeekendIdx === 1 ? 1 : 0;
          if (aConsec !== bConsec) return aConsec - bConsec;

          // Espaçar os 2 sábados mínimos de quem não faz domingo ao longo do mês
          const aWantsMin = aNeeded > 0 ? 1 : 0;
          const bWantsMin = bNeeded > 0 ? 1 : 0;
          if (aWantsMin !== bWantsMin) return bWantsMin - aWantsMin;

          const aMonthTotal = sa.monthSat + sa.monthSun;
          const bMonthTotal = sb.monthSat + sb.monthSun;
          if (aMonthTotal !== bMonthTotal) return aMonthTotal - bMonthTotal;

          const aCumTotal = sa.prevSat + sa.prevSun + aMonthTotal;
          const bCumTotal = sb.prevSat + sb.prevSun + bMonthTotal;
          if (aCumTotal !== bCumTotal) return aCumTotal - bCumTotal;

          if (sa.monthSat !== sb.monthSat) return sa.monthSat - sb.monthSat;

          const aCumSat = sa.prevSat + sa.monthSat;
          const bCumSat = sb.prevSat + sb.monthSat;
          if (aCumSat !== bCumSat) return aCumSat - bCumSat;

          if (sa.lastWeekendIdx !== sb.lastWeekendIdx) return sa.lastWeekendIdx - sb.lastWeekendIdx;
          if (b.skillLevel !== a.skillLevel) return b.skillLevel - a.skillLevel;
          return a.name.localeCompare(b.name);
        });

      const satTech1 = satCandidates[0] ?? null;
      const satTech2 = satCandidates[1] ?? null;
      if (satTech1) {
        const st = stats.get(satTech1.id)!;
        st.monthSat++;
        st.lastWeekendIdx = wIdx;
      }
      if (satTech2) {
        const st = stats.get(satTech2.id)!;
        st.monthSat++;
        st.lastWeekendIdx = wIdx;
      }

      // 3. Feriados em dias úteis com plantão (respeita técnicos cadastrados no feriado, se definidos)
      const holidayAssignments = new Map<string, { tech1Id: string; tech2Id: string }>();
      for (const d of w.dates.slice(0, 5)) {
        const hol = holidayMap.get(d.date);
        if (!hol || hol.semPlantao) continue;

        if (
          hol.tech1Id &&
          hol.tech2Id &&
          hol.tech1Id !== hol.tech2Id &&
          !isAbsentOn(hol.tech1Id, d.date) &&
          !isAbsentOn(hol.tech2Id, d.date) &&
          techById.has(hol.tech1Id) &&
          techById.has(hol.tech2Id)
        ) {
          if (stats.has(hol.tech1Id)) stats.get(hol.tech1Id)!.monthHol++;
          if (stats.has(hol.tech2Id)) stats.get(hol.tech2Id)!.monthHol++;
          holidayAssignments.set(d.date, {
            tech1Id: hol.tech1Id,
            tech2Id: hol.tech2Id,
          });
          continue;
        }

        const holCandidates = matrizTechs
          .filter((t) => !isAbsentOn(t.id, d.date))
          .sort((a, b) => {
            const sa = stats.get(a.id)!;
            const sb = stats.get(b.id)!;
            if (sa.monthHol !== sb.monthHol) return sa.monthHol - sb.monthHol;
            const aCumHol = sa.prevHol + sa.monthHol;
            const bCumHol = sb.prevHol + sb.monthHol;
            if (aCumHol !== bCumHol) return aCumHol - bCumHol;
            const aCumTotal = sa.prevSat + sa.prevSun + sa.monthSat + sa.monthSun;
            const bCumTotal = sb.prevSat + sb.prevSun + sb.monthSat + sb.monthSun;
            if (aCumTotal !== bCumTotal) return aCumTotal - bCumTotal;
            if (b.skillLevel !== a.skillLevel) return b.skillLevel - a.skillLevel;
            return a.name.localeCompare(b.name);
          });
        if (holCandidates.length >= 2) {
          stats.get(holCandidates[0].id)!.monthHol++;
          stats.get(holCandidates[1].id)!.monthHol++;
          holidayAssignments.set(d.date, {
            tech1Id: holCandidates[0].id,
            tech2Id: holCandidates[1].id,
          });
        }
      }

      // 4. Horário 09:00–18:30 (almoço 13:00): aloca 1 técnico em rodízio semanal (se ninguém já tiver base 18:30)
      const weekdays = w.dates.slice(0, 5);
      const alreadyHas1830 = matrizTechs.some((t) => {
        if (t.id === sundayTech?.id) return false;
        const baseNet = calculateNetMinutes(
          t.baseStartTime,
          t.baseEndTime,
          t.baseLunchStart,
          t.baseLunchEnd
        );
        const regEnd = baseNet > 510 ? addMinutes(t.baseStartTime, 570) : t.baseEndTime;
        return regEnd === '18:30' && weekdays.some((d) => !isAbsentOn(t.id, d.date));
      });

      let late1830TechId: string | null = null;
      if (!alreadyHas1830) {
        const lateCandidates = matrizTechs
          .filter((t) => {
            if (t.skillLevel < SkillLevel.NIVEL_2) return false;
            if (t.id === sundayTech?.id) return false;
            // Não desloca quem já cobre abertura (07h) ou fechamento (19h)
            if (timeToMinutes(t.baseStartTime) < 8 * 60) return false;
            if (timeToMinutes(t.baseEndTime) >= 19 * 60) return false;
            // Precisa estar ativo em pelo menos 3 dias úteis da semana
            const availDays = weekdays.filter((d) => !isAbsentOn(t.id, d.date)).length;
            return availDays >= 3;
          })
          .sort((a, b) => {
            // Prioriza quem faz Seg–Sex completo (não folga Qua/Qui por plantão de sábado)
            const aSat = a.id === satTech1?.id || a.id === satTech2?.id ? 1 : 0;
            const bSat = b.id === satTech1?.id || b.id === satTech2?.id ? 1 : 0;
            if (aSat !== bSat) return aSat - bSat;

            const sa = stats.get(a.id)!;
            const sb = stats.get(b.id)!;
            const aConsec = wIdx - sa.lastLate1830Idx === 1 ? 1 : 0;
            const bConsec = wIdx - sb.lastLate1830Idx === 1 ? 1 : 0;
            if (aConsec !== bConsec) return aConsec - bConsec;

            if (sa.late1830Count !== sb.late1830Count) return sa.late1830Count - sb.late1830Count;
            if (sa.lastLate1830Idx !== sb.lastLate1830Idx) return sa.lastLate1830Idx - sb.lastLate1830Idx;
            // Preferência de desempate por quem já entra mais próximo (08:30 antes de 08:00)
            const startDiff = timeToMinutes(b.baseStartTime) - timeToMinutes(a.baseStartTime);
            if (startDiff !== 0) return startDiff;
            return a.name.localeCompare(b.name);
          });

        if (lateCandidates[0]) {
          late1830TechId = lateCandidates[0].id;
          const st = stats.get(late1830TechId)!;
          st.late1830Count++;
          st.lastLate1830Idx = wIdx;
        }
      }

      const shifts = this.buildWeekShifts({
        weekId,
        dates: w.dates,
        matrizTechs,
        alagoasTech,
        satTech1Id: satTech1?.id ?? null,
        satTech2Id: satTech2?.id ?? null,
        sunTechId: sundayTech?.id ?? null,
        late1830TechId,
        absences,
        holidayMap,
        holidayAssignments,
      });

      guaranteeWeekFullCoverage(shifts, techById, holidayMap, w.dates);

      return {
        id: weekId,
        year,
        month,
        weekNumber: w.weekNumber,
        startDate: w.startDate,
        endDate: w.endDate,
        workMode,
        shifts,
      };
    });
  },

  buildWeekShifts(params: {
    weekId: string;
    dates: IWeekDateItem[];
    matrizTechs: ITechnician[];
    alagoasTech?: ITechnician;
    satTech1Id: string | null;
    satTech2Id: string | null;
    sunTechId: string | null;
    late1830TechId?: string | null;
    absences: IAbsence[];
    holidayMap: Map<string, IHoliday>;
    holidayAssignments: Map<string, { tech1Id: string; tech2Id: string }>;
  }): IShiftEntry[] {
    const {
      weekId,
      dates,
      matrizTechs,
      alagoasTech,
      satTech1Id,
      satTech2Id,
      sunTechId,
      late1830TechId = null,
      absences,
      holidayMap,
      holidayAssignments,
    } = params;

    const findAbsenceOn = (techId: string, date: string) =>
      absences.find((a) => a.technicianId === techId && date >= a.startDate && date <= a.endDate);

    const shifts: IShiftEntry[] = [];

    for (const tech of matrizTechs) {
      const isSun = tech.id === sunTechId;
      const isSat1 = tech.id === satTech1Id;
      const isSat2 = tech.id === satTech2Id;
      const isLate1830 = tech.id === late1830TechId;

      const effStartTime = isLate1830 ? '09:00' : tech.baseStartTime;
      const effLunchStart = isLate1830 ? '13:00' : tech.baseLunchStart;
      const effLunchEnd = isLate1830 ? '14:00' : tech.baseLunchEnd;
      const effEndTime = isLate1830 ? '18:30' : tech.baseEndTime;

      const baseNet = calculateNetMinutes(effStartTime, effEndTime, effLunchStart, effLunchEnd);
      const regularEndTime =
        baseNet > 510 ? addMinutes(effStartTime, 570) : effEndTime;

      const satCompDay = isSat1 ? 3 : isSat2 ? 4 : -1;

      for (const d of dates) {
        const shiftId = `${weekId}_${tech.id}_${d.date}`;

        const abs = findAbsenceOn(tech.id, d.date);
        if (abs) {
          const absLabel = ABSENCE_TYPE_LABELS[abs.type] || abs.type;
          shifts.push({
            id: shiftId,
            weekId,
            technicianId: tech.id,
            date: d.date,
            dayOfWeek: d.dayOfWeek,
            status: ShiftStatus.FERIAS,
            startTime: null,
            lunchStart: null,
            lunchEnd: null,
            endTime: null,
            netMinutes: 0,
            isPaidHoliday: false,
            notes: abs.notes ? `${absLabel}: ${abs.notes}` : absLabel,
          });
          continue;
        }

        const hol = holidayMap.get(d.date);
        if (hol?.semPlantao) {
          shifts.push({
            id: shiftId,
            weekId,
            technicianId: tech.id,
            date: d.date,
            dayOfWeek: d.dayOfWeek,
            status: ShiftStatus.FOLGA_FERIADO,
            startTime: null,
            lunchStart: null,
            lunchEnd: null,
            endTime: null,
            netMinutes: 0,
            isPaidHoliday: false,
            notes: `Feriado (Sem expediente): ${hol.name}`,
          });
          continue;
        }

        if (hol && d.dayOfWeek >= 1 && d.dayOfWeek <= 5) {
          const assign = holidayAssignments.get(d.date);
          if (assign && (assign.tech1Id === tech.id || assign.tech2Id === tech.id)) {
            const isShift1 = assign.tech1Id === tech.id;
            const start = isShift1 ? '07:00' : '08:00';
            const lunchStart = isShift1 ? '11:00' : '12:00';
            const lunchEnd = isShift1 ? '12:00' : '13:00';
            const end = isShift1 ? '17:00' : '18:00';
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.PLANTAO_FERIADO,
              startTime: start,
              lunchStart,
              lunchEnd,
              endTime: end,
              netMinutes: 540,
              isPaidHoliday: hol.remuneradoExtra,
              notes: `Feriado: ${hol.name}`,
            });
          } else {
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.FOLGA_FERIADO,
              startTime: null,
              lunchStart: null,
              lunchEnd: null,
              endTime: null,
              netMinutes: 0,
              isPaidHoliday: false,
              notes: `Feriado: ${hol.name}`,
            });
          }
          continue;
        }

        if (isSun) {
          if (d.dayOfWeek >= 1 && d.dayOfWeek <= 4) {
            const lunchStart = tech.baseLunchStart;
            const lunchEnd = addMinutes(lunchStart, 60);
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.TRABALHO,
              startTime: '08:00',
              lunchStart,
              lunchEnd,
              endTime: '18:00',
              netMinutes: 540,
              isPaidHoliday: false,
              notes: 'Semana de Domingo (9h/dia)',
            });
          } else if (d.dayOfWeek === 5 || d.dayOfWeek === 6) {
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.FOLGA,
              startTime: null,
              lunchStart: null,
              lunchEnd: null,
              endTime: null,
              netMinutes: 0,
              isPaidHoliday: false,
              notes: 'Folga (Sex/Sáb)',
            });
          } else {
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.PLANTAO_DOM,
              startTime: '08:00',
              lunchStart: null,
              lunchEnd: null,
              endTime: '14:00',
              netMinutes: 360,
              isPaidHoliday: false,
              notes: 'Plantão Domingo',
            });
          }
          continue;
        }

        if (isSat1 || isSat2) {
          if (d.dayOfWeek === satCompDay || d.dayOfWeek === 0) {
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.FOLGA,
              startTime: null,
              lunchStart: null,
              lunchEnd: null,
              endTime: null,
              netMinutes: 0,
              isPaidHoliday: false,
              notes: d.dayOfWeek === 0 ? 'Folga Domingo' : 'Folga Compensatória Sábado',
            });
          } else if (d.dayOfWeek === 6) {
            const start = isSat1 ? '07:00' : '08:00';
            const lunchStart = isSat1 ? '11:00' : '12:00';
            const lunchEnd = isSat1 ? '12:00' : '13:00';
            const end = isSat1 ? '17:00' : '18:00';
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.PLANTAO_SAB,
              startTime: start,
              lunchStart,
              lunchEnd,
              endTime: end,
              netMinutes: 540,
              isPaidHoliday: false,
              notes: isSat1 ? 'Plantão Sábado (Turno 1)' : 'Plantão Sábado (Turno 2)',
            });
          } else {
            const isFri = d.dayOfWeek === 5;
            const startTime = isFri ? addMinutes(effStartTime, 30) : effStartTime;
            const ls = effLunchStart;
            const le = isFri ? addMinutes(effLunchEnd, 30) : effLunchEnd;
            shifts.push({
              id: shiftId,
              weekId,
              technicianId: tech.id,
              date: d.date,
              dayOfWeek: d.dayOfWeek,
              status: ShiftStatus.TRABALHO,
              startTime,
              lunchStart: ls,
              lunchEnd: le,
              endTime: regularEndTime,
              netMinutes: calculateNetMinutes(startTime, regularEndTime, ls, le),
              isPaidHoliday: false,
              notes: isFri ? 'Sexta: Entrada +30min e Almoço 1h30 (ajuste 42h)' : null,
            });
          }
          continue;
        }

        if (d.dayOfWeek === 6 || d.dayOfWeek === 0) {
          shifts.push({
            id: shiftId,
            weekId,
            technicianId: tech.id,
            date: d.date,
            dayOfWeek: d.dayOfWeek,
            status: ShiftStatus.FOLGA,
            startTime: null,
            lunchStart: null,
            lunchEnd: null,
            endTime: null,
            netMinutes: 0,
            isPaidHoliday: false,
            notes: 'Folga Sáb/Dom',
          });
        } else {
          const isFri = d.dayOfWeek === 5;
          const ls = effLunchStart;
          const le = isFri ? addMinutes(effLunchEnd, 30) : effLunchEnd;
          shifts.push({
            id: shiftId,
            weekId,
            technicianId: tech.id,
            date: d.date,
            dayOfWeek: d.dayOfWeek,
            status: ShiftStatus.TRABALHO,
            startTime: effStartTime,
            lunchStart: ls,
            lunchEnd: le,
            endTime: regularEndTime,
            netMinutes: calculateNetMinutes(effStartTime, regularEndTime, ls, le),
            isPaidHoliday: false,
            notes: isFri ? 'Sexta: Almoço 1h30' : null,
          });
        }
      }
    }

    if (alagoasTech) {
      const satDate = dates[5].date;
      shifts.push({
        id: `${weekId}_${alagoasTech.id}_${satDate}`,
        weekId,
        technicianId: alagoasTech.id,
        date: satDate,
        dayOfWeek: 6,
        status: ShiftStatus.APOIO_ALAGOAS,
        startTime: '08:00',
        lunchStart: '12:00',
        lunchEnd: '13:00',
        endTime: '17:00',
        netMinutes: 480,
        isPaidHoliday: false,
        notes: 'WhatsApp 08:00–12:00 e 13:00–17:00',
      });

      for (const d of dates.slice(0, 5)) {
        const hol = holidayMap.get(d.date);
        if (!hol || hol.semPlantao) continue;
        shifts.push({
          id: `${weekId}_${alagoasTech.id}_${d.date}`,
          weekId,
          technicianId: alagoasTech.id,
          date: d.date,
          dayOfWeek: d.dayOfWeek,
          status: ShiftStatus.APOIO_ALAGOAS,
          startTime: '08:00',
          lunchStart: '12:00',
          lunchEnd: '13:00',
          endTime: '17:00',
          netMinutes: 480,
          isPaidHoliday: false,
          notes: `Apoio Alagoas Feriado (${hol.name})`,
        });
      }
    }

    for (const s of shifts) {
      enforceLateEntryLunchRule(s);
    }

    return shifts;
  },
};
