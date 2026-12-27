import React from 'react';
import { clsx } from 'clsx';

export type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg';

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
  label?: string;
}

const SIZE_MAP: Record<SpinnerSize, string> = {
  xs: 'w-3 h-3',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-7 h-7',
};

/**
 * Clean dual-ring SVG spinner using currentColor so it harmonizes
 * naturally with primary buttons, muted controls, and modal overlays.
 */
export const Spinner: React.FC<SpinnerProps> = ({
  size = 'sm',
  className,
  label,
}) => (
  <svg
    className={clsx('animate-spin shrink-0', SIZE_MAP[size], className)}
    viewBox="0 0 24 24"
    fill="none"
    role={label ? 'status' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    <circle
      cx="12"
      cy="12"
      r="9.5"
      stroke="currentColor"
      strokeOpacity="0.22"
      strokeWidth="2.75"
    />
    <path
      d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
    />
  </svg>
);

interface LoadingBarProps {
  isLoading: boolean;
  className?: string;
  label?: string;
}

/**
 * Razor-thin indeterminate progress bar anchored cleanly to headers,
 * modals, or data cards during async operations.
 */
export const LoadingBar: React.FC<LoadingBarProps> = ({
  isLoading,
  className,
  label = 'Loading',
}) => {
  if (!isLoading) return null;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      className={clsx(
        'w-full h-[2.5px] bg-tawny-port/15 dark:bg-rose-400/15 overflow-hidden pointer-events-none',
        className
      )}
    >
      <div className="h-full w-1/2 rounded-full bg-tawny-port dark:bg-rose-400 animate-erp-indeterminate" />
    </div>
  );
};

interface SubmissionOverlayProps {
  visible: boolean;
  title: string;
  subtitle?: string;
}

/**
 * Minimal, translucent submission veil for dialogs when saving or deleting
 * issues, bugs, tasks, or workspace settings.
 */
export const SubmissionOverlay: React.FC<SubmissionOverlayProps> = ({
  visible,
  title,
  subtitle = 'Syncing changes with your workspace...',
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-30 flex items-center justify-center bg-white/80 dark:bg-[#111827]/80 p-6 transition-opacity duration-150"
    >
      <div className="flex flex-col items-center text-center gap-3 px-6 py-5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-lg max-w-xs w-full">
        <div className="w-10 h-10 rounded-xl bg-tawny-port/[0.08] dark:bg-tawny-port/25 text-tawny-port dark:text-rose-300 flex items-center justify-center">
          <Spinner size="md" />
        </div>
        <div className="space-y-0.5">
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {title}
          </p>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        <div className="w-full h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-0.5">
          <div className="h-full w-1/2 rounded-full bg-tawny-port dark:bg-rose-400 animate-erp-indeterminate" />
        </div>
      </div>
    </div>
  );
};
