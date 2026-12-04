import { 
  collection, 
  getDocs, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  query, 
  orderBy, 
  writeBatch,
  getDoc,
  setDoc,
  onSnapshot,
  where,
  runTransaction
} from 'firebase/firestore';
import { db } from '../firebase';
import { Issue, CreateIssuePayload, BulkUpdatePayload, UserProfile, ActivityLog, ActivityFieldChange, Comment, AppNotification, TimeLog } from '../types';
import { sendEmail, sendTestEmail, fetchEmailLogs } from './email';
import { roundHours, formatLoggedHours } from '../utils/time';

export { sendEmail, sendTestEmail, fetchEmailLogs };

const ISSUES_COLLECTION = 'issues';
const USERS_COLLECTION = 'users';

export const checkPermission = async (userId: string | undefined, action: 'create' | 'update' | 'delete', issue?: Issue) => {
  if (!userId) throw new Error('Unauthorized');
  const profile = await getUserProfile(userId);
  const role = profile?.role || 'Developer';
  
  if (role === 'Admin') return true;
  
  if (action === 'delete') throw new Error('Only Admins can delete issues.');
  if (action === 'update' && issue) {
    if (role === 'Manager') return true;
    if (issue.assigneeUid !== userId && issue.reporterUid !== userId) {
      throw new Error('Developers can only update issues assigned to them or reported by them.');
    }
  }
  return true;
};

const formatStatusLabel = (status?: string | null) => {
  if (!status) return 'None';
  const labels: Record<string, string> = {
    draft: 'Draft',
    todo: 'To Do',
    in_progress: 'In Progress',
    blocked: 'Blocked',
    done: 'Done',
  };
  return labels[status] || status.replace('_', ' ');
};

const formatCapitalized = (value?: string | null) => {
  if (!value) return 'None';
  return value.charAt(0).toUpperCase() + value.slice(1).replace('_', ' ');
};

export const logActivity = async (
  issueId: string,
  user: { uid: string; displayName: string | null; photoURL: string | null },
  action: string,
  details: string,
  extra?: { changes?: ActivityFieldChange[]; commentText?: string | null }
) => {
  const now = new Date().toISOString();
  const activityData: Record<string, any> = {
    issueId,
    userId: user.uid,
    userName: user.displayName || 'Anonymous',
    userPhoto: user.photoURL || null,
    action,
    details,
    timestamp: now,
  };
  if (extra?.changes && extra.changes.length > 0) {
    activityData.changes = extra.changes;
  }
  if (extra?.commentText !== undefined) {
    activityData.commentText = extra.commentText;
  }
  await addDoc(collection(db, ISSUES_COLLECTION, issueId, 'activities'), activityData);
};

export const subscribeToIssueActivities = (issueId: string, callback: (activities: ActivityLog[]) => void) => {
  const q = query(collection(db, ISSUES_COLLECTION, issueId, 'activities'), orderBy('timestamp', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const activities = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ActivityLog));
    callback(activities);
  });
};

export const addComment = async (issueId: string, user: any, text: string) => {
  const now = new Date().toISOString();
  const commentData = {
    issueId,
    userId: user.uid,
    userName: user.displayName || 'Anonymous',
    userPhoto: user.photoURL || null,
    text,
    timestamp: now,
  };
  await addDoc(collection(db, ISSUES_COLLECTION, issueId, 'comments'), commentData);
  await logActivity(issueId, user, 'commented', 'Added a comment', { commentText: text });
  
  // Notify assignee and reporter
  const issueDoc = await getDoc(doc(db, ISSUES_COLLECTION, issueId));
  if (issueDoc.exists()) {
    const issue = issueDoc.data() as Issue;
    const usersToNotify = new Set<string>();
    if (issue.assigneeUid && issue.assigneeUid !== user.uid) usersToNotify.add(issue.assigneeUid);
    if (issue.reporterUid && issue.reporterUid !== user.uid) usersToNotify.add(issue.reporterUid);
    
    for (const uid of usersToNotify) {
      const profile = await getUserProfile(uid);
      if (profile?.preferences?.notifyOnComment !== false) {
        await createNotification(uid, {
          title: 'New Comment',
          message: `${user.displayName || 'Someone'} commented on "${issue.title}"`,
          type: 'info',
          linkToIssueId: issueId,
        });
      }

      // Email notification
      const recipientEmail = profile?.notificationEmail || profile?.email;
      const emailEnabled = profile?.preferences?.emailNotificationsEnabled !== false;
      const emailOnComment = profile?.preferences?.emailOnComment !== false;
      if (recipientEmail && emailEnabled && emailOnComment) {
        sendEmail({
          to: recipientEmail,
          recipientName: profile?.displayName,
          subject: `[TaskFlow] New comment on: ${issue.title}`,
          type: 'comment',
          issueId,
          issueTitle: issue.title,
          details: {
            actionText: `${user.displayName || 'A team member'} added a comment on task "${issue.title}".`,
            taskTitle: issue.title,
            priority: issue.priority,
            status: issue.status,
            commentText: text,
            actorName: user.displayName || 'Team Member',
          },
        }).catch(err => console.error('Failed to send comment email:', err));
      }
    }
  }
};

