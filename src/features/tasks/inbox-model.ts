import type { TaskInboxContentItem, TaskInboxImportPayload } from "./types";

export interface InboxSource {
  key: string;
  kind: "integration" | "mcp";
  slug: string;
  name: string;
}
export interface InboxConnection {
  app_slug: string;
  status: string;
  is_enabled?: boolean;
}
export interface InboxServer {
  slug: string;
  name: string;
  auth_mode: string;
  oauth_connected: boolean;
  is_enabled?: boolean;
}

export function buildInboxSources(
  connections: InboxConnection[],
  servers: InboxServer[],
): InboxSource[] {
  const sources = new Map<string, InboxSource>();
  for (const connection of connections) {
    if (connection.status !== "connected" || connection.is_enabled === false)
      continue;
    const key = `integration:${connection.app_slug}`;
    sources.set(key, {
      key,
      kind: "integration",
      slug: connection.app_slug,
      name: connection.app_slug
        .replace(/[_-]+/g, " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    });
  }
  for (const server of servers) {
    if (
      server.is_enabled === false ||
      (server.auth_mode === "oauth" && !server.oauth_connected)
    )
      continue;
    const key = `mcp:${server.slug}`;
    sources.set(key, {
      key,
      kind: "mcp",
      slug: server.slug,
      name: server.name,
    });
  }
  const meetingNotes =
    /fathom|fireflies|otter|tl;?dv|grain|gong|zoom|meet|calendar|teams|transcript/i;
  return [...sources.values()].sort(
    (a, b) =>
      Number(meetingNotes.test(b.name + b.slug)) -
        Number(meetingNotes.test(a.name + a.slug)) ||
      a.name.localeCompare(b.name),
  );
}

export function isImportRunning(run: { status: string }) {
  return [
    "pending",
    "queued",
    "running",
    "awaiting_approval",
    "awaiting_user",
  ].includes(run.status);
}

export function inboxImportPayload(
  source: InboxSource,
  sinceAt: string,
  options: {
    skillId?: number;
    userStory: boolean;
    instructions: string;
    items?: TaskInboxContentItem[];
  },
  now = new Date(),
): TaskInboxImportPayload {
  const since = new Date(sinceAt);
  const days = (now.getTime() - since.getTime()) / 86400000;
  if (!Number.isFinite(days) || days < 0)
    throw new Error("Choose a valid date that is not in the future.");
  if (options.items && !options.items.length)
    throw new Error("Select at least one item to pull.");
  if (options.items && options.items.length > 100)
    throw new Error("Select at most 100 items per pull.");
  if (options.instructions.trim().length > 2000)
    throw new Error("Keep instructions within 2,000 characters.");
  return {
    source_kind: source.kind,
    source_slug: source.slug,
    since_at: since.toISOString(),
    since_days: Math.max(1, Math.min(90, Math.round(days))),
    skill_id: options.skillId,
    user_story_mode: options.userStory,
    instructions: options.instructions.trim() || undefined,
    task_status: "Needs review",
    ...(options.items
      ? {
          items: options.items.map(({ id, title, date }) => ({
            id,
            title,
            date,
          })),
        }
      : {}),
  };
}
