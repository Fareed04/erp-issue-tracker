import React, { useState, useEffect, useMemo } from 'react';
import { FilterOptions, UserProfile } from '../types';
import {
  Search,
  Calendar,
  X,
  RotateCcw,
  ChevronDown,
  User,
  UserCheck,
  Tag,
  Activity,
  AlertCircle,
  Filter,
  ArrowRight,
  SlidersHorizontal
} from 'lucide-react';
import * as api from '../services/api';
import { CustomSelect, SelectOption } from './CustomSelect';

interface FilterBarProps {
  filters: FilterOptions;
  onFilterChange: (filters: FilterOptions) => void;
  onClearFilters: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

const TYPE_OPTIONS: SelectOption[] = [
  { value: '', label: 'All Types' },
  { value: 'task', label: 'Tasks', dotClassName: 'bg-sky-500' },
  { value: 'bug', label: 'Bugs', dotClassName: 'bg-rose-500' },
  { value: 'issue', label: 'Issues', dotClassName: 'bg-amber-500' },
];

const STATUS_OPTIONS: SelectOption[] = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft', dotClassName: 'bg-slate-400' },
  { value: 'todo', label: 'To Do', dotClassName: 'bg-sky-500' },
  { value: 'in_progress', label: 'In Progress', dotClassName: 'bg-amber-500' },
  { value: 'blocked', label: 'Blocked', dotClassName: 'bg-rose-500' },
  { value: 'done', label: 'Done', dotClassName: 'bg-emerald-500' },
];

const PRIORITY_OPTIONS: SelectOption[] = [
  { value: '', label: 'All Priorities' },
  { value: 'low', label: 'Low', dotClassName: 'bg-slate-400' },
  { value: 'medium', label: 'Medium', dotClassName: 'bg-sky-500' },
  { value: 'high', label: 'High', dotClassName: 'bg-amber-500' },
  { value: 'critical', label: 'Critical', dotClassName: 'bg-rose-600' },
];

