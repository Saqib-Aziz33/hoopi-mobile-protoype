/** Shared colors for legacy themed helpers. New screens use gluestack UI. */

import { Platform } from "react-native";
import { C } from "@/constants/design";

export const Colors = {
  light: {
    text: C.ink,
    background: C.canvas,
    backgroundElement: C.paper,
    backgroundSelected: C.lavender,
    textSecondary: C.moss,
  },
  dark: {
    text: C.darkInk,
    background: C.darkCanvas,
    backgroundElement: C.darkPaper,
    backgroundSelected: C.darkSelection,
    textSecondary: C.darkMuted,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: "system-ui",
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: "ui-serif",
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: "ui-rounded",
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "var(--font-display)",
    serif: "var(--font-serif)",
    rounded: "var(--font-rounded)",
    mono: "var(--font-mono)",
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
