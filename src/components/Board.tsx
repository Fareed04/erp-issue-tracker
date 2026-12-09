import React, { useState, useMemo, useEffect } from 'react';
import { Issue, IssueStatus } from '../types';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { format } from 'date-fns';
import {
  AlertCircle,
  Clock,
  CheckCircle2,
  CircleDashed,
  LayoutGrid,
  FileEdit,
  Lock,
  ArrowRight,
  CalendarClock,
  Timer,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { resolveDependencies } from '../utils/dependencies';
import { formatLoggedHours, formatHoursBreakdown, roundHours } from '../utils/time';
import {
  DndContext,
  DragOverlay,
  useSensor,
  useSensors,
  PointerSensor,
  DragEndEvent,
  DragStartEvent,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core';
import { createPortal } from 'react-dom';

interface BoardProps {
  issues: Issue[];
  allIssues?: Issue[];
  onUpdateStatus: (id: string, status: IssueStatus) => void;
  onUpdateIssueField?: (id: string, updates: Partial<Issue>) => void;
  onEditIssue: (issue: Issue) => void;
}

const COLUMNS: { id: IssueStatus; label: string; icon: React.ComponentType<{ size?: number; className?: string }>; color: string }[] = [
  { id: 'draft', label: 'Draft', icon: FileEdit, color: 'text-slate-400 dark:text-slate-500' },
  { id: 'todo', label: 'To Do', icon: CircleDashed, color: 'text-slate-500 dark:text-slate-400' },
  { id: 'in_progress', label: 'In Progress', icon: Clock, color: 'text-amber-700 dark:text-amber-400' },
  { id: 'blocked', label: 'Blocked', icon: AlertCircle, color: 'text-tawny-port dark:text-rose-400' },
  { id: 'done', label: 'Done', icon: CheckCircle2, color: 'text-emerald-600 dark:text-emerald-400' },
];

function formatPendingDuration(isoTimestamp: string, nowMs: number): { label: string; hours: number } | null {
  const startMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(startMs)) return null;
  const diffMs = Math.max(0, nowMs - startMs);
  const totalMinutes = Math.floor(diffMs / 60000);
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);

  if (totalMinutes < 1) return { label: 'Just now', hours: 0 };
  if (totalMinutes < 60) return { label: `${totalMinutes}m pending`, hours: 0 };
  if (totalHours < 24) {
    const mins = totalMinutes % 60;
    return { label: mins > 0 ? `${totalHours}h ${mins}m pending` : `${totalHours}h pending`, hours: totalHours };
  }
  const remHours = totalHours % 24;
  return {
    label: remHours > 0 ? `${days}d ${remHours}h pending` : `${days}d pending`,
    hours: totalHours,
  };
}

function formatAssignmentDateTime(isoTimestamp: string, nowMs: number): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '';
  const sameYear = date.getFullYear() === new Date(nowMs).getFullYear();
  return format(date, sameYear ? 'MMM d, h:mm a' : 'MMM d, yyyy · h:mm a');
}

