import { ScrollView, Text, View } from "react-native";
import { C } from "@/constants/design";
import { s } from "./ui";

/** Compact totals that wrap instead of squeezing on narrow screens. */
export function ProjectSummary({
  items,
  compact = false,
}: {
  items: { label: string; value: number | string; color?: string }[];
  compact?: boolean;
}) {
  if (compact)
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {items.map(({ label, value, color }) => (
          <View
            key={label}
            style={[
              s.card,
              {
                minWidth: 104,
                paddingVertical: 10,
                paddingHorizontal: 14,
                gap: 3,
              },
            ]}
          >
            <Text
              style={{ color: color ?? C.ink, fontSize: 22, fontWeight: "700" }}
            >
              {value}
            </Text>
            <Text style={s.hint}>{label}</Text>
          </View>
        ))}
      </ScrollView>
    );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {items.map(({ label, value, color }) => (
        <View
          key={label}
          style={[
            s.card,
            { flexGrow: 1, flexBasis: "42%", padding: 14, gap: 5 },
          ]}
        >
          <Text style={s.hint}>{label}</Text>
          <Text
            style={{ color: color ?? C.ink, fontSize: 24, fontWeight: "700" }}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}
