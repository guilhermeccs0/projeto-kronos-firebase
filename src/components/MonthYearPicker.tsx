import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { MONTH_NAMES } from '../utils/time.utils';

const MONTH_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const MIN_YEAR = 2024;
const MAX_YEAR = 2035;
const YEARS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => MIN_YEAR + i);

interface MonthYearPickerProps {
  year: number;
  month: number; // 1..12
  onChange: (year: number, month: number) => void;
  align?: 'left' | 'right';
}

export const MonthYearPicker: React.FC<MonthYearPickerProps> = ({
  year,
  month,
  onChange,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(year);
  const [selectingYear, setSelectingYear] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const isCurrentPeriod = year === currentYear && month === currentMonth;

  useEffect(() => {
    setViewYear(year);
  }, [year]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSelectingYear(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setSelectingYear(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const canGoPrev = year > MIN_YEAR || month > 1;
  const canGoNext = year < MAX_YEAR || month < 12;

  const handleStep = (delta: -1 | 1) => {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextYear < MIN_YEAR || nextYear > MAX_YEAR) return;
    onChange(nextYear, nextMonth);
  };

  const handleSelectMonth = (m: number) => {
    onChange(viewYear, m);
    setOpen(false);
    setSelectingYear(false);
  };

  const handleGoToday = () => {
    const targetYear = Math.min(MAX_YEAR, Math.max(MIN_YEAR, currentYear));
    onChange(targetYear, currentMonth);
    setViewYear(targetYear);
    setOpen(false);
    setSelectingYear(false);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1.5 select-none">
      {/* Barra Principal */}
      <div
        className={`inline-flex items-center bg-white border rounded-xl p-1 shadow-xs transition ${
          open
            ? 'border-blue-400 ring-2 ring-blue-500/20'
            : 'border-slate-200/90 hover:border-slate-300'
        }`}
      >
        <button
          type="button"
          onClick={() => handleStep(-1)}
          disabled={!canGoPrev}
          title="Mês anterior"
          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setSelectingYear(false);
            setViewYear(year);
          }}
          className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg hover:bg-slate-50 transition cursor-pointer"
        >
          <span className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <CalendarDays className="w-3.5 h-3.5" />
          </span>
          <span className="text-sm font-bold text-slate-800 min-w-[78px] text-left">
            {MONTH_NAMES[month - 1]}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-xs font-extrabold text-slate-700 tabular-nums">
            {year}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => handleStep(1)}
          disabled={!canGoNext}
          title="Próximo mês"
          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-500"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Atalho rápido para voltar ao mês atual */}
      {!isCurrentPeriod && (
        <button
          type="button"
          onClick={handleGoToday}
          title={`Voltar para ${MONTH_NAMES[currentMonth - 1]}/${currentYear}`}
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-blue-200/80 bg-blue-50/70 hover:bg-blue-100/80 text-blue-700 text-xs font-semibold transition"
        >
          <RotateCcw className="w-3 h-3" />
          Hoje
        </button>
      )}

      {/* Popover Dinâmico */}
      {open && (
        <div
          className={`absolute top-full mt-2 w-72 max-w-[calc(100vw-1.75rem)] bg-white rounded-2xl border border-slate-200 shadow-xl shadow-slate-900/10 p-3.5 z-40 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {/* Cabeçalho de Ano */}
          <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
            <button
              type="button"
              onClick={() => setViewYear((y) => Math.max(MIN_YEAR, y - 1))}
              disabled={viewYear <= MIN_YEAR || selectingYear}
              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition disabled:opacity-30"
              title="Ano anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectingYear((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg hover:bg-slate-100 text-sm font-extrabold text-slate-800 transition"
              title={selectingYear ? 'Voltar para meses' : 'Escolher ano'}
            >
              <span>{selectingYear ? `${MIN_YEAR} – ${MAX_YEAR}` : viewYear}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                  selectingYear ? 'rotate-180 text-blue-600' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => setViewYear((y) => Math.min(MAX_YEAR, y + 1))}
              disabled={viewYear >= MAX_YEAR || selectingYear}
              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition disabled:opacity-30"
              title="Próximo ano"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Grade de Anos ou Meses */}
          {selectingYear ? (
            <div className="grid grid-cols-3 gap-1.5">
              {YEARS.map((y) => {
                const isSelected = y === year;
                const isViewing = y === viewYear;
                const isThisYear = y === currentYear;
                return (
                  <button
                    key={y}
                    type="button"
                    onClick={() => {
                      setViewYear(y);
                      setSelectingYear(false);
                    }}
                    className={`py-2 rounded-xl text-xs font-bold tabular-nums transition ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                        : isViewing
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : isThisYear
                        ? 'bg-slate-50 text-blue-700 ring-1 ring-blue-300 hover:bg-blue-50'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {y}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5">
              {MONTH_SHORT.map((shortLabel, idx) => {
                const mNum = idx + 1;
                const isSelected = viewYear === year && mNum === month;
                const isToday = viewYear === currentYear && mNum === currentMonth;
                return (
                  <button
                    key={shortLabel}
                    type="button"
                    title={`${MONTH_NAMES[idx]} de ${viewYear}`}
                    onClick={() => handleSelectMonth(mNum)}
                    className={`relative py-2.5 rounded-xl text-xs font-bold transition ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                        : isToday
                        ? 'bg-blue-50/80 text-blue-700 ring-1 ring-blue-300 hover:bg-blue-100/80'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {shortLabel}
                    {isToday && !isSelected && (
                      <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-blue-500" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Rodapé */}
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-400">
              {MONTH_NAMES[month - 1]}/{year}
            </span>
            <button
              type="button"
              onClick={handleGoToday}
              disabled={isCurrentPeriod}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-40 disabled:cursor-default"
            >
              <RotateCcw className="w-3 h-3" />
              Mês atual
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