function IssueCard({
  issue,
  allIssues = [],
  onClick,
  isOverlay,
  nowMs = Date.now(),
}: {
  issue: Issue;
  allIssues?: Issue[];
  onClick?: () => void;
  isOverlay?: boolean;
  nowMs?: number;
}) {
  const deps = resolveDependencies(issue, allIssues);
  const isAssigned = Boolean(issue.assigneeUid || issue.assigneeName);
  const referenceTimestamp = isAssigned ? (issue.assignedAt || issue.created_at) : issue.created_at;
  const formattedTimestamp = formatAssignmentDateTime(referenceTimestamp, nowMs);
  const pendingInfo = issue.status !== 'done' ? formatPendingDuration(referenceTimestamp, nowMs) : null;
  const loggedHours = roundHours(issue.totalLoggedHours ?? 0);

  return (
    <div
      onClick={onClick}
      className={clsx(
        'bg-white dark:bg-[#111827] p-4 rounded-xl border transition-all duration-150 group relative select-none',
        isOverlay
          ? 'shadow-2xl ring-2 ring-tawny-port/40 border-tawny-port/50 rotate-1 cursor-grabbing'
          : 'cursor-grab active:cursor-grabbing hover:shadow-sm',
        deps.activeBlockersCount > 0
          ? 'border-rose-300/90 dark:border-rose-900/70 hover:border-rose-400 dark:hover:border-rose-800'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      )}
    >
      {/* Clean unboxed typographic metadata kicker */}
      <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px] font-semibold tracking-wide uppercase">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={clsx(
              issue.type === 'bug'
                ? 'text-tawny-port dark:text-rose-400'
                : issue.type === 'task'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
            )}
          >
            {issue.type}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span
            className={clsx(
              issue.priority === 'critical'
                ? 'text-rose-700 dark:text-rose-400'
                : issue.priority === 'high'
                  ? 'text-amber-700 dark:text-amber-400'
                  : issue.priority === 'medium'
                    ? 'text-slate-600 dark:text-slate-300'
                    : 'text-slate-400 dark:text-slate-500'
            )}
          >
            {issue.priority}
          </span>
        </div>

        <span
          className={clsx(
            'inline-flex items-center gap-1 font-mono text-[11px] font-medium normal-case tracking-normal tabular-nums shrink-0',
            loggedHours > 0
              ? 'text-tawny-port dark:text-rose-300 font-semibold'
              : 'text-slate-400 dark:text-slate-500'
          )}
          title={
            loggedHours > 0
              ? `Total logged time: ${formatLoggedHours(loggedHours)} (${formatHoursBreakdown(loggedHours)})`
              : 'No time logged yet — click card to log hours'
          }
        >
          <Timer size={11} className="shrink-0" />
          <span>{formatLoggedHours(loggedHours)}</span>
        </span>
      </div>

      {/* Issue Title */}
      <h4 className="font-display text-[14.5px] font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-tawny-port dark:group-hover:text-rose-300 transition-colors line-clamp-2">
        {issue.title}
      </h4>

      {/* Delay Cause */}
      {issue.status === 'blocked' && issue.delay_cause && (
        <div className="mt-2.5 px-2.5 py-2 bg-amber-50/70 dark:bg-amber-950/30 rounded-lg text-xs text-amber-900 dark:text-amber-300 border border-amber-200/70 dark:border-amber-900/50 flex items-start gap-1.5">
          <AlertCircle size={13} className="shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
          <span className="line-clamp-2 leading-relaxed">{issue.delay_cause}</span>
        </div>
      )}

      {/* Dependency Callouts */}
      {deps.activeBlockersCount > 0 && (
        <div
          className="mt-2.5 px-2.5 py-1.5 bg-rose-50/80 dark:bg-rose-950/35 rounded-lg border border-rose-200/80 dark:border-rose-900/50 text-[11px] text-rose-800 dark:text-rose-300 font-medium flex items-center gap-1.5"
          title={`Blocked by: ${deps.blockedBy.filter((b) => b.isBlockerActive).map((b) => b.targetIssue.title).join(', ')}`}
        >
          <Lock size={11} className="shrink-0 text-rose-600 dark:text-rose-400" />
          <span className="truncate">
            Blocked by:{' '}
            {deps.blockedBy
              .filter((b) => b.isBlockerActive)
              .map((b) => b.targetIssue.title)
              .join(', ')}
          </span>
        </div>
      )}

      {deps.hasBlockersResolved && (
        <div className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
          <CheckCircle2 size={12} className="shrink-0" />
          <span>Prerequisites resolved</span>
        </div>
      )}

      {deps.blocks.length > 0 && (
        <div
          className="mt-2 text-[11px] text-amber-800 dark:text-amber-400 font-medium flex items-center gap-1.5"
          title={`Blocks: ${deps.blocks.map((b) => b.targetIssue.title).join(', ')}`}
        >
          <ArrowRight size={11} className="shrink-0" />
          <span className="truncate">
            Blocks: {deps.blocks.map((b) => b.targetIssue.title).join(', ')}
          </span>
        </div>
      )}

      {/* Card Footer: Assignee, Pending Duration & Assignment Timestamp */}
      <div className="mt-3.5 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {issue.assigneeName ? (
              <Avatar name={issue.assigneeName} src={issue.assigneePhoto} size="sm" />
            ) : (
              <div
                className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 border-dashed flex items-center justify-center text-slate-400 dark:text-slate-500 text-[11px] shrink-0"
                title="Unassigned"
              >
                ?
              </div>
            )}
            <span className="text-xs text-slate-700 dark:text-slate-300 font-medium truncate">
              {issue.assigneeName || 'Unassigned'}
            </span>
          </div>

          {pendingInfo && (
            <span
              className={clsx(
                'inline-flex items-center gap-1 text-[11px] font-medium tabular-nums shrink-0',
                pendingInfo.hours >= 72
                  ? 'text-rose-700 dark:text-rose-400 font-semibold'
                  : pendingInfo.hours >= 24
                    ? 'text-amber-700 dark:text-amber-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
              )}
              title={`Pending since ${format(new Date(referenceTimestamp), 'PPpp')}`}
            >
              <Clock size={11} className="shrink-0" />
              {pendingInfo.label}
            </span>
          )}
        </div>

        {formattedTimestamp && (
          <div
            className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums min-w-0"
            title={`${isAssigned ? 'Assigned' : 'Created'}: ${format(new Date(referenceTimestamp), 'PPpp')}`}
          >
            <CalendarClock size={12} className="shrink-0 text-slate-400 dark:text-slate-500" />
            <span className="truncate">
              {isAssigned ? 'Assigned' : 'Created'} {formattedTimestamp}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const DraggableIssue: React.FC<{
  issue: Issue;
  allIssues?: Issue[];
  onEditIssue: (i: Issue) => void;
  nowMs: number;
}> = ({ issue, allIssues = [], onEditIssue, nowMs }) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: issue.id,
    data: issue,
  });

  if (isDragging) {
    return (
      <div
        className="opacity-40 bg-slate-100/80 dark:bg-slate-800/60 p-4 rounded-xl border border-dashed border-slate-400 dark:border-slate-600 h-[126px]"
        ref={setNodeRef}
      />
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className="touch-none"
    >
      <IssueCard
        issue={issue}
        allIssues={allIssues}
        onClick={() => onEditIssue(issue)}
        nowMs={nowMs}
      />
    </motion.div>
  );
};

