import { Text, View } from "react-native";
import { C } from "@/constants/design";
import { s } from "./ui";

/** Compact totals that wrap instead of squeezing on narrow screens. */
export function ProjectSummary({
  items,
}: {
  items: { label: string; value: number | string; color?: string }[];
}) {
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
