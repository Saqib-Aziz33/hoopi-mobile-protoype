import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, Switch, Text, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { C } from "@/components/ui";
import { useTaskAction, useTaskQuery, useTaskWorkspace } from "./provider";
import {
  Action,
  Busy,
  Chip,
  Empty,
  Failure,
  Page,
  PickField,
  Section,
  TaskInput,
  confirmAction,
  s,
  showError,
} from "./ui";
import { QuestionCard } from "./task-detail";
import {
  inboxImportPayload,
  isImportRunning,
  type InboxSource,
} from "./inbox-model";
import type { TaskInboxContentRun } from "./types";
import { dateLabel } from "./model";
import { DateField } from "./date-field";

export function TaskPullScreen() {
  const { workspace } = useTaskWorkspace();
  return <Pull key={workspace?.id ?? "loading"} />;
}

function Pull() {
  const router = useRouter();
  const action = useTaskAction();
  const sources = useTaskQuery(["inbox-sources"], (client) =>
    client.tasks.inboxSources(),
  );
  const skills = useTaskQuery(["skills"], (client) => client.skills());
  const [sourceKey, setSourceKey] = useState("");
  const source =
    sources.data?.sources.find((source) => source.key === sourceKey) ??
    sources.data?.sources[0];
  const [since, setSince] = useState(() =>
    new Date(Date.now() - 7 * 86400000).toISOString(),
  );
  const [instructions, setInstructions] = useState("");
  const [skillId, setSkillId] = useState<string>("");
  const [userStory, setUserStory] = useState(false);
  const [anyDate, setAnyDate] = useState(false);
  const [contentSearch, setContentSearch] = useState("");
  const [step, setStep] = useState<"source" | "content" | "format">("source");
  const [started, setStarted] = useState<TaskInboxContentRun | null>(null);
  const [retrieval, setRetrieval] = useState<{
    source: InboxSource;
    since: string;
    instructions: string;
    anyDate: boolean;
  } | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const content = useTaskQuery(
    ["inbox-content", started?.id],
    (client) => client.tasks.inboxContent(started!.id),
    (run) => !run || isImportRunning(run),
    !!started && isImportRunning(started),
  );
  const run = content.data ?? started;
  const questions = useTaskQuery(
    ["questions"],
    (client) => client.questions(),
    !!run && isImportRunning(run),
    !!run && isImportRunning(run),
  );
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!run || run.status !== "completed" || seen.current === run.id) return;
    seen.current = run.id;
    setSelected(
      new Set(
        run.items
          .filter((item) => !item.imported)
          .slice(0, 100)
          .map((item) => item.id),
      ),
    );
  }, [run]);
  const items = run?.status === "completed" ? run.items : [];
  const chosen = items.filter((item) => selected.has(item.id));
  const visibleItems = items.filter((item) =>
    `${item.title}\n${item.summary ?? ""}\n${item.participants?.join(" ") ?? ""}`
      .toLowerCase()
      .includes(contentSearch.trim().toLowerCase()),
  );
  async function retrieve() {
    if (!source) return;
    try {
      const windowSince = anyDate
        ? new Date(Date.now() - 7 * 86400000).toISOString()
        : since;
      const payload = inboxImportPayload(source, windowSince, {
        userStory: false,
        instructions,
      });
      const result = await action.run((client) =>
        client.tasks.startInboxContent({
          source_kind: payload.source_kind,
          source_slug: payload.source_slug,
          ...(anyDate ? { any_date: true } : { since_at: payload.since_at }),
          since_days: payload.since_days,
          instructions: payload.instructions,
        }),
      );
      setRetrieval({ source, since: windowSince, instructions, anyDate });
      setStarted(result);
      seen.current = null;
      setSelected(new Set());
      setStep("content");
    } catch (error) {
      showError(error);
    }
  }
  async function pull() {
    const target = retrieval?.source ?? source;
    if (!target) return;
    try {
      const payload = inboxImportPayload(target, retrieval?.since ?? since, {
        userStory,
        instructions: retrieval?.instructions ?? instructions,
        skillId: skillId ? Number(skillId) : undefined,
        items: started ? chosen : undefined,
      });
      await action.run((client) => client.tasks.startInboxImport(payload));
      Alert.alert(
        "Pull started",
        'New tasks will appear in "Needs review" in your inbox.',
      );
      router.dismissTo("/(tabs)/tasks/inbox" as Href);
    } catch (error) {
      showError(error);
    }
  }
  return (
    <Page
      title="Pull tasks"
      subtitle={
        step === "source"
          ? "1 · Choose a connected source"
          : step === "content"
            ? "2 · Select content"
            : "3 · Choose task format"
      }
    >
      {sources.isPending ? (
        <Busy />
      ) : sources.isError ? (
        <Failure
          error={sources.error}
          retry={() => {
            void sources.refetch();
          }}
        />
      ) : !sources.data?.sources.length ? (
        <View style={s.body}>
          <Empty
            title={
              sources.data?.partial
                ? "Some sources are unavailable"
                : "No connected sources"
            }
            message={
              sources.data?.partial
                ? "Refresh to retry loading your connected sources."
                : "Connect a tool in the web app's Integrations or MCP servers page, then return here."
            }
          />
          <Action
            title="Refresh sources"
            secondary
            onPress={() => {
              void sources.refetch();
            }}
          />
        </View>
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={24}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.body}
        >
          {sources.data.partial ? (
            <>
              <Text style={{ color: C.amber }}>
                Some sources could not load.
              </Text>
              <Action
                title="Retry sources"
                secondary
                onPress={() => {
                  void sources.refetch();
                }}
              />
            </>
          ) : null}
          {step === "source" ? (
            <>
              <PickField
                label="Connected source"
                choices={sources.data.sources.map((source) => ({
                  value: source.key,
                  label: source.name,
                  description:
                    source.kind === "mcp" ? "MCP server" : "Integration",
                }))}
                values={source ? [source.key] : []}
                onChange={(values) => setSourceKey(values[0])}
                disabled={action.busy}
              />
              <Text style={s.hint}>
                Retrieve content to choose individual meetings or notes, or pull
                from the full date window.
              </Text>
              <DateField
                label="Since"
                value={since}
                onChange={(value) => {
                  if (value) {
                    const start = new Date(value);
                    start.setHours(0, 0, 0, 0);
                    setSince(start.toISOString());
                    setAnyDate(false);
                  }
                }}
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[1, 7, 14, 30].map((days) => (
                  <Chip
                    key={days}
                    label={days === 1 ? "24 hours" : `${days} days`}
                    onPress={() => {
                      setSince(
                        new Date(Date.now() - days * 86400000).toISOString(),
                      );
                      setAnyDate(false);
                    }}
                  />
                ))}
                <Chip
                  label="Any date"
                  selected={anyDate}
                  onPress={() => setAnyDate((old) => !old)}
                />
              </View>
              <TaskInput
                label="Instructions (optional)"
                value={instructions}
                onChangeText={setInstructions}
                multiline
                maxLength={2000}
                placeholder="Which meetings or action items matter?"
              />
              <Action
                title="Retrieve content"
                busy={action.busy}
                onPress={() => {
                  void retrieve();
                }}
              />
              <Action
                title="Pull from date window"
                secondary
                disabled={action.busy || anyDate}
                onPress={() => setStep("format")}
              />
              {anyDate ? (
                <Text style={s.hint}>
                  Retrieve content, then select items to pull from any date.
                </Text>
              ) : null}
            </>
          ) : step === "content" ? (
            <>
              <Text style={s.hint}>
                {retrieval?.source.name} ·{" "}
                {retrieval?.anyDate
                  ? "Any date"
                  : `Since ${dateLabel(retrieval?.since ?? since)}`}
              </Text>
              {content.isError ? (
                <Failure
                  error={content.error}
                  retry={() => {
                    void content.refetch();
                  }}
                />
              ) : run && isImportRunning(run) ? (
                <Text accessibilityLiveRegion="polite" style={s.hint}>
                  Retrieving content… {run.status.replaceAll("_", " ")}. Results
                  will appear here automatically.
                </Text>
              ) : run?.status !== "completed" ? (
                <Text style={{ color: C.red }}>
                  {run?.error ??
                    `Content retrieval ${run?.status ?? "unavailable"}. Try again.`}
                </Text>
              ) : (
                <>
                  <TaskInput
                    label="Search content"
                    value={contentSearch}
                    onChangeText={setContentSearch}
                    placeholder="Titles, summaries, participants…"
                  />
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                  >
                    <Chip
                      label="Select visible"
                      onPress={() =>
                        setSelected(
                          new Set(
                            visibleItems
                              .filter((item) => !item.imported)
                              .slice(0, 100)
                              .map((item) => item.id),
                          ),
                        )
                      }
                    />
                    <Chip
                      label="Clear selection"
                      onPress={() => setSelected(new Set())}
                    />
                  </View>
                  <Text style={s.hint}>
                    {chosen.length} selected · At most 100 items per pull
                  </Text>
                  {!visibleItems.length ? (
                    <Empty
                      title="No content found"
                      message="Try another search, source or date window."
                    />
                  ) : (
                    visibleItems.map((item) => (
                      <Pressable
                        key={item.id}
                        accessibilityRole="checkbox"
                        accessibilityState={{
                          checked: selected.has(item.id),
                          disabled: item.imported === true,
                        }}
                        disabled={item.imported === true}
                        onPress={() => {
                          if (!selected.has(item.id) && selected.size >= 100) {
                            Alert.alert(
                              "Selection limit",
                              "Pull at most 100 items at a time.",
                            );
                            return;
                          }
                          setSelected((old) => {
                            const next = new Set(old);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          });
                        }}
                        style={[
                          s.card,
                          {
                            backgroundColor: selected.has(item.id)
                              ? C.lavender
                              : C.paper,
                            opacity: item.imported ? 0.6 : 1,
                          },
                        ]}
                      >
                        <Text style={{ color: C.ink, fontWeight: "600" }}>
                          {selected.has(item.id) ? "✓ " : "○ "}
                          {item.title}
                        </Text>
                        <Text style={s.hint}>
                          {dateLabel(item.date)}
                          {item.imported ? " · Already imported" : ""}
                          {item.duration_minutes
                            ? ` · ${item.duration_minutes} minutes`
                            : ""}
                        </Text>
                        {item.participants?.length ? (
                          <Text style={s.hint}>
                            {item.participants.join(", ")}
                          </Text>
                        ) : null}
                        {item.summary ? (
                          <Text style={s.hint}>{item.summary}</Text>
                        ) : null}
                      </Pressable>
                    ))
                  )}
                  <Action
                    title={`Continue · ${chosen.length} selected`}
                    disabled={!chosen.length}
                    onPress={() => setStep("format")}
                  />
                </>
              )}
              {questions.data
                ?.filter((question) => question.run_id === run?.id)
                .map((question) => (
                  <QuestionCard key={question.id} question={question} />
                ))}
              {questions.isError ? (
                <Failure
                  error={questions.error}
                  retry={() => {
                    void questions.refetch();
                  }}
                />
              ) : null}
              {run && isImportRunning(run) ? (
                <Action
                  title="Stop retrieval"
                  secondary
                  danger
                  busy={action.busy}
                  onPress={() =>
                    confirmAction(
                      "Stop retrieving content?",
                      "The current retrieval will stop. You can start again with another source or date window.",
                      () => {
                        void action
                          .run((client) => client.cancelRun(run.id))
                          .then(() => {
                            void content.refetch();
                          })
                          .catch(showError);
                      },
                    )
                  }
                />
              ) : null}
              <Action
                title="Back to source"
                secondary
                disabled={action.busy}
                onPress={() => {
                  setStarted(null);
                  setRetrieval(null);
                  setStep("source");
                }}
              />
            </>
          ) : (
            <>
              <Section title="Ready to pull">
                <Text style={{ color: C.ink }}>
                  {(retrieval?.source ?? source)?.name} ·{" "}
                  {started
                    ? `${chosen.length} selected items`
                    : `Since ${dateLabel(since)}`}
                </Text>
                <Text style={s.hint}>
                  New tasks land in the custom Needs review status in your
                  inbox.
                </Text>
              </Section>
              {skills.isError ? (
                <Failure
                  error={skills.error}
                  retry={() => {
                    void skills.refetch();
                  }}
                />
              ) : (
                <PickField
                  label="Formatting skill (optional)"
                  disabled={action.busy}
                  choices={[
                    { value: "", label: "Default format" },
                    ...(skills.data ?? [])
                      .filter((skill) => skill.is_active)
                      .map((skill) => ({
                        value: String(skill.id),
                        label: skill.name,
                      })),
                  ]}
                  values={[skillId]}
                  onChange={(values) => setSkillId(values[0])}
                />
              )}
              <View style={[s.pick, { justifyContent: "space-between" }]}>
                <Text style={{ color: C.ink, flex: 1 }}>
                  Write tasks as user stories
                </Text>
                <Switch
                  accessibilityLabel="Write tasks as user stories"
                  value={userStory}
                  onValueChange={setUserStory}
                  disabled={action.busy}
                  trackColor={{ true: C.primary }}
                />
              </View>
              <Action
                title="Pull tasks"
                busy={action.busy}
                disabled={
                  !!started && (!chosen.length || run?.status !== "completed")
                }
                onPress={() => {
                  void pull();
                }}
              />
              <Action
                title="Back"
                secondary
                disabled={action.busy}
                onPress={() => setStep(started ? "content" : "source")}
              />
            </>
          )}
        </KeyboardAwareScrollView>
      )}
    </Page>
  );
}
