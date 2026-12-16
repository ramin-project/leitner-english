import { useState } from "react";
import { StyleSheet, TextInput } from "react-native";
import { useAuth } from "../lib/auth";
import { theme } from "../theme";
import { Card, ErrorText, Muted, PrimaryButton, Title } from "./ui";

export function AuthForm() {
  const auth = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  if (!auth.configured) {
    return (
      <Card>
        <Title>اتصال سوپابیس</Title>
        <Muted>
          در mobile-app یک فایل .env بسازید و EXPO_PUBLIC_SUPABASE_URL و EXPO_PUBLIC_SUPABASE_ANON_KEY را از همان پروژه سوپابیس بگذارید. دیکشنری آفلاین بدون ورود هم کار می‌کند.
        </Muted>
      </Card>
    );
  }

  return (
    <Card>
      <Title>{mode === "signin" ? "ورود" : "ساخت حساب"}</Title>
      <Muted>ثبت‌نام و ورود فقط در همین اپ است. افزونه کروم با کد یک‌بارمصرف وصل می‌شود.</Muted>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? <Muted>{notice}</Muted> : null}
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.com"
        placeholderTextColor={theme.colors.muted}
        style={styles.input}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="رمز عبور"
        placeholderTextColor={theme.colors.muted}
        style={styles.input}
      />
      <PrimaryButton
        label={busy ? "لطفاً صبر کنید" : mode === "signin" ? "ورود" : "ثبت‌نام"}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError("");
          setNotice("");
          const action = mode === "signin"
            ? auth.signIn(email, password)
            : auth.signUp(email, password).then((result) => {
                if (result === "confirm-email") {
                  setNotice("لینک تأیید به ایمیل فرستاده شد. همان لینک را روی این گوشی باز کنید تا وارد شوید.");
                }
              });
          action.catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "خطا")).finally(() => setBusy(false));
        }}
      />
      <PrimaryButton
        tone="ghost"
        label={mode === "signin" ? "حساب ندارم" : "حساب دارم"}
        onPress={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setError("");
          setNotice("");
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.white,
    fontFamily: theme.fonts.english,
    color: theme.colors.ink,
    textAlign: "left",
  },
});
