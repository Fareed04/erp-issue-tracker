import React, { useState, useEffect } from 'react';
import {
  Issue,
  CreateIssuePayload,
  IssueType,
  IssueStatus,
  IssuePriority,
  UserProfile,
  ActivityLog,
  TimeLog,
} from '../types';
import {
  X,
  Save,
  Trash2,
  User,
  Clock,
  Edit3,
  Mic,
  Link2,
  Lock,
  ArrowRight,
  CheckCircle2,
  Plus,
  Timer,
  AlertCircle,
} from 'lucide-react';
import { clsx } from 'clsx';
import * as api from '../services/api';
import { Avatar } from './Avatar';
import { AudioRecorder } from './AudioRecorder';
import { AudioPlayer } from './AudioPlayer';
import { format, formatDistanceToNow } from 'date-fns';
import { auth } from '../firebase';
import { resolveDependencies } from '../utils/dependencies';
import { formatLoggedHours, formatHoursBreakdown, roundHours } from '../utils/time';
import { IssueActivityLog, buildUnifiedActivityTimeline } from './IssueActivityLog';
import { CustomSelect } from './CustomSelect';
import { DatePicker } from './DatePicker';
import { Spinner, LoadingBar, SubmissionOverlay } from './LoadingIndicator';

interface IssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: CreateIssuePayload) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  onSelectIssue?: (issue: Issue) => void;
  issue?: Issue | null;
  userProfile?: UserProfile | null;
  allIssues?: Issue[];
  defaultType?: IssueType;
}

