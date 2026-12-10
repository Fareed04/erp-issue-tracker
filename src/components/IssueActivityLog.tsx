import React, { useMemo, useState } from 'react';
import { ActivityFieldChange, ActivityLog, Comment } from '../types';
import { Avatar } from './Avatar';
import { format, formatDistanceToNow } from 'date-fns';
import { clsx } from 'clsx';
import {
  ArrowRight,
  Clock,
  Eye,
  GitCommitHorizontal,
  MessageSquare,
  PencilLine,
  PlusCircle,
  Timer,
} from 'lucide-react';

export type ActivityCategory = 'status' | 'field' | 'comment' | 'time' | 'created';
type ActivityFilter = 'all' | 'status' | 'field' | 'comment' | 'time';

export interface UnifiedActivityEntry {
  id: string;
  category: ActivityCategory;
  action: string;
  userName: string;
  userPhoto: string | null;
  details: string;
  changes?: ActivityFieldChange[];
  commentText?: string | null;
  timestamp: string;
}

interface IssueActivityLogProps {
  activities: ActivityLog[];
  comments: Comment[];
}

function classifyActivity(activity: ActivityLog): ActivityCategory {
  if (activity.action === 'created') return 'created';
  if (activity.action === 'commented') return 'comment';
  if (activity.action === 'logged_time' || activity.action === 'removed_time') return 'time';
  if (activity.action === 'status_changed') return 'status';
  if (activity.changes?.some((c) => c.field === 'status')) return 'status';
  if (/\bstatus to\b/i.test(activity.details) && !/,/.test(activity.details)) {
    return 'status';
  }
  return 'field';
}

