import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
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
  ChoiceSheet,
  TaskIconButton,
  TaskInput,
  confirmAction,
  s,
  showError,
} from "./ui";
import { dateLabel } from "./model";
import { isImportRunning } from "./inbox-model";
import { taskStatusLabel } from "./status";
import { AttentionList } from "./home-screen";
import { ProjectSummary } from "./project-summary";
import {
  matchesWorkFilter,
  myWorkTasks,
  workCompleted,
  workInProgress,
  type WorkFilter,
} from "./my-work-model";
import { QuestionCard, TaskMarkdown } from "./task-detail";

export function TaskInboxScreen({ root = false }: { root?: boolean }) {
  const { workspace } = useTaskWorkspace();
  return <Inbox key={workspace?.id ?? "loading"} root={root} />;
}

function Inbox({ root }: { root: boolean }) {
  const params = useLocalSearchParams<{ view?: string }>();
  const [apps, setApps] = useState(!root && params.view === "apps");
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [onlyActive, setOnlyActive] = useState(false);
  const [dueFilter, setDueFilter] = useState<WorkFilter>("all");
  const router = useRouter();
  const { workspace, loading, spaces, switchWorkspace } = useTaskWorkspace();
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
  const [tab, setTab] = useState<"all" | "inbox" | "assigned">("all");
  const [search, setSearch] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const data = inbox.data;
  const source = myWorkTasks(data, tab);
  const allWork = myWorkTasks(data, "all");
  const tasks = source.filter(
    (task) =>
      !task.is_archived &&
      (!onlyActive || (!!data && workInProgress(task, data))) &&
      (showDone || (data && !workCompleted(task, data))) &&
      matchesWorkFilter(task, dueFilter, !!data && workCompleted(task, data)) &&
      `${task.title}\n${task.description}\n${task.labels.join(" ")}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const refresh = () => {
    void inbox.refetch();
    void imports.refetch();
  };
  return (
    <Page
      title={apps ? "My Apps" : "My Work"}
      subtitle={
        apps
          ? "Bring connected content into your projects."
          : (workspace?.name ?? "Your workspace")
      }
      back={!root}
      actions={
        <>
          <TaskIconButton
            icon="download-outline"
            label="My Apps"
            onPress={() => setApps((value) => !value)}
          />
          <TaskIconButton
            icon="business-outline"
            label="Switch workspace"
            onPress={() => setWorkspaceOpen(true)}
          />
        </>
      }
    >
      {loading || inbox.isPending ? (
        <Busy />
      ) : inbox.isError || !data ? (
        <Failure error={inbox.error} retry={refresh} />
      ) : (
        <FlatList
          data={apps ? [] : tasks}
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
              {!apps ? (
                <ProjectSummary
                  compact
                  items={[
                    {
                      label: "All open",
                      value: allWork.filter(
                        (task) => !workCompleted(task, data),
                      ).length,
                    },
                    {
                      label: "In progress",
                      value: allWork.filter((task) =>
                        workInProgress(task, data),
                      ).length,
                      color: C.primary,
                    },
                    {
                      label: "Overdue",
                      value: allWork.filter((task) =>
                        matchesWorkFilter(
                          task,
                          "overdue",
                          workCompleted(task, data),
                        ),
                      ).length,
                      color: C.red,
                    },
                    {
                      label: "Due today",
                      value: allWork.filter((task) =>
                        matchesWorkFilter(
                          task,
                          "today",
                          workCompleted(task, data),
                        ),
                      ).length,
                      color: C.blue,
                    },
                    {
                      label: "Completed",
                      value: allWork.filter((task) => workCompleted(task, data))
                        .length,
                      color: C.green,
                    },
                  ]}
                />
              ) : (
                <Text style={s.hint}>
                  Retrieve meetings and notes from connected sources. Select
                  items to turn them into tasks in your personal inbox.
                </Text>
              )}
              {apps ? (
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
              ) : null}
              <AttentionList boardId={data.board.id} />
              {!apps ? (
                <>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    <Chip
                      label="All my work"
                      selected={tab === "all"}
                      onPress={() => setTab("all")}
                    />
                    <Chip
                      label={`My Tasks · ${myWorkTasks(data, "inbox").filter((task) => !workCompleted(task, data)).length}`}
                      selected={tab === "inbox"}
                      onPress={() => setTab("inbox")}
                    />
                    <Chip
                      label={`Assigned to me · ${myWorkTasks(data, "assigned").filter((task) => !workCompleted(task, data)).length}`}
                      selected={tab === "assigned"}
                      onPress={() => setTab("assigned")}
                    />
                    <Chip
                      label="Show completed"
                      selected={showDone}
                      onPress={() => setShowDone((old) => !old)}
                    />
                  </ScrollView>
                  <TaskInput
                    label="Search my work"
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Find a task…"
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    <Chip
                      label="In progress"
                      selected={onlyActive}
                      onPress={() => setOnlyActive((value) => !value)}
                    />
                    {(
                      [
                        ["all", "Any due date"],
                        ["overdue", "Overdue"],
                        ["today", "Due today"],
                        ["upcoming", "Next 7 days"],
                      ] as [WorkFilter, string][]
                    ).map(([key, label]) => (
                      <Chip
                        key={key}
                        label={label}
                        selected={dueFilter === key}
                        onPress={() => setDueFilter(key)}
                      />
                    ))}
                  </ScrollView>
                </>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            !apps ? (
              <Empty
                title="You're all caught up"
                message={
                  search || dueFilter !== "all"
                    ? "Try another search or due-date filter."
                    : "Pull tasks from a connected source or add a task."
                }
              />
            ) : undefined
          }
          renderItem={({ item: task }) => {
            const board =
              task.board_id === data.board.id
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
                  {workCompleted(task, data) ? " · Completed" : ""}
                </Text>
                {task.due_at ? (
                  <Text style={s.hint}>{dateLabel(task.due_at)}</Text>
                ) : null}
              </Pressable>
            );
          }}
          ListFooterComponent={
            apps ? (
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
            ) : undefined
          }
        />
      )}
      {workspaceOpen ? (
        <ChoiceSheet
          title="Your workspaces"
          choices={spaces.map((space) => ({
            value: String(space.id),
            label: space.name,
          }))}
          initial={workspace ? [String(workspace.id)] : []}
          onClose={() => setWorkspaceOpen(false)}
          onDone={(values) => {
            setWorkspaceOpen(false);
            void switchWorkspace(Number(values[0])).catch(showError);
          }}
        />
      ) : null}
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
