import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Home,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Menu,
  Palmtree,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import kronosLogo from './assets/logo.png';
import { AbsencesTab } from './components/AbsencesTab';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CoverageHeatmap } from './components/CoverageHeatmap';
import { EditShiftModal } from './components/EditShiftModal';
import { EditWeekHoursModal } from './components/EditWeekHoursModal';
import { EditWeekOnCallModal } from './components/EditWeekOnCallModal';
import { EscalaGrid } from './components/EscalaGrid';
import { HolidayScheduleModal } from './components/HolidayScheduleModal';
import { HolidaysTab } from './components/HolidaysTab';
import { HrReportTab } from './components/HrReportTab';
import { InstallAppBanner } from './components/InstallAppBanner';
import { LeavesTab } from './components/LeavesTab';
import { LoginScreen } from './components/LoginScreen';
import { MonthYearPicker } from './components/MonthYearPicker';
import { ResultsTab } from './components/ResultsTab';
import { TechniciansTab } from './components/TechniciansTab';
import { UsersTab } from './components/UsersTab';
import { ShiftStatus, TeamType, UserRole } from './enums';
import { IShiftEntry, ITechnician } from './interfaces';
import { exportService } from './services';
import { useAuthStore, useKronosStore } from './stores';
import { TabId } from './types';
import { formatDateShort, MONTH_NAMES } from './utils/time.utils';

