import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/constants/design";
import { useTaskAction } from "./provider";
import { Action, Sheet, TaskInput, s, showError } from "./ui";

type Choice = "plan" | "template" | "scratch" | "external";
const choices: {
  key: Choice;
  title: string;
  text: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    key: "plan",
    title: "Describe your plan",
    text: "Hoopi builds phases and tasks from your brief.",
    icon: "sparkles-outline",
  },
  {
    key: "template",
    title: "Use a template",
    text: "Start with a ready-made project structure.",
    icon: "layers-outline",
  },
  {
    key: "scratch",
    title: "Start from scratch",
    text: "Create a board and organize it your way.",
    icon: "add-outline",
  },
  {
    key: "external",
    title: "Pull from your apps",
    text: "Turn connected meetings and notes into inbox tasks.",
    icon: "download-outline",
  },
];

export function NewBoardSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const action = useTaskAction();
  const [choice, setChoice] = useState<Choice>("plan");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  function navigate(href: string) {
    onClose();
    router.push(href as Href);
  }
  return (
    <Sheet title="New project board" onClose={onClose} busy={action.busy}>
      {choices.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="radio"
          accessibilityState={{ checked: choice === item.key }}
          onPress={() => setChoice(item.key)}
          disabled={action.busy}
          style={[
            s.card,
            {
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              borderColor: choice === item.key ? C.primary : C.line,
              backgroundColor: choice === item.key ? C.lavender : C.paper,
            },
          ]}
        >
          <Ionicons name={item.icon} size={22} color={C.primary} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: C.ink, fontWeight: "600" }}>
              {item.title}
            </Text>
            <Text style={s.hint}>{item.text}</Text>
          </View>
          <Ionicons
            name={choice === item.key ? "radio-button-on" : "radio-button-off"}
            size={20}
            color={C.primary}
          />
        </Pressable>
      ))}
      {choice === "scratch" ? (
        <>
          <TaskInput
            label="Board name"
            value={name}
            onChangeText={setName}
            maxLength={200}
            placeholder="Product launch"
          />
          <TaskInput
            label="Description"
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={5000}
          />
        </>
      ) : null}
      <Action
        title={
          choice === "plan"
            ? "Plan with Hoopi"
            : choice === "template"
              ? "Browse templates"
              : choice === "external"
                ? "Choose a connected source"
                : "Create board"
        }
        busy={action.busy}
        disabled={choice === "scratch" && !name.trim()}
        onPress={() => {
          if (choice === "plan") return navigate("/(tabs)/tasks/plan");
          if (choice === "template") return navigate("/(tabs)/tasks/templates");
          if (choice === "external") return navigate("/(tabs)/tasks/pull");
          void action
            .run((client) =>
              client.boards.create({
                name: name.trim(),
                description: description.trim(),
              }),
            )
            .then((board) => navigate(`/(tabs)/tasks/board/${board.id}`))
            .catch(showError);
        }}
      />
    </Sheet>
  );
}
