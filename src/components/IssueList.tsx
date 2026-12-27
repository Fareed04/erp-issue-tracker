import React, { useMemo, useState } from 'react';
import { Issue, IssueStatus, IssuePriority, BulkUpdatePayload } from '../types';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CircleDashed,
  CheckSquare,
  Square,
  FileEdit,
  Lock,
  ArrowRight,
  Link2,
  Timer,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ListTodo,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { Spinner } from './LoadingIndicator';
import { resolveDependencies } from '../utils/dependencies';
import { formatLoggedHours, formatHoursBreakdown, roundHours } from '../utils/time';

type SortField = 'title' | 'status' | 'priority' | 'logged' | 'created_at';
type SortDirection = 'asc' | 'desc';

const STATUS_ORDER: Record<IssueStatus, number> = {
  draft: 0,
  todo: 1,
  in_progress: 2,
  blocked: 3,
  done: 4,
};

const PRIORITY_ORDER: Record<IssuePriority, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

const isOverdue = (issue: Issue) => {
  if (!issue.dueDate || issue.status === 'done') return false;
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  const todayStr = `${year}-${month}-${day}`;
  return issue.dueDate < todayStr;
};

interface IssueListProps {
  issues: Issue[];
  allIssues?: Issue[];
  onEditIssue: (issue: Issue) => void;
  onBulkUpdate: (payload: BulkUpdatePayload) => Promise<void>;
  onCreateIssue?: () => void;
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
}

