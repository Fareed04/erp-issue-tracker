import React, { useState, useRef, useEffect, useCallback, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
  isSameDay,
  isToday,
  isValid,
} from 'date-fns';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { clsx } from 'clsx';

export interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

interface PopoverCoords {
  top?: number;
  bottom?: number;
  left: number;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseISODate(dateStr?: string): Date | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const parsed = new Date(parts[0], parts[1] - 1, parts[2]);
  return isValid(parsed) ? parsed : null;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  id,
  value,
  onChange,
  placeholder = 'Select due date...',
  ariaLabel = 'Choose date',
  disabled = false,
  className,
}) => {
  const selectedDate = useMemo(() => parseISODate(value), [value]);
  const [isOpen, setIsOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(() => selectedDate || new Date());
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const dialogId = `date-picker-popover-${generatedId}`;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const popoverWidth = 288;
    const popoverHeight = 328;
    const margin = 8;
    const gap = 6;

    const spaceBelow = viewportHeight - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceBelow < popoverHeight && spaceAbove > spaceBelow;

    let left = rect.left;
    if (left + popoverWidth > viewportWidth - margin) {
      left = Math.max(margin, rect.right - popoverWidth);
    }
    if (left + popoverWidth > viewportWidth - margin) {
      left = Math.max(margin, viewportWidth - margin - popoverWidth);
    }
    if (left < margin) {
      left = margin;
    }

    if (openUpward) {
      setCoords({
        bottom: viewportHeight - rect.top + gap,
        left,
      });
    } else {
      setCoords({
        top: rect.bottom + gap,
        left,
      });
    }
  }, []);

  const openPopover = useCallback(() => {
    if (disabled) return;
    setViewMonth(selectedDate || new Date());
    updatePosition();
    setIsOpen(true);
  }, [disabled, selectedDate, updatePosition]);

  const closePopover = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      closePopover(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePopover(true);
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && popoverRef.current?.contains(target)) {
        return;
      }
      const trigger = triggerRef.current;
      if (trigger) {
        const rect = trigger.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) {
          closePopover(false);
          return;
        }
      }
      updatePosition();
    };

    const handleResize = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, closePopover, updatePosition]);

  const calendarDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const handleSelectDate = (day: Date) => {
    onChange(format(day, 'yyyy-MM-dd'));
    closePopover(true);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
    if (isOpen) {
      closePopover(false);
    }
  };

  const formattedDisplay = selectedDate ? format(selectedDate, 'MMM d, yyyy') : '';

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? dialogId : undefined}
        aria-label={ariaLabel}
        onClick={() => (isOpen ? closePopover(false) : openPopover())}
        className={clsx(
          'w-full min-h-[38px] pl-3.5 py-2 rounded-lg text-sm font-normal border outline-none transition-all flex items-center justify-between gap-2 text-left select-none',
          selectedDate && !disabled ? 'pr-14' : 'pr-3.5',
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
          isOpen
            ? 'border-tawny-port ring-2 ring-tawny-port/20 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-slate-600 text-slate-900 dark:text-slate-100 focus-visible:border-tawny-port focus-visible:ring-2 focus-visible:ring-tawny-port/20',
          className
        )}
      >
        <span
          className={clsx(
            'truncate tabular-nums',
            !formattedDisplay && 'text-slate-400 dark:text-slate-500'
          )}
        >
          {formattedDisplay || placeholder}
        </span>

        {(!selectedDate || disabled) && (
          <Calendar
            size={15}
            className={clsx(
              'shrink-0 transition-colors',
              isOpen ? 'text-tawny-port dark:text-rose-300' : 'text-slate-400 dark:text-slate-500'
            )}
            aria-hidden="true"
          />
        )}
      </button>

      {selectedDate && !disabled && (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear due date"
            title="Clear date"
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={13} />
          </button>
          <Calendar
            size={15}
            className={clsx(
              'pointer-events-none shrink-0 transition-colors',
              isOpen || selectedDate
                ? 'text-tawny-port dark:text-rose-300'
                : 'text-slate-400 dark:text-slate-500'
            )}
            aria-hidden="true"
          />
        </div>
      )}

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={popoverRef}
            id={dialogId}
            role="dialog"
            aria-label={ariaLabel}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: coords.top,
              bottom: coords.bottom,
              left: coords.left,
            }}
            className="z-[100] w-[288px] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-900/10 dark:shadow-black/50 p-3.5 select-none"
          >
            {/* Month Navigation Header */}
            <div className="flex items-center justify-between gap-2 mb-3">
              <button
                type="button"
                onClick={() => setViewMonth((prev) => subMonths(prev, 1))}
                aria-label="Previous month"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ChevronLeft size={15} />
              </button>

              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {format(viewMonth, 'MMMM yyyy')}
              </span>

              <button
                type="button"
                onClick={() => setViewMonth((prev) => addMonths(prev, 1))}
                aria-label="Next month"
                className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {/* Weekday Labels */}
            <div className="grid grid-cols-7 mb-1">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 text-center py-1"
                >
                  {day}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {calendarDays.map((day) => {
                const inMonth = isSameMonth(day, viewMonth);
                const selected = selectedDate ? isSameDay(day, selectedDate) : false;
                const today = isToday(day);

                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => handleSelectDate(day)}
                    aria-label={format(day, 'MMMM d, yyyy')}
                    aria-pressed={selected}
                    className={clsx(
                      'h-8 w-full rounded-lg text-xs tabular-nums transition-colors cursor-pointer flex items-center justify-center',
                      selected
                        ? 'bg-tawny-port text-white font-semibold shadow-2xs'
                        : today
                          ? 'font-semibold text-tawny-port dark:text-rose-300 ring-1 ring-inset ring-tawny-port/30 dark:ring-rose-400/35 hover:bg-tawny-port/[0.08] dark:hover:bg-tawny-port/25'
                          : inMonth
                            ? 'text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-800'
                            : 'text-slate-300 dark:text-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-500 dark:hover:text-slate-400'
                    )}
                  >
                    {format(day, 'd')}
                  </button>
                );
              })}
            </div>

            {/* Quick Actions Footer */}
            <div className="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={!selectedDate}
                onClick={handleClear}
                className="px-2 py-1 rounded-md text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleSelectDate(new Date())}
                className="px-2.5 py-1 rounded-md text-xs font-semibold text-tawny-port dark:text-rose-300 hover:bg-tawny-port/[0.08] dark:hover:bg-tawny-port/25 transition-colors cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