function DroppableColumn({
  id,
  column,
  issues,
  allIssues = [],
  swimlaneBy,
  swimlaneGroup,
  onEditIssue,
  nowMs,
}: {
  id: string;
  column: (typeof COLUMNS)[number];
  issues: Issue[];
  allIssues?: Issue[];
  swimlaneBy: 'none' | 'assignee' | 'priority';
  swimlaneGroup: { id: string; title: string; issues: Issue[] };
  onEditIssue: (i: Issue) => void;
  nowMs: number;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id,
    data: { status: column.id, swimlaneBy, swimlaneGroupId: swimlaneGroup.id },
  });

  const Icon = column.icon;

  return (
    <div
      className={clsx(
        'w-[292px] lg:w-[312px] flex flex-col rounded-xl border shrink-0 transition-colors duration-150',
        swimlaneBy === 'none' && 'max-h-full',
        isOver
          ? 'border-tawny-port/60 bg-tawny-port/[0.04] dark:bg-tawny-port/10'
          : 'border-slate-200/90 dark:border-slate-800 bg-slate-100/60 dark:bg-[#0F172A]/70'
      )}
    >
      {swimlaneBy === 'none' && (
        <div className="px-4 py-3.5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 shrink-0 rounded-t-xl sticky top-0 z-10 bg-slate-100/90 dark:bg-[#0F172A]/95 backdrop-blur-sm">
          <div className="flex items-center gap-2 min-w-0">
            <Icon size={16} className={clsx(column.color, 'shrink-0')} />
            <h3 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
              {column.label}
            </h3>
          </div>
          <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {issues.length}
          </span>
        </div>
      )}

      <div
        ref={setNodeRef}
        className={clsx(
          'p-3 space-y-3',
          swimlaneBy === 'none'
            ? 'flex-1 overflow-y-auto smooth-scroll overscroll-y-contain'
            : 'min-h-[120px]'
        )}
      >
        {issues.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-lg border border-dashed border-slate-200/80 dark:border-slate-800/80">
            <p className="text-xs text-slate-400 dark:text-slate-500">
              {isOver ? 'Drop item here' : 'No items in this stage'}
            </p>
          </div>
        ) : (
          issues.map((issue: Issue) => (
            <DraggableIssue
              key={issue.id}
              issue={issue}
              allIssues={allIssues}
              onEditIssue={onEditIssue}
              nowMs={nowMs}
            />
          ))
        )}
      </div>
    </div>
  );
}

