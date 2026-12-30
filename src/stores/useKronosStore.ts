import { create } from 'zustand';
import {
  IAbsence,
  ICreateAbsenceInput,
  ICreateHolidayInput,
  ICreateTechnicianInput,
  ICreateUserInput,
  IHoliday,
  IHrReportRow,
  IMonthlyResult,
  IRaffleCooldownStatus,
  IScheduleWeek,
  ITechnician,
  IUpdateTechnicianInput,
  IUpdateUserInput,
  IUserProfile,
  WeekWorkMode,
} from '../interfaces';
import {
  absenceService,
  externalHolidayService,
  holidayService,
  hrReportService,
  monthlyResultService,
  scheduleService,
  technicianService,
  userService,
} from '../services';
import {
  EscalaViewMode,
  HolidayApplyPayload,
  ShiftUpdatePayload,
  SwapWeekHoursPayload,
  TabId,
  WeekHoursPayload,
  WeekOnCallPayload,
} from '../types';

export interface IToastMessage {
  type: 'success' | 'error';
  text: string;
}

interface IKronosState {
  year: number;
  month: number;
  activeTab: TabId;
  escalaView: EscalaViewMode;
  selectedWeekIdx: number;
  selectedTechId: string;

  weeks: IScheduleWeek[];
  technicians: ITechnician[];
  absences: IAbsence[];
  holidays: IHoliday[];
  users: IUserProfile[];
  hrRows: IHrReportRow[];
  monthlyResult: IMonthlyResult | null;
  prevMonthResult: IMonthlyResult | null;
  raffleCooldown: IRaffleCooldownStatus | null;

  loading: boolean;
  loadingResult: boolean;
  savingResult: boolean;
  publishingResult: boolean;
  generating: boolean;
  deleting: boolean;
  publishing: boolean;
  applyingLate1830: boolean;
  importingHolidays: boolean;
  toast: IToastMessage | null;

  showToast: (type: 'success' | 'error', text: string) => void;
  clearToast: () => void;
  setActiveTab: (tab: TabId) => void;
  setEscalaView: (view: EscalaViewMode) => void;
  setSelectedWeekIdx: (idx: number) => void;
  setSelectedTechId: (techId: string) => void;
  setPeriod: (year: number, month: number) => Promise<void>;

  loadAllData: (isAdmin: boolean) => Promise<void>;
  refreshScheduleAndHr: () => Promise<void>;

  // Escala
  generateSchedule: () => Promise<void>;
  deleteSchedule: () => Promise<void>;
  deleteWeek: (weekId: string) => Promise<void>;
  updateWeekWorkMode: (weekId: string, workMode: WeekWorkMode) => Promise<void>;
  setMonthPublished: (published: boolean) => Promise<void>;
  applyLate1830ToMonth: () => Promise<void>;
  updateShift: (weekId: string, shiftId: string, payload: ShiftUpdatePayload) => Promise<void>;
  updateWeekTechHours: (payload: WeekHoursPayload) => Promise<void>;
  swapWeekTechHours: (payload: SwapWeekHoursPayload) => Promise<void>;
  updateWeekOnCall: (payload: WeekOnCallPayload) => Promise<void>;
  applyHolidaySchedule: (payload: HolidayApplyPayload) => Promise<void>;

  // Técnicos
  createTechnician: (input: ICreateTechnicianInput) => Promise<void>;
  updateTechnician: (id: string, input: IUpdateTechnicianInput) => Promise<void>;
  deleteTechnician: (id: string) => Promise<void>;
  seedDefaultMatrizTeam: () => Promise<void>;

  // Férias / Afastamentos
  createAbsence: (input: ICreateAbsenceInput) => Promise<void>;
  deleteAbsence: (id: string) => Promise<void>;

  // Feriados
  upsertHoliday: (input: ICreateHolidayInput) => Promise<void>;
  updateHoliday: (id: string, input: ICreateHolidayInput) => Promise<void>;
  deleteHoliday: (id: string) => Promise<void>;
  importNationalHolidays: (year: number) => Promise<void>;