export function buildUnifiedActivityTimeline(
  activities: ActivityLog[],
  comments: Comment[]
): UnifiedActivityEntry[] {
  const matchedCommentIds = new Set<string>();

  const entries: UnifiedActivityEntry[] = activities.map((activity) => {
    const category = classifyActivity(activity);
    let commentText = activity.commentText ?? null;

    if (category === 'comment') {
      const activityMs = new Date(activity.timestamp).getTime();
      const matchedComment = comments.find((c) => {
        if (matchedCommentIds.has(c.id)) return false;
        if (c.userId !== activity.userId) return false;
        const commentMs = new Date(c.timestamp).getTime();
        return Math.abs(activityMs - commentMs) <= 10000;
      });
      if (matchedComment) {
        matchedCommentIds.add(matchedComment.id);
        if (!commentText) {
          commentText = matchedComment.text;
        }
      }
    }

    return {
      id: `activity-${activity.id}`,
      category,
      action: activity.action,
      userName: activity.userName,
      userPhoto: activity.userPhoto,
      details: activity.details,
      changes: activity.changes,
      commentText,
      timestamp: activity.timestamp,
    };
  });

  comments.forEach((comment) => {
    if (!matchedCommentIds.has(comment.id)) {
      entries.push({
        id: `comment-${comment.id}`,
        category: 'comment',
        action: 'commented',
        userName: comment.userName,
        userPhoto: comment.userPhoto,
        details: 'Added a comment',
        commentText: comment.text,
        timestamp: comment.timestamp,
      });
    }
  });

  return entries.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

function getStatusTextClass(value?: string | null) {
  switch ((value || '').toLowerCase()) {
    case 'in progress':
      return 'text-amber-700 dark:text-amber-400';
    case 'blocked':
      return 'text-tawny-port dark:text-rose-400';
    case 'done':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-slate-700 dark:text-slate-300';
  }
}

function getCategoryMeta(category: ActivityCategory) {
  switch (category) {
    case 'status':
      return {
        label: 'Status',
        icon: GitCommitHorizontal,
        textClass: 'text-amber-700 dark:text-amber-400',
      };
    case 'comment':
      return {
        label: 'Comment',
        icon: MessageSquare,
        textClass: 'text-sky-700 dark:text-sky-400',
      };
    case 'time':
      return {
        label: 'Time Log',
        icon: Timer,
        textClass: 'text-tawny-port dark:text-rose-300',
      };
    case 'created':
      return {
        label: 'Created',
        icon: PlusCircle,
        textClass: 'text-emerald-700 dark:text-emerald-400',
      };
    default:
      return {
        label: 'Updated',
        icon: PencilLine,
        textClass: 'text-slate-500 dark:text-slate-400',
      };
  }
}

export const IssueActivityLog: React.FC<IssueActivityLogProps> = ({
  activities,
  comments,
}) => {
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const timeline = useMemo(
    () => buildUnifiedActivityTimeline(activities, comments),
    [activities, comments]
  );

  const counts = useMemo(() => {
    const result = { all: timeline.length, status: 0, field: 0, comment: 0, time: 0 };
    timeline.forEach((entry) => {
      if (entry.category === 'status') result.status++;
      else if (entry.category === 'comment') result.comment++;
      else if (entry.category === 'time') result.time++;
      else result.field++;
    });
    return result;
  }, [timeline]);

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return timeline;
    if (filter === 'field') {
      return timeline.filter((e) => e.category === 'field' || e.category === 'created');
    }
    return timeline.filter((e) => e.category === filter);
  }, [timeline, filter]);

  const filterButtons: { id: ActivityFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'status', label: 'Status', count: counts.status },
    { id: 'field', label: 'Fields', count: counts.field },
    { id: 'comment', label: 'Comments', count: counts.comment },
    ...(counts.time > 0 ? [{ id: 'time' as const, label: 'Time', count: counts.time }] : []),
  ];

  return (
    <div className="space-y-5">
      {/* Read-only summary & segmented category filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Eye size={13} className="shrink-0 text-slate-400 dark:text-slate-500" />
          <span className="font-medium text-slate-700 dark:text-slate-300">Read-only log</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {timeline.length} {timeline.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter activity log"
          className="inline-flex items-center flex-wrap gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-800"
        >
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={clsx(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap',
                  active
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-2xs font-semibold'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                )}
              >
                <span>{btn.label}</span>
                <span className="font-mono text-[11px] opacity-70 tabular-nums">
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Editorial Chronological Timeline */}
      {filteredEntries.length === 0 ? (
        <div className="text-center py-10 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
          <Clock className="mx-auto h-8 w-8 opacity-30 mb-2" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {timeline.length === 0
              ? 'No activity recorded yet'
              : 'No matching events in this category'}
          </p>
          <p className="text-xs mt-1 text-slate-400 dark:text-slate-500">
            Status changes, field updates, and comments appear here automatically.
          </p>
        </div>
      ) : (
        <div className="relative border-l border-slate-200 dark:border-slate-800 ml-3 space-y-5 pb-1">
          {filteredEntries.map((entry) => {
            const meta = getCategoryMeta(entry.category);
            const CategoryIcon = meta.icon;
            const parsedDate = new Date(entry.timestamp);
            const isValidDate = !Number.isNaN(parsedDate.getTime());

            return (
              <div key={entry.id} className="relative pl-6">
                <div className="absolute -left-[12px] top-0.5">
                  <Avatar
                    src={entry.userPhoto || null}
                    name={entry.userName}
                    size="sm"
                    className="w-6 h-6 text-[10px] ring-4 ring-white dark:ring-[#111827]"
                  />
                </div>

                <div className="space-y-1.5">
                  {/* Actor, semantic event label, and timestamp */}
                  <div className="flex items-baseline justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                        {entry.userName}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={clsx(
                          'inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-[11px]',
                          meta.textClass
                        )}
                      >
                        <CategoryIcon size={11} />
                        {meta.label}
                      </span>
                    </div>

                    {isValidDate && (
                      <div
                        className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0"
                        title={format(parsedDate, 'PPpp')}
                      >
                        <span>{formatDistanceToNow(parsedDate, { addSuffix: true })}</span>
                        <span className="hidden sm:inline">
                          {' '}· {format(parsedDate, 'MMM d, h:mm a')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Structured field/status changes */}
                  {entry.changes && entry.changes.length > 0 ? (
                    <div className="space-y-1 pt-0.5">
                      {entry.changes.map((change, idx) => (
                        <div
                          key={`${entry.id}-chg-${idx}`}
                          className="flex items-center gap-2 flex-wrap text-xs"
                        >
                          <span className="font-medium text-slate-500 dark:text-slate-400 min-w-[68px]">
                            {change.label}
                          </span>
                          {change.field === 'status' ? (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              {change.from && (
                                <>
                                  <span
                                    className={clsx(
                                      'font-medium capitalize',
                                      getStatusTextClass(change.from)
                                    )}
                                  >
                                    {change.from}
                                  </span>
                                  <ArrowRight size={11} className="text-slate-400 shrink-0" />
                                </>
                              )}
                              <span
                                className={clsx(
                                  'font-semibold capitalize',
                                  getStatusTextClass(change.to)
                                )}
                              >
                                {change.to}
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 flex-wrap text-slate-700 dark:text-slate-200">
                              {change.from !== undefined && change.from !== null && (
                                <>
                                  <span className="text-slate-400 dark:text-slate-500 line-through max-w-[200px] truncate">
                                    {change.from}
                                  </span>
                                  <ArrowRight size={11} className="text-slate-400 shrink-0" />
                                </>
                              )}
                              <span className="font-semibold text-slate-900 dark:text-slate-100 max-w-[240px] truncate">
                                {change.to || 'None'}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : entry.category === 'comment' && entry.commentText ? (
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed pt-0.5 pl-3 border-l-2 border-slate-200 dark:border-slate-700">
                      {entry.commentText}
                    </p>
                  ) : (
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {entry.details}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