let cachedUserProfiles: UserProfile[] | null = null;

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onFilterChange,
  onClearFilters,
  isCollapsed,
  onToggleCollapse,
}) => {
  const [users, setUsers] = useState<UserProfile[]>(cachedUserProfiles || []);
  const [internalCollapsed, setInternalCollapsed] = useState(false);

  const collapsed = isCollapsed !== undefined ? isCollapsed : internalCollapsed;
  const handleToggle = onToggleCollapse || (() => setInternalCollapsed((prev) => !prev));

  useEffect(() => {
    if (cachedUserProfiles) {
      setUsers(cachedUserProfiles);
      return;
    }

    let isMounted = true;
    const fetchUsers = async () => {
      try {
        const profiles = await api.getAllUserProfiles();
        cachedUserProfiles = profiles;
        if (isMounted) {
          setUsers(profiles);
        }
      } catch (err) {
        console.error('Failed to load users for filters', err);
      }
    };
    fetchUsers();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    onFilterChange({ ...filters, [name]: value });
  };

  const handleSelectChange = (key: keyof FilterOptions, value: string) => {
    onFilterChange({ ...filters, [key]: value });
  };

  const handleClearSingleFilter = (key: keyof FilterOptions) => {
    onFilterChange({ ...filters, [key]: '' });
  };

  const handleClearDateRange = () => {
    onFilterChange({ ...filters, startDate: '', endDate: '' });
  };

  const assigneeOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'All Assignees', triggerLabel: 'Assignee: All' },
      ...users.map((u) => ({
        value: u.displayName,
        label: u.displayName,
        triggerLabel: `Assignee: ${u.displayName}`,
      })),
    ],
    [users]
  );

  const reporterOptions = useMemo<SelectOption[]>(
    () => [
      { value: '', label: 'All Reporters', triggerLabel: 'Reporter: All' },
      ...users.map((u) => ({
        value: u.displayName,
        label: u.displayName,
        triggerLabel: `Reporter: ${u.displayName}`,
      })),
    ],
    [users]
  );

  // Count active filters and build a concise collapsed preview string
  const { activeCount, activeSummary } = useMemo(() => {
    const parts: string[] = [];
    if (filters.search?.trim()) parts.push(`"${filters.search.trim()}"`);
    if (filters.type) parts.push(`Type: ${filters.type}`);
    if (filters.status) parts.push(`Status: ${filters.status.replace('_', ' ')}`);
    if (filters.priority) parts.push(`Priority: ${filters.priority}`);
    if (filters.assignee) parts.push(`Assignee: ${filters.assignee}`);
    if (filters.reporter) parts.push(`Reporter: ${filters.reporter}`);
    if (filters.startDate || filters.endDate) {
      parts.push(`${filters.startDate || 'Any'} → ${filters.endDate || 'Any'}`);
    }

    let count = 0;
    if (filters.search?.trim()) count++;
    if (filters.type) count++;
    if (filters.status) count++;
    if (filters.priority) count++;
    if (filters.assignee) count++;
    if (filters.reporter) count++;
    if (filters.startDate) count++;
    if (filters.endDate) count++;

    return {
      activeCount: count,
      activeSummary: parts.join(' · '),
    };
  }, [filters]);

  const hasActiveFilters = activeCount > 0;

  return (
    <div className="bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 transition-colors overflow-hidden">
      {/* Compact Collapsible Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={!collapsed}
          aria-controls="filter-bar-panel"
          className="flex items-center gap-2.5 flex-1 min-w-0 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-tawny-port/30 rounded-lg py-0.5 -my-0.5"
        >
          <SlidersHorizontal
            size={15}
            className={
              hasActiveFilters
                ? 'text-tawny-port dark:text-rose-300 shrink-0'
                : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300 shrink-0 transition-colors'
            }
          />
          <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
            Search &amp; Filters
          </span>

          {hasActiveFilters && (
            <>
              <span className="text-slate-300 dark:text-slate-700 select-none" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-xs tabular-nums font-semibold text-tawny-port dark:text-rose-300 whitespace-nowrap shrink-0">
                {activeCount} active
              </span>
            </>
          )}

          {collapsed && hasActiveFilters && activeSummary && (
            <>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700 select-none" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                {activeSummary}
              </span>
            </>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {collapsed && !hasActiveFilters && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500 select-none mr-1">
              <span>Press</span>
              <kbd className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                /
              </kbd>
              <span>to search</span>
            </span>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-tawny-port dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer whitespace-nowrap"
              title={`Clear ${activeCount} active filter${activeCount > 1 ? 's' : ''}`}
            >
              <RotateCcw size={12} />
              <span>Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggle}
            aria-expanded={!collapsed}
            aria-controls="filter-bar-panel"
            aria-label={collapsed ? 'Expand search and filters' : 'Collapse search and filters'}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{collapsed ? 'Show' : 'Hide'}</span>
            <ChevronDown
              size={14}
              className={`text-slate-400 dark:text-slate-500 transition-transform duration-200 ${
                collapsed ? '' : 'rotate-180'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Collapsible Filter Controls Panel */}
      {!collapsed && (
        <div
          id="filter-bar-panel"
          className="border-t border-slate-100 dark:border-slate-800/80 p-4 sm:p-5 flex flex-col gap-3.5"
        >
          {/* Primary Toolbar: Search & Core Filters */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 w-full">
            {/* Search Input with quick key indicator and clear icon */}
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none"
                size={16}
              />
              <input
                id="search-issues-input"
                type="text"
                name="search"
                value={filters.search}
                onChange={handleChange}
                placeholder="Search issues, summaries, tags..."
                className="w-full pl-9 pr-14 h-10 border border-slate-200 dark:border-slate-700/80 rounded-xl focus:ring-2 focus:ring-tawny-port/20 focus:border-tawny-port outline-none transition-all bg-slate-50/70 hover:bg-slate-50 dark:bg-slate-900/50 dark:hover:bg-slate-900/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-sm font-normal"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                {filters.search ? (
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('search')}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors"
                    title="Clear search"
                    aria-label="Clear search query"
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd
                    className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 dark:text-slate-500 bg-slate-200/60 dark:bg-slate-800 border border-slate-300/50 dark:border-slate-700/80 rounded select-none pointer-events-none"
                    title="Press '/' to search"
                  >
                    /
                  </kbd>
                )}
              </div>
            </div>

            {/* Dropdowns group */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:flex items-center gap-2.5">
              {/* Type Dropdown */}
              <div className="flex-1 xl:w-36">
                <CustomSelect
                  value={filters.type}
                  onChange={(val) => handleSelectChange('type', val)}
                  options={TYPE_OPTIONS}
                  icon={<Tag size={14} />}
                  variant="filter"
                  isActive={Boolean(filters.type)}
                  ariaLabel="Filter by issue type"
                  menuMinWidth={168}
                />
              </div>

              {/* Status Dropdown */}
              <div className="flex-1 xl:w-38">
                <CustomSelect
                  value={filters.status}
                  onChange={(val) => handleSelectChange('status', val)}
                  options={STATUS_OPTIONS}
                  icon={<Activity size={14} />}
                  variant="filter"
                  isActive={Boolean(filters.status)}
                  ariaLabel="Filter by issue status"
                  menuMinWidth={176}
                />
              </div>

              {/* Priority Dropdown */}
              <div className="flex-1 xl:w-36 col-span-2 sm:col-span-1">
                <CustomSelect
                  value={filters.priority}
                  onChange={(val) => handleSelectChange('priority', val)}
                  options={PRIORITY_OPTIONS}
                  icon={<AlertCircle size={14} />}
                  variant="filter"
                  isActive={Boolean(filters.priority)}
                  ariaLabel="Filter by issue priority"
                  menuMinWidth={168}
                />
              </div>

              {/* Clear / Reset Filters Action Button */}
              <button
                type="button"
                onClick={onClearFilters}
                disabled={!hasActiveFilters}
                title={hasActiveFilters ? `Reset ${activeCount} active filter${activeCount > 1 ? 's' : ''}` : 'No active filters'}
                className={`h-10 px-3.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-all shrink-0 whitespace-nowrap ${
                  hasActiveFilters
                    ? 'bg-rose-50/80 dark:bg-rose-950/30 text-tawny-port dark:text-rose-300 border-rose-200/80 dark:border-rose-900/50 hover:bg-rose-100 dark:hover:bg-rose-900/40 shadow-2xs cursor-pointer'
                    : 'bg-slate-100/60 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200/50 dark:border-slate-700/50 opacity-50 cursor-not-allowed'
                }`}
              >
                <RotateCcw size={14} className={hasActiveFilters ? 'text-tawny-port dark:text-rose-300' : ''} />
                <span>Reset</span>
                {hasActiveFilters && (
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    ({activeCount})
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Secondary Row: People Filters & Date Range */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            {/* Assignee & Reporter Selectors */}
            <div className="flex flex-col sm:flex-row items-center gap-2.5 flex-1 max-w-2xl">
              {/* Assignee */}
              <div className="w-full sm:flex-1">
                <CustomSelect
                  value={filters.assignee}
                  onChange={(val) => handleSelectChange('assignee', val)}
                  options={assigneeOptions}
                  icon={<User size={14} />}
                  variant="filter-compact"
                  isActive={Boolean(filters.assignee)}
                  ariaLabel="Filter by assignee"
                  menuMinWidth={200}
                />
              </div>

              {/* Reporter */}
              <div className="w-full sm:flex-1">
                <CustomSelect
                  value={filters.reporter}
                  onChange={(val) => handleSelectChange('reporter', val)}
                  options={reporterOptions}
                  icon={<UserCheck size={14} />}
                  variant="filter-compact"
                  isActive={Boolean(filters.reporter)}
                  ariaLabel="Filter by reporter"
                  menuMinWidth={200}
                />
              </div>
            </div>

            {/* Cohesive Date Range Capsule */}
            <div className="flex items-center gap-2 self-start md:self-auto w-full md:w-auto">
              <div
                className={`flex items-center gap-2 h-9 px-3 border rounded-xl transition-all w-full md:w-auto ${
                  filters.startDate || filters.endDate
                    ? 'border-tawny-port/50 bg-tawny-port/[0.04] dark:border-tawny-port/60 dark:bg-tawny-port/15 ring-1 ring-tawny-port/30'
                    : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/50 focus-within:border-tawny-port focus-within:ring-2 focus-within:ring-tawny-port/20'
                }`}
              >
                <Calendar size={14} className="text-slate-400 dark:text-slate-500 shrink-0" />

                <div className="flex items-center gap-1.5 text-xs">
                  <input
                    type="date"
                    name="startDate"
                    value={filters.startDate}
                    onChange={handleChange}
                    title="Start date"
                    className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-medium outline-none cursor-pointer"
                  />
                  <ArrowRight size={11} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <input
                    type="date"
                    name="endDate"
                    value={filters.endDate}
                    onChange={handleChange}
                    title="End date"
                    className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-medium outline-none cursor-pointer"
                  />
                </div>

                {(filters.startDate || filters.endDate) && (
                  <button
                    type="button"
                    onClick={handleClearDateRange}
                    className="p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors ml-1"
                    title="Clear date range"
                    aria-label="Clear date range"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Active Filter Chips Strip (Visible only when filters are active) */}
          {hasActiveFilters && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100/80 dark:border-slate-800/60 text-xs">
              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 flex items-center gap-1 mr-1">
                <Filter size={11} />
                Filters:
              </span>

              {filters.search && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  <span>Query: &quot;{filters.search}&quot;</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('search')}
                    aria-label="Remove search filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filters.type && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium capitalize">
                  <span>Type: {filters.type}</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('type')}
                    aria-label="Remove type filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filters.status && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium capitalize">
                  <span>Status: {filters.status.replace('_', ' ')}</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('status')}
                    aria-label="Remove status filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filters.priority && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium capitalize">
                  <span>Priority: {filters.priority}</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('priority')}
                    aria-label="Remove priority filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filters.assignee && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  <span>Assignee: {filters.assignee}</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('assignee')}
                    aria-label="Remove assignee filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {filters.reporter && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  <span>Reporter: {filters.reporter}</span>
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter('reporter')}
                    aria-label="Remove reporter filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              {(filters.startDate || filters.endDate) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                  <span>
                    Dates: {filters.startDate || 'Any'} → {filters.endDate || 'Any'}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearDateRange}
                    aria-label="Remove date range filter"
                    className="hover:text-tawny-port dark:hover:text-rose-300 cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={onClearFilters}
                className="text-[11px] font-semibold text-tawny-port dark:text-rose-300 hover:underline ml-1 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
