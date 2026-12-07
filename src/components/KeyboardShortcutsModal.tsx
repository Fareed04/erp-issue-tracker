import React, { useEffect } from 'react';
import { X, Keyboard, Search, PlusCircle, HelpCircle, CornerDownLeft, MoveHorizontal } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  title: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  highlight?: boolean;
}

const CORE_SHORTCUTS: ShortcutItem[] = [
  {
    keys: ['/'],
    title: 'Search issues',
    description: 'Focus the search bar immediately to filter issues by title or description. Switches to Issue List if the filter bar is hidden.',
    icon: Search,
    highlight: true,
  },
  {
    keys: ['n'],
    title: 'Create a new issue',
    description: 'Open the New Issue modal from any view to quickly log a task, bug, or system issue.',
    icon: PlusCircle,
    highlight: true,
  },
];

const GENERAL_SHORTCUTS: ShortcutItem[] = [
  {
    keys: ['?'],
    title: 'Toggle keyboard shortcuts',
    description: 'Open or close this help guide from anywhere in the app.',
    icon: HelpCircle,
  },
  {
    keys: ['Esc'],
    title: 'Close modal or menu',
    description: 'Dismiss the active dialog, overlay, or shortcuts guide.',
    icon: CornerDownLeft,
  },
  {
    keys: ['Shift', 'Scroll'],
    title: 'Scroll horizontally',
    description: 'Pan smoothly across Kanban Board columns and wide Issue List tables.',
    icon: MoveHorizontal,
  },
];

export function KeyboardShortcutsModal({ isOpen, onClose }: KeyboardShortcutsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const renderKeycaps = (keys: string[]) => (
    <div className="flex items-center gap-1 shrink-0">
      {keys.map((keyLabel, idx) => (
        <React.Fragment key={keyLabel}>
          {idx > 0 && <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">+</span>}
          <kbd className="min-w-[28px] h-7 px-2 inline-flex items-center justify-center text-xs font-mono font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 border-b-2 rounded-md shadow-2xs">
            {keyLabel}
          </kbd>
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[90vh] animate-in fade-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 dark:border-slate-700 shrink-0 bg-slate-50/70 dark:bg-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-tawny-port/10 dark:bg-tawny-port/20 text-tawny-port dark:text-rose-300 flex items-center justify-center shrink-0">
              <Keyboard size={20} />
            </div>
            <div>
              <h2 id="shortcuts-title" className="text-lg font-bold text-slate-900 dark:text-white leading-tight">
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Work faster across ERP Tracker without leaving your keyboard.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            aria-label="Close keyboard shortcuts"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 flex-1 overflow-y-auto smooth-scroll overscroll-y-contain space-y-6">
          {/* Quick Start / Core Actions */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Quick Actions
            </h3>
            <div className="space-y-2.5">
              {CORE_SHORTCUTS.map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <div
                    key={shortcut.title}
                    className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-tawny-port/[0.03] dark:bg-tawny-port/10 border border-tawny-port/15 dark:border-tawny-port/30"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-tawny-port/10 dark:bg-tawny-port/25 text-tawny-port dark:text-rose-300 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {shortcut.title}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {shortcut.description}
                        </p>
                      </div>
                    </div>
                    {renderKeycaps(shortcut.keys)}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Navigation & General */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Navigation &amp; Interface
            </h3>
            <ul className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200/80 dark:border-slate-700/70 rounded-xl overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
              {GENERAL_SHORTCUTS.map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <li key={shortcut.title} className="flex items-center justify-between gap-4 px-3.5 py-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon size={15} className="text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                          {shortcut.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {shortcut.description}
                        </p>
                      </div>
                    </div>
                    {renderKeycaps(shortcut.keys)}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Onboarding Tip */}
          <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-100/70 dark:bg-slate-900/50 rounded-lg px-3.5 py-2.5 border border-slate-200/60 dark:border-slate-700/50">
            Shortcuts are automatically paused whenever you are typing inside a form field, search box, or comment editor.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 sm:px-6 border-t border-slate-200 dark:border-slate-700 shrink-0 bg-slate-50/70 dark:bg-slate-800/60 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
            Press <kbd className="px-1.5 py-0.5 mx-0.5 text-[11px] font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded">?</kbd> anytime to open this guide
          </span>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto px-4 py-2 bg-tawny-port hover:bg-tawny-port/90 text-white rounded-lg text-sm font-medium transition-colors shadow-xs cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