export const subscribeToComments = (issueId: string, callback: (comments: Comment[]) => void) => {
  const q = query(collection(db, ISSUES_COLLECTION, issueId, 'comments'), orderBy('timestamp', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const comments = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Comment));
    callback(comments);
  });
};

export const subscribeToTimeLogs = (issueId: string, callback: (logs: TimeLog[]) => void) => {
  const q = query(collection(db, ISSUES_COLLECTION, issueId, 'timeLogs'), orderBy('timestamp', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const logs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as TimeLog));
    callback(logs);
  });
};

export const logTime = async (
  issueId: string,
  user: { uid: string; displayName: string | null; photoURL: string | null },
  hours: number,
  note?: string,
  date?: string
): Promise<TimeLog> => {
  const cleanHours = roundHours(hours);
  if (cleanHours <= 0 || cleanHours > 1000) {
    throw new Error('Logged hours must be greater than 0 and at most 1000.');
  }

  const trimmedNote = note?.trim() ? note.trim().slice(0, 500) : null;
  const logDate = date || new Date().toISOString().split('T')[0];
  const now = new Date().toISOString();

  const issueRef = doc(db, ISSUES_COLLECTION, issueId);
  const timeLogRef = doc(collection(db, ISSUES_COLLECTION, issueId, 'timeLogs'));

  const timeLogData: Omit<TimeLog, 'id'> = {
    issueId,
    userId: user.uid,
    userName: user.displayName || 'Anonymous',
    userPhoto: user.photoURL || null,
    hours: cleanHours,
    note: trimmedNote,
    date: logDate,
    timestamp: now,
  };

  await runTransaction(db, async (tx) => {
    const issueSnap = await tx.get(issueRef);
    if (!issueSnap.exists()) {
      throw new Error('Issue not found.');
    }
    const currentTotal = Number(issueSnap.data().totalLoggedHours || 0);
    const nextTotal = roundHours(currentTotal + cleanHours);

    tx.set(timeLogRef, timeLogData);
    tx.update(issueRef, {
      totalLoggedHours: nextTotal,
      updated_at: now,
    });
  });

  await logActivity(
    issueId,
    user,
    'logged_time',
    `Logged ${formatLoggedHours(cleanHours)}${trimmedNote ? ` — "${trimmedNote}"` : ''}`
  );

  return { id: timeLogRef.id, ...timeLogData };
};

export const deleteTimeLog = async (
  issueId: string,
  timeLogId: string,
  user: { uid: string; displayName: string | null; photoURL: string | null }
): Promise<void> => {
  const issueRef = doc(db, ISSUES_COLLECTION, issueId);
  const timeLogRef = doc(db, ISSUES_COLLECTION, issueId, 'timeLogs', timeLogId);
  const now = new Date().toISOString();

  let removedHours = 0;

  await runTransaction(db, async (tx) => {
    const [issueSnap, logSnap] = await Promise.all([tx.get(issueRef), tx.get(timeLogRef)]);
    if (!issueSnap.exists() || !logSnap.exists()) return;

    const logData = logSnap.data() as Omit<TimeLog, 'id'>;
    removedHours = Number(logData.hours || 0);
    const currentTotal = Number(issueSnap.data().totalLoggedHours || 0);
    const nextTotal = Math.max(0, roundHours(currentTotal - removedHours));

    tx.delete(timeLogRef);
    tx.update(issueRef, {
      totalLoggedHours: nextTotal,
      updated_at: now,
    });
  });

  if (removedHours > 0) {
    await logActivity(
      issueId,
      user,
      'removed_time',
      `Removed ${formatLoggedHours(removedHours)} logged time entry`
    );
  }
};

