import type { TaskColumn, TaskSummary } from "./types";

export const AGENT_REVIEW_STATUS_HINT =
  "Reserved for agent work. Available after an agent completes work on this task.";

export function taskStatusLabel(column: TaskColumn): string {
  return column.is_skill_review === true &&
    !/\(agent\)$/i.test(column.name.trim())
    ? `${column.name} (Agent)`
    : column.name;
}

export function canSelectTaskStatus(
  task: Pick<TaskSummary, "column_id" | "skills"> | undefined,
  column: TaskColumn,
): boolean {
  return (
    column.is_skill_review !== true ||
    task?.column_id === column.id ||
    Boolean(
      task?.skills?.some((skill) => skill.last_run?.status === "completed"),
    )
  );
}

export function statusChoice(
  column: TaskColumn,
  tasks: (Pick<TaskSummary, "column_id" | "skills"> | undefined)[],
) {
  const disabled = tasks.some((task) => !canSelectTaskStatus(task, column));
  return {
    value: String(column.id),
    label: taskStatusLabel(column),
    color: column.color ?? undefined,
    disabled,
    description: disabled ? AGENT_REVIEW_STATUS_HINT : undefined,
  };
}
