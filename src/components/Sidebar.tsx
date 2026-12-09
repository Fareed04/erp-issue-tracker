import React from 'react';
import { LayoutDashboard, KanbanSquare, List, X, Users, Database, Keyboard } from 'lucide-react';
import { clsx } from 'clsx';

interface SidebarProps {
  currentView: 'dashboard' | 'board' | 'list' | 'users' | 'database';
  onViewChange: (view: 'dashboard' | 'board' | 'list' | 'users' | 'database') => void;
  isOpen: boolean;
  onClose: () => void;
  userProfile?: import('../types').UserProfile | null;
  onOpenShortcuts?: () => void;
  issueCounts?: {
    total: number;
    open: number;
    blocked: number;
  };
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  isOpen,
  onClose,
  userProfile,
  onOpenShortcuts,
  issueCounts,
}) => {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, count: undefined },
    { id: 'board', label: 'Kanban Board', icon: KanbanSquare, count: issueCounts?.open },
    { id: 'list', label: 'Issue List', icon: List, count: issueCounts?.total },
  ] as const;

  const adminNavItems = [
    { id: 'users', label: 'Manage Users', icon: Users },
    { id: 'database', label: 'Database Explorer', icon: Database },
  ] as const;

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden backdrop-blur-[2px] transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={clsx(
          'fixed inset-y-0 left-0 w-64 bg-[#0F172A] dark:bg-[#090E1A] text-slate-300 border-r border-slate-800/80 flex flex-col h-full z-50 transition-transform duration-200 ease-out lg:relative lg:translate-x-0 shrink-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Wordmark */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/70 shrink-0">
          <button
            type="button"
            onClick={() => {
              onViewChange('dashboard');
              onClose();
            }}
            className="flex items-center gap-2.5 text-left group whitespace-nowrap shrink-0"
          >
            <div className="w-8 h-8 bg-tawny-port rounded-lg flex items-center justify-center shrink-0 ring-1 ring-white/15">
              <span className="text-white font-bold text-xs tracking-tight font-display">ERP</span>
            </div>
            <span className="text-[17px] font-bold tracking-tight text-white font-display">
              ERP Tracker
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto smooth-scroll overscroll-y-contain">
          <div className="px-3 pb-2">
            <span className="text-[11px] font-medium text-slate-500 tracking-wide">
              Workspace
            </span>
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onViewChange(item.id);
                  onClose();
                }}
                aria-current={isActive ? 'page' : undefined}
                className={clsx(
                  'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 text-sm font-medium whitespace-nowrap',
                  isActive
                    ? 'bg-tawny-port text-white shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                )}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    size={17}
                    className={clsx(
                      'shrink-0 transition-colors',
                      isActive ? 'text-white' : 'text-slate-400'
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={clsx(
                      'text-xs font-mono tabular-nums shrink-0',
                      isActive ? 'text-white/80' : 'text-slate-500'
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          {userProfile?.role === 'Admin' && (
            <>
              <div className="pt-5 pb-2 px-3">
                <span className="text-[11px] font-medium text-slate-500 tracking-wide">
                  Administration
                </span>
              </div>
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onViewChange(item.id);
                      onClose();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={clsx(
                      'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors duration-150 text-sm font-medium whitespace-nowrap',
                      isActive
                        ? 'bg-tawny-port text-white shadow-xs'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    )}
                  >
                    <Icon
                      size={17}
                      className={clsx(
                        'shrink-0',
                        isActive ? 'text-white' : 'text-slate-400'
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </>
          )}
        </nav>

        {/* Footer Shortcuts Trigger */}
        {onOpenShortcuts && (
          <div className="p-3 border-t border-slate-800/70 shrink-0">
            <button
              type="button"
              onClick={() => {
                onOpenShortcuts();
                onClose();
              }}
              className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors duration-150 whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Keyboard size={15} className="text-slate-400 shrink-0" />
                <span>Keyboard Shortcuts</span>
              </span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-300 bg-slate-800 border border-slate-700 rounded">
                ?
              </kbd>
            </button>
          </div>
        )}
      </aside>
    </>
  );
};
