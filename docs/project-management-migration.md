# Mobile project management migration

Branch: `feature/ai-project-management`. Keep all changes local and uncommitted.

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
