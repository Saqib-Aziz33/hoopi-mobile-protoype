import { useState } from "react";
import { Pressable, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/constants/design";
import { useTaskQuery, useTaskWorkspace } from "@/features/tasks/provider";
import { ChoiceSheet, s } from "@/features/tasks/ui";

export type BoardReference = { id: number; name: string; workspaceId: number };

export function ChatBoardReference({
  value,
  onChange,
  disabled,
}: {
  value: BoardReference | null;
  onChange: (value: BoardReference | null) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { workspace } = useTaskWorkspace();
  const boards = useTaskQuery(
    ["boards", false],
    (client) => client.boards.list(),
    false,
    open,
  );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          value
            ? `Referenced board: ${value.name}. Change board`
            : "Reference a board"
        }
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Ionicons name="albums-outline" size={17} color={C.primary} />
        <Text numberOfLines={1} style={[s.hint, { color: C.primary, flex: 1 }]}>
          {value ? `Board · ${value.name}` : "Reference a board"}
        </Text>
        <Ionicons name="chevron-down" size={13} color={C.moss} />
      </Pressable>
      {open ? (
        <ChoiceSheet
          title={
            boards.isPending
              ? "Loading boards…"
              : boards.isError
                ? "Could not load boards. Close and retry."
                : "Reference a board"
          }
          choices={[
            { value: "", label: "No board reference" },
            ...(boards.data ?? [])
              .filter((board) => !board.is_archived)
              .map((board) => ({ value: String(board.id), label: board.name })),
          ]}
          initial={value ? [String(value.id)] : [""]}
          onClose={() => setOpen(false)}
          onDone={(values) => {
            const board = boards.data?.find(
              (board) => String(board.id) === values[0],
            );
            onChange(
              board && workspace
                ? { id: board.id, name: board.name, workspaceId: workspace.id }
                : null,
            );
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
