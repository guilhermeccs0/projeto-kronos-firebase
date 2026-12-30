import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Home,
  Image as ImageIcon,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  Palmtree,
  Share2,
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
import { canUserChangePassword, exportService } from './services';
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
    applyingLate1830,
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
    applyLate1830ToMonth,
    showToast,
  } = useKronosStore();

  const [editingShift, setEditingShift] = useState<IShiftEntry | null>(null);
  const [editingWeekTech, setEditingWeekTech] = useState<ITechnician | null>(null);
  const [showOnCallModal, setShowOnCallModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  useEffect(() => {
    const unsub = initAuth();
    return () => unsub();
  }, [initAuth]);

  const isAdmin = user?.role === UserRole.ADMIN;
  const canEdit = user?.role === UserRole.ADMIN || user?.role === UserRole.GESTOR;
  const allowOwnPassword = canUserChangePassword(user);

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
              <div className={allowOwnPassword ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1'}>
                {allowOwnPassword && (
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
                )}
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
          <div className={allowOwnPassword ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-1'}>
            {allowOwnPassword && (
              <button
                onClick={() => setShowChangePassword(true)}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-blue-100 transition"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Senha
              </button>
            )}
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

        {/* Barra Superior Exclusiva da Aba Escala */}
        {activeTab === 'escala' && (
          <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 sticky top-safe-subheader lg:!top-0 z-20">
            <MonthYearPicker year={year} month={month} onChange={setPeriod} align="left" />

            {canEdit && (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                {isAdmin && weeks.length > 0 && (
                  <button
                    onClick={() => setMonthPublished(!isMonthPublished)}
                    disabled={publishing}
                    title={
                      isMonthPublished
                        ? 'Escala visível para todos — clique para ocultar para revisão'
                        : 'Escala oculta — clique para liberar para todos os usuários'
                    }
                    className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition disabled:opacity-50 ${
                      isMonthPublished
                        ? 'border-slate-200 bg-slate-50/80 hover:bg-amber-50 hover:border-amber-200 text-slate-700 hover:text-amber-800'
                        : 'border-emerald-500 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/25'
                    }`}
                  >
                    {isMonthPublished ? (
                      <>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        <span>{publishing ? 'Ocultando...' : 'Publicada'}</span>
                        <span className="text-slate-300">|</span>
                        <EyeOff className="w-3.5 h-3.5 opacity-75" />
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        <span>{publishing ? 'Liberando...' : 'Liberar Escala'}</span>
                      </>
                    )}
                  </button>
                )}

                <span className="hidden sm:block w-px h-6 bg-slate-200 mx-0.5" />

                <button
                  onClick={generateSchedule}
                  disabled={generating}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white text-xs sm:text-sm font-semibold shadow-sm shadow-blue-600/25 transition disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  {generating ? 'Gerando...' : 'Gerar Escala'}
                </button>

                {weeks.length > 0 && (
                  <button
                    onClick={handleDeleteSchedule}
                    disabled={deleting}
                    title={`Excluir toda a escala de ${MONTH_NAMES[month - 1]}/${year}`}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-transparent text-slate-500 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 text-xs sm:text-sm font-semibold transition disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span className="hidden md:inline">
                      {deleting ? 'Excluindo...' : 'Excluir'}
                    </span>
                  </button>
                )}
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
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-900 font-semibold">
                        <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>
                          Esta escala está <strong>oculta</strong> para os demais usuários (visível
                          apenas para Administradores).
                        </span>
                      </div>
                    )}
                    {/* Command Bar da Semana (Redesigned UX) */}
                    <div className="rounded-2xl bg-gradient-to-br from-[#071630] via-[#0F2A5A] to-[#1A449C] text-white p-4 sm:p-5 shadow-xl shadow-blue-950/15 ring-1 ring-white/10 space-y-4">
                      {/* Linha 1: Cards de Semanas (2 linhas limpas) + Alternador de Visualização */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
                          {weeks.map((w, idx) => {
                            const active = idx === selectedWeekIdx;
                            const mode = w.workMode ?? (idx % 2 === 0 ? 'HOME_OFFICE' : 'PRESENCIAL');
                            const isHome = mode === 'HOME_OFFICE';
                            return (
                              <button
                                key={w.id}
                                onClick={() => setSelectedWeekIdx(idx)}
                                className={`shrink-0 text-left px-3.5 py-2 rounded-xl transition border ${
                                  active
                                    ? 'bg-white text-[#0B1E3D] border-white shadow-md shadow-slate-950/20'
                                    : 'bg-white/[0.07] text-blue-100 border-white/10 hover:bg-white/[0.14] hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2.5">
                                  <span className="text-xs font-extrabold tracking-tight">
                                    Sem {w.weekNumber}
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                                      isHome
                                        ? active
                                          ? 'text-sky-700'
                                          : 'text-sky-300'
                                        : active
                                        ? 'text-amber-700'
                                        : 'text-amber-300'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        isHome ? 'bg-sky-400' : 'bg-amber-400'
                                      }`}
                                    />
                                    {isHome ? 'Home' : 'Presencial'}
                                  </span>
                                </div>
                                <div
                                  className={`text-[11px] font-medium tabular-nums mt-0.5 ${
                                    active ? 'text-slate-500' : 'text-blue-200/75'
                                  }`}
                                >
                                  {formatDateShort(w.startDate)} – {formatDateShort(w.endDate)}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="inline-flex items-center p-1 rounded-xl bg-black/20 border border-white/10 self-start sm:self-auto shrink-0">
                          <button
                            onClick={() => setEscalaView('grade')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              escalaView === 'grade'
                                ? 'bg-white text-[#0B1E3D] shadow-xs'
                                : 'text-blue-100/85 hover:text-white'
                            }`}
                          >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            Calendário
                          </button>
                          <button
                            onClick={() => setEscalaView('cobertura')}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              escalaView === 'cobertura'
                                ? 'bg-white text-[#0B1E3D] shadow-xs'
                                : 'text-blue-100/85 hover:text-white'
                            }`}
                          >
                            <Activity className="w-3.5 h-3.5" />
                            Cobertura
                          </button>
                        </div>
                      </div>

                      {/* Linha 2: Contexto da Semana (Esq) + Ações Agrupadas (Dir) */}
                      <div className="pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                        {/* Esquerda: Modalidade + Cobertura + Plantonistas */}
                        <div className="flex flex-wrap items-center gap-2.5">
                          {(() => {
                            const curMode =
                              currentWeek.workMode ??
                              (selectedWeekIdx % 2 === 0 ? 'HOME_OFFICE' : 'PRESENCIAL');
                            const isHome = curMode === 'HOME_OFFICE';
                            if (canEdit) {
                              return (
                                <div
                                  className="inline-flex items-center p-0.5 rounded-xl bg-black/20 border border-white/15"
                                  title="Alternar modalidade da semana"
                                >
                                  <button
                                    type="button"
                                    onClick={() => updateWeekWorkMode(currentWeek.id, 'HOME_OFFICE')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                      isHome
                                        ? 'bg-sky-400 text-[#071630] shadow-xs'
                                        : 'text-blue-100/80 hover:text-white'
                                    }`}
                                  >
                                    <Home className="w-3 h-3" />
                                    Home
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateWeekWorkMode(currentWeek.id, 'PRESENCIAL')}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                      !isHome
                                        ? 'bg-amber-400 text-[#071630] shadow-xs'
                                        : 'text-blue-100/80 hover:text-white'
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
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold border ${
                                  isHome
                                    ? 'bg-sky-400/15 border-sky-300/35 text-sky-100'
                                    : 'bg-amber-400/15 border-amber-300/35 text-amber-100'
                                }`}
                              >
                                {isHome ? (
                                  <>
                                    <Home className="w-3.5 h-3.5" />
                                    Home Office
                                  </>
                                ) : (
                                  <>
                                    <Building2 className="w-3.5 h-3.5" />
                                    Presencial
                                  </>
                                )}
                              </span>
                            );
                          })()}

                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-200 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            100% Coberto
                          </span>

                          <span className="hidden md:inline-block h-4 w-px bg-white/15" />

                          <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10">
                              <span className="text-sky-300 font-bold">Sáb</span>
                              <span className="font-semibold text-white/95">
                                {weekSummary.satNames.join(' • ') || '—'}
                              </span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10">
                              <span className="text-amber-300 font-bold">Dom</span>
                              <span className="font-semibold text-white/95">
                                {weekSummary.sunName || '—'}
                              </span>
                            </span>
                            {weekSummary.vacNames.length > 0 && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-300/30 text-amber-200 font-semibold">
                                <Palmtree className="w-3 h-3" />
                                {weekSummary.vacNames.join(', ')}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Direita: Editar | Exportar ▾ | Remover Semana */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                onClick={() => setShowOnCallModal(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                              >
                                <CalendarCheck className="w-3.5 h-3.5 text-sky-300" />
                                Plantões
                              </button>
                              <button
                                onClick={() => setShowHolidayModal(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition"
                              >
                                <CalendarDays className="w-3.5 h-3.5 text-indigo-300" />
                                Feriado
                              </button>
                              <button
                                type="button"
                                disabled={applyingLate1830}
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Aplicar rodízio automático do horário 09:00–18:30 (almoço 13:00) nas semanas de ${MONTH_NAMES[month - 1]}/${year} sem alterar plantões nem folgas?`
                                    )
                                  ) {
                                    applyLate1830ToMonth();
                                  }
                                }}
                                title="Alocar automaticamente 1 técnico em rodízio no horário 09:00–18:30 em cada semana do mês (sem alterar plantões)"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 font-semibold transition disabled:opacity-50"
                              >
                                <Clock className="w-3.5 h-3.5 text-amber-300" />
                                {applyingLate1830 ? 'Aplicando...' : '09h–18h30'}
                              </button>
                            </>
                          )}

                          {/* Menu Agrupado de Exportação */}
                          <div ref={exportMenuRef} className="relative">
                            <button
                              type="button"
                              onClick={() => setExportMenuOpen((v) => !v)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-semibold transition ${
                                exportMenuOpen
                                  ? 'bg-white text-[#0B1E3D] border-white shadow-sm'
                                  : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                              }`}
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              Exportar
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  exportMenuOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            {exportMenuOpen && (
                              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white text-slate-800 border border-slate-200 shadow-xl shadow-slate-950/20 p-1.5 z-40">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExportMenuOpen(false);
                                    handleExportImage();
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-50 text-left transition"
                                >
                                  <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                    <ImageIcon className="w-4 h-4" />
                                  </span>
                                  <div>
                                    <p className="text-xs font-bold text-slate-900">Imagem PNG</p>
                                    <p className="text-[11px] text-slate-500">
                                      Card visual da semana
                                    </p>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExportMenuOpen(false);
                                    handleCopyWhatsApp();
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-50 text-left transition"
                                >
                                  <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                    <Copy className="w-4 h-4" />
                                  </span>
                                  <div>
                                    <p className="text-xs font-bold text-slate-900">WhatsApp</p>
                                    <p className="text-[11px] text-slate-500">
                                      Copiar resumo em texto
                                    </p>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExportMenuOpen(false);
                                    exportService.exportMonthToExcel(weeks, techMap, year, month);
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-50 text-left transition"
                                >
                                  <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                    <Download className="w-4 h-4" />
                                  </span>
                                  <div>
                                    <p className="text-xs font-bold text-slate-900">
                                      Planilha Excel
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      Mês completo (.xlsx)
                                    </p>
                                  </div>
                                </button>
                              </div>
                            )}
                          </div>

                          {canEdit && (
                            <>
                              <span className="h-4 w-px bg-white/15 mx-0.5" />
                              <button
                                type="button"
                                onClick={handleDeleteWeek}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-blue-100/80 hover:text-rose-200 hover:bg-rose-500/25 border border-transparent hover:border-rose-300/30 font-semibold transition"
                                title={`Excluir Semana ${currentWeek.weekNumber}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Excluir semana
                              </button>
                            </>
                          )}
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
