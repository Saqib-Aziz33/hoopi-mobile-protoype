import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/constants/design";
import { useTaskAction, useTaskQuery, useTaskWorkspace } from "./provider";
import { numericId } from "./model";
import { Action, Busy, Failure, Sheet, TaskInput, s, showError } from "./ui";

export function QuickAddButton() {
  const { workspace } = useTaskWorkspace();
  return <QuickAddControl key={workspace?.id ?? "none"} />;
}

function QuickAddControl() {
  const pathname = usePathname();
  const { workspace } = useTaskWorkspace();
  const taskId = numericId(/\/tasks\/task\/(\d+)$/.exec(pathname)?.[1]);
  const task = useTaskQuery(
    ["task", taskId],
    (client) => client.tasks.get(taskId!),
    false,
    taskId !== null,
    false,
  );
  const [target, setTarget] = useState<{ boardId: number | null } | null>(null);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add task"
        disabled={!workspace || (taskId !== null && !task.data)}
        onPress={() =>
          setTarget({
            boardId:
              numericId(/\/tasks\/board\/(\d+)$/.exec(pathname)?.[1]) ??
              (taskId !== null ? (task.data?.board_id ?? null) : null),
          })
        }
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          opacity: workspace ? 1 : 0.4,
        }}
      >
        <View
          style={{
            width: 58,
            height: 58,
            marginTop: -24,
            borderRadius: 20,
            backgroundColor: C.primary,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 4,
            borderColor: C.canvas,
            boxShadow: `0px 5px 14px ${C.floatingShadow}`,
          }}
        >
          <Ionicons name="add" size={30} color={C.white} />
        </View>
        <Text
          style={{
            color: C.primary,
            fontSize: 10,
            marginTop: 3,
            fontWeight: "600",
          }}
        >
          Add
        </Text>
      </Pressable>
      {target ? (
        <QuickAdd
          key={`${workspace?.id}-${target.boardId}`}
          boardId={target.boardId}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </>
  );
}

function QuickAdd({
  boardId,
  onClose,
}: {
  boardId: number | null;
  onClose: () => void;
}) {
  const action = useTaskAction();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const target = useTaskQuery(
    ["quick-add", boardId],
    async (client) =>
      boardId ? client.boards.get(boardId) : (await client.tasks.inbox()).board,
    false,
    true,
    false,
  );
  return (
    <Sheet
      title={boardId ? "Add board task" : "Add to My Tasks"}
      onClose={onClose}
      busy={action.busy}
    >
      {target.isPending ? (
        <Busy />
      ) : target.isError ? (
        <Failure
          error={target.error}
          retry={() => {
            void target.refetch();
          }}
        />
      ) : (
        <>
          <Text style={s.hint}>
            {boardId ? target.data.name : "My Work · My Tasks"}
          </Text>
          {target.data.is_archived ? (
            <Text style={{ color: C.amber }}>
              Restore this board before adding tasks.
            </Text>
          ) : (
            <>
              <TaskInput
                label="Task name"
                value={title}
                onChangeText={setTitle}
                maxLength={500}
                autoFocus
                placeholder="What needs to get done?"
              />
              <TaskInput
                label="Description (optional)"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={5000}
              />
              <Action
                title="Add task"
                disabled={!title.trim()}
                busy={action.busy}
                onPress={() => {
                  void action
                    .run((client) =>
                      client.tasks.create({
                        board_id: target.data.id,
                        title: title.trim(),
                        description: description.trim(),
                        column_id: target.data.columns.find(
                          (column) =>
                            column.category === "backlog" &&
                            !column.is_skill_review,
                        )?.id,
                      }),
                    )
                    .then(onClose)
                    .catch(showError);
                }}
              />
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
