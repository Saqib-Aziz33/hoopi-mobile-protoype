import type { TaskBoardDetail, TaskSummary } from "./types";
import { dayKey, topLevel } from "./model";

const DAY_MS = 86400000;

export function dashboardData(
  board: TaskBoardDetail,
  source: TaskSummary[],
  now = new Date(),
) {
  const tasks = topLevel(source).filter((task) => !task.is_archived);
  const doneColumns = new Set(
    board.columns
      .filter((column) => column.category === "done")
      .map((column) => column.id),
  );
  const isDone = (task: TaskSummary) =>
    !!task.completed_at || doneColumns.has(task.column_id);
  const open = tasks.filter((task) => !isDone(task));
  const today = dayKey(now);
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const isOverdue = (task: TaskSummary) =>
    !!dayKey(task.due_at) && dayKey(task.due_at) < today;
  const dueSoon = (task: TaskSummary) =>
    !!dayKey(task.due_at) &&
    dayKey(task.due_at) >= today &&
    dayKey(task.due_at) <= dayKey(nextWeek);
  const people = new Map<
    string,
    { key: string; name: string; tasks: TaskSummary[]; unassigned: boolean }
  >();
  for (const task of tasks) {
    for (const person of task.assignees?.length ? task.assignees : [null]) {
      const key = person ? String(person.user_id) : "unassigned";
      const row = people.get(key) ?? {
        key,
        name: person ? (person.name ?? "Member") : "Unassigned",
        tasks: [],
        unassigned: !person,
      };
      row.tasks.push(task);
      people.set(key, row);
    }
  }
  const assignees = [...people.values()]
    .map((row) => {
      const completed = row.tasks.filter(isDone);
      const active = row.tasks.filter((task) => !isDone(task));
      const durations = completed
        .map(
          (task) =>
            (new Date(task.completed_at ?? "").getTime() -
              new Date(task.created_at).getTime()) /
            DAY_MS,
        )
        .filter((days) => Number.isFinite(days) && days >= 0);
      return {
        key: row.key,
        name: row.name,
        unassigned: row.unassigned,
        assigned: row.tasks.length,
        open: active.length,
        completed: completed.length,
        overdue: active.filter(isOverdue).length,
        dueSoon: active.filter(dueSoon).length,
        doneThisWeek: completed.filter((task) => {
          const elapsed =
            now.getTime() - new Date(task.completed_at ?? "").getTime();
          return elapsed >= 0 && elapsed <= 7 * DAY_MS;
        }).length,
        avgDaysToDone: durations.length
          ? durations.reduce((sum, days) => sum + days, 0) / durations.length
          : null,
        completionRate: Math.round((completed.length / row.tasks.length) * 100),
        openByPriority: [...board.priority_labels]
          .reverse()
          .map((priority) => ({
            ...priority,
            count: active.filter((task) => task.priority === priority.key)
              .length,
          })),
      };
    })
    .sort(
      (a, b) =>
        Number(a.unassigned) - Number(b.unassigned) ||
        b.open - a.open ||
        b.assigned - a.assigned ||
        a.name.localeCompare(b.name),
    );
  const done = tasks.length - open.length;
  return {
    tasks,
    assignees,
    stats: {
      total: tasks.length,
      open: open.length,
      done,
      overdue: open.filter(isOverdue).length,
      progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    },
    deadlines: open
      .filter((task) => isOverdue(task) || dueSoon(task))
      .sort((a, b) => (a.due_at ?? "").localeCompare(b.due_at ?? "")),
  };
}
