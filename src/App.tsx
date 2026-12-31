/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { clsx } from 'clsx';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { Board } from './components/Board';
import { IssueList } from './components/IssueList';
import { IssueModal } from './components/IssueModal';
import { Issue, CreateIssuePayload, IssueStatus, FilterOptions, BulkUpdatePayload, IssueType } from './types';
import * as api from './services/api';
import { Plus, Menu, Download, Keyboard } from 'lucide-react';
import * as XLSX from 'xlsx';
import { FilterBar } from './components/FilterBar';
import { NotificationCenter } from './components/NotificationCenter';
import { ThemeToggle } from './components/ThemeToggle';
import { UsersManagement } from './components/UsersManagement';
import { DatabaseExplorer } from './components/DatabaseExplorer';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ToastContainer, ToastMessage } from './components/ToastContainer';
import { SkeletonLoader } from './components/SkeletonLoader';
import { Spinner, LoadingBar } from './components/LoadingIndicator';

import { auth } from './firebase';
import { useAuthState } from 'react-firebase-hooks/auth';
import { Auth } from './components/Auth';

import { TutorialGuide } from './components/TutorialGuide';
import { UserProfile } from './types';
import { initSmoothScrolling } from './utils/smoothScroll';

const initialFilters: FilterOptions = {
  search: '',
  assignee: '',
  reporter: '',
  status: '',
  priority: '',
  type: '',
  startDate: '',
  endDate: '',
};

