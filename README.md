# ERP Tracker

A full-stack issue, bug, and task tracking platform built to monitor workflows, delays, dependencies, and time spent across an in-house ERP system.

## Features

### Views & Workflow
- **Executive Bento Dashboard**:
  - Live KPI strip (**Total Items**, **Active Bugs**, **Blocked**, and **Completed**) with completion percentage and total logged hours in tabular numerals.
  - Interactive **Workflow Distribution** bar chart and **Breakdown by Type** donut chart with centered totals and percentage shares.
  - Actionable **Attention Required** queue highlighting overdue, blocked, and high-priority open items for one-click inspection.
- **Kanban Board**: Drag-and-drop task management across `Draft`, `To Do`, `In Progress`, `Blocked`, and `Done` columns, with segmented **Swimlane** grouping (`None`, `Assignee`, `Priority`).
  - Displays **assignment date & time** along with a **live pending duration** indicator (with age-based visual cues) on each card.
  - Displays **total logged time** directly on every issue card, with an hour/minute breakdown on hover.
  - Highlights active **blocker dependencies**, **resolved prerequisites**, and **delay causes**.
  - Uses separate mouse (`distance: 5px`) and touch (`220ms` press-and-hold) drag sensors so mobile swipes scroll natively without accidentally hijacking drag gestures.
- **Issue List**: Interactive **column sorting** (`Title`, `Status`, `Priority`, `Logged`, `Created`), multi-select bulk updates (status and priority), overdue highlighting, inline dependency indicators, tabular **Logged** hours and dates, empty states with quick filter reset, and one-click **Excel (`.xlsx`) export**.
- **Filter Bar**: Unified search and filtering across Dashboard and Issue List views with `/` keyboard shortcut focus, dropdowns (Type, Status, Priority, Assignee, Reporter), a date range picker, dismissible active filter chips, and a reset counter.

### Issue Management, Time Tracking & Audit History
- **Time Tracking**:
  - Log hours spent on any issue from the **Time Log** tab (or via the quick **Log Hours** shortcut in the Details view).
  - Supports quick-add presets (`+0.25h`, `+0.5h`, `+1h`, `+2h`), custom decimal hours, work dates, and optional notes.
  - Uses atomic Firestore transactions to keep each issue's `totalLoggedHours` synchronized across Kanban cards, the Issue List, the Dashboard, and Excel exports, while automatically recording entries in the Activity Log.
  - Entry authors and Admins can remove time entries.
- **Read-Only Activity Log Tab**: Dedicated chronological timeline inside the Issue Modal unifying status transitions, structured field before/after diffs, comments, and time log events with category filtering (`All`, `Status`, `Fields`, `Comments`, `Time`).
- **Issue Dependencies**: Link issues with `Blocked by`, `Blocks`, and `Relates to` relationships, surfaced across the Issue Modal, Kanban Board cards, and Issue List.
- **Voice Notes & Dictation**: Record audio voice notes on issues with playback speed controls, plus browser speech-to-text dictation for issue descriptions with inline non-blocking error feedback.
- **Comments**: Real-time threaded comments per issue with `Ctrl/⌘ + Enter` quick posting.

### Administration, Accessibility & Performance
- **Google Authentication & RBAC**: Firebase Google sign-in with `Admin`, `Manager`, and `Developer` roles and a dedicated **Manage Users** view.
- **Admin Database Explorer**: Built-in Firestore records viewer for Admins to inspect issues, users, comments, audit logs, and email logs in Table or Raw JSON mode, with an accessible Document Inspector modal and JSON/Excel export.
- **Notifications & Toast Feedback**: In-app notification center for assignments, status changes, comments, and approaching deadlines, paired with non-blocking accessible (`aria-live="polite"`) toast alerts and optional SMTP email delivery (with simulated logging fallback when SMTP is not configured).
- **Keyboard Shortcuts Guide**: Dedicated onboarding modal (`?` or header/sidebar trigger) documenting all workspace shortcuts and explaining how to search (`/`) and create new issues (`n`).
- **Design System & Accessibility**:
  - Perceptually uniform OKLCH color tokens with brand-tinted light and dark neutrals, `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` typography, tabular numerals, and unboxed metadata hierarchy.
  - Accessible modal dialogs (`role="dialog"`, `aria-modal`, `Escape` and backdrop dismissal), visible `focus-visible` outlines, skeleton loaders matching view geometry, and `prefers-reduced-motion` support.
- **Mobile & Scroll Performance**:
  - Native touch momentum scrolling on coarse-pointer devices (automatically bypassing desktop wheel-interpolation listeners), dynamic viewport height (`100dvh`), memoized views and charts, and lightweight mobile compositing without per-frame `backdrop-blur` overhead.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Recharts, `@dnd-kit`, Motion, `date-fns`, SheetJS (`xlsx`)
- **Backend**: Express (`server.ts`), Nodemailer, Helmet, Express Rate Limit
- **Database & Auth**: Firebase Authentication & Cloud Firestore

## Firestore Data Model

| Collection Path | Description |
| --- | --- |
| `/users/{userId}` | User profiles, roles (`Admin`, `Manager`, `Developer`), and notification preferences |
| `/users/{userId}/notifications/{notificationId}` | Per-user in-app notifications |
| `/issues/{issueId}` | Tasks, bugs, and issues (`status`, `priority`, `assignedAt`, `totalLoggedHours`, `links`, `delay_cause`, `dueDate`, `voiceNoteUrl`) |
| `/issues/{issueId}/timeLogs/{timeLogId}` | Individual time-tracking entries (`hours`, `date`, `note`, `userId`, `timestamp`) |
| `/issues/{issueId}/comments/{commentId}` | Threaded discussion comments |
| `/issues/{issueId}/activities/{activityId}` | Chronological audit trail of status changes, field diffs, comments, and time logs |

## Getting Started

### Prerequisites
- Node.js 20+
- A configured Firebase project (`firebase-applet-config.json` in the project root)

### Installation
```bash
npm install
```

### Environment Variables
Create a `.env` file based on `.env.example` (optional SMTP variables enable live email delivery):

```env
# Server
PORT=3000
NODE_ENV=development
APP_URL=http://localhost:3000

# Optional SMTP Email Notifications
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_smtp_user
SMTP_PASS=your_smtp_password
SMTP_FROM="TaskFlow Notifications <notifications@example.com>"
```

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Express + Vite development server on port `3000` |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm run start` | Start the production server (`node server.ts`) |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |

## Keyboard Shortcuts

- `/` — Focus the issue search input (switches to Issue List if the filter bar is hidden)
- `n` — Open the **Create New Issue** modal from any view
- `?` — Toggle the **Keyboard Shortcuts** help guide
- `Esc` — Close the active modal, inspector, or shortcuts guide
- `Ctrl / ⌘ + Enter` — Post a comment while editing in the Comments tab
- `Shift + Mouse Wheel` — Scroll horizontally on the Kanban Board and Issue List table
