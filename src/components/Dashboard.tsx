import React, { useMemo } from 'react';
import { Issue, FilterOptions } from '../types';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ListTodo,
  ArrowUpRight,
  Kanban,
  Plus,
  Timer,
  Lock,
  Sparkles,
} from 'lucide-react';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import { Avatar } from './Avatar';
import { formatLoggedHours, roundHours } from '../utils/time';

interface DashboardProps {
  issues: Issue[];
  onEditIssue?: (issue: Issue) => void;
  onCreateIssue?: () => void;
  onNavigateView?: (view: 'dashboard' | 'board' | 'list' | 'users' | 'database') => void;
  onDrillDown?: (filters: Partial<FilterOptions>) => void;
}

const TYPE_COLORS = [
  'var(--color-chart-2)', // Tasks
  'var(--color-chart-1)', // Bugs
  'var(--color-chart-3)', // Issues
];

const STATUS_BAR_COLORS = [
  '#94A3B8', // Drafts
  '#64748B', // To Do
  'var(--color-chart-2)', // In Progress
  'var(--color-chart-1)', // Blocked
  'var(--color-chart-4)', // Done
];

const isIssueOverdue = (issue: Issue): boolean => {
  if (!issue.dueDate || issue.status === 'done') return false;
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return issue.dueDate < todayStr;
};

const CustomChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0];
  return (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-slate-900 dark:text-slate-100">{label || item.name}</p>
      <p className="text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
        <span className="font-mono font-semibold text-slate-900 dark:text-white">{item.value}</span>{' '}
        {item.value === 1 ? 'item' : 'items'}
      </p>
    </div>
  );
};