export const createNotification = async (userId: string, data: Omit<AppNotification, 'id' | 'userId' | 'read' | 'timestamp'>) => {
  const now = new Date().toISOString();
  const notificationData = {
    ...data,
    userId,
    read: false,
    timestamp: now,
  };
  await addDoc(collection(db, USERS_COLLECTION, userId, 'notifications'), notificationData);
};

export const subscribeToNotifications = (userId: string, callback: (notifications: AppNotification[]) => void) => {
  const q = query(collection(db, USERS_COLLECTION, userId, 'notifications'), orderBy('timestamp', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const notifications = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AppNotification));
    callback(notifications);
  });
};

export const markNotificationAsRead = async (userId: string, notificationId: string) => {
  await updateDoc(doc(db, USERS_COLLECTION, userId, 'notifications', notificationId), { read: true });
};

export const markAllNotificationsAsRead = async (userId: string) => {
  const q = query(collection(db, USERS_COLLECTION, userId, 'notifications'), where('read', '==', false));
  const snapshot = await getDocs(q);
  const batch = writeBatch(db);
  snapshot.docs.forEach(doc => {
    batch.update(doc.ref, { read: true });
  });
  await batch.commit();
};

export const fetchIssues = async (): Promise<Issue[]> => {
  const q = query(collection(db, ISSUES_COLLECTION), orderBy('created_at', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Issue));
};

export const subscribeToIssues = (callback: (issues: Issue[]) => void) => {
  const q = query(collection(db, ISSUES_COLLECTION), orderBy('created_at', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const issues = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Issue));
    callback(issues);
  });
};

export const createIssue = async (payload: CreateIssuePayload, user: any): Promise<Issue> => {
  if (user) {
    await checkPermission(user.uid, 'create');
  }

  const now = new Date().toISOString();
  const hasAssignee = Boolean(payload.assigneeUid || payload.assigneeName);
  const data = {
    ...payload,
    assignedAt: hasAssignee ? (payload.assignedAt || now) : null,
    totalLoggedHours: roundHours(payload.totalLoggedHours ?? 0),
    created_at: now,
    updated_at: now,
  };
  const docRef = await addDoc(collection(db, ISSUES_COLLECTION), data);
  if (user) {
    await logActivity(docRef.id, user, 'created', 'Created the issue');
  }
  
  if (payload.assigneeUid && payload.assigneeUid !== user?.uid) {
    const profile = await getUserProfile(payload.assigneeUid);
    if (profile?.preferences?.notifyOnAssign !== false) {
      await createNotification(payload.assigneeUid, {
        title: 'New Assignment',
        message: `You were assigned to "${payload.title}"`,
        type: 'info',
        linkToIssueId: docRef.id,
      });
    }

    // Email notification on assignment
    const recipientEmail = profile?.notificationEmail || profile?.email;
    const emailEnabled = profile?.preferences?.emailNotificationsEnabled !== false;
    const emailOnAssign = profile?.preferences?.emailOnAssign !== false && profile?.preferences?.notifyOnAssign !== false;
    if (recipientEmail && emailEnabled && emailOnAssign) {
      sendEmail({
        to: recipientEmail,
        recipientName: profile?.displayName,
        subject: `[TaskFlow] You were assigned to: ${payload.title}`,
        type: 'assignment',
        issueId: docRef.id,
        issueTitle: payload.title,
        details: {
          actionText: `${user?.displayName || 'A team member'} assigned you to a new task.`,
          taskTitle: payload.title,
          priority: payload.priority,
          status: payload.status,
          dueDate: payload.dueDate || undefined,
          description: payload.description || undefined,
          actorName: user?.displayName || 'Team Member',
        },
      }).catch(err => console.error('Failed to send assignment email:', err));
    }
  }
  
  return { id: docRef.id, ...data } as Issue;
};

