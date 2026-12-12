import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";

export function Screen({
  children,
  scroll = true,
}: {
  children: ReactNode;
  scroll?: boolean;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children, rtl = false }: { children: string; rtl?: boolean }) {
  return <Text style={[styles.title, rtl && styles.rtl]}>{children}</Text>;
}

export function Muted({ children, rtl = false, style }: { children: string; rtl?: boolean; style?: TextStyle }) {
  return <Text style={[styles.muted, rtl && styles.rtl, style]}>{children}</Text>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  tone = "teal",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "teal" | "terracotta" | "ghost";
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        tone === "teal" && styles.teal,
        tone === "terracotta" && styles.terracotta,
        tone === "ghost" && styles.ghost,
        (pressed || disabled) && styles.pressed,
      ]}
    >
      <Text style={[styles.buttonText, tone === "ghost" && styles.ghostText]}>{label}</Text>
    </Pressable>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable style={styles.step} onPress={() => onChange(Math.max(min, value - 1))}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={styles.stepValue}>{value}</Text>
        <Pressable style={styles.step} onPress={() => onChange(Math.min(max, value + 1))}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function Loading({ label = "در حال بارگذاری" }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={theme.colors.teal} />
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

export function ErrorText({ children }: { children: string }) {
  return <Text style={styles.error}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.bg },
  content: { padding: 16, gap: 12 },
  fill: { flex: 1 },
  card: {
    backgroundColor: theme.colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.line,
    padding: 14,
    gap: 8,
  },
  title: {
    fontFamily: theme.fonts.persianBold,
    fontSize: 22,
    color: theme.colors.ink,
    textAlign: "right",
  },
  muted: {
    fontFamily: theme.fonts.persian,
    color: theme.colors.muted,
    fontSize: 13,
    lineHeight: 22,
    textAlign: "right",
  },
  rtl: { writingDirection: "rtl", textAlign: "right" },
  button: { borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center" },
  teal: { backgroundColor: theme.colors.teal },
  terracotta: { backgroundColor: theme.colors.terracotta },
  ghost: { backgroundColor: "transparent", borderWidth: 1, borderColor: theme.colors.line },
  pressed: { opacity: 0.7 },
  buttonText: { color: theme.colors.white, fontFamily: theme.fonts.persianBold, fontSize: 16 },
  ghostText: { color: theme.colors.ink },
  stepper: { gap: 6 },
  stepperLabel: { fontFamily: theme.fonts.persianMedium, color: theme.colors.ink, textAlign: "right" },
  stepperRow: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 12 },
  step: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.line,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.white,
  },
  stepText: { fontSize: 20, color: theme.colors.ink },
  stepValue: { minWidth: 36, textAlign: "center", fontFamily: theme.fonts.englishBold, fontSize: 18, color: theme.colors.ink },
  loading: { padding: 24, alignItems: "center", gap: 8 },
  error: {
    fontFamily: theme.fonts.persian,
    color: theme.colors.danger,
    textAlign: "right",
    lineHeight: 22,
  },
});
