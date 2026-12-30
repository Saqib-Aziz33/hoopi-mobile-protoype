import { useEffect, useRef, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { C } from "@/components/ui";
import {
  useTaskAction,
  useTaskQuery,
  useTaskWorkspace,
  taskKey,
} from "./provider";
import {
  Action,
  Busy,
  Chip,
  Empty,
  Failure,
  Page,
  Section,
  TaskInput,
  confirmAction,
  s,
  showError,
} from "./ui";
import { dateLabel, topLevel } from "./model";
import { isImportRunning } from "./inbox-model";
import { taskStatusLabel } from "./status";
import { AttentionList } from "./home-screen";
import { QuestionCard, TaskMarkdown } from "./task-detail";

export function TaskInboxScreen() {
  const { workspace } = useTaskWorkspace();
  return <Inbox key={workspace?.id ?? "loading"} />;
}

function Inbox() {
  const router = useRouter();
  const { workspace, loading } = useTaskWorkspace();
  const queryClient = useQueryClient();
  const action = useTaskAction();
  const imports = useTaskQuery(
    ["inbox-imports"],
    (client) => client.tasks.inboxImports(),
    (runs) => !!runs?.some(isImportRunning),
  );
  const running = imports.data?.some(isImportRunning) ?? false;
  const questions = useTaskQuery(
    ["questions"],
    (client) => client.questions(),
    running,
  );
  const inbox = useTaskQuery(
    ["inbox"],
    (client) => client.tasks.inbox(),
    running,
  );
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (!imports.data) return;
    const signature = JSON.stringify(
      imports.data.map((run) => [run.id, run.status]),
    );
    if (previous.current !== null && previous.current !== signature)
      void queryClient.invalidateQueries({
        queryKey: taskKey(workspace?.id ?? null, "inbox"),
      });
    previous.current = signature;
  }, [imports.data, queryClient, workspace?.id]);
  const [tab, setTab] = useState<"inbox" | "assigned">("inbox");
  const [search, setSearch] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const data = inbox.data;
  const source =
    tab === "inbox"
      ? topLevel(data?.board.tasks ?? [])
      : (data?.assigned ?? []);
  const tasks = source.filter(
    (task) =>
      !task.is_archived &&
      (showDone || !task.completed_at) &&
      `${task.title}\n${task.description}\n${task.labels.join(" ")}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const refresh = () => {
    void inbox.refetch();
    void imports.refetch();
  };
  return (
    <Page title="My Inbox" subtitle="Your tasks and work assigned to you.">
      {loading || inbox.isPending ? (
        <Busy />
      ) : inbox.isError || !data ? (
        <Failure error={inbox.error} retry={refresh} />
      ) : (
        <FlatList
          data={tasks}
          keyExtractor={(task) => String(task.id)}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={inbox.isRefetching || imports.isRefetching}
              onRefresh={refresh}
              tintColor={C.primary}
            />
          }
          ListHeaderComponent={
            <View style={{ gap: 14, paddingBottom: 16 }}>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Action
                    title="Pull tasks"
                    onPress={() => router.push("/(tabs)/tasks/pull" as Href)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Action
                    title="Add task"
                    secondary
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/tasks/edit",
                        params: { boardId: data.board.id },
                      } as Href)
                    }
                  />
                </View>
              </View>
              <AttentionList boardId={data.board.id} />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Chip
                  label={`Inbox · ${topLevel(data.board.tasks).filter((task) => !task.is_archived && !task.completed_at).length}`}
                  selected={tab === "inbox"}
                  onPress={() => setTab("inbox")}
                />
                <Chip
                  label={`Assigned to me · ${data.assigned.filter((task) => !task.is_archived && !task.completed_at).length}`}
                  selected={tab === "assigned"}
                  onPress={() => setTab("assigned")}
                />
                <Chip
                  label="Show completed"
                  selected={showDone}
                  onPress={() => setShowDone((old) => !old)}
                />
              </View>
              <TaskInput
                label="Search inbox"
                value={search}
                onChangeText={setSearch}
                placeholder="Find a task…"
              />
            </View>
          }
          ListEmptyComponent={
            <Empty
              title="You're all caught up"
              message="Pull tasks from a connected source or add a task."
            />
          }
          renderItem={({ item: task }) => {
            const board =
              tab === "inbox"
                ? data.board
                : data.boards.find((board) => board.id === task.board_id);
            const column = board?.columns.find(
              (column) => column.id === task.column_id,
            );
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${task.title}`}
                onPress={() =>
                  router.push(`/(tabs)/tasks/task/${task.id}` as Href)
                }
                style={[s.card, { marginBottom: 10 }]}
              >
                <Text style={{ color: C.ink, fontSize: 16, fontWeight: "600" }}>
                  {task.title}
                </Text>
                <Text style={s.hint}>
                  {board?.name ?? "Board"}
                  {column ? ` · ${taskStatusLabel(column)}` : ""}
                  {task.completed_at ? " · Completed" : ""}
                </Text>
                {task.due_at ? (
                  <Text style={s.hint}>{dateLabel(task.due_at)}</Text>
                ) : null}
              </Pressable>
            );
          }}
          ListFooterComponent={
            <Section title="Recent pulls">
              {imports.isError ? (
                <Failure
                  error={imports.error}
                  retry={() => {
                    void imports.refetch();
                  }}
                />
              ) : imports.isPending ? (
                <Text style={s.hint}>Loading recent pulls…</Text>
              ) : !imports.data?.length ? (
                <Text style={s.hint}>No pulls yet.</Text>
              ) : (
                imports.data.map((run) => (
                  <View key={run.id} style={s.card}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expanded.has(run.id) }}
                      accessibilityLabel={`Pull from ${run.source_slug ?? "source"}, ${run.status.replaceAll("_", " ")}`}
                      onPress={() =>
                        setExpanded((old) => {
                          const next = new Set(old);
                          if (next.has(run.id)) next.delete(run.id);
                          else next.add(run.id);
                          return next;
                        })
                      }
                      style={{
                        minHeight: 44,
                        justifyContent: "center",
                        gap: 6,
                      }}
                    >
                      <Text style={{ color: C.ink, fontWeight: "600" }}>
                        {run.source_slug ?? "Source"} ·{" "}
                        {run.status.replaceAll("_", " ")}
                      </Text>
                      <Text style={s.hint}>
                        {dateLabel(run.created_at)} ·{" "}
                        {expanded.has(run.id)
                          ? "Hide details ↑"
                          : "Show details ↓"}
                      </Text>
                    </Pressable>
                    {expanded.has(run.id) ? (
                      <>
                        <PullActivity
                          runId={run.id}
                          active={isImportRunning(run)}
                        />
                        <Text style={s.hint}>
                          {run.result_summary ||
                            (isImportRunning(run)
                              ? "Pulling tasks. This activity updates automatically."
                              : "No summary available.")}
                        </Text>
                        {run.error ? (
                          <Text style={{ color: C.red }}>{run.error}</Text>
                        ) : null}
                        {questions.data
                          ?.filter((question) => question.run_id === run.id)
                          .map((question) => (
                            <QuestionCard
                              key={question.id}
                              question={question}
                            />
                          ))}
                        {questions.isError ? (
                          <Failure
                            error={questions.error}
                            retry={() => {
                              void questions.refetch();
                            }}
                          />
                        ) : null}
                        <Action
                          title="Work activity"
                          secondary
                          onPress={() =>
                            router.push("/(tabs)/tasks/activity" as Href)
                          }
                        />
                      </>
                    ) : null}
                    {isImportRunning(run) ? (
                      <Action
                        title="Stop pull"
                        secondary
                        danger
                        busy={action.busy}
                        onPress={() =>
                          confirmAction(
                            "Stop this pull?",
                            "Tasks already created will stay in your inbox.",
                            () => {
                              void action
                                .run((client) => client.cancelRun(run.id))
                                .catch(showError);
                            },
                          )
                        }
                      />
                    ) : null}
                  </View>
                ))
              )}
            </Section>
          }
        />
      )}
    </Page>
  );
}