export const updateIssue = async (id: string, payload: Partial<Issue>, user: any): Promise<Issue> => {
  const docRef = doc(db, ISSUES_COLLECTION, id);
  const existingDoc = await getDoc(docRef);
  const existingData = existingDoc.data() as Issue;

  if (user) {
    await checkPermission(user.uid, 'update', existingData);
  }

  const now = new Date().toISOString();

  const data: Record<string, any> = {
    ...payload,
    updated_at: now,
  };

  if (existingData) {
    const uidChanged = payload.assigneeUid !== undefined && payload.assigneeUid !== existingData.assigneeUid;
    const nameChanged = payload.assigneeName !== undefined && payload.assigneeName !== existingData.assigneeName;
    if (uidChanged || nameChanged) {
      const nextUid = payload.assigneeUid !== undefined ? payload.assigneeUid : existingData.assigneeUid;
      const nextName = payload.assigneeName !== undefined ? payload.assigneeName : existingData.assigneeName;
      data.assignedAt = nextUid || nextName ? now : null;
    }
  }

  await updateDoc(docRef, data);
  
  if (user && existingData) {
    const fieldChangeSummaries: string[] = [];
    const fieldChanges: ActivityFieldChange[] = [];
    let statusChanged = false;
    let assigneeChanged = false;
    
    if (payload.status && payload.status !== existingData.status) {
      statusChanged = true;
      await logActivity(
        id,
        user,
        'status_changed',
        `Changed status from '${formatStatusLabel(existingData.status)}' to '${formatStatusLabel(payload.status)}'`,
        {
          changes: [
            {
              field: 'status',
              label: 'Status',
              from: formatStatusLabel(existingData.status),
              to: formatStatusLabel(payload.status),
            },
          ],
        }
      );
    }

    if (payload.priority && payload.priority !== existingData.priority) {
      fieldChangeSummaries.push(`priority to '${payload.priority}'`);
      fieldChanges.push({
        field: 'priority',
        label: 'Priority',
        from: formatCapitalized(existingData.priority),
        to: formatCapitalized(payload.priority),
      });
    }
    if (payload.assigneeUid !== undefined && payload.assigneeUid !== existingData.assigneeUid) {
      const nextAssignee = payload.assigneeName || 'Unassigned';
      fieldChangeSummaries.push(`assignee to '${nextAssignee}'`);
      fieldChanges.push({
        field: 'assignee',
        label: 'Assignee',
        from: existingData.assigneeName || 'Unassigned',
        to: nextAssignee,
      });
      assigneeChanged = true;
    }
    if (payload.title && payload.title !== existingData.title) {
      fieldChangeSummaries.push(`title`);
      fieldChanges.push({
        field: 'title',
        label: 'Title',
        from: existingData.title,
        to: payload.title,
      });
    }
    if (payload.description !== undefined && (payload.description || '') !== (existingData.description || '')) {
      fieldChangeSummaries.push(`description`);
      fieldChanges.push({
        field: 'description',
        label: 'Description',
        from: existingData.description ? 'Previous description' : 'Empty',
        to: payload.description ? 'Updated description' : 'Cleared',
      });
    }
    if (payload.type && payload.type !== existingData.type) {
      fieldChangeSummaries.push(`type to '${payload.type}'`);
      fieldChanges.push({
        field: 'type',
        label: 'Type',
        from: formatCapitalized(existingData.type),
        to: formatCapitalized(payload.type),
      });
    }
    if (payload.dueDate !== undefined && (payload.dueDate || '') !== (existingData.dueDate || '')) {
      fieldChangeSummaries.push(`due date`);
      fieldChanges.push({
        field: 'dueDate',
        label: 'Due Date',
        from: existingData.dueDate || 'None',
        to: payload.dueDate || 'None',
      });
    }
    if (payload.delay_cause !== undefined && (payload.delay_cause || '') !== (existingData.delay_cause || '')) {
      fieldChangeSummaries.push(`delay cause`);
      fieldChanges.push({
        field: 'delay_cause',
        label: 'Delay Cause',
        from: existingData.delay_cause || 'None',
        to: payload.delay_cause || 'Cleared',
      });
    }
    if (payload.links !== undefined && JSON.stringify(payload.links) !== JSON.stringify(existingData.links || [])) {
      const prevCount = existingData.links?.length || 0;
      const nextCount = payload.links?.length || 0;
      fieldChangeSummaries.push(`dependencies`);
      fieldChanges.push({
        field: 'links',
        label: 'Dependencies',
        from: `${prevCount} linked`,
        to: `${nextCount} linked`,
      });
    }
    if (payload.voiceNoteUrl !== undefined && (payload.voiceNoteUrl || '') !== (existingData.voiceNoteUrl || '')) {
      fieldChangeSummaries.push(`voice note`);
      fieldChanges.push({
        field: 'voiceNoteUrl',
        label: 'Voice Note',
        from: existingData.voiceNoteUrl ? 'Attached' : 'None',
        to: payload.voiceNoteUrl ? 'Attached' : 'Removed',
      });
    }
    
    if (fieldChangeSummaries.length > 0) {
      await logActivity(
        id,
        user,
        'updated',
        `Updated ${fieldChangeSummaries.join(', ')}`,
        { changes: fieldChanges }
      );
    }
    
    // Notifications
    const title = payload.title || existingData.title;
    
    if (assigneeChanged && payload.assigneeUid && payload.assigneeUid !== user.uid) {
      const profile = await getUserProfile(payload.assigneeUid);
      if (profile?.preferences?.notifyOnAssign !== false) {
        await createNotification(payload.assigneeUid, {
          title: 'New Assignment',
          message: `You were assigned to "${title}"`,
          type: 'info',
          linkToIssueId: id,
        });
      }

      // Email notification on assignment update
      const recipientEmail = profile?.notificationEmail || profile?.email;
      const emailEnabled = profile?.preferences?.emailNotificationsEnabled !== false;
      const emailOnAssign = profile?.preferences?.emailOnAssign !== false && profile?.preferences?.notifyOnAssign !== false;
      if (recipientEmail && emailEnabled && emailOnAssign) {
        sendEmail({
          to: recipientEmail,
          recipientName: profile?.displayName,
          subject: `[TaskFlow] You were assigned to: ${title}`,
          type: 'assignment',
          issueId: id,
          issueTitle: title,
          details: {
            actionText: `${user.displayName || 'A team member'} assigned you to this task.`,
            taskTitle: title,
            priority: payload.priority || existingData.priority,
            status: payload.status || existingData.status,
            dueDate: (payload.dueDate !== undefined ? payload.dueDate : existingData.dueDate) || undefined,
            description: (payload.description !== undefined ? payload.description : existingData.description) || undefined,
            actorName: user.displayName || 'Team Member',
          },
        }).catch(err => console.error('Failed to send assignment update email:', err));
      }
    }
    
    if (statusChanged) {
      const usersToNotify = new Set<string>();
      const currentAssignee = payload.assigneeUid !== undefined ? payload.assigneeUid : existingData.assigneeUid;
      if (currentAssignee && currentAssignee !== user.uid) usersToNotify.add(currentAssignee);
      if (existingData.reporterUid && existingData.reporterUid !== user.uid) usersToNotify.add(existingData.reporterUid);
      
      for (const uid of usersToNotify) {
        const profile = await getUserProfile(uid);
        if (profile?.preferences?.notifyOnStatusChange !== false) {
          await createNotification(uid, {
            title: 'Status Changed',
            message: `"${title}" status changed to ${payload.status?.replace('_', ' ')}`,
            type: 'info',
            linkToIssueId: id,
          });
        }

        // Email notification on status change
        const recipientEmail = profile?.notificationEmail || profile?.email;
        const emailEnabled = profile?.preferences?.emailNotificationsEnabled !== false;
        const emailOnStatusChange = profile?.preferences?.emailOnStatusChange !== false;
        if (recipientEmail && emailEnabled && emailOnStatusChange) {
          sendEmail({
            to: recipientEmail,
            recipientName: profile?.displayName,
            subject: `[TaskFlow] Status updated for: ${title}`,
            type: 'status_change',
            issueId: id,
            issueTitle: title,
            details: {
              actionText: `${user.displayName || 'A team member'} updated the status to "${payload.status?.replace('_', ' ')}".`,
              taskTitle: title,
              priority: payload.priority || existingData.priority,
              status: payload.status,
              dueDate: (payload.dueDate !== undefined ? payload.dueDate : existingData.dueDate) || undefined,
              actorName: user.displayName || 'Team Member',
            },
          }).catch(err => console.error('Failed to send status change email:', err));
        }
      }
    }
  }

  const updatedDoc = await getDoc(docRef);
  return { id: updatedDoc.id, ...updatedDoc.data() } as Issue;
};

