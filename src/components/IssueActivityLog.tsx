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
  // Backward compatibility for legacy logs formatted as "Updated status to '...'"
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

  // Include any comments that don't already have a corresponding activity log entry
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

const STATUS_BADGE_STYLES: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  'to do': 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700',
  'in progress': 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-900/50',
  blocked: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200 dark:border-rose-900/50',
  done: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/50',
};

function getStatusPillClass(value?: string | null) {
  if (!value) return STATUS_BADGE_STYLES['draft'];
  return STATUS_BADGE_STYLES[value.toLowerCase()] || STATUS_BADGE_STYLES['draft'];
}

function getCategoryMeta(category: ActivityCategory) {
  switch (category) {
    case 'status':
      return {
        label: 'Status Change',
        icon: GitCommitHorizontal,
        badgeClass:
          'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900/50',
        dotClass: 'bg-amber-500',
      };
    case 'comment':
      return {
        label: 'Comment',
        icon: MessageSquare,
        badgeClass:
          'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 border border-sky-200/80 dark:border-sky-900/50',
        dotClass: 'bg-sky-500',
      };
    case 'time':
      return {
        label: 'Time Log',
        icon: Timer,
        badgeClass:
          'bg-tawny-port/10 text-tawny-port dark:bg-tawny-port/25 dark:text-rose-300 border border-tawny-port/20',
        dotClass: 'bg-tawny-port',
      };
    case 'created':
      return {
        label: 'Created',
        icon: PlusCircle,
        badgeClass:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-900/50',
        dotClass: 'bg-emerald-500',
      };
    default:
      return {
        label: 'Field Update',
        icon: PencilLine,
        badgeClass:
          'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
        dotClass: 'bg-slate-400 dark:bg-slate-500',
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
    { id: 'field', label: 'Field Updates', count: counts.field },
    { id: 'comment', label: 'Comments', count: counts.comment },
    ...(counts.time > 0 ? [{ id: 'time' as const, label: 'Time', count: counts.time }] : []),
  ];

  return (
    <div className="space-y-4">
      {/* Read-only summary header & category filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-700/70">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-medium">
            <Eye size={13} className="text-slate-400 dark:text-slate-500" />
            Read-only history
          </span>
          <span>
            {timeline.length} {timeline.length === 1 ? 'event' : 'events'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={clsx(
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-tawny-port text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70'
                )}
              >
                <span>{btn.label}</span>
                <span
                  className={clsx(
                    'text-[10px] font-semibold px-1.5 py-0.2 rounded',
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                  )}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chronological Timeline */}
      {filteredEntries.length === 0 ? (
        <div className="text-center py-10 bg-slate-50/70 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-700/60 text-slate-500 dark:text-slate-400">
          <Clock className="mx-auto h-10 w-10 opacity-25 mb-2.5" />
          <p className="text-sm font-medium">
            {timeline.length === 0
              ? 'No activity recorded yet.'
              : 'No matching events in this category.'}
          </p>
          <p className="text-xs mt-1 text-slate-400 dark:text-slate-500">
            Status changes, field updates, and comments appear here automatically.
          </p>
        </div>
      ) : (
        <div className="relative border-l-2 border-slate-200 dark:border-slate-700/80 ml-3.5 space-y-4 pb-1">
          {filteredEntries.map((entry) => {
            const meta = getCategoryMeta(entry.category);
            const CategoryIcon = meta.icon;
            const parsedDate = new Date(entry.timestamp);
            const isValidDate = !Number.isNaN(parsedDate.getTime());

            return (
              <div key={entry.id} className="relative pl-7">
                <div className="absolute -left-[13px] top-1">
                  <Avatar
                    src={entry.userPhoto || null}
                    name={entry.userName}
                    size="sm"
                    className="ring-4 ring-white dark:ring-slate-800"
                  />
                </div>

                <div className="bg-slate-50/90 dark:bg-slate-900/50 rounded-xl p-3.5 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                  {/* Top row: actor, badge, timestamp */}
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                        {entry.userName}
                      </span>
                      <span
                        className={clsx(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium',
                          meta.badgeClass
                        )}
                      >
                        <CategoryIcon size={11} />
                        {meta.label}
                      </span>
                    </div>

                    {isValidDate && (
                      <div
                        className="text-right text-[11px] text-slate-500 dark:text-slate-400 shrink-0"
                        title={format(parsedDate, 'PPpp')}
                      >
                        <span className="font-medium">
                          {formatDistanceToNow(parsedDate, { addSuffix: true })}
                        </span>
                        <span className="hidden sm:inline text-slate-400 dark:text-slate-500">
                          {' '}· {format(parsedDate, 'MMM d, h:mm a')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Structured field/status changes */}
                  {entry.changes && entry.changes.length > 0 ? (
                    <div className="space-y-1.5 pt-0.5">
                      {entry.changes.map((change, idx) => (
                        <div
                          key={`${entry.id}-chg-${idx}`}
                          className="flex items-center gap-2 flex-wrap text-xs"
                        >
                          <span className="font-medium text-slate-500 dark:text-slate-400 min-w-[72px]">
                            {change.label}:
                          </span>
                          {change.field === 'status' ? (
                            <div className="inline-flex items-center gap-1.5 flex-wrap">
                              {change.from && (
                                <>
                                  <span
                                    className={clsx(
                                      'px-2 py-0.5 rounded-md border text-[11px] font-medium',
                                      getStatusPillClass(change.from)
                                    )}
                                  >
                                    {change.from}
                                  </span>
                                  <ArrowRight size={12} className="text-slate-400 shrink-0" />
                                </>
                              )}
                              <span
                                className={clsx(
                                  'px-2 py-0.5 rounded-md border text-[11px] font-semibold',
                                  getStatusPillClass(change.to)
                                )}
                              >
                                {change.to}
                              </span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 flex-wrap text-slate-700 dark:text-slate-200">
                              {change.from !== undefined && change.from !== null && (
                                <>
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400 line-through max-w-[200px] truncate">
                                    {change.from}
                                  </span>
                                  <ArrowRight size={12} className="text-slate-400 shrink-0" />
                                </>
                              )}
                              <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-medium text-slate-800 dark:text-slate-100 max-w-[240px] truncate">
                                {change.to || 'None'}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : entry.category === 'comment' && entry.commentText ? (
                    <div className="bg-white dark:bg-slate-800/80 rounded-lg p-3 border border-slate-200/80 dark:border-slate-700/70 text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                      {entry.commentText}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-600 dark:text-slate-300">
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
