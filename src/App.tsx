/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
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
        target?.isContentEditable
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
          setCurrentView('list');
          window.requestAnimationFrame(() => {
            window.setTimeout(() => {
              document.getElementById('search-issues-input')?.focus();
            }, 50);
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


  const addNotification = (message: string, type: 'success'|'error'|'info'|'warning') => {
    // Toasts display logic not implemented, just logging for now
    console.log(`[${type}] ${message}`);
  };

  const filteredIssues = issues.filter(issue => {
    const matchesSearch = 
      issue.title.toLowerCase().includes(filters.search.toLowerCase()) ||
      (issue.description?.toLowerCase().includes(filters.search.toLowerCase()) ?? false);
    
    const matchesAssignee = !filters.assignee || 
      (issue.assigneeName?.toLowerCase().includes(filters.assignee.toLowerCase()) ?? false);
    
    const matchesReporter = !filters.reporter || 
      (issue.reporterName?.toLowerCase().includes(filters.reporter.toLowerCase()) ?? false);
    
    const matchesStatus = !filters.status || issue.status === filters.status;
    const matchesPriority = !filters.priority || issue.priority === filters.priority;
    const matchesType = !filters.type || issue.type === filters.type;
    
    const issueDate = new Date(issue.created_at).getTime();
    const matchesStartDate = !filters.startDate || issueDate >= new Date(filters.startDate).getTime();
    const matchesEndDate = !filters.endDate || issueDate <= new Date(filters.endDate).setHours(23, 59, 59, 999);
    
    return matchesSearch && matchesAssignee && matchesReporter && matchesStatus && matchesPriority && matchesType && matchesStartDate && matchesEndDate;
  });

  const handleExportToExcel = () => {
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
  };

  const handleSaveIssue = async (payload: CreateIssuePayload) => {
    if (!user) return;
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
        addNotification(`New issue created.`, 'success');
        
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
  };

  const handleDeleteIssue = async (id: string) => {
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
  };

  const handleUpdateIssueField = async (id: string, updates: Partial<Issue>) => {
    if (!user) return;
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
  };

  const handleUpdateStatus = async (id: string, status: IssueStatus) => {
    if (!user) return;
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
  };

  const handleBulkUpdate = async (payload: BulkUpdatePayload) => {
    if (!user) return;
    try {
      await api.bulkUpdateIssues(payload, user);
      addNotification(`Successfully updated ${payload.ids.length} issues.`, 'success');
    } catch (error) {
      console.error('Bulk update failed', error);
      addNotification('Bulk update failed.', 'error');
    }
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
      <div className="h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-tawny-port"></div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 text-center">
          <div className="w-16 h-16 bg-tawny-port rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-tawny-port/20">
            <span className="text-white font-bold text-2xl">ERP</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">Welcome to ERP Tracker</h1>
          <p className="text-slate-600 dark:text-slate-400 mb-8">Please sign in to manage and track system issues.</p>
          <div className="flex justify-center">
            <Auth />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900 font-sans text-erp-black dark:text-slate-100 overflow-hidden">
      <Sidebar 
        currentView={currentView} 
        onViewChange={setCurrentView} 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        userProfile={userProfile}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
      />
      
      <main className="flex-1 flex flex-col relative h-full overflow-hidden">
        <header className="h-16 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-2 sm:px-4 lg:px-8 shrink-0 gap-2">
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1">
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-1.5 sm:p-2 flex-shrink-0 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-600 dark:text-slate-300"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-lg lg:text-xl font-bold text-erp-black dark:text-white capitalize truncate">
              {currentView === 'board' ? 'Kanban Board' : currentView === 'database' ? 'Database Explorer' : currentView === 'users' ? 'User Management' : currentView}
            </h1>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 lg:gap-4 flex-shrink-0">
            <Auth />
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block"></div>
            <button
              type="button"
              onClick={() => setIsShortcutsOpen(true)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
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
            <div className="h-8 w-px bg-slate-200 dark:bg-slate-700 mx-1 hidden sm:block"></div>
            <button
              onClick={handleExportToExcel}
              className="flex items-center justify-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 w-10 h-10 sm:w-auto sm:px-3 lg:px-4 sm:py-2 rounded-lg text-sm lg:text-base font-medium transition-colors shadow-sm shrink-0"
              title="Export to Excel"
            >
              <Download size={18} />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              id="new-issue-btn"
              onClick={() => openNewIssueModal()}
              className="flex items-center justify-center gap-2 bg-tawny-port hover:bg-tawny-port/90 text-white w-10 h-10 sm:w-auto sm:px-3 lg:px-4 sm:py-2 rounded-lg text-sm lg:text-base font-medium transition-colors shadow-sm shrink-0"
              title="New Issue (n)"
            >
              <Plus size={18} />
              <span className="hidden sm:inline">New Issue</span>
            </button>
          </div>
        </header>

        <div className={clsx("flex-1 smooth-scroll overscroll-y-contain", currentView === 'board' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto')}>
          {isLoading ? (
            <div className="h-full flex items-center justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-tawny-port"></div>
            </div>
          ) : (
            <div className={clsx("max-w-[1600px] mx-auto w-full", currentView === 'board' && "flex-1 flex flex-col h-full overflow-hidden")}>
              {(currentView === 'list' || currentView === 'dashboard') && (
                <div className="px-4 lg:px-8 pt-6">
                  <FilterBar
                    filters={filters}
                    onFilterChange={setFilters}
                    onClearFilters={() => setFilters(initialFilters)}
                  />
                </div>
              )}
              
              {currentView === 'dashboard' && <Dashboard issues={filteredIssues} />}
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