export const deleteIssue = async (id: string, user?: any): Promise<void> => {
  if (user) {
    await checkPermission(user.uid, 'delete');
  }
  const docRef = doc(db, ISSUES_COLLECTION, id);
  await deleteDoc(docRef);
};

export const bulkUpdateIssues = async (payload: BulkUpdatePayload, user: any): Promise<void> => {
  if (user) {
    const profile = await getUserProfile(user.uid);
    const role = profile?.role || 'Developer';
    if (role === 'Developer') {
      throw new Error('Developers cannot perform bulk updates.');
    }
  }

  const batch = writeBatch(db);
  const now = new Date().toISOString();
  
  const changes: string[] = [];
  const structuredChanges: ActivityFieldChange[] = [];
  if (payload.status) {
    changes.push(`status to '${formatStatusLabel(payload.status)}'`);
    structuredChanges.push({ field: 'status', label: 'Status', to: formatStatusLabel(payload.status) });
  }
  if (payload.priority) {
    changes.push(`priority to '${payload.priority}'`);
    structuredChanges.push({ field: 'priority', label: 'Priority', to: formatCapitalized(payload.priority) });
  }
  if (payload.assignee) {
    changes.push(`assignee to '${payload.assignee}'`);
    structuredChanges.push({ field: 'assignee', label: 'Assignee', to: payload.assignee });
  }
  
  const details = `Bulk updated ${changes.join(', ')}`;
  const bulkAction = payload.status && !payload.priority && !payload.assignee ? 'status_changed' : 'bulk_updated';

  payload.ids.forEach(id => {
    const docRef = doc(db, ISSUES_COLLECTION, id);
    const updateData: any = { updated_at: now };
    if (payload.status) updateData.status = payload.status;
    if (payload.priority) updateData.priority = payload.priority;
    if (payload.assignee) {
      updateData.assigneeName = payload.assignee;
      updateData.assignedAt = now;
    }
    batch.update(docRef, updateData);
    
    if (user && changes.length > 0) {
      const activityRef = doc(collection(db, ISSUES_COLLECTION, id, 'activities'));
      batch.set(activityRef, {
        issueId: id,
        userId: user.uid,
        userName: user.displayName || 'Anonymous',
        userPhoto: user.photoURL || null,
        action: bulkAction,
        details,
        changes: structuredChanges,
        timestamp: now,
      });
    }
  });
  
  await batch.commit();
};

export const getUserProfile = async (uid: string): Promise<UserProfile | null> => {
  const docRef = doc(db, USERS_COLLECTION, uid);
  const snapshot = await getDoc(docRef);
  if (snapshot.exists()) {
    const data = snapshot.data() as UserProfile;
    if (data.email === 'ologundudufareed@gmail.com' && data.role !== 'Admin') {
      const updatedProfile = { ...data, uid: snapshot.id, role: 'Admin' as const };
      await updateUserProfile(updatedProfile);
      return updatedProfile;
    }
    return { ...data, uid: snapshot.id };
  }
  return null;
};

export const updateUserProfile = async (profile: UserProfile): Promise<void> => {
  const docRef = doc(db, USERS_COLLECTION, profile.uid);
  const cleanData: any = { ...profile };
  Object.keys(cleanData).forEach(key => {
    if (cleanData[key] === undefined) {
      delete cleanData[key];
    }
  });
  await setDoc(docRef, cleanData, { merge: true });
};

export const getAllUserProfiles = async (): Promise<UserProfile[]> => {
  const snapshot = await getDocs(collection(db, USERS_COLLECTION));
  return snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile));
};
export const uploadVoiceNote = async (blob: Blob, _issueId?: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result as string);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};