export const Board: React.FC<BoardProps> = ({
  issues,
  allIssues = [],
  onUpdateStatus,
  onUpdateIssueField,
  onEditIssue,
}) => {
  const [swimlaneBy, setSwimlaneBy] = useState<'none' | 'assignee' | 'priority'>('none');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const groupedIssues = useMemo(() => {
    if (swimlaneBy === 'none') {
      return [{ id: 'all', title: 'All Issues', issues }];
    }
    if (swimlaneBy === 'assignee') {
      const unassigned = issues.filter((i) => !i.assigneeUid);
      const assignees = new Map<string, { id: string; title: string; issues: Issue[] }>();
      issues.forEach((i) => {
        if (i.assigneeUid) {
          if (!assignees.has(i.assigneeUid)) {
            assignees.set(i.assigneeUid, {
              id: i.assigneeUid,
              title: i.assigneeName || 'Unknown',
              issues: [],
            });
          }
          assignees.get(i.assigneeUid)!.issues.push(i);
        }
      });
      const result = Array.from(assignees.values());
      if (unassigned.length > 0) result.push({ id: 'unassigned', title: 'Unassigned', issues: unassigned });
      return result;
    }
    if (swimlaneBy === 'priority') {
      const priorities = ['critical', 'high', 'medium', 'low'];
      return priorities
        .map((p) => ({
          id: p,
          title: p.charAt(0).toUpperCase() + p.slice(1),
          issues: issues.filter((i) => i.priority === p),
        }))
        .filter((group) => group.issues.length > 0);
    }
    return [];
  }, [issues, swimlaneBy]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  );

  const [activeIssue, setActiveIssue] = useState<Issue | null>(null);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const issue = issues.find((i) => i.id === active.id);
    if (issue) setActiveIssue(issue);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveIssue(null);
    const { active, over } = event;
    if (!over) return;

    const issueId = active.id as string;
    const dropData = over.data.current as
      | { status: IssueStatus; swimlaneBy: string; swimlaneGroupId: string }
      | undefined;

    if (!dropData) return;

    const updates: Partial<Issue> = {};
    const issue = issues.find((i) => i.id === issueId);
    if (!issue) return;

    if (issue.status !== dropData.status) {
      if (onUpdateIssueField) {
        updates.status = dropData.status;
      } else {
        onUpdateStatus(issueId, dropData.status);
      }
    }

    if (dropData.swimlaneBy === 'assignee' && onUpdateIssueField) {
      const newAssigneeUid = dropData.swimlaneGroupId === 'unassigned' ? null : dropData.swimlaneGroupId;
      if (issue.assigneeUid !== newAssigneeUid) {
        updates.assigneeUid = newAssigneeUid;
        if (newAssigneeUid === null) {
          updates.assigneeName = null;
          updates.assigneePhoto = null;
        } else {
          const targetIssue = issues.find((i) => i.assigneeUid === newAssigneeUid);
          if (targetIssue) {
            updates.assigneeName = targetIssue.assigneeName;
            updates.assigneePhoto = targetIssue.assigneePhoto;
          }
        }
      }
    } else if (dropData.swimlaneBy === 'priority' && onUpdateIssueField) {
      if (issue.priority !== dropData.swimlaneGroupId) {
        updates.priority = dropData.swimlaneGroupId as Issue['priority'];
      }
    }

    if (Object.keys(updates).length > 0 && onUpdateIssueField) {
      onUpdateIssueField(issueId, updates);
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="p-4 sm:p-6 lg:p-8 h-full flex flex-col">
        <div className="mb-5 flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Kanban Board
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Drag cards across stages to update workflow status in real time.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mr-1">
              <LayoutGrid size={14} />
              <span>Swimlanes</span>
            </span>
            <div
              role="group"
              aria-label="Group board by swimlane"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              {(
                [
                  { id: 'none', label: 'None' },
                  { id: 'assignee', label: 'Assignee' },
                  { id: 'priority', label: 'Priority' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setSwimlaneBy(option.id)}
                  className={clsx(
                    'px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                    swimlaneBy === option.id
                      ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className={clsx(
            'flex-1 overflow-auto smooth-scroll overscroll-x-contain -mx-4 px-4 lg:mx-0 lg:px-0',
            swimlaneBy !== 'none' && 'pb-8'
          )}
        >
          <div
            className={clsx(
              'min-w-max flex flex-col pb-4 gap-6',
              swimlaneBy === 'none' ? 'h-full' : 'min-h-full'
            )}
          >
            {swimlaneBy !== 'none' && (
              <div className="flex gap-4 sticky top-0 z-20 bg-[#F8FAFC]/95 dark:bg-[#0B1120]/95 backdrop-blur-sm pt-2 pb-2 -mt-2 transform-gpu">
                {COLUMNS.map((column) => {
                  const Icon = column.icon;
                  return (
                    <div
                      key={column.id}
                      className="w-[292px] lg:w-[312px] flex items-center gap-2 px-4 py-3 bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800"
                    >
                      <Icon size={16} className={column.color} />
                      <h3 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {column.label}
                      </h3>
                    </div>
                  );
                })}
              </div>
            )}

            {groupedIssues.map((group) => (
              <div
                key={group.id}
                className={clsx('flex flex-col gap-3', swimlaneBy === 'none' ? 'h-full' : 'shrink-0')}
              >
                {swimlaneBy !== 'none' && (
                  <div className="sticky left-0 w-max pb-1.5 border-b border-slate-200 dark:border-slate-800 mt-2 z-10 flex items-baseline gap-2">
                    <h3 className="font-display font-semibold text-sm text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                      {group.title}
                    </h3>
                    <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      {group.issues.length}
                    </span>
                  </div>
                )}

                <div className={clsx('flex gap-4', swimlaneBy === 'none' ? 'h-full' : 'shrink-0')}>
                  {COLUMNS.map((column) => {
                    const columnIssues = group.issues.filter((i) => i.status === column.id);
                    return (
                      <DroppableColumn
                        key={`${group.id}-${column.id}`}
                        id={`${group.id}-${column.id}`}
                        column={column}
                        issues={columnIssues}
                        allIssues={allIssues.length > 0 ? allIssues : issues}
                        swimlaneBy={swimlaneBy}
                        swimlaneGroup={group}
                        onEditIssue={onEditIssue}
                        nowMs={nowMs}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {createPortal(
        <DragOverlay>
          {activeIssue ? (
            <IssueCard
              issue={activeIssue}
              allIssues={allIssues.length > 0 ? allIssues : issues}
              isOverlay={true}
              nowMs={nowMs}
            />
          ) : null}
        </DragOverlay>,
        document.body
      )}
    </DndContext>
  );
};