function formatDueDateDisplay(dueDate?: string | null): string {
  if (!dueDate) return 'None';
  const parsed = new Date(`${dueDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dueDate;
  return format(parsed, 'MMM d, yyyy');
}

export const IssueModal: React.FC<IssueModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  onSelectIssue,
  issue,
  userProfile,
  allIssues = [],
  defaultType,
}) => {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [comments, setComments] = useState<any[]>([]);
  const [timeLogs, setTimeLogs] = useState<TimeLog[]>([]);
  const [logHoursInput, setLogHoursInput] = useState('');
  const [logNoteInput, setLogNoteInput] = useState('');
  const [logDateInput, setLogDateInput] = useState(() => new Date().toISOString().split('T')[0]);
  const [isLoggingTime, setIsLoggingTime] = useState(false);
  const [deletingTimeLogId, setDeletingTimeLogId] = useState<string | null>(null);
  const [timeLogError, setTimeLogError] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<'save' | 'draft' | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'time' | 'activity' | 'comments'>('details');
  const [isEditing, setIsEditing] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = React.useRef<any>(null);
  const [formData, setFormData] = useState<any>({
    title: '',
    description: '',
    type: 'task',
    status: 'todo',
    priority: 'medium',
    assigneeUid: '',
    assigneeName: '',
    assigneePhoto: '',
    delay_cause: '',
    dueDate: '',
    links: [],
    voiceNoteUrl: '',
  });

  useEffect(() => {
    const loadUsers = async () => {
      try {
        const profiles = await api.getAllUserProfiles();
        setUsers(profiles);
      } catch (err) {
        console.error('Failed to load users', err);
      }
    };
    if (isOpen) loadUsers();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showDeleteConfirm) {
          setShowDeleteConfirm(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showDeleteConfirm, onClose]);

  useEffect(() => {
    if (isOpen && issue) {
      const unsubscribeActivities = api.subscribeToIssueActivities(issue.id, (data) => {
        setActivities(data);
      });
      const unsubscribeComments = api.subscribeToComments(issue.id, (data) => {
        setComments(data);
      });
      const unsubscribeTimeLogs = api.subscribeToTimeLogs(issue.id, (data) => {
        setTimeLogs(data);
      });
      return () => {
        unsubscribeActivities();
        unsubscribeComments();
        unsubscribeTimeLogs();
      };
    } else {
      setActivities([]);
      setComments([]);
      setTimeLogs([]);
    }
  }, [isOpen, issue?.id]);

  useEffect(() => {
    if (issue) {
      setFormData({
        title: issue.title,
        description: issue.description || '',
        type: issue.type,
        status: issue.status,
        priority: issue.priority,
        assigneeUid: issue.assigneeUid || '',
        assigneeName: issue.assigneeName || '',
        assigneePhoto: issue.assigneePhoto || '',
        delay_cause: issue.delay_cause || '',
        dueDate: issue.dueDate || '',
        links: issue.links || [],
        voiceNoteUrl: issue.voiceNoteUrl || '',
      });
      setIsEditing(false);
    } else {
      setFormData({
        title: '',
        description: '',
        type: defaultType || 'task',
        status: 'todo',
        priority: 'medium',
        assigneeUid: '',
        assigneeName: '',
        assigneePhoto: '',
        delay_cause: '',
        dueDate: '',
        links: [],
        voiceNoteUrl: '',
      });
      setActiveTab('details');
      setIsEditing(true);
    }
    setLogHoursInput('');
    setLogNoteInput('');
    setLogDateInput(new Date().toISOString().split('T')[0]);
    setTimeLogError(null);
    setSpeechError(null);
    setShowDeleteConfirm(false);
    setSubmittingAction(null);
    setIsDeleting(false);
    setDeletingTimeLogId(null);
  }, [issue?.id, isOpen, defaultType]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!isOpen) return null;

  const toggleListening = () => {
    setSpeechError(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setSpeechError('Voice dictation is not supported in this browser. Use a Chromium or Safari browser to dictate.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event: any) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }

      if (finalTranscript) {
        setFormData((prev: any) => ({
          ...prev,
          description: prev.description
            ? prev.description + ' ' + finalTranscript.trim()
            : finalTranscript.trim(),
        }));
      }
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error', event.error);
      setSpeechError('Microphone dictation stopped unexpectedly. Check browser microphone permissions.');
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
    setIsListening(true);
    recognitionRef.current = recognition;
  };

  const handleAssigneeChange = (uid: string) => {
    const selectedUser = users.find((u) => u.uid === uid);
    if (selectedUser) {
      setFormData({
        ...formData,
        assigneeUid: selectedUser.uid,
        assigneeName: selectedUser.displayName,
        assigneePhoto: selectedUser.photoURL,
      });
    } else {
      setFormData({
        ...formData,
        assigneeUid: '',
        assigneeName: '',
        assigneePhoto: '',
      });
    }
  };

  const isMutatingModal = submittingAction !== null || isDeleting;

  const itemTypeLabel =
    formData.type === 'bug' ? 'Bug' : formData.type === 'task' ? 'Task' : 'Issue';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMutatingModal) return;
    const payload = {
      ...formData,
      links: formData.links ? formData.links.filter((l: any) => l.targetIssueId) : [],
    };
    setSubmittingAction('save');
    try {
      await onSave(payload);
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSaveDraft = async () => {
    if (isMutatingModal) return;
    const form = document.getElementById('issue-form') as HTMLFormElement;
    if (form && form.checkValidity()) {
      const payload = {
        ...formData,
        status: 'draft',
        links: formData.links ? formData.links.filter((l: any) => l.targetIssueId) : [],
      };
      setSubmittingAction('draft');
      try {
        await onSave(payload);
      } finally {
        setSubmittingAction(null);
      }
    } else if (form) {
      form.reportValidity();
    }
  };

  const handleDelete = async () => {
    if (!issue || !onDelete || isMutatingModal) return;
    setIsDeleting(true);
    try {
      await onDelete(issue.id);
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePostComment = async () => {
    if (!issue || !newComment.trim() || isPostingComment) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setIsPostingComment(true);
    try {
      await api.addComment(issue.id, currentUser, newComment.trim());
      setNewComment('');
    } finally {
      setIsPostingComment(false);
    }
  };

  const canDelete = userProfile?.role === 'Admin';
  const canEdit =
    !issue ||
    userProfile?.role === 'Admin' ||
    userProfile?.role === 'Manager' ||
    (issue && (userProfile?.uid === issue.assigneeUid || userProfile?.uid === issue.reporterUid));

  const totalLoggedHours =
    timeLogs.length > 0
      ? roundHours(timeLogs.reduce((sum, entry) => sum + Number(entry.hours || 0), 0))
      : roundHours(issue?.totalLoggedHours ?? 0);

  const activityEventCount = buildUnifiedActivityTimeline(activities, comments).length;

  const handleAddTimeLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issue) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    const parsedHours = parseFloat(logHoursInput);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      setTimeLogError('Please enter a valid number of hours greater than 0.');
      return;
    }
    if (parsedHours > 1000) {
      setTimeLogError('A single time entry cannot exceed 1000 hours.');
      return;
    }

    setIsLoggingTime(true);
    setTimeLogError(null);
    try {
      await api.logTime(issue.id, currentUser, parsedHours, logNoteInput, logDateInput);
      setLogHoursInput('');
      setLogNoteInput('');
    } catch (err: any) {
      console.error('Failed to log time', err);
      setTimeLogError(err?.message || 'Failed to log time. Please try again.');
    } finally {
      setIsLoggingTime(false);
    }
  };

  const handleQuickHourPreset = (preset: number) => {
    const current = parseFloat(logHoursInput);
    const next = Number.isFinite(current) && current > 0 ? roundHours(current + preset) : preset;
    setLogHoursInput(String(next));
    setTimeLogError(null);
  };

  const handleDeleteTimeLogEntry = async (timeLogId: string) => {
    if (!issue || deletingTimeLogId) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setDeletingTimeLogId(timeLogId);
    try {
      await api.deleteTimeLog(issue.id, timeLogId, currentUser);
    } catch (err) {
      console.error('Failed to delete time log', err);
      setTimeLogError('Failed to remove time entry.');
    } finally {
      setDeletingTimeLogId(null);
    }
  };

  const inputBaseClass =
    'w-full px-3.5 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-tawny-port/20 focus:border-tawny-port outline-none transition-colors bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 placeholder:text-slate-400';

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 sm:backdrop-blur-xs z-50 flex items-center justify-center p-4"
      onClick={() => {
        if (!showDeleteConfirm && !isMutatingModal) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-modal-title"
        aria-busy={isMutatingModal}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-[#111827] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] relative"
      >
        <LoadingBar
          isLoading={isMutatingModal || isPostingComment || isLoggingTime}
          className="absolute top-0 left-0 right-0 z-[70]"
          label="Processing request"
        />

        <SubmissionOverlay
          visible={submittingAction !== null}
          title={
            submittingAction === 'draft'
              ? `Saving ${itemTypeLabel} Draft...`
              : issue
                ? `Updating ${itemTypeLabel}...`
                : `Submitting ${itemTypeLabel}...`
          }
          subtitle={
            issue
              ? 'Applying updates and recording activity...'
              : 'Creating record and notifying assignees...'
          }
        />

        {/* Delete Confirmation Overlay */}
        {showDeleteConfirm && (
          <div className="absolute inset-0 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs z-[60] flex items-center justify-center p-8 text-center">
            <div className="max-w-sm">
              <div className="w-14 h-14 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-2xl border border-rose-200/80 dark:border-rose-900/60 flex items-center justify-center mx-auto mb-4">
                {isDeleting ? <Spinner size="md" /> : <Trash2 size={24} />}
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-2">
                {isDeleting ? 'Deleting issue...' : 'Delete this issue?'}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-7 leading-relaxed">
                This permanently removes{' '}
                <span className="font-semibold text-slate-900 dark:text-white">
                  "{issue?.title}"
                </span>{' '}
                and its linked comments, logs, and activity history.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-rose-600 hover:bg-rose-700 disabled:opacity-70 disabled:cursor-not-allowed text-white rounded-lg font-semibold transition-colors whitespace-nowrap"
                >
                  {isDeleting && <Spinner size="xs" />}
                  <span>{isDeleting ? 'Deleting...' : 'Delete Permanently'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/70 dark:bg-[#0F172A]/80 shrink-0">
          <h2
            id="issue-modal-title"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white"
          >
            {issue ? (isEditing ? 'Edit Issue' : 'Issue Details') : 'Create New Issue'}
          </h2>
          <button
            type="button"
            disabled={isMutatingModal}
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 flex items-center justify-center hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation Tabs */}
        {issue && (
          <div
            role="tablist"
            aria-label="Issue sections"
            className="flex border-b border-slate-200 dark:border-slate-800 px-6 bg-slate-50/40 dark:bg-[#0F172A]/50 overflow-x-auto shrink-0 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'details'}
              onClick={() => setActiveTab('details')}
              className={clsx(
                'px-3.5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap',
                activeTab === 'details'
                  ? 'border-tawny-port text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              Details
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'time'}
              onClick={() => setActiveTab('time')}
              className={clsx(
                'px-3.5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap',
                activeTab === 'time'
                  ? 'border-tawny-port text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Timer size={14} className="shrink-0" />
              <span>Time Log</span>
              <span
                className={clsx(
                  'font-mono text-xs tabular-nums',
                  totalLoggedHours > 0
                    ? 'text-tawny-port dark:text-rose-300 font-semibold'
                    : 'text-slate-400 dark:text-slate-500'
                )}
              >
                {formatLoggedHours(totalLoggedHours)}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'comments'}
              onClick={() => setActiveTab('comments')}
              className={clsx(
                'px-3.5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap',
                activeTab === 'comments'
                  ? 'border-tawny-port text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <span>Comments</span>
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                {comments.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'activity'}
              onClick={() => setActiveTab('activity')}
              className={clsx(
                'px-3.5 py-3 text-sm font-medium border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap',
                activeTab === 'activity'
                  ? 'border-tawny-port text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Clock size={14} className="shrink-0" />
              <span>Activity</span>
              <span className="font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                {activityEventCount}
              </span>
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 smooth-scroll overscroll-y-contain">
          {activeTab === 'details' ? (
            !isEditing && issue ? (
              <div className="space-y-6">
                <div>
                  <h3 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                    {issue.title}
                  </h3>
                </div>

                {/* Distilled Hairline-Divided Metadata Strip (No Cards-in-Cards) */}
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 sm:gap-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800 py-3.5">
                  <div className="sm:pr-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Type
                    </dt>
                    <dd className="mt-1 text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">
                      {issue.type}
                    </dd>
                  </div>
                  <div className="sm:px-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Status
                    </dt>
                    <dd className="mt-1 text-sm font-semibold capitalize text-slate-900 dark:text-slate-100">
                      {issue.status.replace('_', ' ')}
                    </dd>
                  </div>
                  <div className="sm:px-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Priority
                    </dt>
                    <dd
                      className={clsx(
                        'mt-1 text-sm font-semibold capitalize',
                        issue.priority === 'critical'
                          ? 'text-rose-700 dark:text-rose-400'
                          : issue.priority === 'high'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-900 dark:text-slate-100'
                      )}
                    >
                      {issue.priority}
                    </dd>
                  </div>
                  <div className="sm:pl-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Due Date
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatDueDateDisplay(issue.dueDate)}
                    </dd>
                  </div>
                </dl>

                {/* Description */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Description
                  </h4>
                  {issue.description ? (
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {issue.description}
                    </p>
                  ) : (
                    <p className="text-slate-400 dark:text-slate-500 italic text-sm">
                      No description provided.
                    </p>
                  )}
                  {issue.voiceNoteUrl && (
                    <div className="mt-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                        Voice Note
                      </h4>
                      <AudioPlayer src={issue.voiceNoteUrl} />
                    </div>
                  )}
                </div>

                {/* Assignee & Logged Time Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      Assignee
                    </h4>
                    {issue.assigneeUid ? (
                      <div className="flex items-center gap-3">
                        <Avatar
                          src={issue.assigneePhoto || null}
                          name={issue.assigneeName || 'Unknown'}
                          size="sm"
                        />
                        <div>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 block">
                            {issue.assigneeName}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            Assigned{' '}
                            {format(
                              new Date(issue.assignedAt || issue.created_at),
                              'MMM d, yyyy · h:mm a'
                            )}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                        <div className="w-7 h-7 rounded-full border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center">
                          <User size={13} />
                        </div>
                        <span className="italic text-sm">Unassigned</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/80">
                    <div className="sm:text-right">
                      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                        Logged Time
                      </span>
                      <div className="flex items-baseline sm:justify-end gap-1.5 mt-0.5 tabular-nums">
                        <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                          {formatLoggedHours(totalLoggedHours)}
                        </span>
                        {totalLoggedHours > 0 && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({formatHoursBreakdown(totalLoggedHours)})
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('time')}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-tawny-port/25 bg-tawny-port/[0.06] hover:bg-tawny-port/15 text-tawny-port dark:text-rose-300 dark:border-rose-900/60 dark:bg-tawny-port/20 text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <Plus size={13} />
                      <span>Log Hours</span>
                    </button>
                  </div>
                </div>

                {/* Delay Cause */}
                {issue.status === 'blocked' && issue.delay_cause && (
                  <div className="bg-amber-50/70 dark:bg-amber-950/25 p-4 rounded-xl border border-amber-200/80 dark:border-amber-900/50">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-400 mb-1 flex items-center gap-1.5">
                      <AlertCircle size={13} />
                      Delay Cause / Blocker
                    </h4>
                    <p className="text-amber-900 dark:text-amber-200 text-sm leading-relaxed">
                      {issue.delay_cause}
                    </p>
                  </div>
                )}

                {/* Dependencies & Relationships */}
                {(() => {
                  const deps = resolveDependencies(issue, allIssues);

                  return (
                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <Link2 size={14} />
                          <span>Dependencies &amp; Relationships</span>
                          {deps.all.length > 0 && (
                            <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                              · {deps.all.length}
                            </span>
                          )}
                        </h4>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setIsEditing(true)}
                            className="text-xs text-tawny-port dark:text-rose-400 hover:underline inline-flex items-center gap-1 font-semibold whitespace-nowrap"
                          >
                            <Edit3 size={12} />
                            <span>Manage</span>
                          </button>
                        )}
                      </div>

                      {deps.activeBlockersCount > 0 && (
                        <div className="bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/50 p-3 rounded-xl flex items-start gap-2.5">
                          <Lock
                            size={15}
                            className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                          />
                          <div>
                            <span className="text-xs font-semibold text-rose-900 dark:text-rose-300">
                              Blocked by {deps.activeBlockersCount} unresolved{' '}
                              {deps.activeBlockersCount === 1 ? 'task' : 'tasks'}
                            </span>
                            <p className="text-xs text-rose-700 dark:text-rose-400/90 mt-0.5">
                              Complete the blocking items below before progressing this work.
                            </p>
                          </div>
                        </div>
                      )}

                      {deps.hasBlockersResolved && (
                        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 size={14} className="shrink-0" />
                          <span>All prerequisite blockers have been resolved.</span>
                        </div>
                      )}

                      {deps.all.length === 0 ? (
                        <div className="py-4 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No dependencies or related issues linked yet.
                          </p>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setIsEditing(true)}
                              className="mt-2 text-xs text-tawny-port dark:text-rose-300 hover:underline font-semibold inline-flex items-center gap-1"
                            >
                              <Plus size={12} /> Add Dependency
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                          {deps.blockedBy.map((dep) => {
                            const target = dep.targetIssue;
                            const isDone = target.status === 'done';
                            return (
                              <button
                                key={dep.id}
                                type="button"
                                onClick={() => onSelectIssue?.(target)}
                                className="w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
                                    <span
                                      className={
                                        isDone
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : 'text-rose-700 dark:text-rose-400'
                                      }
                                    >
                                      {isDone ? 'Resolved Blocker' : 'Blocked By'}
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 capitalize font-medium">
                                      {target.status.replace('_', ' ')}
                                    </span>
                                  </div>
                                  <p
                                    className={clsx(
                                      'text-sm font-medium truncate mt-0.5',
                                      isDone
                                        ? 'line-through text-slate-400 dark:text-slate-500'
                                        : 'text-slate-900 dark:text-slate-100'
                                    )}
                                  >
                                    {target.title}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {target.assigneeName && (
                                    <Avatar
                                      src={target.assigneePhoto}
                                      name={target.assigneeName}
                                      size="sm"
                                      className="w-5 h-5 text-[10px]"
                                    />
                                  )}
                                  {onSelectIssue && (
                                    <ArrowRight size={13} className="text-slate-400" />
                                  )}
                                </div>
                              </button>
                            );
                          })}

                          {deps.blocks.map((dep) => {
                            const target = dep.targetIssue;
                            return (
                              <button
                                key={dep.id}
                                type="button"
                                onClick={() => onSelectIssue?.(target)}
                                className="w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
                                    <span className="text-amber-700 dark:text-amber-400">
                                      Blocks
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 capitalize font-medium">
                                      {target.status.replace('_', ' ')}
                                    </span>
                                  </div>
                                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                                    {target.title}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {target.assigneeName && (
                                    <Avatar
                                      src={target.assigneePhoto}
                                      name={target.assigneeName}
                                      size="sm"
                                      className="w-5 h-5 text-[10px]"
                                    />
                                  )}
                                  {onSelectIssue && (
                                    <ArrowRight size={13} className="text-slate-400" />
                                  )}
                                </div>
                              </button>
                            );
                          })}

                          {deps.relatesTo.map((dep) => {
                            const target = dep.targetIssue;
                            return (
                              <button
                                key={dep.id}
                                type="button"
                                onClick={() => onSelectIssue?.(target)}
                                className="w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide">
                                    <span className="text-slate-600 dark:text-slate-300">
                                      Related
                                    </span>
                                    <span className="text-slate-300 dark:text-slate-700">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 capitalize font-medium">
                                      {target.status.replace('_', ' ')}
                                    </span>
                                  </div>
                                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                                    {target.title}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {target.assigneeName && (
                                    <Avatar
                                      src={target.assigneePhoto}
                                      name={target.assigneeName}
                                      size="sm"
                                      className="w-5 h-5 text-[10px]"
                                    />
                                  )}
                                  {onSelectIssue && (
                                    <ArrowRight size={13} className="text-slate-400" />
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Recent History Preview */}
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock size={14} />
                      <span>Recent Activity</span>
                    </h4>
                    {activities.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('activity')}
                        className="text-xs text-tawny-port dark:text-rose-400 hover:underline font-semibold"
                      >
                        View all ({activityEventCount})
                      </button>
                    )}
                  </div>
                  {activities.length === 0 ? (
                    <p className="text-xs text-slate-400 dark:text-slate-500 italic">
                      No activity recorded yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activities.slice(0, 3).map((activity) => (
                        <div key={activity.id} className="text-sm flex items-start gap-2.5">
                          <Avatar
                            src={activity.userPhoto || null}
                            name={activity.userName}
                            size="sm"
                            className="w-5 h-5 text-[10px] mt-0.5 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {activity.userName}
                              </span>
                              <span className="text-slate-400 dark:text-slate-500 tabular-nums">
                                {formatDistanceToNow(new Date(activity.timestamp), {
                                  addSuffix: true,
                                })}
                              </span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 text-xs mt-0.5">
                              {activity.details}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <form id="issue-form" onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="issue-title-input"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Title *
                  </label>
                  <input
                    id="issue-title-input"
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className={inputBaseClass}
                    placeholder="Concise summary of the task, bug, or operational issue..."
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label
                      htmlFor="issue-description-input"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                    >
                      Description
                    </label>
                    <button
                      type="button"
                      onClick={toggleListening}
                      className={clsx(
                        'inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors',
                        isListening
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      )}
                    >
                      <Mic size={13} />
                      <span>{isListening ? 'Stop Dictation' : 'Voice to Text'}</span>
                    </button>
                  </div>
                  <textarea
                    id="issue-description-input"
                    rows={4}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className={clsx(inputBaseClass, 'resize-none')}
                    placeholder="Context, reproduction steps, or acceptance criteria..."
                  />
                  {speechError && (
                    <p
                      role="alert"
                      className="mt-1.5 text-xs text-rose-700 dark:text-rose-400 font-medium"
                    >
                      {speechError}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2">
                    Voice Note (Optional)
                  </span>
                  <AudioRecorder
                    issueId={issue?.id}
                    existingAudioUrl={formData.voiceNoteUrl}
                    onUploadComplete={(url) => setFormData({ ...formData, voiceNoteUrl: url })}
                    onRemoveAudio={() => setFormData({ ...formData, voiceNoteUrl: '' })}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="issue-type-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Type
                    </label>
                    <CustomSelect
                      id="issue-type-select"
                      value={formData.type}
                      onChange={(val) =>
                        setFormData({ ...formData, type: val as IssueType })
                      }
                      variant="field"
                      ariaLabel="Issue type"
                      options={[
                        { value: 'task', label: 'Task', dotClassName: 'bg-sky-500' },
                        { value: 'bug', label: 'Bug', dotClassName: 'bg-rose-500' },
                        { value: 'issue', label: 'Issue', dotClassName: 'bg-amber-500' },
                      ]}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="issue-status-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Status
                    </label>
                    <CustomSelect
                      id="issue-status-select"
                      value={formData.status}
                      onChange={(val) =>
                        setFormData({ ...formData, status: val as IssueStatus })
                      }
                      variant="field"
                      ariaLabel="Issue status"
                      options={[
                        { value: 'draft', label: 'Draft', dotClassName: 'bg-slate-400' },
                        { value: 'todo', label: 'To Do', dotClassName: 'bg-sky-500' },
                        { value: 'in_progress', label: 'In Progress', dotClassName: 'bg-amber-500' },
                        { value: 'blocked', label: 'Blocked', dotClassName: 'bg-rose-500' },
                        { value: 'done', label: 'Done', dotClassName: 'bg-emerald-500' },
                      ]}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="issue-priority-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Priority
                    </label>
                    <CustomSelect
                      id="issue-priority-select"
                      value={formData.priority}
                      onChange={(val) =>
                        setFormData({ ...formData, priority: val as IssuePriority })
                      }
                      variant="field"
                      ariaLabel="Issue priority"
                      options={[
                        { value: 'low', label: 'Low', dotClassName: 'bg-slate-400' },
                        { value: 'medium', label: 'Medium', dotClassName: 'bg-sky-500' },
                        { value: 'high', label: 'High', dotClassName: 'bg-amber-500' },
                        { value: 'critical', label: 'Critical', dotClassName: 'bg-rose-600' },
                      ]}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="issue-assignee-select"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Assignee
                    </label>
                    <CustomSelect
                      id="issue-assignee-select"
                      value={formData.assigneeUid}
                      onChange={(val) => handleAssigneeChange(val)}
                      variant="field"
                      ariaLabel="Issue assignee"
                      options={[
                        { value: '', label: 'Unassigned' },
                        ...users.map((u) => ({
                          value: u.uid,
                          label: u.displayName,
                        })),
                      ]}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="issue-due-date"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5"
                    >
                      Due Date
                    </label>
                    <DatePicker
                      id="issue-due-date"
                      value={formData.dueDate || ''}
                      onChange={(val) => setFormData({ ...formData, dueDate: val })}
                      placeholder="Select due date..."
                      ariaLabel="Due date"
                    />
                  </div>
                </div>

                {formData.status === 'blocked' && (
                  <div className="bg-amber-50/70 dark:bg-amber-950/25 p-4 rounded-xl border border-amber-200/80 dark:border-amber-900/50">
                    <label
                      htmlFor="issue-delay-cause"
                      className="block text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-400 mb-1.5"
                    >
                      Delay Cause / Blocker Reason *
                    </label>
                    <textarea
                      id="issue-delay-cause"
                      required
                      rows={2}
                      value={formData.delay_cause || ''}
                      onChange={(e) => setFormData({ ...formData, delay_cause: e.target.value })}
                      className="w-full px-3.5 py-2 text-sm border border-amber-300/80 dark:border-amber-800/60 rounded-lg focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 outline-none resize-none bg-white dark:bg-[#0B1120] text-slate-900 dark:text-slate-100"
                      placeholder="Describe what is blocking this item..."
                    />
                  </div>
                )}

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                        Dependencies &amp; Relationships
                      </span>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Link prerequisite tasks or downstream items affected by this work.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          links: [
                            ...(formData.links || []),
                            { id: Date.now().toString(), type: 'blocked_by', targetIssueId: '' },
                          ],
                        })
                      }
                      className="text-xs text-tawny-port dark:text-rose-300 font-semibold inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-tawny-port/25 bg-tawny-port/[0.06] hover:bg-tawny-port/15 dark:bg-tawny-port/20 dark:border-rose-900/60 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus size={13} /> Add Dependency
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {formData.links && formData.links.length > 0 ? (
                      formData.links.map((link: any, index: number) => {
                        const selectedTarget = allIssues.find((i) => i.id === link.targetIssueId);
                        return (
                          <div
                            key={link.id || index}
                            className="p-3 bg-slate-50/70 dark:bg-[#0F172A]/70 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                              <div className="sm:w-40 shrink-0">
                                <CustomSelect
                                  ariaLabel="Dependency type"
                                  value={link.type === 'is_blocked_by' ? 'blocked_by' : link.type}
                                  onChange={(val) => {
                                    const newLinks = [...formData.links];
                                    newLinks[index].type = val;
                                    setFormData({ ...formData, links: newLinks });
                                  }}
                                  variant="field"
                                  className="font-medium"
                                  options={[
                                    { value: 'blocked_by', label: 'Blocked by' },
                                    { value: 'blocks', label: 'Blocks' },
                                    { value: 'relates_to', label: 'Relates to' },
                                  ]}
                                />
                              </div>

                              <div className="flex-1 min-w-0">
                                <CustomSelect
                                  ariaLabel="Target issue"
                                  value={link.targetIssueId}
                                  onChange={(val) => {
                                    const newLinks = [...formData.links];
                                    newLinks[index].targetIssueId = val;
                                    setFormData({ ...formData, links: newLinks });
                                  }}
                                  variant="field"
                                  placeholder="Select an issue..."
                                  options={[
                                    { value: '', label: 'Select an issue...' },
                                    ...allIssues
                                      .filter((i) => i.id !== issue?.id)
                                      .map((i) => ({
                                        value: i.id,
                                        label: `[${i.status.toUpperCase().replace('_', ' ')}] ${i.title}`,
                                        meta: i.assigneeName || undefined,
                                      })),
                                  ]}
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  const newLinks = formData.links.filter(
                                    (_: any, i: number) => i !== index
                                  );
                                  setFormData({ ...formData, links: newLinks });
                                }}
                                aria-label="Remove dependency"
                                className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors self-end sm:self-center"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>

                            {selectedTarget && (
                              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
                                <span
                                  className={clsx(
                                    'font-semibold capitalize',
                                    selectedTarget.status === 'done'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : 'text-amber-700 dark:text-amber-400'
                                  )}
                                >
                                  {selectedTarget.status.replace('_', ' ')}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize">{selectedTarget.priority} priority</span>
                                {selectedTarget.assigneeName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{selectedTarget.assigneeName}</span>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        <p className="text-xs text-slate-400 dark:text-slate-500">
                          No dependencies added yet.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </form>
            )
          ) : activeTab === 'time' ? (
            <div className="space-y-6">
              {/* Total Logged Summary */}
              <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Total Time Logged
                  </p>
                  <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                    <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">
                      {formatLoggedHours(totalLoggedHours)}
                    </span>
                    {totalLoggedHours > 0 && (
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        ({formatHoursBreakdown(totalLoggedHours)})
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {timeLogs.length} {timeLogs.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              {/* Log Hours Form */}
              <form
                onSubmit={handleAddTimeLog}
                className="bg-slate-50/70 dark:bg-[#0F172A]/70 rounded-xl p-4 border border-slate-200 dark:border-slate-800 space-y-4"
              >
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Log Hours Spent
                  </h3>
                  <div className="flex items-center gap-1.5">
                    {[0.25, 0.5, 1, 2].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleQuickHourPreset(preset)}
                        className="px-2 py-1 font-mono text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:border-tawny-port/40 hover:text-tawny-port dark:hover:text-rose-300 text-slate-600 dark:text-slate-300 transition-colors tabular-nums"
                      >
                        +{preset}h
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="log-hours-input"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Hours *
                    </label>
                    <input
                      id="log-hours-input"
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="1000"
                      required
                      value={logHoursInput}
                      onChange={(e) => {
                        setLogHoursInput(e.target.value);
                        if (timeLogError) setTimeLogError(null);
                      }}
                      placeholder="e.g. 1.5"
                      className={clsx(inputBaseClass, 'font-mono tabular-nums')}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="log-date-input"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      Work Date
                    </label>
                    <input
                      id="log-date-input"
                      type="date"
                      value={logDateInput}
                      onChange={(e) => setLogDateInput(e.target.value)}
                      className={inputBaseClass}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="log-note-input"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                  >
                    Note (optional)
                  </label>
                  <input
                    id="log-note-input"
                    type="text"
                    maxLength={500}
                    value={logNoteInput}
                    onChange={(e) => setLogNoteInput(e.target.value)}
                    placeholder="What did you work on?"
                    className={inputBaseClass}
                  />
                </div>

                {timeLogError && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
                    {timeLogError}
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isLoggingTime || !logHoursInput}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-tawny-port hover:bg-tawny-port/90 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    {isLoggingTime ? <Spinner size="xs" /> : <Plus size={15} />}
                    <span>{isLoggingTime ? 'Logging...' : 'Log Time'}</span>
                  </button>
                </div>
              </form>

              {/* Time Entries History */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Logged Entries
                </h3>
                {timeLogs.length === 0 ? (
                  <div className="text-center py-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <Timer className="mx-auto h-8 w-8 opacity-30 mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No hours logged yet
                    </p>
                    <p className="text-xs mt-0.5 text-slate-400">
                      Record time spent above to keep workload totals accurate.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {timeLogs.map((entry) => {
                      const canRemoveEntry =
                        auth.currentUser?.uid === entry.userId || userProfile?.role === 'Admin';
                      return (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-3 px-4 py-3 bg-white dark:bg-[#111827]"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <Avatar
                              src={entry.userPhoto || null}
                              name={entry.userName}
                              size="sm"
                              className="shrink-0 mt-0.5"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {entry.userName}
                                </span>
                                {entry.date && (
                                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                                    · {format(new Date(`${entry.date}T00:00:00`), 'MMM d, yyyy')}
                                  </span>
                                )}
                                <span
                                  className="text-slate-400 dark:text-slate-500"
                                  title={new Date(entry.timestamp).toLocaleString()}
                                >
                                  · {formatDistanceToNow(new Date(entry.timestamp), { addSuffix: true })}
                                </span>
                              </div>
                              {entry.note && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 break-words leading-relaxed">
                                  {entry.note}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-tawny-port dark:text-rose-300 tabular-nums"
                              title={formatHoursBreakdown(entry.hours)}
                            >
                              <Timer size={12} />
                              {formatLoggedHours(entry.hours)}
                            </span>
                            {canRemoveEntry && (
                              <button
                                type="button"
                                disabled={deletingTimeLogId === entry.id}
                                onClick={() => handleDeleteTimeLogEntry(entry.id)}
                                aria-label="Delete time entry"
                                className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors disabled:opacity-60"
                              >
                                {deletingTimeLogId === entry.id ? (
                                  <Spinner size="xs" className="text-rose-600 dark:text-rose-400" />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === 'activity' ? (
            <IssueActivityLog activities={activities} comments={comments} />
          ) : (
            <div className="space-y-5 flex flex-col h-full">
              <div className="flex-1 overflow-y-auto space-y-4 pr-1 smooth-scroll overscroll-y-contain">
                {comments.length === 0 ? (
                  <div className="text-center py-10 text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No comments yet
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Start a discussion or leave context for your team below.
                    </p>
                  </div>
                ) : (
                  comments.map((comment) => (
                    <div key={comment.id} className="flex gap-3">
                      <Avatar
                        src={comment.userPhoto || null}
                        name={comment.userName}
                        size="sm"
                        className="shrink-0 mt-0.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                            {comment.userName}
                          </span>
                          <span
                            className="text-xs text-slate-400 dark:text-slate-500 tabular-nums shrink-0"
                            title={new Date(comment.timestamp).toLocaleString()}
                          >
                            {formatDistanceToNow(new Date(comment.timestamp), { addSuffix: true })}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {comment.text}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 mt-auto shrink-0">
                <textarea
                  aria-label="Add a comment"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault();
                      handlePostComment();
                    }
                  }}
                  placeholder="Write a comment... (Ctrl/⌘ + Enter to post)"
                  className={clsx(inputBaseClass, 'resize-none min-h-[84px]')}
                />
                <div className="flex items-center justify-between mt-2.5">
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">
                    Tip: Press <kbd className="font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">⌘</kbd> + <kbd className="font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">Enter</kbd> to post
                  </span>
                  <button
                    type="button"
                    disabled={!newComment.trim() || isPostingComment}
                    onClick={handlePostComment}
                    className="ml-auto inline-flex items-center gap-2 px-4 py-2 bg-tawny-port hover:bg-tawny-port/90 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-semibold text-sm whitespace-nowrap"
                  >
                    {isPostingComment && <Spinner size="xs" />}
                    <span>{isPostingComment ? 'Posting...' : 'Post Comment'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]/80 flex justify-between items-center shrink-0">
          {issue && onDelete && activeTab === 'details' && isEditing && canDelete ? (
            <button
              id="delete-issue-btn"
              type="button"
              disabled={isMutatingModal}
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors text-sm font-semibold whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Trash2 size={15} />
              <span>Delete</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isMutatingModal}
              onClick={() => {
                if (isEditing && issue) setIsEditing(false);
                else onClose();
              }}
              className="px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-lg transition-colors font-medium whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {activeTab === 'details' && isEditing ? 'Cancel' : 'Close'}
            </button>
            {activeTab === 'details' && isEditing && canEdit && (
              <>
                <button
                  type="button"
                  disabled={isMutatingModal}
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors font-medium whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submittingAction === 'draft' && <Spinner size="xs" />}
                  <span>{submittingAction === 'draft' ? 'Saving Draft...' : 'Save as Draft'}</span>
                </button>
                <button
                  type="submit"
                  form="issue-form"
                  disabled={isMutatingModal}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-tawny-port hover:bg-tawny-port/90 disabled:opacity-70 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm font-semibold whitespace-nowrap"
                >
                  {submittingAction === 'save' ? <Spinner size="xs" /> : <Save size={15} />}
                  <span>
                    {submittingAction === 'save'
                      ? issue
                        ? 'Saving...'
                        : `Submitting ${itemTypeLabel}...`
                      : 'Save'}
                  </span>
                </button>
              </>
            )}
            {activeTab === 'details' && !isEditing && issue && canEdit && (
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-tawny-port hover:bg-tawny-port/90 text-white rounded-lg transition-colors text-sm font-semibold whitespace-nowrap"
              >
                <Edit3 size={15} />
                <span>Edit</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