export const Dashboard: React.FC<DashboardProps> = React.memo(({
  issues,
  onEditIssue,
  onCreateIssue,
  onNavigateView,
  onDrillDown,
}) => {
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const stats = useMemo(() => {
    const total = issues.length;
    const blocked = issues.filter((i) => i.status === 'blocked').length;
    const inProgress = issues.filter((i) => i.status === 'in_progress').length;
    const todo = issues.filter((i) => i.status === 'todo' || i.status === 'draft').length;
    const done = issues.filter((i) => i.status === 'done').length;
    const totalBugs = issues.filter((i) => i.type === 'bug').length;
    const activeBugs = issues.filter((i) => i.type === 'bug' && i.status !== 'done').length;
    const criticalOpen = issues.filter((i) => i.priority === 'critical' && i.status !== 'done').length;
    const overdue = issues.filter(isIssueOverdue).length;
    const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;
    const totalLoggedHours = roundHours(
      issues.reduce((sum, i) => sum + (i.totalLoggedHours ?? 0), 0)
    );

    return {
      total,
      blocked,
      inProgress,
      todo,
      done,
      totalBugs,
      activeBugs,
      criticalOpen,
      overdue,
      completionRate,
      totalLoggedHours,
    };
  }, [issues]);

  const statusData = useMemo(() => {
    const counts = issues.reduce((acc, issue) => {
      acc[issue.status] = (acc[issue.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return [
      { name: 'Draft', value: counts['draft'] || 0 },
      { name: 'To Do', value: counts['todo'] || 0 },
      { name: 'In Progress', value: counts['in_progress'] || 0 },
      { name: 'Blocked', value: counts['blocked'] || 0 },
      { name: 'Done', value: counts['done'] || 0 },
    ];
  }, [issues]);

  const typeData = useMemo(() => {
    const counts = issues.reduce((acc, issue) => {
      acc[issue.type] = (acc[issue.type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    return [
      { name: 'Tasks', value: counts['task'] || 0 },
      { name: 'Bugs', value: counts['bug'] || 0 },
      { name: 'Issues', value: counts['issue'] || 0 },
    ];
  }, [issues]);

  const attentionQueue = useMemo(() => {
    const priorityRank: Record<string, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    return issues
      .filter((issue) => {
        if (issue.status === 'done') return false;
        return (
          isIssueOverdue(issue) ||
          issue.status === 'blocked' ||
          issue.priority === 'critical' ||
          issue.priority === 'high'
        );
      })
      .sort((a, b) => {
        const aOverdue = isIssueOverdue(a) ? 1 : 0;
        const bOverdue = isIssueOverdue(b) ? 1 : 0;
        if (aOverdue !== bOverdue) return bOverdue - aOverdue;

        const aBlocked = a.status === 'blocked' ? 1 : 0;
        const bBlocked = b.status === 'blocked' ? 1 : 0;
        if (aBlocked !== bBlocked) return bBlocked - aBlocked;

        const pDiff = (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0);
        if (pDiff !== 0) return pDiff;

        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      })
      .slice(0, 6);
  }, [issues]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 w-full space-y-6">
      {/* Executive Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Dashboard Overview
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Operational health, delivery velocity, and items requiring immediate attention.
          </p>
        </div>

        {onNavigateView && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateView('board')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap"
            >
              <Kanban size={14} className="text-slate-400" />
              <span>Open Board</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView('list')}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors whitespace-nowrap"
            >
              <span>All Issues</span>
              <ArrowUpRight size={14} className="text-slate-400" />
            </button>
          </div>
        )}
      </div>

      {/* Empty State when no issues match or workspace is fresh */}
      {issues.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-4">
            <ListTodo size={22} />
          </div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            No items to summarize yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            Create your first task, bug, or ERP issue—or broaden your active filters—to populate live delivery metrics.
          </p>
          {onCreateIssue && (
            <button
              type="button"
              onClick={onCreateIssue}
              className="mt-6 inline-flex items-center gap-2 h-10 px-4 rounded-lg bg-tawny-port hover:bg-tawny-port/90 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Plus size={16} />
              <span>New Issue</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 4-Column Executive KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Total Items"
              value={stats.total}
              detail={`${stats.inProgress} active · ${stats.todo} queued`}
              icon={ListTodo}
              accentClass="text-slate-500 dark:text-slate-400"
              actionLabel="View all issues"
              onClick={onDrillDown ? () => onDrillDown({}) : undefined}
            />
            <KpiCard
              label="Active Bugs"
              value={stats.activeBugs}
              detail={
                stats.criticalOpen > 0
                  ? `${stats.criticalOpen} critical open · ${stats.totalBugs} total`
                  : `${stats.totalBugs} total logged`
              }
              icon={AlertTriangle}
              accentClass="text-tawny-port dark:text-rose-400"
              actionLabel="Filter bug reports"
              onClick={onDrillDown ? () => onDrillDown({ type: 'bug' }) : undefined}
            />
            <KpiCard
              label="Blocked"
              value={stats.blocked}
              detail={
                stats.overdue > 0
                  ? `${stats.overdue} overdue across board`
                  : 'No overdue items'
              }
              icon={Clock}
              accentClass={
                stats.blocked > 0 || stats.overdue > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-400 dark:text-slate-500'
              }
              actionLabel="Filter blocked issues"
              onClick={onDrillDown ? () => onDrillDown({ status: 'blocked' }) : undefined}
            />
            <KpiCard
              label="Completed"
              value={stats.done}
              detail={`${stats.completionRate}% completion · ${formatLoggedHours(stats.totalLoggedHours)} logged`}
              icon={CheckCircle2}
              accentClass="text-emerald-600 dark:text-emerald-400"
              actionLabel="Filter completed issues"
              onClick={onDrillDown ? () => onDrillDown({ status: 'done' }) : undefined}
            />
          </div>

          {/* 12-Column Bento Analytics Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Workflow Distribution Bar Chart */}
            <div className="lg:col-span-7 2xl:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 min-w-0 flex flex-col">
              <div className="flex items-baseline justify-between gap-4 mb-5">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Workflow Distribution
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Current volume across pipeline stages
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {stats.total} total
                </span>
              </div>

              <div className="h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} barCategoryGap="28%">
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="var(--color-border)"
                    />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }}
                      dy={6}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: 'var(--color-text-muted)' }}
                      width={28}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(148, 163, 184, 0.1)' }}
                      content={<CustomChartTooltip />}
                    />
                    <Bar
                      dataKey="value"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      isAnimationActive={!isCoarsePointer}
                      animationDuration={280}
                    >
                      {statusData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_BAR_COLORS[idx % STATUS_BAR_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Breakdown Donut Card */}
            <div className="lg:col-span-5 2xl:col-span-4 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 min-w-0 flex flex-col justify-between">
              <div className="mb-4">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Breakdown by Type
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Share of tasks, bugs, and system issues
                </p>
              </div>

              <div className="relative h-52 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={typeData}
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="var(--color-bg)"
                      strokeWidth={2}
                      isAnimationActive={!isCoarsePointer}
                      animationDuration={280}
                    >
                      {typeData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={TYPE_COLORS[index % TYPE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    {stats.total}
                  </span>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Items
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-3">
                {typeData.map((entry, index) => {
                  const pct = stats.total > 0 ? Math.round((entry.value / stats.total) * 100) : 0;
                  return (
                    <div key={entry.name} className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: TYPE_COLORS[index % TYPE_COLORS.length] }}
                        />
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {entry.name}
                        </span>
                      </div>
                      <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                        <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {entry.value}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                          {pct}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Actionable Attention Required Queue */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Attention Required
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Overdue, blocked, or high-priority open items sorted by urgency
                </p>
              </div>
              {onNavigateView && (
                <button
                  type="button"
                  onClick={() => onNavigateView('list')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-tawny-port dark:text-rose-300 hover:underline whitespace-nowrap"
                >
                  <span>View full list</span>
                  <ArrowUpRight size={14} />
                </button>
              )}
            </div>

            {attentionQueue.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 mb-2.5">
                  <Sparkles size={18} />
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  All clear right now
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  No overdue, blocked, or high-priority open items require escalation.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {attentionQueue.map((issue) => {
                  const overdue = isIssueOverdue(issue);
                  const loggedHours = roundHours(issue.totalLoggedHours ?? 0);
                  return (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => onEditIssue?.(issue)}
                      className="w-full text-left px-5 sm:px-6 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate group-hover:text-tawny-port dark:group-hover:text-rose-300 transition-colors">
                            {issue.title}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="capitalize font-medium text-slate-600 dark:text-slate-300">
                            {issue.type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={clsx(
                              'capitalize font-semibold',
                              issue.priority === 'critical'
                                ? 'text-rose-700 dark:text-rose-400'
                                : issue.priority === 'high'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-600 dark:text-slate-300'
                            )}
                          >
                            {issue.priority} priority
                          </span>
                          {issue.status === 'blocked' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-semibold text-tawny-port dark:text-rose-400">
                                <Lock size={11} />
                                Blocked
                              </span>
                            </>
                          )}
                          {overdue && issue.dueDate && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
                                Overdue ({format(new Date(issue.dueDate + 'T00:00:00'), 'MMM d')})
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span
                          className={clsx(
                            'inline-flex items-center gap-1 font-mono text-xs tabular-nums',
                            loggedHours > 0
                              ? 'text-slate-700 dark:text-slate-300 font-medium'
                              : 'text-slate-400 dark:text-slate-500'
                          )}
                        >
                          <Timer size={12} />
                          {formatLoggedHours(loggedHours)}
                        </span>

                        <div className="flex items-center gap-2 min-w-[120px] justify-end">
                          {issue.assigneeName ? (
                            <>
                              <Avatar
                                name={issue.assigneeName}
                                src={issue.assigneePhoto}
                                size="sm"
                              />
                              <span className="text-xs text-slate-600 dark:text-slate-300 truncate max-w-[96px]">
                                {issue.assigneeName}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">
                              Unassigned
                            </span>
                          )}
                        </div>

                        <ArrowUpRight
                          size={15}
                          className="text-slate-300 dark:text-slate-600 group-hover:text-tawny-port dark:group-hover:text-rose-300 transition-colors hidden sm:block"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
});

interface KpiCardProps {
  label: string;
  value: number;
  detail: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  accentClass: string;
  actionLabel?: string;
  onClick?: () => void;
}

const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  detail,
  icon: Icon,
  accentClass,
  actionLabel,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!onClick}
    aria-label={actionLabel ? `${label}: ${value}. ${actionLabel}` : `${label}: ${value}`}
    title={actionLabel}
    className="group w-full text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between transition-all duration-150 hover:border-tawny-port/45 dark:hover:border-rose-400/45 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 active:scale-[0.99] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tawny-port/30 disabled:cursor-default"
  >
    <div className="flex items-center justify-between gap-2 w-full">
      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-300 transition-colors">
        {label}
      </span>
      <Icon size={16} className={accentClass} />
    </div>
    <div className="mt-3 w-full">
      <p className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </p>
      <div className="flex items-center justify-between gap-2 mt-1.5">
        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
          {detail}
        </p>
        {onClick && (
          <ArrowUpRight
            size={14}
            className="text-slate-300 dark:text-slate-600 group-hover:text-tawny-port dark:group-hover:text-rose-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  </button>
);
