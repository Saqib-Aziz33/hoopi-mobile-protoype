import type { TaskInbox, TaskSummary } from "./types";

export type WorkFilter = "all" | "overdue" | "today" | "upcoming";

export function myWorkTasks(
  data: TaskInbox | undefined,
  scope: "all" | "inbox" | "assigned",
) {
  if (!data) return [];
  const source =
    scope === "inbox"
      ? data.board.tasks
      : scope === "assigned"
        ? data.assigned
        : [...data.board.tasks, ...data.assigned];
  return [
    ...new Map(
      source.filter((task) => !task.is_archived).map((task) => [task.id, task]),
    ).values(),
  ];
}

export function workCompleted(task: TaskSummary, data: TaskInbox) {
  const board =
    task.board_id === data.board.id
      ? data.board
      : data.boards.find((row) => row.id === task.board_id);
  return (
    !!task.completed_at ||
    board?.columns.some(
      (column) => column.id === task.column_id && column.category === "done",
    ) === true
  );
}

export function workInProgress(task: TaskSummary, data: TaskInbox) {
  const board =
    task.board_id === data.board.id
      ? data.board
      : data.boards.find((row) => row.id === task.board_id);
  return (
    !workCompleted(task, data) &&
    board?.columns.some(
      (column) => column.id === task.column_id && column.category === "active",
    ) === true
  );
}

/** Compare local calendar days; a deadline today is not overdue at midnight. */
export function matchesWorkFilter(
  task: TaskSummary,
  filter: WorkFilter,
  completed: boolean,
  now = new Date(),
) {
  if (filter === "all") return true;
  if (completed || !task.due_at) return false;
  const due = new Date(task.due_at);
  if (!Number.isFinite(due.getTime())) return false;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  );
  const week = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 8);
  if (filter === "overdue") return due < start;
  if (filter === "today") return due >= start && due < tomorrow;
  return due >= tomorrow && due < week;
}