  // Usuários (Admin)
  loadUsers: () => Promise<void>;
  createUser: (input: ICreateUserInput) => Promise<void>;
  updateUser: (uid: string, input: IUpdateUserInput) => Promise<void>;
  resetUserPassword: (uid: string, newPassword: string) => Promise<void>;
  deleteUser: (uid: string, currentUid: string) => Promise<void>;

  // Resultados & Premiação Mensal
  loadMonthlyResult: (year?: number, month?: number) => Promise<void>;
  saveMonthlyResult: (result: IMonthlyResult) => Promise<void>;
  setMonthlyResultPublished: (published: boolean) => Promise<void>;
  deleteMonthlyResult: (year: number, month: number) => Promise<void>;
}

const now = new Date();
let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useKronosStore = create<IKronosState>((set, get) => ({
  year: now.getFullYear(),
  month: now.getMonth() + 1,
  activeTab: 'escala',
  escalaView: 'grade',
  selectedWeekIdx: 0,
  selectedTechId: 'ALL',

  weeks: [],
  technicians: [],
  absences: [],
  holidays: [],
  users: [],
  hrRows: [],
  monthlyResult: null,
  prevMonthResult: null,
  raffleCooldown: null,

  loading: false,
  loadingResult: false,
  savingResult: false,
  publishingResult: false,
  generating: false,
  deleting: false,
  publishing: false,
  applyingLate1830: false,
  importingHolidays: false,
  toast: null,

  showToast: (type, text) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: { type, text } });
    toastTimer = setTimeout(() => set({ toast: null }), 4500);
  },

  clearToast: () => set({ toast: null }),
  setActiveTab: (tab) => set({ activeTab: tab }),
  setEscalaView: (view) => set({ escalaView: view }),
  setSelectedWeekIdx: (idx) => set({ selectedWeekIdx: idx }),
  setSelectedTechId: (techId) => set({ selectedTechId: techId }),

  setPeriod: async (year, month) => {
    set({ year, month, selectedWeekIdx: 0 });
    await Promise.all([
      get().refreshScheduleAndHr(),
      get().loadMonthlyResult(year, month),
    ]);
  },

  loadAllData: async (isAdmin) => {
    const { year, month } = get();
    set({ loading: true });
    try {
      await technicianService.seedInitialTeamIfEmpty();
      const [technicians, absences, holidays, weeks, users] = await Promise.all([
        technicianService.list(),
        absenceService.list(),
        holidayService.list(),
        scheduleService.getMonthWeeks(year, month),
        isAdmin ? userService.list() : Promise.resolve([]),
      ]);
      const hrRows = hrReportService.buildMonthlyReport(weeks, technicians, year, month);
      set({
        technicians,
        absences,
        holidays,
        weeks,
        users,
        hrRows,
        selectedWeekIdx: 0,
      });
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao carregar dados do Firebase.');
    } finally {
      set({ loading: false });
    }
  },

  refreshScheduleAndHr: async () => {
    const { year, month, technicians } = get();
    set({ loading: true });
    try {
      const [weeks, techs] = await Promise.all([
        scheduleService.getMonthWeeks(year, month),
        technicians.length > 0 ? Promise.resolve(technicians) : technicianService.list(),
      ]);
      const hrRows = hrReportService.buildMonthlyReport(weeks, techs, year, month);
      set((state) => ({
        weeks,
        technicians: techs,
        hrRows,
        selectedWeekIdx: Math.min(state.selectedWeekIdx, Math.max(0, weeks.length - 1)),
      }));
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao atualizar escala.');
    } finally {
      set({ loading: false });
    }
  },

  generateSchedule: async () => {
    const { year, month, technicians } = get();
    set({ generating: true });
    try {
      const weeks = await scheduleService.generateMonth(year, month);
      const hrRows = hrReportService.buildMonthlyReport(weeks, technicians, year, month);
      set({ weeks, hrRows, selectedWeekIdx: 0 });
      get().showToast(
        'success',
        'Escala gerada (oculta para revisão). Libere quando estiver pronta!'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao gerar escala.');
    } finally {
      set({ generating: false });
    }
  },

  deleteSchedule: async () => {
    const { year, month, technicians } = get();
    set({ deleting: true });
    try {
      await scheduleService.deleteMonth(year, month);
      const hrRows = hrReportService.buildMonthlyReport([], technicians, year, month);
      set({ weeks: [], hrRows, selectedWeekIdx: 0 });
      get().showToast('success', 'Escala do mês excluída com sucesso.');
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao excluir escala.');
    } finally {
      set({ deleting: false });
    }
  },

  deleteWeek: async (weekId) => {
    const { year, month, technicians } = get();
    try {
      const weeks = await scheduleService.deleteWeek(weekId, year, month);
      const hrRows = hrReportService.buildMonthlyReport(weeks, technicians, year, month);
      set((state) => ({
        weeks,
        hrRows,
        selectedWeekIdx: Math.min(state.selectedWeekIdx, Math.max(0, weeks.length - 1)),
      }));
      get().showToast('success', 'Semana removida da escala.');
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao remover semana.');
    }
  },

  updateWeekWorkMode: async (weekId, workMode) => {
    try {
      await scheduleService.updateWeekWorkMode(weekId, workMode);
      set((state) => ({
        weeks: state.weeks.map((w) => (w.id === weekId ? { ...w, workMode } : w)),
      }));
      get().showToast(
        'success',
        workMode === 'HOME_OFFICE'
          ? 'Semana definida como Home Office.'
          : 'Semana definida como Presencial.'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao alterar modalidade da semana.');
    }
  },

  setMonthPublished: async (published) => {
    const { year, month, weeks } = get();
    set({ publishing: true });
    try {
      await scheduleService.setMonthPublished(year, month, published);
      set({ weeks: weeks.map((w) => ({ ...w, published })) });
      get().showToast(
        'success',
        published
          ? 'Escala liberada para visualização de todos os usuários!'
          : 'Escala ocultada (visível apenas para Administradores).'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao atualizar visibilidade da escala.');
    } finally {
      set({ publishing: false });
    }
  },

  applyLate1830ToMonth: async () => {
    const { year, month, technicians } = get();
    set({ applyingLate1830: true });
    try {
      const weeks = await scheduleService.applyLate1830ToMonth(year, month);
      const hrRows = hrReportService.buildMonthlyReport(weeks, technicians, year, month);
      set({ weeks, hrRows });
      get().showToast(
        'success',
        'Horário 09:00–18:30 aplicado em rodízio no mês (plantões mantidos)!'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao aplicar horário 09:00–18:30.');
    } finally {
      set({ applyingLate1830: false });
    }
  },

  updateShift: async (weekId, shiftId, payload) => {
    const updatedWeek = await scheduleService.updateShift(weekId, shiftId, payload);
    const { year, month, technicians } = get();
    set((state) => {
      const weeks = state.weeks.map((w) => (w.id === weekId ? updatedWeek : w));
      return {
        weeks,
        hrRows: hrReportService.buildMonthlyReport(weeks, technicians, year, month),
      };
    });
    get().showToast('success', 'Turno atualizado e cobertura validada!');
  },

  updateWeekTechHours: async (payload) => {
    const updatedWeek = await scheduleService.updateWeekTechHours(payload);
    const { year, month, technicians } = get();
    set((state) => {
      const weeks = state.weeks.map((w) => (w.id === payload.weekId ? updatedWeek : w));
      return {
        weeks,
        hrRows: hrReportService.buildMonthlyReport(weeks, technicians, year, month),
      };
    });
    get().showToast('success', 'Horários da semana atualizados!');
  },

  swapWeekTechHours: async (payload) => {
    const updatedWeek = await scheduleService.swapWeekTechHours(payload);
    const { year, month, technicians } = get();
    set((state) => {
      const weeks = state.weeks.map((w) => (w.id === payload.weekId ? updatedWeek : w));
      return {
        weeks,
        hrRows: hrReportService.buildMonthlyReport(weeks, technicians, year, month),
      };
    });
    get().showToast('success', 'Horários trocados entre os técnicos com sucesso!');
  },

  updateWeekOnCall: async (payload) => {
    const updatedWeek = await scheduleService.updateWeekOnCall(payload);
    const { year, month, technicians } = get();
    set((state) => {
      const weeks = state.weeks.map((w) => (w.id === payload.weekId ? updatedWeek : w));
      return {
        weeks,
        hrRows: hrReportService.buildMonthlyReport(weeks, technicians, year, month),
      };
    });
    get().showToast('success', 'Plantões de Sábado/Domingo atualizados e semana recalculada!');
  },

  applyHolidaySchedule: async (payload) => {
    await scheduleService.applyHolidaySchedule(payload);
    const [holidays] = await Promise.all([holidayService.list(), get().refreshScheduleAndHr()]);
    set({ holidays });
    get().showToast(
      'success',
      payload.semPlantao
        ? `Feriado "${payload.name}" aplicado sem expediente (ninguém trabalha).`
        : `Escala do feriado "${payload.name}" aplicada com sucesso!`
    );
  },

  createTechnician: async (input) => {
    await technicianService.create(input);
    const technicians = await technicianService.list();
    set({ technicians });
    get().showToast('success', 'Técnico cadastrado com sucesso!');
  },

  updateTechnician: async (id, input) => {
    await technicianService.update(id, input);
    const technicians = await technicianService.list();
    set({ technicians });
    await get().refreshScheduleAndHr();
    get().showToast('success', 'Técnico atualizado com sucesso!');
  },

  deleteTechnician: async (id) => {
    await technicianService.remove(id);
    const technicians = await technicianService.list();
    set({ technicians });
    get().showToast('success', 'Técnico removido.');
  },

  seedDefaultMatrizTeam: async () => {
    try {
      const added = await technicianService.ensureDefaultMatrizTeam();
      const technicians = await technicianService.list();
      set({ technicians });
      if (added > 0) {
        get().showToast('success', `${added} técnico(s) da Matriz cadastrados com sucesso!`);
      } else {
        get().showToast('success', 'Todos os 8 técnicos da Matriz já estão cadastrados.');
      }
    } catch (err: any) {
      get().showToast(
        'error',
        err?.message || 'Erro ao cadastrar equipe no Firestore. Verifique as regras do Firestore.'
      );
      throw err;
    }
  },

  createAbsence: async (input) => {
    await absenceService.create(input);
    const [absences] = await Promise.all([absenceService.list(), get().refreshScheduleAndHr()]);
    set({ absences });
    get().showToast('success', 'Férias/afastamento cadastrado e sincronizado na escala!');
  },

  deleteAbsence: async (id) => {
    await absenceService.remove(id);
    const [absences] = await Promise.all([absenceService.list(), get().refreshScheduleAndHr()]);
    set({ absences });
    get().showToast('success', 'Registro de férias/afastamento removido e escala restaurada.');
  },

  upsertHoliday: async (input) => {
    const hasBothTechs = Boolean(input.tech1Id && input.tech2Id);
    if (input.semPlantao || hasBothTechs) {
      await scheduleService.applyHolidaySchedule({
        date: input.date,
        name: input.name,
        semPlantao: Boolean(input.semPlantao),
        remuneradoExtra: input.semPlantao ? false : input.remuneradoExtra,
        tech1Id: input.semPlantao ? null : input.tech1Id || null,
        tech2Id: input.semPlantao ? null : input.tech2Id || null,
      });
      const [holidays] = await Promise.all([holidayService.list(), get().refreshScheduleAndHr()]);
      set({ holidays });
      get().showToast('success', 'Feriado salvo e sincronizado na escala!');
      return;
    }

    await holidayService.upsertByDate(input);
    const holidays = await holidayService.list();
    set({ holidays });
    get().showToast('success', 'Feriado salvo com sucesso!');
  },

  updateHoliday: async (id, input) => {
    await holidayService.updateById(id, input);
    const hasBothTechs = Boolean(input.tech1Id && input.tech2Id);
    if (input.semPlantao || hasBothTechs) {
      await scheduleService.applyHolidaySchedule({
        date: input.date,
        name: input.name,
        semPlantao: Boolean(input.semPlantao),
        remuneradoExtra: input.semPlantao ? false : input.remuneradoExtra,
        tech1Id: input.semPlantao ? null : input.tech1Id || null,
        tech2Id: input.semPlantao ? null : input.tech2Id || null,
      });
      const [holidays] = await Promise.all([holidayService.list(), get().refreshScheduleAndHr()]);
      set({ holidays });
      get().showToast('success', 'Feriado atualizado e sincronizado na escala!');
      return;
    }

    const holidays = await holidayService.list();
    set({ holidays });
    get().showToast('success', 'Feriado atualizado com sucesso!');
  },

  deleteHoliday: async (id) => {
    await holidayService.remove(id);
    const holidays = await holidayService.list();
    set({ holidays });
    get().showToast('success', 'Feriado removido.');
  },

  importNationalHolidays: async (year) => {
    set({ importingHolidays: true });
    try {
      const national = await externalHolidayService.fetchNationalHolidays(year);
      for (const h of national) {
        const isJan1 = h.date.endsWith('-01-01');
        await holidayService.upsertByDate({
          date: h.date,
          name: h.name,
          remuneradoExtra: !isJan1,
          semPlantao: isJan1,
        });
      }
      const holidays = await holidayService.list();
      set({ holidays });
      get().showToast(
        'success',
        `${national.length} feriados nacionais de ${year} importados via BrasilAPI!`
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao importar feriados nacionais.');
    } finally {
      set({ importingHolidays: false });
    }
  },

  loadUsers: async () => {
    const users = await userService.list();
    set({ users });
  },

  createUser: async (input) => {
    await userService.create(input);
    const users = await userService.list();
    set({ users });
    get().showToast('success', `Usuário "${input.username}" criado com sucesso!`);
  },

  updateUser: async (uid, input) => {
    await userService.update(uid, input);
    const users = await userService.list();
    set({ users });
    get().showToast('success', 'Usuário atualizado com sucesso!');
  },

  resetUserPassword: async (uid, newPassword) => {
    await userService.resetPassword(uid, newPassword);
    get().showToast('success', 'Senha do usuário alterada com sucesso!');
  },

  deleteUser: async (uid, currentUid) => {
    try {
      await userService.remove(uid, currentUid);
      const users = await userService.list();
      set({ users });
      get().showToast('success', 'Usuário excluído do sistema e do Firebase Auth.');
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao excluir usuário.');
      throw err;
    }
  },

  loadMonthlyResult: async (targetYear, targetMonth) => {
    const y = targetYear ?? get().year;
    const m = targetMonth ?? get().month;
    set({ loadingResult: true });
    try {
      const [result, { cooldown, prev1Result }] = await Promise.all([
        monthlyResultService.getByMonth(y, m),
        monthlyResultService.getCooldownStatus(y, m),
      ]);
      set({
        monthlyResult: result,
        prevMonthResult: prev1Result,
        raffleCooldown: cooldown,
      });
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao carregar resultado do mês.');
    } finally {
      set({ loadingResult: false });
    }
  },

  saveMonthlyResult: async (result) => {
    set({ savingResult: true });
    try {
      const saved = await monthlyResultService.save(result);
      set({ monthlyResult: saved });
      get().showToast(
        'success',
        saved.published === false
          ? 'Resultado salvo (oculto para revisão). Libere quando estiver pronto!'
          : 'Resultado mensal salvo com sucesso!'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao salvar resultado mensal.');
    } finally {
      set({ savingResult: false });
    }
  },

  setMonthlyResultPublished: async (published) => {
    const { year, month, monthlyResult } = get();
    if (!monthlyResult) return;
    set({ publishingResult: true });
    try {
      await monthlyResultService.setPublished(year, month, published);
      set({ monthlyResult: { ...monthlyResult, published } });
      get().showToast(
        'success',
        published
          ? 'Resultado liberado para visualização de todos os usuários!'
          : 'Resultado ocultado (visível apenas para Administradores).'
      );
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao atualizar visibilidade do resultado.');
    } finally {
      set({ publishingResult: false });
    }
  },

  deleteMonthlyResult: async (year, month) => {
    set({ savingResult: true });
    try {
      await monthlyResultService.remove(year, month);
      set({ monthlyResult: null });
      get().showToast('success', 'Resultado mensal excluído.');
    } catch (err: any) {
      get().showToast('error', err?.message || 'Erro ao excluir resultado mensal.');
    } finally {
      set({ savingResult: false });
    }
  },
}));
