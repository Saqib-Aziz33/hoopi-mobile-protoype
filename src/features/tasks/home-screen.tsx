import { useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { BrandMark } from "@/components/brand-mark";
import { ProjectSummary } from "./project-summary";
import { C } from "@/constants/design";
import { useTaskQuery, useTaskWorkspace } from "./provider";
import { attentionItems } from "./model";
import { NewBoardSheet } from "./new-board-sheet";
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
  const [assistantOpen, setAssistantOpen] = useState(false);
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
  const overviewBoards = all.filter((board) => board.is_archived === archived);
  const totals = overviewBoards.reduce(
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
      title="Boards"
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
          gap: 0,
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
          <View style={{ gap: 14, marginBottom: 12 }}>
            {boards.isSuccess ? (
              <View style={{ gap: 8 }}>
                <Text style={s.section}>
                  {archived
                    ? "Archived boards overview"
                    : "Active boards overview"}
                </Text>
                <ProjectSummary
                  compact
                  items={[
                    { label: "Total boards", value: overviewBoards.length },
                    { label: "All tasks", value: totals.tasks },
                    { label: "Open tasks", value: totals.open, color: C.blue },
                    {
                      label: "Completed",
                      value: Math.max(0, totals.tasks - totals.open),
                      color: C.green,
                    },
                  ]}
                />
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: assistantOpen }}
              onPress={() => setAssistantOpen((value) => !value)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                minHeight: 44,
              }}
            >
              <Ionicons name="sparkles-outline" size={17} color={C.primary} />
              <Text
                style={{
                  flex: 1,
                  color: C.primary,
                  fontWeight: "600",
                  fontSize: 13,
                }}
              >
                Project assistant
              </Text>
              <Ionicons
                name={assistantOpen ? "chevron-up" : "chevron-down"}
                size={16}
                color={C.moss}
              />
            </Pressable>
            {assistantOpen ? (
              <View style={{ gap: 10 }}>
                <Text style={s.hint}>
                  Describe a project to build its phases and tasks, or open a
                  board to work with its AI assistant.
                </Text>
                <Action
                  title="Plan with Hoopi"
                  secondary
                  onPress={() => router.push("/(tabs)/tasks/plan" as Href)}
                />
              </View>
            ) : null}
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
              style={({ pressed }) => ({
                gap: 8,
                minHeight: 80,
                paddingVertical: 14,
                paddingHorizontal: 4,
                borderBottomWidth: 1,
                borderBottomColor: C.line,
                backgroundColor: pressed ? C.lavender : "transparent",
              })}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <View
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                >
                  <BrandMark size={42} />
                </View>
                <Text
                  numberOfLines={2}
                  style={{
                    flex: 1,
                    color: C.ink,
                    fontWeight: "600",
                    fontSize: 16,
                  }}
                >
                  {board.name}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: 3,
                }}
              >
                {[
                  {
                    label: board.task_count + " tasks",
                    background: C.searchSurface,
                    color: C.moss,
                  },
                  {
                    label: board.open_task_count + " open",
                    background: C.blueTint,
                    color: C.blue,
                  },
                  {
                    label:
                      Math.max(0, board.task_count - board.open_task_count) +
                      " done",
                    background: C.greenTint,
                    color: C.green,
                  },
                  ...(waiting
                    ? [
                        {
                          label: waiting + " need review",
                          background: C.warningSurface,
                          color: C.amber,
                        },
                      ]
                    : []),
                ].map((badge) => (
                  <View
                    key={badge.label}
                    style={{
                      borderRadius: 6,
                      paddingHorizontal: 7,
                      paddingVertical: 4,
                      backgroundColor: badge.background,
                    }}
                  >
                    <Text
                      style={{
                        color: badge.color,
                        fontSize: 11,
                        fontWeight: "600",
                      }}
                    >
                      {badge.label}
                    </Text>
                  </View>
                ))}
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