function PullActivity({ runId, active }: { runId: number; active: boolean }) {
  const trace = useTaskQuery(
    ["pull-trace", runId],
    (client) => client.tasks.pullTrace(runId),
    active,
  );
  const wasActive = useRef(active);
  const { refetch } = trace;
  useEffect(() => {
    if (wasActive.current && !active) void refetch();
    wasActive.current = active;
  }, [active, refetch]);
  const [outputs, setOutputs] = useState<Set<number>>(new Set());
  if (trace.isPending) return <Text style={s.hint}>Loading activity…</Text>;
  if (trace.isError)
    return (
      <Failure
        error={trace.error}
        retry={() => {
          void trace.refetch();
        }}
      />
    );
  return (
    <View style={{ gap: 12 }}>
      {trace.data.items.map((item) =>
        item.kind === "text" ? (
          item.text ? (
            <TaskMarkdown key={`${item.seq}-text`} content={item.text} />
          ) : null
        ) : (
          <View key={`${item.seq}-tool`} style={s.card}>
            <Text style={s.hint}>
              {item.source_label ?? item.name ?? "Tool"} ·{" "}
              {item.result === null ? "Running" : "Finished"}
            </Text>
            {item.result !== null ? (
              <>
                <Chip
                  label={
                    outputs.has(item.seq)
                      ? "Hide tool output"
                      : "Show tool output"
                  }
                  onPress={() =>
                    setOutputs((old) => {
                      const next = new Set(old);
                      if (next.has(item.seq)) next.delete(item.seq);
                      else next.add(item.seq);
                      return next;
                    })
                  }
                />
                {outputs.has(item.seq) ? (
                  <Text selectable style={s.hint}>
                    {item.result}
                    {item.truncated ? "\n(Output truncated)" : ""}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>
        ),
      )}
      {trace.data.error ? (
        <Text style={{ color: C.red }}>{trace.data.error}</Text>
      ) : null}
      {!trace.data.items.length ? (
        <Text style={s.hint}>
          {active ? "Working on this pull…" : "No activity details recorded."}
        </Text>
      ) : null}
    </View>
  );
}
