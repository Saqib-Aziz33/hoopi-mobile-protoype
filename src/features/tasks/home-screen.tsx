import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/constants/design";
import { useTaskQuery, useTaskWorkspace } from "./provider";
import { attentionItems } from "./model";
import { NewBoardSheet } from "./new-board-sheet";
import { ProjectSummary } from "./project-summary";
import {
  Action,
  Busy,
  Chip,
  ChoiceSheet,
  Empty,
  Failure,
  Page,
  TaskIconButton,
  TaskInput,
  s,
  showError,
} from "./ui";

export function TasksHomeScreen() {
  const context = useTaskWorkspace();
  return <Projects key={context.workspace?.id ?? "loading"} />;
}

function Projects() {
  const router = useRouter();
  const context = useTaskWorkspace();
  const [archived, setArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const boards = useTaskQuery(["boards", true], (client) =>
    client.boards.list(true),
  );
  const attention = useTaskQuery(
    ["attention"],
    (client) => client.tasks.attention(),
    true,
  );
  const all = boards.data ?? [];
  const active = all.filter((board) => !board.is_archived);
  const totals = active.reduce(
    (sum, board) => ({
      tasks: sum.tasks + board.task_count,
      open: sum.open + board.open_task_count,
    }),
    { tasks: 0, open: 0 },
  );
  const query = search.trim().toLowerCase();
  const visible = all.filter(
    (board) =>
      board.is_archived === archived &&
      (board.name + " " + board.description).toLowerCase().includes(query),
  );
  const requests = attentionItems(attention.data);
  function refresh() {
    void boards.refetch();
    void attention.refetch();
  }
  return (
    <Page
      title="Projects"
      subtitle={context.workspace?.name ?? "Your workspace"}
      back={false}
      actions={
        <>
          <TaskIconButton
            icon="business-outline"
            label="Switch workspace"
            onPress={() => setWorkspaceOpen(true)}
          />
          <TaskIconButton
            icon="add"
            label="New project board"
            onPress={() => setCreateOpen(true)}
          />
        </>
      }
    >
      <FlatList
        data={visible}
        keyExtractor={(board) => String(board.id)}
        contentContainerStyle={{
          padding: 20,
          gap: 14,
          paddingBottom: 30,
          flexGrow: 1,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={boards.isRefetching || attention.isRefetching}
            onRefresh={refresh}
            tintColor={C.primary}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: 18, marginBottom: 4 }}>
            <View
              style={[
                s.card,
                {
                  padding: 20,
                  backgroundColor: C.lavender,
                  borderColor: C.lavender,
                  gap: 12,
                },
              ]}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Ionicons name="sparkles" color={C.primary} size={18} />
                <Text
                  style={{ color: C.primary, fontWeight: "700", fontSize: 12 }}
                >
                  YOUR AI PROJECT PARTNER
                </Text>
              </View>
              <Text style={[s.title, { fontSize: 28, lineHeight: 35 }]}>
                Turn a plan into progress.
              </Text>
              <Text style={s.hint}>
                Describe your goal. Hoopi organizes the phases and tasks, then
                helps your team move them forward.
              </Text>
              <Action
                title="Describe your plan"
                onPress={() => router.push("/(tabs)/tasks/plan" as Href)}
              />
            </View>
            {boards.isSuccess ? (
              <ProjectSummary
                items={[
                  { label: "Active boards", value: active.length },
                  { label: "Open tasks", value: totals.open, color: C.blue },
                  {
                    label: "Completed",
                    value: Math.max(0, totals.tasks - totals.open),
                    color: C.green,
                  },
                  {
                    label: "Agents working",
                    value: attention.isSuccess
                      ? attention.data.running_now
                      : "—",
                    color: C.primary,
                  },
                ]}
              />
            ) : null}
            <AttentionList />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Action
                  title="My Work"
                  secondary
                  onPress={() => router.push("/(tabs)/my-work" as Href)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Action
                  title="My Apps"
                  secondary
                  onPress={() =>
                    router.push("/(tabs)/tasks/inbox?view=apps" as Href)
                  }
                />
              </View>
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={s.section}>Project boards</Text>
              <TaskIconButton
                icon="layers-outline"
                label="Browse board templates"
                onPress={() => router.push("/(tabs)/tasks/templates" as Href)}
              />
            </View>
            <TaskInput
              label="Search boards"
              placeholder="Project name or description…"
              value={search}
              onChangeText={setSearch}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Chip
                label={"Active · " + active.length}
                selected={!archived}
                onPress={() => setArchived(false)}
              />
              <Chip
                label={"Archived · " + (all.length - active.length)}
                selected={archived}
                onPress={() => setArchived(true)}
              />
            </View>
            {boards.isError ? (
              <Failure error={boards.error} retry={refresh} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          boards.isPending ? (
            <Busy />
          ) : boards.isError ? undefined : (
            <View style={{ gap: 12 }}>
              <Empty
                title={
                  query
                    ? "No matching boards"
                    : archived
                      ? "No archived boards"
                      : "Your next project starts here"
                }
                message={
                  query
                    ? "Try another project name or description."
                    : archived
                      ? "Archived boards will appear here."
                      : "Describe a plan, use a template, or create your first board."
                }
              />
              {!query && !archived ? (
                <Action
                  title="New project board"
                  onPress={() => setCreateOpen(true)}
                />
              ) : null}
            </View>
          )
        }
        renderItem={({ item: board }) => {
          const waiting = requests.filter(
            (row) => row.boardId === board.id,
          ).length;
          const completed = Math.max(
            0,
            board.task_count - board.open_task_count,
          );
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                "Open " +
                board.name +
                ", " +
                board.open_task_count +
                " open tasks"
              }
              onPress={() =>
                router.push(("/(tabs)/tasks/board/" + board.id) as Href)
              }
              style={({ pressed }) => [
                s.card,
                {
                  padding: 18,
                  gap: 12,
                  backgroundColor: pressed ? C.lavender : C.paper,
                },
              ]}
            >
              <View
                style={{ flexDirection: "row", gap: 12, alignItems: "center" }}
              >
                <View
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: C.lavender,
                  }}
                >
                  <Ionicons
                    name={archived ? "archive-outline" : "albums-outline"}
                    color={C.primary}
                    size={22}
                  />
                </View>
                <Text
                  style={{
                    flex: 1,
                    color: C.ink,
                    fontWeight: "700",
                    fontSize: 17,
                  }}
                >
                  {board.name}
                </Text>
                <Ionicons name="chevron-forward" color={C.muted} size={18} />
              </View>
              {board.description ? (
                <Text numberOfLines={2} style={s.hint}>
                  {board.description}
                </Text>
              ) : null}
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 8,
                  borderTopWidth: 1,
                  borderTopColor: C.line,
                  paddingTop: 12,
                }}
              >
                <Chip label={board.open_task_count + " open"} color={C.blue} />
                <Chip label={completed + " completed"} color={C.green} />
                {waiting ? (
                  <Chip label={waiting + " need review"} color={C.amber} />
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
      {createOpen ? (
        <NewBoardSheet onClose={() => setCreateOpen(false)} />
      ) : null}
      {workspaceOpen ? (
        <ChoiceSheet
          title="Your workspaces"
          choices={context.spaces.map((space) => ({
            value: String(space.id),
            label: space.name,
          }))}
          initial={context.workspace ? [String(context.workspace.id)] : []}
          onClose={() => setWorkspaceOpen(false)}
          onDone={(values) => {
            setWorkspaceOpen(false);
            void context.switchWorkspace(Number(values[0])).catch(showError);
          }}
        />
      ) : null}
    </Page>
  );
}

export function AttentionList({ boardId }: { boardId?: number }) {
  const router = useRouter();
  const query = useTaskQuery(
    ["attention"],
    (client) => client.tasks.attention(),
    true,
  );
  const rows = attentionItems(query.data, boardId);
  const [expanded, setExpanded] = useState(false);
  if (query.isError)
    return (
      <Failure
        error={query.error}
        retry={() => {
          void query.refetch();
        }}
      />
    );
  if (!rows.length) return null;
  return (
    <View style={[s.card, { backgroundColor: C.peach }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={{
          flexDirection: "row",
          gap: 12,
          alignItems: "center",
          minHeight: 44,
        }}
      >
        <Ionicons
          name="chatbubble-ellipses-outline"
          size={23}
          color={C.amber}
        />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.ink, fontWeight: "600" }}>
            Waiting for you · {rows.length}
          </Text>
          <Text style={s.hint}>
            Questions, permissions, and results to review.
          </Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={C.moss}
        />
      </Pressable>
      {expanded
        ? rows.map((row) => (
            <Pressable
              key={row.taskId}
              accessibilityRole="button"
              onPress={() =>
                router.push(`/(tabs)/tasks/task/${row.taskId}` as Href)
              }
              style={{
                borderTopWidth: 1,
                borderTopColor: C.line,
                paddingTop: 12,
                minHeight: 54,
              }}
            >
              <Text style={{ color: C.ink, fontWeight: "600" }}>
                {row.title}
              </Text>
              <Text style={s.hint}>
                {[
                  row.input ? `${row.input} questions` : "",
                  row.approval ? `${row.approval} permissions` : "",
                  row.review ? "Results ready" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}{" "}
                →
              </Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}
