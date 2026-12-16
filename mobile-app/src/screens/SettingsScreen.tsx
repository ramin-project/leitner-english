import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { DEFAULT_INTERVALS, settingsError, type LeitnerSettings } from "../../../shared/src/leitner";
import { AuthForm } from "../components/AuthForm";
import { Card, ErrorText, Loading, Muted, PrimaryButton, Screen, Stepper } from "../components/ui";
import { loadSettings, saveSettings } from "../lib/api";
import { useAuth } from "../lib/auth";
import { theme } from "../theme";
import type { WordsStackParamList } from "../navigation/types";

export function SettingsScreen() {
  const auth = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<WordsStackParamList>>();
  const [settings, setSettings] = useState<LeitnerSettings | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!auth.session) return;
    try {
      setSettings(await loadSettings());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تنظیمات خوانده نشد.");
    }
  }, [auth.session]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!auth.session) {
    return (
      <Screen>
        <AuthForm />
      </Screen>
    );
  }
  const connectCard = (
    <Card>
      <Muted>ورود و ثبت‌نام فقط در همین اپ است. برای ذخیره واژه از کروم، یک کد یک‌بارمصرف بسازید.</Muted>
      <PrimaryButton label="اتصال افزونه کروم" onPress={() => navigation.navigate("ConnectExtension")} />
    </Card>
  );

  if (!settings) {
    return (
      <Screen>
        {error ? <ErrorText>{error}</ErrorText> : <Loading />}
        {connectCard}
      </Screen>
    );
  }

  function resizeBoxes(count: number) {
    setSettings((current) => {
      if (!current) return current;
      const intervals = [...current.boxIntervalsDays];
      while (intervals.length < count) intervals.push(DEFAULT_INTERVALS[intervals.length] ?? intervals[intervals.length - 1] ?? 1);
      return { ...current, numBoxes: count, boxIntervalsDays: intervals.slice(0, count) };
    });
  }

  return (
    <Screen>
      <Card>
        <Muted>{`متصل: ${auth.session.user.email ?? "حساب"}`}</Muted>
        <Muted>همگام با سوپابیس. خانه‌ها، فاصله مرور و سقف روزانه همین‌جا ذخیره می‌شود.</Muted>
      </Card>
      {connectCard}
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? <Muted>{notice}</Muted> : null}
      <Stepper label="تعداد خانه‌ها" value={settings.numBoxes} min={3} max={7} onChange={resizeBoxes} />
      {settings.boxIntervalsDays.map((days, index) => (
        <Stepper
          key={`box-${index + 1}`}
          label={`فاصله خانه ${index + 1} (روز)`}
          value={days}
          min={1}
          max={365}
          onChange={(value) =>
            setSettings((current) => {
              if (!current) return current;
              const next = [...current.boxIntervalsDays];
              next[index] = value;
              return { ...current, boxIntervalsDays: next };
            })
          }
        />
      ))}
      <Stepper
        label="سقف مرور روزانه"
        value={settings.dailyReviewLimit}
        min={1}
        max={200}
        onChange={(value) => setSettings({ ...settings, dailyReviewLimit: value })}
      />
      <Stepper
        label="واژه تازه در روز"
        value={settings.newWordsPerDay}
        min={0}
        max={50}
        onChange={(value) => setSettings({ ...settings, newWordsPerDay: value })}
      />
      <Text style={styles.label}>اگر یادتان نبود</Text>
      <View style={styles.choices}>
        <Choice
          label="برگشت به خانه ۱"
          active={settings.wrongAnswerAction === "reset_to_box_1"}
          onPress={() => setSettings({ ...settings, wrongAnswerAction: "reset_to_box_1" })}
        />
        <Choice
          label="یک خانه عقب‌تر"
          active={settings.wrongAnswerAction === "step_back_one"}
          onPress={() => setSettings({ ...settings, wrongAnswerAction: "step_back_one" })}
        />
      </View>
      <PrimaryButton
        label={busy ? "در حال ذخیره" : "ذخیره تنظیمات"}
        disabled={busy}
        onPress={() => {
          const problem = settingsError(settings);
          if (problem) {
            setError(problem);
            return;
          }
          setBusy(true);
          setError("");
          saveSettings(auth.session!.user.id, settings)
            .then(() => setNotice("ذخیره شد."))
            .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "ذخیره ناموفق بود."))
            .finally(() => setBusy(false));
        }}
      />
      <PrimaryButton
        tone="ghost"
        label="خروج از حساب"
        onPress={() => {
          void auth.signOut().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "خروج ناموفق بود."));
        }}
      />
    </Screen>
  );
}

function Choice({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.choice, active && styles.choiceOn]}>
      <Text style={[styles.choiceText, active && styles.choiceTextOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: theme.fonts.persianMedium, textAlign: "right", color: theme.colors.ink },
  choices: { gap: 8 },
  choice: { borderWidth: 1, borderColor: theme.colors.line, borderRadius: 14, padding: 12, backgroundColor: theme.colors.card },
  choiceOn: { backgroundColor: theme.colors.tealSoft, borderColor: theme.colors.teal },
  choiceText: { fontFamily: theme.fonts.persian, textAlign: "right", color: theme.colors.ink },
  choiceTextOn: { fontFamily: theme.fonts.persianBold, color: theme.colors.tealDark },
});
