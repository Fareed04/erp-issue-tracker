import { EmailLogEntry } from '../types';

export interface SendEmailParams {
  to: string;
  recipientName?: string;
  subject: string;
  type: 'assignment' | 'status_change' | 'comment' | 'deadline' | 'test';
  issueId?: string;
  issueTitle?: string;
  details?: {
    actionText?: string;
    taskTitle?: string;
    priority?: string;
    status?: string;
    dueDate?: string;
    description?: string;
    actorName?: string;
    actorPhoto?: string;
    commentText?: string;
  };
}

const EMAIL_LOGS_CACHE_KEY = 'erp-email-logs-cache';
const MAX_CACHED_LOGS = 100;

function readCachedEmailLogs(): EmailLogEntry[] {
  try {
    const raw = localStorage.getItem(EMAIL_LOGS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCachedEmailLogs(logs: EmailLogEntry[]): void {
  try {
    localStorage.setItem(EMAIL_LOGS_CACHE_KEY, JSON.stringify(logs.slice(0, MAX_CACHED_LOGS)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function mergeEmailLogs(primary: EmailLogEntry[], secondary: EmailLogEntry[]): EmailLogEntry[] {
  const byId = new Map<string, EmailLogEntry>();
  for (const entry of [...primary, ...secondary]) {
    if (entry && entry.id && !byId.has(entry.id)) {
      byId.set(entry.id, entry);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => new Date(b.sentAt || 0).getTime() - new Date(a.sentAt || 0).getTime())
    .slice(0, MAX_CACHED_LOGS);
}

async function fetchJsonWithRetry(
  url: string,
  options: RequestInit = {},
  retries = 2,
  retryDelayMs = 350
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...options,
        headers: {
          Accept: 'application/json',
          ...(options.headers || {}),
        },
      });
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, retryDelayMs * (attempt + 1)));
      }
    }
  }

  throw lastError;
}

async function safeParseJson(res: Response): Promise<any> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export const sendEmail = async (params: SendEmailParams): Promise<{
  success: boolean;
  messageId?: string;
  previewUrl?: string | null;
  status: 'sent' | 'simulated' | 'failed';
  error?: string;
}> => {
  try {
    const res = await fetchJsonWithRetry(
      '/api/send-email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
      },
      1
    );

    const data = await safeParseJson(res);
    if (!res.ok || !data) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }

    const logEntry: EmailLogEntry = {
      id: data.messageId || `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      to: params.to,
      recipientName: params.recipientName || params.to.split('@')[0],
      subject: params.subject,
      type: params.type,
      issueId: params.issueId,
      issueTitle: params.issueTitle,
      sentAt: new Date().toISOString(),
      previewUrl: data.previewUrl ?? null,
      status: data.status || 'sent',
    };
    writeCachedEmailLogs(mergeEmailLogs([logEntry], readCachedEmailLogs()));

    return data;
  } catch (err: any) {
    console.warn('[emailService] Email dispatch unavailable:', err?.message || err);
    return {
      success: false,
      status: 'failed',
      error: err?.message || 'Unable to reach email service right now.',
    };
  }
};

export const sendTestEmail = async (to: string, recipientName?: string): Promise<{
  success: boolean;
  previewUrl?: string | null;
  status: string;
  error?: string;
}> => {
  try {
    const res = await fetchJsonWithRetry(
      '/api/test-email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ to, recipientName }),
      },
      1
    );

    const data = await safeParseJson(res);
    if (!res.ok || !data) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }

    if (data.success) {
      const logEntry: EmailLogEntry = {
        id: data.messageId || `test-${Date.now()}`,
        to,
        recipientName: recipientName || to.split('@')[0],
        subject: '[TaskFlow] Test Notification Email',
        type: 'test',
        issueTitle: 'Notification Configuration Test',
        sentAt: new Date().toISOString(),
        previewUrl: data.previewUrl ?? null,
        status: (data.status as EmailLogEntry['status']) || 'simulated',
      };
      writeCachedEmailLogs(mergeEmailLogs([logEntry], readCachedEmailLogs()));
    }

    return data;
  } catch (err: any) {
    return {
      success: false,
      status: 'failed',
      error: err?.message || 'Email service is temporarily unreachable. Please try again in a moment.',
    };
  }
};

export const fetchEmailLogs = async (): Promise<EmailLogEntry[]> => {
  const cached = readCachedEmailLogs();

  try {
    const res = await fetchJsonWithRetry('/api/email-logs', { method: 'GET' }, 2, 350);
    if (!res.ok) {
      return cached;
    }

    const data = await safeParseJson(res);
    if (!data || !Array.isArray(data.logs)) {
      return cached;
    }

    const merged = mergeEmailLogs(data.logs, cached);
    writeCachedEmailLogs(merged);
    return merged;
  } catch {
    // Gracefully return locally cached logs when the backend endpoint is transiently unreachable
    return cached;
  }
};
