import { useSQLiteContext } from "expo-sqlite";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { searchOffline } from "../dictionary/lookup";
import { useAuth } from "../lib/auth";
import { enrichWord } from "../lib/api";
import { theme } from "../theme";
import type { EnrichResult } from "../types";
import { ErrorText, PrimaryButton } from "./ui";

interface WordSheetValue {
  openWord: (word: string) => void;
}

const WordSheetContext = createContext<WordSheetValue | null>(null);

export function WordSheetProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const [word, setWord] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<EnrichResult | null>(null);

  const lookup = useMemo(() => (word ? searchOffline(db, word, "en-fa", 4) : null), [db, word]);

  function openWord(next: string) {
    setWord(next);
    setError("");
    setResult(null);
    setBusy(false);
  }

  function close() {
    setWord(null);
  }

  return (
    <WordSheetContext.Provider value={{ openWord }}>
      {children}
      <Modal visible={word != null} animationType="slide" transparent onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <View style={styles.handle} />
            <ScrollView contentContainerStyle={styles.body}>
              <Text style={styles.word}>{word}</Text>
              {lookup && lookup.hits.length > 0 ? (
                lookup.hits.map((hit) => (
                  <View key={`${hit.english}-${hit.pos}`} style={styles.hit}>
                    <Text style={styles.pos}>{hit.pos}</Text>
                    <Text style={styles.fa}>{hit.persian.join("، ")}</Text>
                    {hit.glosses[0] ? <Text style={styles.gloss}>{hit.glosses[0]}</Text> : null}
                  </View>
                ))
              ) : (
                <Text style={styles.fa}>در دیکشنری آفلاین پیدا نشد. با افزودن، جمنای معنی و مثال می‌سازد.</Text>
              )}
              {error ? <ErrorText>{error}</ErrorText> : null}
              {result ? (
                <Text style={styles.badge}>{result.alreadyExisted ? "از قبل در لایتنر بود" : "به خانه ۱ اضافه شد"}</Text>
              ) : (
                <PrimaryButton
                  label={busy ? "در حال افزودن" : "افزودن به لایتنر"}
                  disabled={busy || !word}
                  onPress={() => {
                    if (!word) return;
                    if (!auth.session) {
                      setError("اول از تب لغات وارد حساب شوید.");
                      return;
                    }
                    setBusy(true);
                    setError("");
                    enrichWord({ word, save: true })
                      .then(setResult)
                      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "افزودن ناموفق بود."))
                      .finally(() => setBusy(false));
                  }}
                />
              )}
              {result ? <Text style={styles.fa}>{result.enrichment.persian_meaning}</Text> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </WordSheetContext.Provider>
  );
}

export function useWordSheet(): WordSheetValue {
  const value = useContext(WordSheetContext);
  if (!value) throw new Error("useWordSheet must be used inside WordSheetProvider");
  return value;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(26,35,50,0.35)" },
  sheet: {
    maxHeight: "78%",
    backgroundColor: theme.colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 99,
    backgroundColor: theme.colors.line,
    marginTop: 10,
  },
  body: { padding: 18, gap: 12 },
  word: { fontFamily: theme.fonts.englishBold, fontSize: 28, color: theme.colors.ink },
  pos: { fontFamily: theme.fonts.english, color: theme.colors.muted, fontSize: 12 },
  fa: { fontFamily: theme.fonts.persian, fontSize: 16, lineHeight: 28, textAlign: "right", color: theme.colors.ink },
  gloss: { fontFamily: theme.fonts.english, color: theme.colors.muted, fontSize: 13 },
  hit: { gap: 4, borderTopWidth: 1, borderTopColor: theme.colors.line, paddingTop: 8 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: theme.colors.tealSoft,
    color: theme.colors.tealDark,
    fontFamily: theme.fonts.persianMedium,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    overflow: "hidden",
  },
});