export default function App() {
  const [user, authLoading] = useAuthState(auth);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [currentView, setCurrentView] = useState<'dashboard' | 'board' | 'list' | 'users' | 'database'>('dashboard');
  const [issues, setIssues] = useState<Issue[]>([]);
  const [filters, setFilters] = useState<FilterOptions>(initialFilters);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<Issue | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [defaultNewIssueType, setDefaultNewIssueType] = useState<IssueType | undefined>(undefined);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingMutations, setPendingMutations] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  const trackMutation = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setPendingMutations((c) => c + 1);
    try {
      return await fn();
    } finally {
      setPendingMutations((c) => Math.max(0, c - 1));
    }
  }, []);

  const [isFilterBarCollapsed, setIsFilterBarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('erp-filterbar-collapsed');
      if (saved !== null) return saved === 'true';
    } catch {
      // Ignore storage errors
    }
    return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  });
  const currentViewRef = useRef(currentView);

  useEffect(() => {
    currentViewRef.current = currentView;
  }, [currentView]);

  const toggleFilterBarCollapsed = useCallback(() => {
    setIsFilterBarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('erp-filterbar-collapsed', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const cleanupSmoothScroll = initSmoothScrolling();
    return cleanupSmoothScroll;
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Don't trigger if user is typing in an input, textarea, select, or contenteditable
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable ||
        (target?.getAttribute('role') === 'combobox' && target.getAttribute('aria-expanded') === 'true') ||
        Boolean(target?.closest('[role="listbox"]'))
      ) {
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      } else if (e.key === 'n') {
        e.preventDefault();
        setIsShortcutsOpen(false);
        setEditingIssue(null);
        setIsModalOpen(true);
      } else if (e.key === '/') {
        e.preventDefault();
        setIsShortcutsOpen(false);
        const searchInput = document.getElementById('search-issues-input');
        if (searchInput) {
          searchInput.focus();
        } else {
          setIsFilterBarCollapsed(false);
          if (currentViewRef.current !== 'dashboard' && currentViewRef.current !== 'list') {
            setCurrentView('list');
          }
          window.requestAnimationFrame(() => {
            window.setTimeout(() => {
              document.getElementById('search-issues-input')?.focus();
            }, 60);
          });
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (user) {
      api.getUserProfile(user.uid).then(profile => {
        setUserProfile(profile);
      });
      const unsubscribe = api.subscribeToIssues((data) => {
        setIssues(data);
        setIsLoading(false);
      });
      return () => unsubscribe();
    } else {
      setIssues([]);
      setIsLoading(false);
      setUserProfile(null);
    }
  }, [user]);

  const handleTutorialNext = async () => {
    if (!userProfile) return;
    const nextStep = (userProfile.tutorialStep || 0) + 1;
    const isFinished = nextStep >= 6;
    
    const updatedProfile = {
      ...userProfile,
      tutorialStep: nextStep,
      tutorialCompleted: isFinished
    };
    
    setUserProfile(updatedProfile);
    await api.updateUserProfile(updatedProfile);
  };

  const handleTutorialSkip = async () => {
    if (!userProfile) return;
    const updatedProfile = {
      ...userProfile,
      tutorialCompleted: true
    };
    setUserProfile(updatedProfile);
    await api.updateUserProfile(updatedProfile);
  };

  const issuesRef = React.useRef(issues);
  useEffect(() => {
    issuesRef.current = issues;
  }, [issues]);

  // Deadline checker
  useEffect(() => {
    if (!user || issues.length === 0 || !userProfile) return;
    
    const checkDeadlines = async () => {
      if (userProfile?.preferences?.notifyOnDeadline === false) return;

      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      
      const currentIssues = issuesRef.current;

      // Use a standard for loop to avoid parallel race conditions with writes
      for (const issue of currentIssues) {
        if (issue.assigneeUid === user.uid && issue.dueDate && !issue.deadlineNotified && issue.status !== 'done') {
          const dueDate = new Date(issue.dueDate);
          if (dueDate <= tomorrow && dueDate >= now) {
            try {
              await api.createNotification(user.uid, {
                title: 'Approaching Deadline',
                message: `Task "${issue.title}" is due soon (${dueDate.toLocaleDateString()})`,
                type: 'warning',
                linkToIssueId: issue.id,
              });

              // Send deadline reminder email
              const recipientEmail = userProfile.notificationEmail || userProfile.email;
              const emailEnabled = userProfile.preferences?.emailNotificationsEnabled !== false;
              const emailOnDeadline = userProfile.preferences?.emailOnDeadline !== false;
              if (recipientEmail && emailEnabled && emailOnDeadline) {
                api.sendEmail({
                  to: recipientEmail,
                  recipientName: userProfile.displayName,
                  subject: `[TaskFlow] Reminder: Deadline approaching for "${issue.title}"`,
                  type: 'deadline',
                  issueId: issue.id,
                  issueTitle: issue.title,
                  details: {
                    actionText: `Task "${issue.title}" has an approaching deadline (${dueDate.toLocaleDateString()}).`,
                    taskTitle: issue.title,
                    priority: issue.priority,
                    status: issue.status,
                    dueDate: issue.dueDate || undefined,
                    description: issue.description || undefined,
                    actorName: 'TaskFlow Reminder',
                  },
                }).catch(e => console.error('Failed to send deadline email:', e));
              }

              // Mark as notified
              await api.updateIssue(issue.id, { deadlineNotified: true }, null);
            } catch (err) {
              console.error('Failed to process deadline notification', err);
            }
          }
        }
      }
    };

    // Run once after initial setup
    const timeout = setTimeout(() => {
      checkDeadlines();
    }, 5000);
    
    // Check periodically
    const interval = setInterval(checkDeadlines, 60 * 60 * 1000);
    
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, [user?.uid, userProfile?.preferences?.notifyOnDeadline]); // only run when user changes, use ref for issues to avoid re-triggering and stale closures


  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const addNotification = (message: string, type: 'success' | 'error' | 'info' | 'warning') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const filteredIssues = useMemo(() => {
    const searchLower = filters.search.trim().toLowerCase();
    const assigneeLower = filters.assignee.toLowerCase();
    const reporterLower = filters.reporter.toLowerCase();
    const startMs = filters.startDate ? new Date(filters.startDate).getTime() : null;
    const endMs = filters.endDate ? new Date(filters.endDate).setHours(23, 59, 59, 999) : null;

    return issues.filter((issue) => {
      if (searchLower) {
        const matchesTitle = issue.title.toLowerCase().includes(searchLower);
        const matchesDesc = issue.description?.toLowerCase().includes(searchLower) ?? false;
        if (!matchesTitle && !matchesDesc) return false;
      }

      if (assigneeLower && !(issue.assigneeName?.toLowerCase().includes(assigneeLower) ?? false)) {
        return false;
      }

      if (reporterLower && !(issue.reporterName?.toLowerCase().includes(reporterLower) ?? false)) {
        return false;
      }

      if (filters.status && issue.status !== filters.status) return false;
      if (filters.priority && issue.priority !== filters.priority) return false;
      if (filters.type && issue.type !== filters.type) return false;

      if (startMs !== null || endMs !== null) {
        const issueDate = new Date(issue.created_at).getTime();
        if (startMs !== null && issueDate < startMs) return false;
        if (endMs !== null && issueDate > endMs) return false;
      }

      return true;
    });
  }, [issues, filters]);

  const sidebarIssueCounts = useMemo(
    () => ({
      total: issues.length,
      open: issues.filter((i) => i.status !== 'done').length,
      blocked: issues.filter((i) => i.status === 'blocked').length,
    }),
    [issues]
  );

  const hasActiveFilters = useMemo(
    () => Object.values(filters).some((v) => Boolean(v)),
    [filters]
  );

  const handleClearFilters = useCallback(() => setFilters(initialFilters), []);

  const handleDrillDownToIssues = useCallback((partialFilters: Partial<FilterOptions>) => {
    setFilters({
      ...initialFilters,
      ...partialFilters,
    });
    setCurrentView('list');
  }, []);

  const handleExportToExcel = () => {
    if (isExporting) return;
    setIsExporting(true);
    window.setTimeout(() => {
      try {
        const exportData = filteredIssues.map(issue => ({
          ID: issue.id,
          Title: issue.title,
          Type: issue.type,
          Status: issue.status.replace('_', ' '),
          Priority: issue.priority,
          Assignee: issue.assigneeName || 'Unassigned',
          Reporter: issue.reporterName || 'N/A',
          'Logged Hours': issue.totalLoggedHours ?? 0,
          'Delay Cause': issue.delay_cause || 'N/A',
          'Created At': new Date(issue.created_at).toLocaleString(),
          'Updated At': new Date(issue.updated_at).toLocaleString(),
          Description: issue.description || ''
        }));

        const worksheet = XLSX.utils.json_to_sheet(exportData);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Issues");
        XLSX.writeFile(workbook, `ERP_Issues_Export_${new Date().toISOString().split('T')[0]}.xlsx`);
        addNotification('Issues exported to Excel successfully.', 'success');
      } catch (err) {
        console.error('Failed to export Excel', err);
        addNotification('Failed to export issues.', 'error');
      } finally {
        setIsExporting(false);
      }
    }, 120);
  };

  const handleSaveIssue = async (payload: CreateIssuePayload) => {
    if (!user) return;
    await trackMutation(async () => {
      try {
        if (editingIssue) {
          await api.updateIssue(editingIssue.id, payload, user);
          addNotification(`Issue updated.`, 'success');
          
          // Step 3 progression: check if it's now done
          if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 3 && payload.status === 'done') {
            handleTutorialNext();
          }
        } else {
          const fullPayload = {
            ...payload,
            reporterUid: user.uid,
            reporterName: user.displayName || 'Anonymous',
            reporterPhoto: user.photoURL,
          };
          await api.createIssue(fullPayload as any, user);
          const createdLabel = payload.type === 'bug' ? 'Bug' : payload.type === 'task' ? 'Task' : 'Issue';
          addNotification(`New ${createdLabel.toLowerCase()} created.`, 'success');
          
          // Step 2 progression
          if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 2) {
            handleTutorialNext();
          }
        }
        setIsModalOpen(false);
        setEditingIssue(null);
      } catch (error) {
        console.error('Failed to save issue', error);
        addNotification('Failed to save issue.', 'error');
      }
    });
  };

  const handleDeleteIssue = async (id: string) => {
    await trackMutation(async () => {
      try {
        await api.deleteIssue(id, user);
        setIsModalOpen(false);
        setEditingIssue(null);
        addNotification('Issue deleted successfully.', 'info');
        
        // Step 4 progression
        if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 4) {
          handleTutorialNext();
        }
      } catch (error) {
        console.error('Failed to delete issue', error);
        addNotification('Failed to delete issue.', 'error');
      }
    });
  };

  const handleUpdateIssueField = async (id: string, updates: Partial<Issue>) => {
    if (!user) return;
    await trackMutation(async () => {
      try {
        await api.updateIssue(id, updates, user);
        
        let message = 'Issue updated.';
        if (updates.status) message = `Status updated to ${updates.status.replace('_', ' ')}.`;
        else if (updates.assigneeUid !== undefined) message = `Assignee updated.`;
        else if (updates.priority) message = `Priority updated to ${updates.priority}.`;
        
        addNotification(message, 'info');
        
        if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 3 && updates.status === 'done') {
          handleTutorialNext();
        }
      } catch (error) {
        console.error('Failed to update issue', error);
        addNotification('Failed to update issue.', 'error');
      }
    });
  };

  const handleUpdateStatus = async (id: string, status: IssueStatus) => {
    if (!user) return;
    await trackMutation(async () => {
      try {
        await api.updateIssue(id, { status }, user);
        addNotification(`Status updated to ${status.replace('_', ' ')}.`, 'info');
        
        // Step 3 progression via board drag/drop or context update
        if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 3 && status === 'done') {
          handleTutorialNext();
        }
      } catch (error) {
        console.error('Failed to update status', error);
        addNotification('Failed to update status.', 'error');
      }
    });
  };

  const handleBulkUpdate = async (payload: BulkUpdatePayload) => {
    if (!user) return;
    await trackMutation(async () => {
      try {
        await api.bulkUpdateIssues(payload, user);
        addNotification(`Successfully updated ${payload.ids.length} issues.`, 'success');
      } catch (error) {
        console.error('Bulk update failed', error);
        addNotification('Bulk update failed.', 'error');
      }
    });
  };

  const openNewIssueModal = (defaultType?: IssueType) => {
    setEditingIssue(null);
    setDefaultNewIssueType(defaultType);
    setIsModalOpen(true);
    if (userProfile && !userProfile.tutorialCompleted && userProfile.tutorialStep === 1) {
      handleTutorialNext();
    }
  };

  const openEditIssueModal = (issue: Issue) => {
    setEditingIssue(issue);
    setIsModalOpen(true);
  };

  const handleIssueClickFromNotification = (issueId: string) => {
    const issue = issues.find(i => i.id === issueId);
    if (issue) {
      openEditIssueModal(issue);
    }
  };

  if (authLoading) {
    return (
      <div className="h-[100dvh] flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6">
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-4">
          <div className="w-11 h-11 bg-tawny-port rounded-xl flex items-center justify-center shadow-sm">
            <span className="text-white font-bold text-sm font-display">ERP</span>
          </div>
          <div className="w-36 h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full w-1/2 bg-tawny-port dark:bg-rose-400 rounded-full animate-erp-indeterminate" />
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Loading workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 p-8 sm:p-10 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-center">
          <div className="w-14 h-14 bg-tawny-port rounded-xl flex items-center justify-center mx-auto mb-6 ring-1 ring-tawny-port/20">
            <span className="text-white font-bold text-xl tracking-tight font-display">ERP</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white mb-2">
            Sign in to ERP Tracker
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-8 leading-relaxed">
            Monitor system issues, blockers, dependencies, and logged hours across your team workspace.
          </p>
          <div className="flex justify-center">
            <Auth />
          </div>
        </div>
      </div>
    );
  }

  const viewTitle =
    currentView === 'board'
      ? 'Kanban Board'
      : currentView === 'database'
        ? 'Database Explorer'
        : currentView === 'users'
          ? 'Manage Users'
          : currentView === 'list'
            ? 'Issue List'
            : 'Dashboard';

  return (
    <div className="flex h-[100dvh] bg-[#F8FAFC] dark:bg-[#0B1120] font-sans text-slate-900 dark:text-slate-100 overflow-hidden">
      <Sidebar 
        currentView={currentView} 
        onViewChange={setCurrentView} 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        userProfile={userProfile}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        issueCounts={sidebarIssueCounts}
      />
      
      <main className="flex-1 flex flex-col relative h-full overflow-hidden min-w-0">
        <header className="relative h-16 bg-white dark:bg-[#111827] border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 shrink-0 gap-4">
          <LoadingBar
            isLoading={pendingMutations > 0 || isExporting}
            className="absolute bottom-0 left-0 right-0 z-20"
            label="Syncing changes"
          />
          <div className="flex items-center gap-3 min-w-0">
            <button 
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-9 h-9 shrink-0 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-300 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline text-xs font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                Workspace
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
              <h1 className="text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                {viewTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsShortcutsOpen(true)}
                className="flex items-center justify-center w-9 h-9 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors duration-150 shrink-0"
                title="Keyboard Shortcuts (?)"
                aria-label="Open keyboard shortcuts"
              >
                <Keyboard size={18} />
              </button>
              <ThemeToggle />
              <NotificationCenter 
                userId={user?.uid} 
                onIssueClick={handleIssueClickFromNotification}
              />
            </div>

            <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block" />

            <Auth />

            <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-1 hidden sm:block" />

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportToExcel}
              className="flex items-center justify-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 disabled:cursor-not-allowed text-slate-700 dark:text-slate-200 h-9 w-9 sm:w-auto sm:px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0"
              title="Export to Excel"
              aria-label="Export issues to Excel"
            >
              {isExporting ? <Spinner size="sm" /> : <Download size={16} />}
              <span className="hidden md:inline">{isExporting ? 'Exporting...' : 'Export'}</span>
            </button>
            <button
              id="new-issue-btn"
              type="button"
              onClick={() => openNewIssueModal()}
              className="flex items-center justify-center gap-1.5 bg-tawny-port hover:bg-tawny-port/90 active:scale-[0.99] text-white h-9 w-9 sm:w-auto sm:px-4 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 shadow-2xs whitespace-nowrap shrink-0"
              title="New Issue (n)"
              aria-label="Create new issue"
            >
              <Plus size={16} />
              <span className="hidden sm:inline">New Issue</span>
            </button>
          </div>
        </header>

        <div className={clsx("flex-1 smooth-scroll overscroll-y-contain", currentView === 'board' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto')}>
          {isLoading ? (
            <SkeletonLoader view={currentView} />
          ) : (
            <div className={clsx("w-full", currentView === 'board' && "flex-1 flex flex-col h-full overflow-hidden")}>
              {(currentView === 'list' || currentView === 'dashboard') && (
                <div className="px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 w-full">
                  <FilterBar
                    filters={filters}
                    onFilterChange={setFilters}
                    onClearFilters={handleClearFilters}
                    isCollapsed={isFilterBarCollapsed}
                    onToggleCollapse={toggleFilterBarCollapsed}
                  />
                </div>
              )}
              
              {currentView === 'dashboard' && (
                <Dashboard
                  issues={filteredIssues}
                  onEditIssue={openEditIssueModal}
                  onCreateIssue={() => openNewIssueModal()}
                  onNavigateView={setCurrentView}
                  onDrillDown={handleDrillDownToIssues}
                />
              )}
              {currentView === 'board' && (
                <Board 
                  issues={filteredIssues} 
                  allIssues={issues}
                  onUpdateStatus={handleUpdateStatus} 
                  onUpdateIssueField={handleUpdateIssueField}
                  onEditIssue={openEditIssueModal} 
                />
              )}
              {currentView === 'list' && (
                <IssueList 
                  issues={filteredIssues} 
                  allIssues={issues}
                  onEditIssue={openEditIssueModal} 
                  onBulkUpdate={handleBulkUpdate}
                  onCreateIssue={() => openNewIssueModal()}
                  hasActiveFilters={hasActiveFilters}
                  onClearFilters={handleClearFilters}
                />
              )}
              {currentView === 'users' && userProfile && (
                <UsersManagement currentUserProfile={userProfile} />
              )}
              {currentView === 'database' && userProfile && (
                <DatabaseExplorer currentUserProfile={userProfile} />
              )}
            </div>
          )}
        </div>
      </main>

      <IssueModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingIssue(null);
          setDefaultNewIssueType(undefined);
        }}
        onSave={handleSaveIssue}
        onDelete={handleDeleteIssue}
        onSelectIssue={(target) => {
          setEditingIssue(target);
        }}
        issue={editingIssue ? (issues.find(i => i.id === editingIssue.id) || editingIssue) : null}
        userProfile={userProfile}
        allIssues={issues}
        defaultType={defaultNewIssueType}
      />

      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {userProfile && !userProfile.tutorialCompleted && (
        <TutorialGuide 
          currentStep={userProfile.tutorialStep || 0}
          onNext={handleTutorialNext}
          onSkip={handleTutorialSkip}
        />
      )}
    </div>
  );
}


