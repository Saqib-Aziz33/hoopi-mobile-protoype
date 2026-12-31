# Mobile project management migration

Branch: `feature/ai-project-management`.

## Boards list refinement and current web review

The second tab and its screen are named Boards. The list uses the bundled
Hoopi mark and board name, with one small line of task counts and review
requests. Board descriptions and the large card layout have been removed.
The header has a horizontal summary strip: Total boards, All tasks, Open tasks,
and Completed. Totals follow the active/archive selection and remain independent
of the search text, so searching does not change the workspace totals.
The Project assistant expands on demand instead of occupying the list area.

Reviewed the latest locally available desktop changes, including
`f9d91826` (workspace/detail polish), `bf8a361c` and `3a2a1a7c`
(dashboard customization), `b04df9be` (custom-column filters), and
`b1302f94` (My Work high-priority and AI-assigned counts). The board totals
follow `all-boards-summary-cards.tsx`: completed is total minus open, clamped
at zero. The compact assistant follows the desktop's collapsible entry.
Review indicators continue to link to the existing mobile task-review flow.

Desktop custom-column filters, configurable analytics widgets, expanded My Work
filters, and the richer task drawer remain parity follow-ups. No new web changes
were fetched; this review uses the checked-out local web source and excludes `/m/`.

## My Work navigation refinement

The sign-in destination is now My Work. The bottom bar is My Work, Tasks,
a raised Add action, Chat, and More. Activity is available from More.
My Work uses a single horizontal analytics strip for all open, in-progress,
overdue, due-today and completed tasks. Filters also scroll horizontally to
keep task rows visible. The header includes workspace selection and My Apps.
Tasks opens the board list, and selecting a board opens its existing views.

The center Add action opens a task sheet without navigating away. On a board
or one of its task detail screens it creates a task on that board. Elsewhere,
it creates a personal task in My Work's My Tasks section. Switching workspaces
remounts the action so a draft cannot retain another workspace's destination.
Chat has a workspace board picker; the selected board reference accompanies
each request and the request remains pinned to the selected workspace.

Latest targeted task/chat checks: 38 passed. TypeScript and lint were rerun
for this revision. Native device review of the elevated button, sheets,
horizontal scrolling and keyboard behavior is still pending.

## Web review

Reviewed the desktop dashboard routes and task components; excluded `/m/`.
The desktop sidebar leads with Tasks, Agents and Chat. Tasks contains boards,
My Work, My Apps, archive, templates, planning and workspace analytics.
The board route supports list, Kanban, calendar, timeline and dashboard views,
filters, bulk edits, AI planning, agent reviews and board configuration.
New board creation offers AI planning, templates, scratch and external sources.
My Work combines personal inbox tasks and assignments across boards; My Apps
retrieves connected content and turns selected items into tasks.

Sources: `kbrain/web/src/components/app-sidebar.tsx`, `tasks/tasks-panel.tsx`,
`tasks/new-board-dialog.tsx`, `tasks/my-work-tabs.tsx`,
`tasks/all-boards-summary-cards.tsx`, dashboard task pages (including `[boardId]`),
and `src/lib/tasks/plan-prompt.ts`.

## Agreed scope

Prioritize the core project workflow. Keep Knowledge, Files and account tools
under More. Preserve native interactions, the logo palette and reusable tokens.
No web, backend, dependency, authentication or deployment changes.

## Implementation plan

1. Lead with Projects after login; expose My Work, AI Chat, Activity and More.
2. Share workspace-scoped task queries between Projects and My Work.
3. Rebuild project home around an AI planning entry, workspace totals, active
   and archived boards, search, review requests and four creation paths.
4. Combine personal and assigned work, deduplicate it, and add due-date filters
   and correct completion checks using each board's done-category statuses.
5. Bring project context forward on boards with summary counts and a visible
   assistant entry alongside existing task views, editing and delegation.
6. Update entry copy and docs; run lint, TypeScript and task regression fixtures.

## Feature mapping and limits

| Desktop workflow | Mobile implementation |
| --- | --- |
| Project boards and archive | Projects home, searchable boards and archive filter |
| New board / AI plan | Shared creation sheet; AI, templates, scratch, connected source entry |
| My Work | Dedicated tab with personal and cross-board assignments |
| My Apps | Connected-source retrieval and selected-item import via My Work |
| Board views | Existing native List, Board, Calendar, Timeline and Dashboard |
| Agent collaboration | Existing people/agent assignment, questions, approvals and result review |
| Board AI | Contextual assistant route and visible board entry |
| Knowledge, files, account | More |

Advanced desktop capabilities are separate follow-up work: configurable workspace
analytics, task attachments, dependencies, recurrence, milestone editing,
monitor scheduling, external push, spreadsheet import/export parity, public UUID
route migration, standalone agent/record/framework management and governance.
The mobile API's existing numeric contracts are retained for this frontend scope.
No full desktop parity is claimed. Native device review is still required.

## Validation

- `npx tsc --noEmit`: passed.
- `npm run lint`: passed.
- `node --test scripts/*.test.cjs`: 79 passed, 0 failed. New cases cover merged
  personal/assigned work, deduplication, archive exclusion, done-category
  completion on the correct board, and local-calendar deadline filters.
- `git diff --check`: passed.

Device review remains pending. Check login landing, all five tabs, switching
workspaces from Projects and More, creating boards from scratch and templates,
AI planning and opening its board, My Work filters, My Apps source selection,
task editing and agent review, archived boards, and native back navigation.
No live API writes or native device sessions were used for these checks.
