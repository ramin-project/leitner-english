import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Card, ErrorText, Muted, PrimaryButton, Screen } from "../components/ui";
import { createExtensionCode } from "../lib/api";
import { theme } from "../theme";

export function ConnectExtensionScreen() {
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const remainingMs = expiresAt ? new Date(expiresAt).getTime() - now : 0;
  const expired = Boolean(expiresAt) && remainingMs <= 0;
  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  function issue() {
    setBusy(true);
    setError("");
    createExtensionCode()
      .then((result) => {
        setCode(result.code);
        setExpiresAt(result.expiresAt);
      })
      .catch((caught: unknown) => {
        setCode("");
        setExpiresAt(null);
        setError(caught instanceof Error ? caught.message : "ساخت کد ناموفق بود.");
      })
      .finally(() => setBusy(false));
  }

  return (
    <Screen>
      <Card>
        <Muted>
          این کد را در پنجره افزونه کروم بنویسید. حدود ۱۰ دقیقه اعتبار دارد، فقط یک بار کار می‌کند، و با ساخت کد تازه کد قبلی باطل می‌شود.
        </Muted>
        <Muted>Open the extension, enter this code, and press اتصال. Sign-in stays on this phone.</Muted>
      </Card>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {code && !expired ? (
        <Card style={styles.codeCard}>
          <Text style={styles.code}>{code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code}</Text>
          <View style={styles.timerRow}>
            <Text style={styles.timer}>{clock}</Text>
            <Text style={styles.timerLabel}>زمان باقی‌مانده</Text>
          </View>
        </Card>
      ) : null}
      {expired ? <ErrorText>کد منقضی شد. یک کد تازه بسازید.</ErrorText> : null}
      <PrimaryButton label={busy ? "در حال ساخت" : code ? "ساخت کد تازه" : "ساخت کد اتصال"} disabled={busy} onPress={issue} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  codeCard: { alignItems: "center", gap: 12 },
  code: {
    fontFamily: theme.fonts.englishBold,
    fontSize: 36,
    letterSpacing: 3,
    color: theme.colors.ink,
    textAlign: "center",
  },
  timerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  timer: { fontFamily: theme.fonts.englishBold, fontSize: 20, color: theme.colors.tealDark },
  timerLabel: { fontFamily: theme.fonts.persianMedium, color: theme.colors.muted },
});