export function App() {
  const { user, authChecking, initAuth, logout } = useAuthStore();
  const {
    year,
    month,
    activeTab,
    escalaView,
    selectedWeekIdx,
    selectedTechId,
    weeks,
    technicians,
    holidays,
    loading,
    generating,
    deleting,
    publishing,
    toast,
    setActiveTab,
    setEscalaView,
    setSelectedWeekIdx,
    setSelectedTechId,
    setPeriod,
    loadAllData,
    generateSchedule,
    deleteSchedule,
    deleteWeek,
    updateWeekWorkMode,
    setMonthPublished,
    showToast,
  } = useKronosStore();

  const [editingShift, setEditingShift] = useState<IShiftEntry | null>(null);
  const [editingWeekTech, setEditingWeekTech] = useState<ITechnician | null>(null);
  const [showOnCallModal, setShowOnCallModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const unsub = initAuth();
    return () => unsub();
  }, [initAuth]);

  const isAdmin = user?.role === UserRole.ADMIN;
  const canEdit = user?.role === UserRole.ADMIN || user?.role === UserRole.GESTOR;

  useEffect(() => {
    if (user) {
      loadAllData(user.role === UserRole.ADMIN);
    }
  }, [user, loadAllData]);

  const currentWeek = weeks[selectedWeekIdx] || null;
  const isMonthPublished = weeks.length > 0 && weeks.every((w) => w.published !== false);

  const weekSummary = useMemo(() => {
    if (!currentWeek) return { satNames: [] as string[], sunName: '', vacNames: [] as string[] };
    const satNames = currentWeek.shifts
      .filter((s) => s.dayOfWeek === 6 && s.status === ShiftStatus.PLANTAO_SAB)
      .map((s) => s.technician?.name || '')
      .filter(Boolean);
    const sunName =
      currentWeek.shifts.find((s) => s.dayOfWeek === 0 && s.status === ShiftStatus.PLANTAO_DOM)
        ?.technician?.name || '';
    const vacSet = new Set(
      currentWeek.shifts
        .filter((s) => s.status === ShiftStatus.FERIAS)
        .map((s) => s.technician?.name || '')
        .filter(Boolean)
    );
    return { satNames, sunName, vacNames: Array.from(vacSet) };
  }, [currentWeek]);

  const matrizTechs = useMemo(
    () => technicians.filter((t) => t.active && t.team === TeamType.MATRIZ),
    [technicians]
  );

  const techMap = useMemo(
    () => new Map(technicians.map((t) => [t.id, t])),
    [technicians]
  );

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B1E3D] text-white">
        <div className="flex flex-col items-center gap-6">
          <img
            src={kronosLogo}
            alt="Kronos — Gestão de Equipe e Resultados"
            className="h-16 mx-auto object-contain animate-pulse"
          />
          <div className="relative w-10 h-10" role="status" aria-label="Carregando">
            <div className="absolute inset-0 rounded-full border-2 border-white/15" />
            <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-cyan-400 border-r-emerald-400 animate-spin" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginScreen />
        <InstallAppBanner />
      </>
    );
  }

  const navItems: { id: TabId; label: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: 'escala', label: 'Escala', icon: <Calendar className="w-4 h-4" />, visible: true },
    { id: 'resultados', label: 'Resultados', icon: <Trophy className="w-4 h-4" />, visible: true },
    { id: 'tecnicos', label: 'Técnicos', icon: <Users className="w-4 h-4" />, visible: canEdit },
    { id: 'ferias', label: 'Férias', icon: <Palmtree className="w-4 h-4" />, visible: canEdit },
    {
      id: 'folgas',
      label: 'Folgas / Afastamentos',
      icon: <CalendarOff className="w-4 h-4" />,
      visible: canEdit,
    },
    {
      id: 'feriados',
      label: 'Feriados',
      icon: <CalendarDays className="w-4 h-4" />,
      visible: canEdit,
    },
    { id: 'rh', label: 'Relatórios', icon: <BarChart3 className="w-4 h-4" />, visible: canEdit },
    { id: 'usuarios', label: 'Usuários', icon: <Shield className="w-4 h-4" />, visible: isAdmin },
  ];

  const handleCopyWhatsApp = async () => {
    if (!currentWeek) return;
    const text = exportService.formatWeekForWhatsApp(currentWeek, techMap);
    await navigator.clipboard.writeText(text);
    showToast('success', 'Texto da escala copiado para o WhatsApp!');
  };

  const handleExportImage = async () => {
    if (!currentWeek) return;
    await exportService.exportWeekToImage(
      currentWeek,
      techMap,
      selectedTechId === 'ALL' ? undefined : selectedTechId
    );
    showToast('success', 'Imagem PNG da escala baixada!');
  };

  const handleDeleteSchedule = async () => {
    if (
      !window.confirm(
        `Deseja excluir toda a escala de ${MONTH_NAMES[month - 1]}/${year} para gerar novamente?`
      )
    ) {
      return;
    }
    await deleteSchedule();
  };

  const handleDeleteWeek = async () => {
    if (!currentWeek) return;
    if (
      !window.confirm(
        `Deseja remover a Semana ${currentWeek.weekNumber} (${formatDateShort(
          currentWeek.startDate
        )} a ${formatDateShort(currentWeek.endDate)}) desta escala?`
      )
    ) {
      return;
    }
    await deleteWeek(currentWeek.id);
  };

  const activeNavItem = navItems.find((item) => item.id === activeTab);

  const handleSelectTab = (tabId: TabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[#F4F7FC] text-slate-900">
      {/* Barra Superior Mobile/Tablet (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 bg-[#0B1E3D] text-white px-4 pt-safe-header pb-3 flex items-center justify-between gap-3 border-b border-white/10 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu"
            className="p-2 -ml-1 rounded-xl bg-white/10 hover:bg-white/15 active:bg-white/20 text-white transition"
          >
            <Menu className="w-5 h-5" />
          </button>
          <img
            src={kronosLogo}
            alt="Kronos"
            className="h-8 w-auto object-contain shrink-0"
          />
        </div>
        {activeNavItem && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold text-blue-100 truncate">
            {activeNavItem.icon}
            <span className="truncate">{activeNavItem.label}</span>
          </span>
        )}
      </div>

      {/* Drawer Lateral Mobile/Tablet */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#0B1E3D] text-white flex flex-col justify-between h-[100dvh] pt-safe pb-safe shadow-2xl border-r border-white/10 overflow-y-auto">
            <div>
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
                <img
                  src={kronosLogo}
                  alt="Kronos — Gestão de Equipe e Resultados"
                  className="h-10 w-auto object-contain"
                />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fechar menu"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-blue-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="p-3 space-y-1">
                {navItems
                  .filter((item) => item.visible)
                  .map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleSelectTab(item.id)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition ${
                          active
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40'
                            : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {item.icon}
                        {item.label}
                      </button>
                    );
                  })}
              </nav>
            </div>

            <div className="p-4 border-t border-white/10 space-y-2.5">
              <div className="px-2">
                <p className="text-sm font-bold text-white truncate">{user.name}</p>
                <p className="text-[11px] text-blue-200/75 uppercase tracking-wider">{user.role}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowChangePassword(true);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-blue-100 transition"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Senha
                </button>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-xs font-semibold text-rose-200 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sair
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Sidebar Esquerda Navy (Desktop >= lg) */}
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 w-60 bg-[#0B1E3D] text-white flex-col justify-between shrink-0 h-[100dvh] overflow-y-auto border-r border-white/5">
        <div>
          <div className="px-5 py-6 border-b border-white/10 flex flex-col items-center">
            <img src={kronosLogo} alt="Kronos — Gestão de Equipe e Resultados" className="w-full max-w-[175px] h-auto object-contain" />
          </div>

          <nav className="p-3 space-y-1">
            {navItems
              .filter((item) => item.visible)
              .map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40'
                        : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    {item.label}
                  </button>
                );
              })}
          </nav>
        </div>

        {/* Rodapé do Usuário */}
        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="px-2">
            <p className="text-sm font-bold text-white truncate">{user.name}</p>
            <p className="text-[11px] text-blue-200/75 uppercase tracking-wider">{user.role}</p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setShowChangePassword(true)}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-blue-100 transition"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Senha
            </button>
            <button
              onClick={logout}
              className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-semibold text-rose-200 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair
            </button>
          </div>
        </div>
      </aside>

      {/* Área Principal */}
      <main className="flex-1 min-w-0 flex flex-col lg:pl-60 bg-[#F4F7FC] pb-safe">
        {/* Toast Flutuante */}
        {toast && (
          <div className="fixed top-safe-toast left-3 right-3 sm:left-auto sm:right-4 z-50">
            <div
              className={`px-4 py-3 rounded-xl shadow-xl text-sm font-semibold border text-center sm:text-left ${
                toast.type === 'success'
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-red-600 text-white border-red-500'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Barra Superior Exclusiva da Aba Escala (sem título/subtítulo, limpa e alinhada) */}
        {activeTab === 'escala' && (
          <header className="bg-white border-b border-slate-200/80 px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 sticky top-safe-subheader lg:!top-0 z-20">
            <MonthYearPicker year={year} month={month} onChange={setPeriod} align="left" />

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {isAdmin && weeks.length > 0 && (
                  <button
                    onClick={() => setMonthPublished(!isMonthPublished)}
                    disabled={publishing}
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition disabled:opacity-50 ${
                      isMonthPublished
                        ? 'border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-700'
                        : 'border-emerald-200 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/25'
                    }`}
                  >
                    {isMonthPublished ? (
                      <>
                        <EyeOff className="w-4 h-4" />
                        {publishing ? 'Ocultando...' : 'Ocultar Escala'}
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        {publishing ? 'Liberando...' : 'Liberar Escala'}
                      </>
                    )}
                  </button>
                )}
                {weeks.length > 0 && (
                  <button
                    onClick={handleDeleteSchedule}
                    disabled={deleting}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100 text-rose-600 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    {deleting ? 'Excluindo...' : 'Excluir Escala'}
                  </button>
                )}
                <button
                  onClick={generateSchedule}
                  disabled={generating}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-blue-600/25 transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {generating ? 'Gerando...' : 'Gerar Escala'}
                </button>
              </div>
            )}
          </header>
        )}

        <div className="p-3.5 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4 sm:space-y-5">
          {activeTab === 'escala' && (
            <>
              {loading && weeks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-400">
                  Carregando escala...
                </div>
              ) : weeks.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                  <Calendar className="w-10 h-10 text-blue-500 mx-auto" />
                  <h3 className="text-lg font-bold text-slate-900">
                    Nenhuma escala gerada para {MONTH_NAMES[month - 1]}/{year}
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    Clique em <strong>Gerar Escala</strong> para montar automaticamente todas as
                    semanas com 100% de cobertura, rodízio justo e respeito ao nível técnico.
                  </p>
                </div>
              ) : !isAdmin && !isMonthPublished ? (
                <div className="bg-white rounded-2xl border border-amber-200/80 p-10 sm:p-12 text-center space-y-3 shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                    <EyeOff className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Escala de {MONTH_NAMES[month - 1]}/{year} em revisão
                  </h3>
                  <p className="text-sm text-slate-500 max-w-md mx-auto">
                    A escala deste mês ainda está oculta para revisão da administração e será
                    liberada para visualização em breve.
                  </p>
                </div>
              ) : (
                currentWeek && (
                  <>
                    {/* Aviso de revisão para Administradores quando a escala está oculta */}
                    {isAdmin && !isMonthPublished && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <div className="flex items-center gap-2 font-semibold">
                          <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            Esta escala está <strong>oculta</strong> para os demais usuários
                            (visível apenas para Administradores).
                          </span>
                        </div>
                        <button
                          onClick={() => setMonthPublished(true)}
                          disabled={publishing}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition disabled:opacity-50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Liberar agora
                        </button>
                      </div>
                    )}
                    {/* Banner Azul em 2 Linhas Organizadas */}
                    <div className="rounded-2xl bg-gradient-to-r from-[#0B1E3D] via-[#13326B] to-[#1D4ED8] text-white p-4 shadow-lg space-y-3">
                      {/* Linha 1: Semanas + Alternador Calendário / Cobertura */}
                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                          {weeks.map((w, idx) => {
                            const active = idx === selectedWeekIdx;
                            const mode = w.workMode ?? (idx % 2 === 0 ? 'HOME_OFFICE' : 'PRESENCIAL');
                            const isHome = mode === 'HOME_OFFICE';
                            return (
                              <button
                                key={w.id}
                                onClick={() => setSelectedWeekIdx(idx)}
                                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                                  active
                                    ? 'bg-white text-[#0B1E3D] shadow-sm'
                                    : 'bg-white/10 text-blue-100 hover:bg-white/20'
                                }`}
                              >
                                <span>
                                  Sem {w.weekNumber}{' '}
                                  <span className="font-normal opacity-80">
                                    {formatDateShort(w.startDate)}–{formatDateShort(w.endDate)}
                                  </span>
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                                    isHome
                                      ? active
                                        ? 'bg-sky-100 text-sky-800'
                                        : 'bg-sky-400/25 text-sky-100'
                                      : active
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-amber-400/25 text-amber-100'
                                  }`}
                                >
                                  {isHome ? (
                                    <>
                                      <Home className="w-2.5 h-2.5" />
                                      Home
                                    </>
                                  ) : (
                                    <>
                                      <Building2 className="w-2.5 h-2.5" />
                                      Presencial
                                    </>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center p-1 rounded-xl bg-white/10 border border-white/15 self-start sm:self-auto">
                          <button
                            onClick={() => setEscalaView('grade')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                              escalaView === 'grade'
                                ? 'bg-white text-[#0B1E3D]'
                                : 'text-blue-100 hover:text-white'
                            }`}
                          >
                            Calendário
                          </button>
                          <button
                            onClick={() => setEscalaView('cobertura')}
                            className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                              escalaView === 'cobertura'
                                ? 'bg-white text-[#0B1E3D]'
                                : 'text-blue-100 hover:text-white'
                            }`}
                          >
                            Cobertura
                          </button>
                        </div>
                      </div>

                      {/* Linha 2: Resumo + Ações Unificadas */}
                      <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          {(() => {
                            const curMode =
                              currentWeek.workMode ??
                              (selectedWeekIdx % 2 === 0 ? 'HOME_OFFICE' : 'PRESENCIAL');
                            const isHome = curMode === 'HOME_OFFICE';
                            if (canEdit) {
                              return (
                                <div
                                  className="inline-flex items-center p-0.5 rounded-full bg-white/10 border border-white/20"
                                  title="Alterar modalidade da semana"
                                >
                                  <button
                                    type="button"
                                    onClick={() => updateWeekWorkMode(currentWeek.id, 'HOME_OFFICE')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                                      isHome
                                        ? 'bg-sky-400 text-[#0B1E3D] shadow-xs'
                                        : 'text-blue-100 hover:text-white'
                                    }`}
                                  >
                                    <Home className="w-3 h-3" />
                                    Home
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateWeekWorkMode(currentWeek.id, 'PRESENCIAL')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                                      !isHome
                                        ? 'bg-amber-400 text-[#0B1E3D] shadow-xs'
                                        : 'text-blue-100 hover:text-white'
                                    }`}
                                  >
                                    <Building2 className="w-3 h-3" />
                                    Presencial
                                  </button>
                                </div>
                              );
                            }
                            return (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
                                  isHome
                                    ? 'bg-sky-400/20 border-sky-300/40 text-sky-100'
                                    : 'bg-amber-400/20 border-amber-300/40 text-amber-100'
                                }`}
                              >
                                {isHome ? (
                                  <>
                                    <Home className="w-3.5 h-3.5" />
                                    Semana Home Office
                                  </>
                                ) : (
                                  <>
                                    <Building2 className="w-3.5 h-3.5" />
                                    Semana Presencial
                                  </>
                                )}
                              </span>
                            );
                          })()}
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            100% Coberto
                          </span>
                          <span>
                            <strong className="text-sky-300">Sáb:</strong>{' '}
                            {weekSummary.satNames.join(' • ') || '—'}
                          </span>
                          <span>
                            <strong className="text-amber-300">Dom:</strong>{' '}
                            {weekSummary.sunName || '—'}
                          </span>
                          {weekSummary.vacNames.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/35 text-amber-200 font-semibold">
                              <Palmtree className="w-3 h-3" />
                              {weekSummary.vacNames.join(', ')}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                onClick={() => setShowOnCallModal(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                Plantões
                              </button>
                              <button
                                onClick={() => setShowHolidayModal(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                              >
                                <CalendarDays className="w-3.5 h-3.5" />
                                Feriado
                              </button>
                              <button
                                onClick={handleDeleteWeek}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/30 text-rose-100 font-semibold transition"
                                title="Remover apenas esta semana"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remover Sem {currentWeek.weekNumber}
                              </button>
                            </>
                          )}
                          <button
                            onClick={handleExportImage}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            Imagem
                          </button>
                          <button
                            onClick={handleCopyWhatsApp}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            WhatsApp
                          </button>
                          <button
                            onClick={() =>
                              exportService.exportMonthToExcel(weeks, techMap, year, month)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Excel
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Filtro Rápido por Técnico */}
                    {escalaView === 'grade' && (
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
                        <button
                          onClick={() => setSelectedTechId('ALL')}
                          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition border ${
                            selectedTechId === 'ALL'
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Toda a Equipe
                        </button>
                        {matrizTechs.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => setSelectedTechId(t.id)}
                            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition border ${
                              selectedTechId === t.id
                                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {t.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Grade ou Mapa de Cobertura */}
                    {escalaView === 'grade' ? (
                      <EscalaGrid
                        week={currentWeek}
                        technicians={technicians}
                        selectedTechId={selectedTechId}
                        canEdit={canEdit}
                        onSelectShift={(s) => setEditingShift(s)}
                        onEditWeekHours={(t) => setEditingWeekTech(t)}
                      />
                    ) : (
                      <CoverageHeatmap week={currentWeek} holidays={holidays} />
                    )}
                  </>
                )
              )}
            </>
          )}

          {activeTab === 'resultados' && <ResultsTab />}
          {activeTab === 'tecnicos' && canEdit && <TechniciansTab />}
          {activeTab === 'ferias' && canEdit && <AbsencesTab />}
          {activeTab === 'folgas' && canEdit && <LeavesTab />}
          {activeTab === 'feriados' && canEdit && <HolidaysTab />}
          {activeTab === 'rh' && canEdit && <HrReportTab />}
          {activeTab === 'usuarios' && isAdmin && <UsersTab />}
        </div>
      </main>

      {/* Modais */}
      {editingShift && currentWeek && (
        <EditShiftModal
          week={currentWeek}
          shift={editingShift}
          onClose={() => setEditingShift(null)}
        />
      )}

      {editingWeekTech && currentWeek && (
        <EditWeekHoursModal
          week={currentWeek}
          technician={editingWeekTech}
          onClose={() => setEditingWeekTech(null)}
        />
      )}

      {showOnCallModal && currentWeek && (
        <EditWeekOnCallModal week={currentWeek} onClose={() => setShowOnCallModal(false)} />
      )}

      {showHolidayModal && currentWeek && (
        <HolidayScheduleModal week={currentWeek} onClose={() => setShowHolidayModal(false)} />
      )}

      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}

      <InstallAppBanner />
    </div>
  );
}

export default App;