export const IssueList: React.FC<IssueListProps> = React.memo(({
  issues,
  allIssues = [],
  onEditIssue,
  onBulkUpdate,
  onCreateIssue,
  hasActiveFilters = false,
  onClearFilters,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'title' ? 'asc' : 'desc');
    }
  };

  const sortedIssues = useMemo(() => {
    const list = [...issues];
    const dir = sortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      switch (sortField) {
        case 'title':
          return a.title.localeCompare(b.title) * dir;
        case 'status':
          return (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) * dir;
        case 'priority':
          return (PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]) * dir;
        case 'logged':
          return ((a.totalLoggedHours ?? 0) - (b.totalLoggedHours ?? 0)) * dir;
        case 'created_at':
        default:
          return (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()) * dir;
      }
    });

    return list;
  }, [issues, sortField, sortDir]);

  const toggleSelectAll = () => {
    if (selectedIds.length === issues.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(issues.map((i) => i.id));
    }
  };

  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBulkAction = async (action: Partial<BulkUpdatePayload>) => {
    if (selectedIds.length === 0) return;
    setIsUpdating(true);
    try {
      await onBulkUpdate({ ids: selectedIds, ...action });
      setSelectedIds([]);
    } catch (error) {
      console.error('Bulk update failed', error);
    } finally {
      setIsUpdating(false);
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown size={13} className="text-slate-300 dark:text-slate-600 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp size={13} className="text-tawny-port dark:text-rose-400 shrink-0" />
    ) : (
      <ArrowDown size={13} className="text-tawny-port dark:text-rose-400 shrink-0" />
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            All Issues
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Sort, inspect, and batch-update operational records across your workspace.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {issues.length} {issues.length === 1 ? 'record' : 'records'}
        </span>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#0F172A] dark:bg-tawny-port text-white px-4 py-3.5 rounded-xl border border-slate-800 dark:border-rose-900/50 shadow-lg flex flex-col lg:flex-row flex-wrap items-start lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            {isUpdating ? (
              <Spinner size="sm" className="text-rose-300 dark:text-white" />
            ) : (
              <CheckSquare size={18} className="text-rose-300 dark:text-white" />
            )}
            <span className="text-sm font-semibold tabular-nums">
              {isUpdating
                ? `Updating ${selectedIds.length} ${selectedIds.length === 1 ? 'issue' : 'issues'}...`
                : `${selectedIds.length} ${selectedIds.length === 1 ? 'issue' : 'issues'} selected`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="flex flex-wrap items-center gap-1 bg-white/10 p-1 rounded-lg">
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 text-white/70">
                Status
              </span>
              {(['draft', 'todo', 'in_progress', 'blocked', 'done'] as IssueStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={isUpdating}
                  onClick={() => handleBulkAction({ status })}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md hover:bg-white/20 transition-colors capitalize disabled:opacity-50 whitespace-nowrap"
                >
                  {status.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-white/10 p-1 rounded-lg">
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 text-white/70">
                Priority
              </span>
              {(['low', 'medium', 'high', 'critical'] as IssuePriority[]).map((priority) => (
                <button
                  key={priority}
                  type="button"
                  disabled={isUpdating}
                  onClick={() => handleBulkAction({ priority })}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md hover:bg-white/20 transition-colors capitalize disabled:opacity-50 whitespace-nowrap"
                >
                  {priority}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Empty State vs Data Table */}
      {sortedIssues.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-4">
            <ListTodo size={22} />
          </div>
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {hasActiveFilters ? 'No issues match your filters' : 'No issues created yet'}
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
            {hasActiveFilters
              ? 'Try clearing or widening one of your search or status filters to see matching records.'
              : 'Get started by logging your first task, bug report, or ERP operational issue.'}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <RotateCcw size={15} />
                <span>Clear Filters</span>
              </button>
            )}
            {onCreateIssue && (
              <button
                type="button"
                onClick={onCreateIssue}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-tawny-port hover:bg-tawny-port/90 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Plus size={16} />
                <span>New Issue</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto smooth-scroll overscroll-x-contain">
          <table className="w-full text-left border-collapse min-w-[920px]">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                <th className="px-4 py-3.5 w-11">
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    aria-label={selectedIds.length === issues.length ? 'Deselect all issues' : 'Select all issues'}
                    className="text-slate-400 dark:text-slate-500 hover:text-tawny-port dark:hover:text-rose-400 transition-colors flex items-center"
                  >
                    {selectedIds.length === issues.length && issues.length > 0 ? (
                      <CheckSquare size={18} className="text-tawny-port dark:text-rose-400" />
                    ) : (
                      <Square size={18} />
                    )}
                  </button>
                </th>
                <th className="px-4 py-3.5" aria-sort={sortField === 'title' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button
                    type="button"
                    onClick={() => handleSort('title')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider"
                  >
                    <span>Title</span>
                    {renderSortIcon('title')}
                  </button>
                </th>
                <th className="px-4 py-3.5">Type</th>
                <th className="px-4 py-3.5" aria-sort={sortField === 'status' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider"
                  >
                    <span>Status</span>
                    {renderSortIcon('status')}
                  </button>
                </th>
                <th className="px-4 py-3.5" aria-sort={sortField === 'priority' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button
                    type="button"
                    onClick={() => handleSort('priority')}
                    className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider"
                  >
                    <span>Priority</span>
                    {renderSortIcon('priority')}
                  </button>
                </th>
                <th className="px-4 py-3.5">Dependencies</th>
                <th className="px-4 py-3.5">Assignee</th>
                <th className="px-4 py-3.5">Reporter</th>
                <th
                  className="px-4 py-3.5 text-right"
                  aria-sort={sortField === 'logged' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => handleSort('logged')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider ml-auto"
                  >
                    <span>Logged</span>
                    {renderSortIcon('logged')}
                  </button>
                </th>
                <th
                  className="px-4 py-3.5 text-right"
                  aria-sort={sortField === 'created_at' ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => handleSort('created_at')}
                    className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors uppercase tracking-wider ml-auto"
                  >
                    <span>Created</span>
                    {renderSortIcon('created_at')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {sortedIssues.map((issue) => {
                const overdue = isOverdue(issue);
                const deps = resolveDependencies(issue, allIssues.length > 0 ? allIssues : issues);
                const loggedHours = roundHours(issue.totalLoggedHours ?? 0);
                const isSelected = selectedIds.includes(issue.id);

                return (
                  <tr
                    key={issue.id}
                    className={clsx(
                      'cursor-pointer transition-colors group',
                      overdue
                        ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/70 dark:hover:bg-rose-950/25'
                        : isSelected
                          ? 'bg-slate-50 dark:bg-slate-800/50'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    )}
                    onClick={() => onEditIssue(issue)}
                  >
                    <td className="px-4 py-3.5" onClick={(e) => toggleSelect(issue.id, e)}>
                      <button
                        type="button"
                        aria-label={isSelected ? `Deselect ${issue.title}` : `Select ${issue.title}`}
                        className="text-slate-400 dark:text-slate-500 hover:text-tawny-port dark:hover:text-rose-400 transition-colors flex items-center"
                      >
                        {isSelected ? (
                          <CheckSquare size={18} className="text-tawny-port dark:text-rose-400" />
                        ) : (
                          <Square size={18} />
                        )}
                      </button>
                    </td>

                    <td className="px-4 py-3.5 max-w-[300px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-tawny-port dark:group-hover:text-rose-300 transition-colors leading-snug">
                        {issue.title}
                      </div>
                      {(overdue || deps.activeBlockersCount > 0 || (issue.delay_cause && issue.status === 'blocked')) && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                          {overdue && (
                            <span className="font-semibold text-rose-700 dark:text-rose-400">
                              Overdue
                            </span>
                          )}
                          {overdue && deps.activeBlockersCount > 0 && (
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                              ·
                            </span>
                          )}
                          {deps.activeBlockersCount > 0 && (
                            <span
                              className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400"
                              title={`Blocked by: ${deps.blockedBy.filter((b) => b.isBlockerActive).map((b) => b.targetIssue.title).join(', ')}`}
                            >
                              <Lock size={10} />
                              Blocked ({deps.activeBlockersCount})
                            </span>
                          )}
                          {issue.delay_cause && issue.status === 'blocked' && (
                            <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-400 truncate max-w-[240px]">
                              <AlertCircle size={11} className="shrink-0" />
                              <span className="truncate">{issue.delay_cause}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={clsx(
                          'text-xs font-semibold uppercase tracking-wide',
                          issue.type === 'bug'
                            ? 'text-tawny-port dark:text-rose-400'
                            : issue.type === 'task'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-600 dark:text-slate-400'
                        )}
                      >
                        {issue.type}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {issue.status === 'draft' && <FileEdit size={14} className="text-slate-400 dark:text-slate-500" />}
                        {issue.status === 'todo' && <CircleDashed size={14} className="text-slate-500 dark:text-slate-400" />}
                        {issue.status === 'in_progress' && <Clock size={14} className="text-amber-700 dark:text-amber-400" />}
                        {issue.status === 'blocked' && <AlertCircle size={14} className="text-tawny-port dark:text-rose-400" />}
                        {issue.status === 'done' && <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />}
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 capitalize">
                          {issue.status.replace('_', ' ')}
                        </span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={clsx(
                          'text-xs font-semibold capitalize',
                          issue.priority === 'critical'
                            ? 'text-rose-700 dark:text-rose-400'
                            : issue.priority === 'high'
                              ? 'text-amber-700 dark:text-amber-400'
                              : issue.priority === 'medium'
                                ? 'text-slate-700 dark:text-slate-300'
                                : 'text-slate-400 dark:text-slate-500'
                        )}
                      >
                        {issue.priority}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs min-w-[110px]">
                        {deps.all.length === 0 ? (
                          <span className="text-slate-300 dark:text-slate-700">—</span>
                        ) : (
                          <>
                            {deps.activeBlockersCount > 0 && (
                              <span
                                className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400 tabular-nums"
                                title={`Blocked by: ${deps.blockedBy.filter((b) => b.isBlockerActive).map((b) => b.targetIssue.title).join(', ')}`}
                              >
                                <Lock size={11} />
                                {deps.activeBlockersCount} blocker{deps.activeBlockersCount > 1 ? 's' : ''}
                              </span>
                            )}
                            {deps.hasBlockersResolved && (
                              <span
                                className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400"
                                title="All prerequisite tasks have been completed"
                              >
                                <CheckCircle2 size={11} />
                                Resolved
                              </span>
                            )}
                            {deps.blocks.length > 0 && (
                              <span
                                className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-400 tabular-nums"
                                title={`Blocks: ${deps.blocks.map((b) => b.targetIssue.title).join(', ')}`}
                              >
                                <ArrowRight size={11} />
                                Blocks {deps.blocks.length}
                              </span>
                            )}
                            {deps.relatesTo.length > 0 && (
                              <span
                                className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums"
                                title={`Related: ${deps.relatesTo.map((r) => r.targetIssue.title).join(', ')}`}
                              >
                                <Link2 size={11} />
                                {deps.relatesTo.length}
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {issue.assigneeName ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={issue.assigneeName} src={issue.assigneePhoto} size="sm" />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {issue.assigneeName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500 italic">
                          Unassigned
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {issue.reporterName ? (
                        <div className="flex items-center gap-2">
                          <Avatar name={issue.reporterName} src={issue.reporterPhoto} size="sm" />
                          <span className="text-xs text-slate-600 dark:text-slate-400">
                            {issue.reporterName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <span
                        className={clsx(
                          'inline-flex items-center justify-end gap-1 font-mono text-xs tabular-nums',
                          loggedHours > 0
                            ? 'text-tawny-port dark:text-rose-300 font-semibold'
                            : 'text-slate-400 dark:text-slate-500'
                        )}
                        title={loggedHours > 0 ? formatHoursBreakdown(loggedHours) : 'No time logged yet'}
                      >
                        <Timer size={12} />
                        {formatLoggedHours(loggedHours)}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right whitespace-nowrap font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {format(new Date(issue.created_at), 'MMM d, yyyy')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
});
