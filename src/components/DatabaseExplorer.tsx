import React, { useState, useEffect, useMemo } from 'react';
import {
  Database,
  RefreshCw,
  Download,
  Search,
  Table as TableIcon,
  Code2,
  Copy,
  Check,
  ExternalLink,
  FileJson,
  ShieldCheck,
  Layers,
  X,
  Eye,
  Clock,
  User,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';
import { fetchEmailLogs } from '../services/email';
import * as XLSX from 'xlsx';
import { clsx } from 'clsx';
import { Spinner, LoadingBar } from './LoadingIndicator';

interface DatabaseExplorerProps {
  currentUserProfile: UserProfile;
}

type CollectionType = 'issues' | 'users' | 'comments' | 'activities' | 'emailLogs';

interface DocumentRecord {
  id: string;
  collection: CollectionType;
  data: Record<string, any>;
  summary: string;
  timestamp?: string;
}

export const DatabaseExplorer: React.FC<DatabaseExplorerProps> = ({
  currentUserProfile: _currentUserProfile,
}) => {
  const [selectedCollection, setSelectedCollection] = useState<CollectionType>('issues');
  const [viewMode, setViewMode] = useState<'table' | 'json'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [records, setRecords] = useState<{ [key in CollectionType]: DocumentRecord[] }>({
    issues: [],
    users: [],
    comments: [],
    activities: [],
    emailLogs: [],
  });

  const [inspectedDoc, setInspectedDoc] = useState<DocumentRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);

  const FIRESTORE_PROJECT_ID = 'ai-studio-7c0dd93f-ebad-4079-aee5-f45737d794af';
  const CONSOLE_URL = `https://console.firebase.google.com/project/${FIRESTORE_PROJECT_ID}/firestore`;

  const loadAllData = async () => {
    setIsLoading(true);
    try {
      const issuesSnap = await getDocs(collection(db, 'issues'));
      const issuesList: DocumentRecord[] = issuesSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          collection: 'issues',
          data,
          summary: data.title || doc.id,
          timestamp: data.created_at || data.updated_at,
        };
      });

      const usersSnap = await getDocs(collection(db, 'users'));
      const usersList: DocumentRecord[] = usersSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          collection: 'users',
          data,
          summary: data.displayName || data.email || doc.id,
          timestamp: data.lastLoginAt || data.updated_at,
        };
      });

      const commentsList: DocumentRecord[] = [];
      const activitiesList: DocumentRecord[] = [];

      await Promise.all(
        issuesList.map(async (issueDoc) => {
          try {
            const commentsSnap = await getDocs(collection(db, 'issues', issueDoc.id, 'comments'));
            commentsSnap.docs.forEach((cDoc) => {
              const cData = cDoc.data();
              commentsList.push({
                id: cDoc.id,
                collection: 'comments',
                data: {
                  ...cData,
                  issueId: issueDoc.id,
                  issueTitle: issueDoc.data.title || 'Untitled Issue',
                },
                summary: cData.text
                  ? cData.text.length > 60
                    ? `${cData.text.slice(0, 60)}...`
                    : cData.text
                  : cDoc.id,
                timestamp: cData.timestamp,
              });
            });

            const activitiesSnap = await getDocs(
              collection(db, 'issues', issueDoc.id, 'activities')
            );
            activitiesSnap.docs.forEach((aDoc) => {
              const aData = aDoc.data();
              activitiesList.push({
                id: aDoc.id,
                collection: 'activities',
                data: {
                  ...aData,
                  issueId: issueDoc.id,
                  issueTitle: issueDoc.data.title || 'Untitled Issue',
                },
                summary: `${aData.action || 'activity'}: ${aData.details || ''}`,
                timestamp: aData.timestamp,
              });
            });
          } catch (err) {
            console.warn(`Could not fetch subcollections for issue ${issueDoc.id}`, err);
          }
        })
      );

      const emailLogsData = await fetchEmailLogs().catch(() => []);
      const emailLogsList: DocumentRecord[] = emailLogsData.map((log: any) => ({
        id: log.id || `log-${Math.random()}`,
        collection: 'emailLogs',
        data: log,
        summary: `To: ${log.to} — ${log.subject}`,
        timestamp: log.sentAt || log.timestamp,
      }));

      const sortByTime = (a: DocumentRecord, b: DocumentRecord) => {
        const timeA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const timeB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return timeB - timeA;
      };

      setRecords({
        issues: issuesList.sort(sortByTime),
        users: usersList.sort(sortByTime),
        comments: commentsList.sort(sortByTime),
        activities: activitiesList.sort(sortByTime),
        emailLogs: emailLogsList.sort(sortByTime),
      });
    } catch (error) {
      console.error('Failed to load database records:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    if (!inspectedDoc) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInspectedDoc(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectedDoc]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadAllData();
  };

  const currentRecords = useMemo(() => {
    const list = records[selectedCollection] || [];
    if (!searchQuery.trim()) return list;

    const q = searchQuery.toLowerCase();
    return list.filter((r) => {
      if (r.id.toLowerCase().includes(q)) return true;
      if (r.summary.toLowerCase().includes(q)) return true;
      return JSON.stringify(r.data).toLowerCase().includes(q);
    });
  }, [records, selectedCollection, searchQuery]);

  const handleExportJSON = () => {
    const exportData = currentRecords.map((r) => ({
      _documentId: r.id,
      _collection: r.collection,
      ...r.data,
    }));
    const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify(exportData, null, 2)
    )}`;
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', jsonString);
    downloadAnchor.setAttribute(
      'download',
      `${selectedCollection}_firestore_export_${new Date().toISOString().split('T')[0]}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleExportExcel = () => {
    const rows = currentRecords.map((r) => {
      const flattened: Record<string, any> = {
        _id: r.id,
        _collection: r.collection,
      };
      Object.entries(r.data).forEach(([key, value]) => {
        if (typeof value === 'object' && value !== null) {
          flattened[key] = JSON.stringify(value);
        } else {
          flattened[key] = value ?? '';
        }
      });
      return flattened;
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, selectedCollection);
    XLSX.writeFile(
      workbook,
      `${selectedCollection}_export_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  const copyToClipboard = (text: string, type: 'id' | 'json') => {
    navigator.clipboard.writeText(text);
    if (type === 'id') {
      setCopiedId(text);
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    }
  };

  const collectionsConfig = [
    {
      id: 'issues',
      label: 'Issues & Tasks',
      icon: Layers,
      count: records.issues.length,
      desc: 'Work items, bugs, and assignments',
    },
    {
      id: 'users',
      label: 'User Profiles',
      icon: User,
      count: records.users.length,
      desc: 'Accounts and RBAC roles',
    },
    {
      id: 'comments',
      label: 'Comments',
      icon: Code2,
      count: records.comments.length,
      desc: 'Discussion threads on issues',
    },
    {
      id: 'activities',
      label: 'Audit Logs',
      icon: Clock,
      count: records.activities.length,
      desc: 'Change history timeline',
    },
    {
      id: 'emailLogs',
      label: 'Email Outbox',
      icon: FileJson,
      count: records.emailLogs.length,
      desc: 'Notification delivery records',
    },
  ] as const;

  const totalDocumentsCount =
    records.issues.length +
    records.users.length +
    records.comments.length +
    records.activities.length +
    records.emailLogs.length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Database Explorer
          </h2>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {FIRESTORE_PROJECT_ID}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {totalDocumentsCount} total records
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-tawny-port dark:text-rose-400 font-semibold">
              <ShieldCheck size={13} /> Admin access
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={CONSOLE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
            title="Open database in Google Firebase Console"
          >
            <span>Cloud Console</span>
            <ExternalLink size={13} />
          </a>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || isLoading}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-tawny-port hover:bg-tawny-port/90 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {refreshing ? <Spinner size="xs" /> : <RefreshCw size={13} />}
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Collection Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {collectionsConfig.map((col) => {
          const Icon = col.icon;
          const isSelected = selectedCollection === col.id;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => {
                setSelectedCollection(col.id);
                setSearchQuery('');
              }}
              aria-pressed={isSelected}
              className={clsx(
                'p-4 rounded-xl border text-left transition-colors flex flex-col justify-between gap-2',
                isSelected
                  ? 'bg-white dark:bg-[#111827] border-tawny-port dark:border-rose-500/70'
                  : 'bg-white/70 dark:bg-[#111827]/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  size={15}
                  className={
                    isSelected
                      ? 'text-tawny-port dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }
                />
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {col.count}
                </span>
              </div>
              <div className="min-w-0">
                <h3
                  className={clsx(
                    'font-display text-sm font-semibold truncate',
                    isSelected
                      ? 'text-tawny-port dark:text-rose-300'
                      : 'text-slate-900 dark:text-slate-100'
                  )}
                >
                  {col.label}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {col.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Search, View Mode & Export Toolbar */}
      <div className="bg-white dark:bg-[#111827] rounded-xl p-3.5 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${selectedCollection} by ID, field, or summary...`}
            className="w-full h-9 pl-9 pr-8 bg-slate-50 dark:bg-[#0B1120] border border-slate-200 dark:border-slate-700 rounded-lg text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-tawny-port/20 focus:border-tawny-port"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 justify-end flex-wrap">
          <div
            role="group"
            aria-label="Collection view mode"
            className="inline-flex items-center bg-slate-100 dark:bg-[#0B1120] p-0.5 rounded-lg border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={clsx(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <TableIcon size={13} />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('json')}
              className={clsx(
                'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap',
                viewMode === 'json'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              <Code2 size={13} />
              <span>Raw JSON</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportJSON}
            disabled={currentRecords.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            title="Download collection documents as JSON"
          >
            <FileJson size={13} />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={currentRecords.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
            title="Download collection documents as Excel"
          >
            <Download size={13} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {isLoading ? (
        <div className="relative bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
          <LoadingBar isLoading className="absolute top-0 left-0 right-0 z-10" label="Loading database records" />
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="h-4 w-32 bg-slate-200 dark:bg-slate-800 rounded" />
              <div className="h-4 w-64 bg-slate-100 dark:bg-slate-800/70 rounded" />
              <div className="h-4 w-24 bg-slate-100 dark:bg-slate-800/60 rounded hidden sm:block" />
              <div className="h-7 w-16 bg-slate-100 dark:bg-slate-800 rounded-md" />
            </div>
          ))}
        </div>
      ) : currentRecords.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800">
          <Database size={32} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No documents found
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {searchQuery
              ? `No records matched "${searchQuery}" in ${selectedCollection}.`
              : `The ${selectedCollection} collection is currently empty.`}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="relative bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <LoadingBar isLoading={refreshing} className="absolute top-0 left-0 right-0 z-10" label="Refreshing records" />
          <div className="overflow-x-auto smooth-scroll overscroll-x-contain">
            <table className="w-full text-left text-sm border-collapse min-w-[780px]">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <th className="px-5 py-3.5 w-56">Document ID</th>
                  <th className="px-5 py-3.5">Summary</th>
                  <th className="px-5 py-3.5 w-44">Attributes</th>
                  <th className="px-5 py-3.5 w-44 text-right">Timestamp</th>
                  <th className="px-5 py-3.5 w-24 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {currentRecords.map((record) => (
                  <tr
                    key={record.id}
                    onClick={() => setInspectedDoc(record)}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs">
                      <div className="flex items-center gap-2">
                        <span className="truncate max-w-[155px] font-semibold text-tawny-port dark:text-rose-300">
                          {record.id}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyToClipboard(record.id, 'id');
                          }}
                          aria-label={`Copy ID ${record.id}`}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-opacity opacity-0 group-hover:opacity-100 focus:opacity-100"
                          title="Copy Document ID"
                        >
                          {copiedId === record.id ? (
                            <Check size={13} className="text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 max-w-[340px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {record.summary}
                      </div>
                      {selectedCollection === 'issues' && record.data.description && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {record.data.description}
                        </div>
                      )}
                      {selectedCollection === 'users' && record.data.email && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                          {record.data.email}
                        </div>
                      )}
                      {selectedCollection === 'comments' && record.data.issueTitle && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          On {record.data.issueTitle}
                        </div>
                      )}
                      {selectedCollection === 'activities' && record.data.userName && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          By {record.data.userName}
                        </div>
                      )}
                      {selectedCollection === 'emailLogs' && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
                          {record.data.to}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-xs">
                      {selectedCollection === 'issues' && (
                        <span className="capitalize text-slate-600 dark:text-slate-300">
                          <span className="font-medium">
                            {record.data.status?.replace('_', ' ') || 'unknown'}
                          </span>
                          <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                          <span>{record.data.priority || 'medium'}</span>
                        </span>
                      )}
                      {selectedCollection === 'users' && (
                        <span
                          className={clsx(
                            'font-semibold',
                            record.data.role === 'Admin'
                              ? 'text-tawny-port dark:text-rose-400'
                              : 'text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {record.data.role || 'Developer'}
                        </span>
                      )}
                      {selectedCollection === 'comments' && (
                        <span className="text-slate-600 dark:text-slate-400">
                          {record.data.userName || record.data.userId || 'Unknown'}
                        </span>
                      )}
                      {selectedCollection === 'activities' && (
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {record.data.action || 'activity'}
                        </span>
                      )}
                      {selectedCollection === 'emailLogs' && (
                        <span
                          className={clsx(
                            'font-semibold capitalize',
                            record.data.status === 'sent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          )}
                        >
                          {record.data.status || 'logged'}
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                      {record.timestamp ? new Date(record.timestamp).toLocaleString() : '—'}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedDoc(record);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-tawny-port dark:hover:text-rose-300 transition-colors whitespace-nowrap"
                      >
                        <Eye size={13} />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#0F172A] rounded-xl border border-slate-800 p-4 overflow-x-auto smooth-scroll text-slate-200 font-mono text-xs max-h-[700px] overflow-y-auto">
          <pre className="leading-relaxed">
            {JSON.stringify(
              currentRecords.map((r) => ({ _id: r.id, ...r.data })),
              null,
              2
            )}
          </pre>
        </div>
      )}

      {/* Hardened Document Inspector Modal */}
      {inspectedDoc && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/60 sm:backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInspectedDoc(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="doc-inspector-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#111827] rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-[#0F172A]/80 shrink-0 gap-3">
              <div className="min-w-0">
                <h3
                  id="doc-inspector-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-white"
                >
                  Document Inspector
                </h3>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono truncate">
                  <span>/{inspectedDoc.collection}/{inspectedDoc.id}</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyToClipboard(JSON.stringify(inspectedDoc.data, null, 2), 'json')}
                  className="inline-flex items-center gap-1.5 h-8 px-3 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                >
                  {copiedJson ? (
                    <Check size={13} className="text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy size={13} />
                  )}
                  <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedDoc(null)}
                  aria-label="Close inspector"
                  className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6 smooth-scroll overscroll-y-contain">
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Field Breakdown
                </h4>
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {Object.entries(inspectedDoc.data).map(([key, value]) => {
                    const valueType = typeof value;
                    const isObject = valueType === 'object' && value !== null;
                    return (
                      <div
                        key={key}
                        className="px-4 py-3 bg-white dark:bg-[#111827] flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                      >
                        <div className="sm:w-1/3 flex items-baseline gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {key}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            {Array.isArray(value) ? 'array' : isObject ? 'object' : valueType}
                          </span>
                        </div>
                        <div className="sm:w-2/3 font-mono text-slate-600 dark:text-slate-300 break-all">
                          {isObject ? JSON.stringify(value, null, 2) : String(value ?? 'null')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Raw JSON Payload
                </h4>
                <div className="bg-[#0F172A] text-slate-200 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800 max-h-64 overflow-y-auto">
                  <pre>{JSON.stringify(inspectedDoc.data, null, 2)}</pre>
                </div>
              </div>
            </div>

            <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0F172A]/80 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setInspectedDoc(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
