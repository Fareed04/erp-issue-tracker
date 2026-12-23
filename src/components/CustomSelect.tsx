import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { clsx } from 'clsx';

export interface SelectOption {
  value: string;
  label: string;
  /** Optional label displayed inside the closed trigger button (falls back to label) */
  triggerLabel?: string;
  /** Optional semantic color dot rendered next to the option label */
  dotClassName?: string;
  /** Optional muted secondary label shown below or beside the option */
  meta?: string;
}

export interface CustomSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  icon?: React.ReactNode;
  variant?: 'filter' | 'filter-compact' | 'field' | 'inline';
  isActive?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  align?: 'left' | 'right';
  menuMinWidth?: number;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxWidth: number;
  maxHeight: number;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  value,
  onChange,
  options,
  placeholder = 'Select...',
  icon,
  variant = 'field',
  isActive = false,
  disabled = false,
  ariaLabel,
  className,
  align = 'left',
  menuMinWidth,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const generatedId = useId();
  const listboxId = `custom-select-listbox-${generatedId}`;

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const preferredMaxHeight = 264;

    const spaceBelow = viewportHeight - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;

    const minW = Math.min(Math.max(rect.width, menuMinWidth || 0), viewportWidth - margin * 2);
    const maxW = Math.min(Math.max(minW, 320), viewportWidth - margin * 2);

    let left = align === 'right' ? rect.right - minW : rect.left;
    if (left + minW > viewportWidth - margin) {
      left = Math.max(margin, viewportWidth - margin - minW);
    }
    if (left < margin) {
      left = margin;
    }

    if (openUpward) {
      setMenuCoords({
        bottom: viewportHeight - rect.top + gap,
        left,
        minWidth: minW,
        maxWidth: maxW,
        maxHeight: Math.min(preferredMaxHeight, Math.max(120, spaceAbove)),
      });
    } else {
      setMenuCoords({
        top: rect.bottom + gap,
        left,
        minWidth: minW,
        maxWidth: maxW,
        maxHeight: Math.min(preferredMaxHeight, Math.max(120, spaceBelow)),
      });
    }
  }, [align, menuMinWidth]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    updatePosition();
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setIsOpen(true);
  }, [disabled, selectedIndex, updatePosition]);

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const handleSelect = useCallback(
    (nextValue: string) => {
      onChange(nextValue);
      closeMenu(true);
    },
    [onChange, closeMenu]
  );

  // Close on click outside & reposition on scroll/resize
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      const trigger = triggerRef.current;
      if (trigger) {
        const rect = trigger.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) {
          closeMenu(false);
          return;
        }
      }
      updatePosition();
    };

    const handleResize = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen, closeMenu, updatePosition]);

  // Scroll highlighted option into view when navigating with keyboard
  useEffect(() => {
    if (!isOpen || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, highlightedIndex]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % Math.max(options.length, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
        break;
      case 'Home':
        e.preventDefault();
        setHighlightedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setHighlightedIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (highlightedIndex >= 0 && options[highlightedIndex]) {
          handleSelect(options[highlightedIndex].value);
        }
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        // Single-character type-ahead
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const char = e.key.toLowerCase();
          const start = highlightedIndex >= 0 ? highlightedIndex + 1 : 0;
          const ordered = [...options.slice(start), ...options.slice(0, start)];
          const match = ordered.find((opt) => opt.label.toLowerCase().startsWith(char));
          if (match) {
            e.preventDefault();
            setHighlightedIndex(options.indexOf(match));
          }
        }
        break;
    }
  };

  const isFilterVariant = variant === 'filter' || variant === 'filter-compact';

  const triggerClasses = clsx(
    'w-full flex items-center justify-between gap-2 border outline-none transition-all text-left select-none',
    disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
    variant === 'filter' && 'h-10 rounded-xl text-xs sm:text-sm font-medium',
    variant === 'filter-compact' && 'h-9 rounded-xl text-xs font-medium',
    variant === 'field' && 'min-h-[38px] px-3.5 py-2 rounded-lg text-sm font-normal',
    variant === 'inline' && 'h-9 px-3 rounded-lg text-xs font-semibold',
    isFilterVariant && (icon ? 'pl-8 pr-2.5' : 'px-3'),
    isFilterVariant &&
      (isActive
        ? 'border-tawny-port/50 bg-tawny-port/[0.04] text-tawny-port dark:text-rose-300 dark:border-tawny-port/60 dark:bg-tawny-port/15 ring-1 ring-tawny-port/30'
        : isOpen
          ? 'border-tawny-port ring-2 ring-tawny-port/20 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
          : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 hover:bg-slate-100/70 dark:bg-slate-900/50 dark:hover:bg-slate-900/80 text-slate-700 dark:text-slate-300 focus-visible:border-tawny-port focus-visible:ring-2 focus-visible:ring-tawny-port/20'),
    !isFilterVariant &&
      (isOpen
        ? 'border-tawny-port ring-2 ring-tawny-port/20 bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1120] hover:border-slate-300 dark:hover:border-slate-600 text-slate-900 dark:text-slate-100 focus-visible:border-tawny-port focus-visible:ring-2 focus-visible:ring-tawny-port/20'),
    className
  );

  const displayLabel = selectedOption ? selectedOption.triggerLabel ?? selectedOption.label : placeholder;

  return (
    <div className="relative w-full">
      {icon && (
        <span
          className={clsx(
            'absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center',
            isActive ? 'text-tawny-port dark:text-rose-300' : 'text-slate-400 dark:text-slate-500'
          )}
          aria-hidden="true"
        >
          {icon}
        </span>
      )}

      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={triggerClasses}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {selectedOption?.dotClassName && (
            <span
              className={clsx('w-2 h-2 rounded-full shrink-0', selectedOption.dotClassName)}
              aria-hidden="true"
            />
          )}
          <span
            className={clsx(
              'truncate',
              !selectedOption && 'text-slate-400 dark:text-slate-500'
            )}
          >
            {displayLabel}
          </span>
        </span>
        <ChevronDown
          size={variant === 'filter-compact' || variant === 'inline' ? 13 : 14}
          className={clsx(
            'shrink-0 transition-transform duration-150',
            isActive ? 'text-tawny-port/80 dark:text-rose-300/80' : 'text-slate-400 dark:text-slate-500',
            isOpen && 'rotate-180'
          )}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        menuCoords &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel || placeholder}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: menuCoords.top,
              bottom: menuCoords.bottom,
              left: menuCoords.left,
              minWidth: menuCoords.minWidth,
              maxWidth: menuCoords.maxWidth,
              maxHeight: menuCoords.maxHeight,
            }}
            className="z-[100] rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 shadow-xl shadow-slate-900/10 dark:shadow-black/50 p-1.5 overflow-y-auto smooth-scroll overscroll-y-contain"
          >
            {options.length === 0 ? (
              <div className="px-3 py-2 text-xs text-slate-400 dark:text-slate-500">
                No options available
              </div>
            ) : (
              options.map((option, index) => {
                const isSelected = option.value === value;
                const isHighlighted = index === highlightedIndex;

                return (
                  <button
                    key={`${option.value}-${index}`}
                    ref={(el) => {
                      optionRefs.current[index] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    onClick={() => handleSelect(option.value)}
                    className={clsx(
                      'w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors duration-100 cursor-pointer',
                      variant === 'filter-compact' || variant === 'inline'
                        ? 'text-xs'
                        : 'text-xs sm:text-sm',
                      isSelected
                        ? 'bg-tawny-port/[0.08] dark:bg-tawny-port/25 text-tawny-port dark:text-rose-300 font-semibold'
                        : isHighlighted
                          ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white font-medium'
                          : 'text-slate-700 dark:text-slate-300 font-medium'
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      {option.dotClassName && (
                        <span
                          className={clsx('w-2 h-2 rounded-full shrink-0', option.dotClassName)}
                          aria-hidden="true"
                        />
                      )}
                      <span className="truncate">{option.label}</span>
                      {option.meta && (
                        <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500 truncate ml-auto pl-2">
                          {option.meta}
                        </span>
                      )}
                    </span>
                    {isSelected && (
                      <Check
                        size={14}
                        className="text-tawny-port dark:text-rose-300 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
