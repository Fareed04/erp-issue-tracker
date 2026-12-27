import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile, UserRole } from '../types';
import * as api from '../services/api';
import { Avatar } from './Avatar';
import { Mail, ShieldAlert, Users } from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { Spinner, LoadingBar } from './LoadingIndicator';

interface UsersManagementProps {
  currentUserProfile: UserProfile;
}

export const UsersManagement: React.FC<UsersManagementProps> = ({ currentUserProfile }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const allUsers = await api.getAllUserProfiles();
      setUsers(allUsers);
    } catch (err) {
      console.error('Failed to fetch users', err);
      setErrorMsg('Unable to load workspace members right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRoleChange = async (uid: string, newRole: UserRole) => {
    const userToUpdate = users.find((u) => u.uid === uid);
    if (!userToUpdate || updatingUid === uid) return;

    setUsers(users.map((u) => (u.uid === uid ? { ...u, role: newRole } : u)));
    setUpdatingUid(uid);
    setErrorMsg(null);

    try {
      await api.updateUserProfile({ ...userToUpdate, role: newRole });
    } catch (err) {
      console.error('Failed to update user role', err);
      setErrorMsg('Could not update role. Changes were reverted.');
      fetchUsers();
    } finally {
      setUpdatingUid(null);
    }
  };

  const roleSummary = useMemo(() => {
    const admins = users.filter((u) => u.role === 'Admin').length;
    const managers = users.filter((u) => u.role === 'Manager').length;
    return { total: users.length, admins, managers };
  }, [users]);

  if (currentUserProfile.role !== 'Admin') {
    return (
      <div className="p-6 lg:p-12 max-w-lg mx-auto text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={22} />
        </div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Admin access required
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
          Only workspace administrators can view and modify member permissions.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            User Management
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Assign workspace roles and inspect notification routing addresses.
          </p>
        </div>
        {!isLoading && (
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {roleSummary.total} {roleSummary.total === 1 ? 'member' : 'members'} · {roleSummary.admins}{' '}
            {roleSummary.admins === 1 ? 'admin' : 'admins'}
          </span>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-medium text-rose-800 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="relative bg-white dark:bg-[#111827] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <LoadingBar
          isLoading={isLoading || updatingUid !== null}
          className="absolute top-0 left-0 right-0 z-10"
          label="Updating members"
        />
        {isLoading ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {[1, 2, 3, 4].map((row) => (
              <div
                key={row}
                className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-36 bg-slate-200 dark:bg-slate-800 rounded" />
                </div>
                <div className="h-4 w-48 bg-slate-100 dark:bg-slate-800/70 rounded hidden sm:block" />
                <div className="h-8 w-28 bg-slate-100 dark:bg-slate-800 rounded-lg" />
              </div>
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Users size={22} />
            </div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No members found
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Workspace accounts will appear here after users sign in.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto smooth-scroll overscroll-x-contain">
            <table className="w-full text-left text-sm border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-slate-50/90 dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3.5">Member</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {users.map((u) => {
                  const isSelf = u.uid === currentUserProfile.uid;
                  return (
                    <tr
                      key={u.uid}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            src={u.photoURL || null}
                            name={u.displayName}
                            size="sm"
                            className="w-8 h-8 text-xs shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="font-medium text-slate-900 dark:text-slate-100 block truncate">
                              {u.displayName}
                              {isSelf && (
                                <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">
                                  (You)
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col">
                          <span className="text-slate-700 dark:text-slate-300 font-mono text-xs">
                            {u.email}
                          </span>
                          {u.notificationEmail && u.notificationEmail !== u.email && (
                            <span
                              className="text-[11px] text-tawny-port dark:text-rose-300 font-medium flex items-center gap-1 mt-0.5"
                              title="Notifications routed to this email"
                            >
                              <Mail size={11} /> {u.notificationEmail}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {updatingUid === u.uid && (
                            <Spinner size="xs" className="text-tawny-port dark:text-rose-300" label="Saving role" />
                          )}
                          <div className="w-32 text-left">
                            <CustomSelect
                              ariaLabel={`Role for ${u.displayName}`}
                              value={u.role || 'Developer'}
                              onChange={(val) => handleRoleChange(u.uid, val as UserRole)}
                              disabled={isSelf || updatingUid === u.uid}
                              variant="inline"
                              align="right"
                              menuMinWidth={148}
                              options={[
                                { value: 'Admin', label: 'Admin', dotClassName: 'bg-tawny-port dark:bg-rose-400' },
                                { value: 'Manager', label: 'Manager', dotClassName: 'bg-amber-500' },
                                { value: 'Developer', label: 'Developer', dotClassName: 'bg-sky-500' },
                              ]}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
