import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { dictionaryCount, searchOffline } from "../dictionary/lookup";
import { useWordSheet } from "../components/WordSheet";
import { InteractiveEnglishText } from "../components/InteractiveEnglishText";
import { Card, Muted, PrimaryButton, Screen } from "../components/ui";
import { enrichWord } from "../lib/api";
import { useAuth } from "../lib/auth";
import { faNumber, theme } from "../theme";
import type { SearchDirection } from "../../../shared/src/dictionary";

const modes: Array<{ id: SearchDirection; label: string }> = [
  { id: "auto", label: "تشخیص خودکار" },
  { id: "en-fa", label: "EN→FA" },
  { id: "fa-en", label: "FA→EN" },
];

export function DictionaryScreen() {
  const db = useSQLiteContext();
  const auth = useAuth();
  const { openWord } = useWordSheet();
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<SearchDirection>("auto");
  const [count, setCount] = useState(0);
  const [note, setNote] = useState("");
  const result = searchOffline(db, query, direction);

  useEffect(() => {
    void dictionaryCount(db).then(setCount);
  }, [db]);

  return (
    <Screen>
      <Muted>{`دیکشنری آفلاین · ${faNumber(count)} مدخل · بدون اینترنت`}</Muted>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="واژه انگلیسی یا فارسی"
        placeholderTextColor={theme.colors.muted}
        style={styles.input}
        autoCorrect={false}
        autoCapitalize="none"
      />
      <View style={styles.modes}>
        {modes.map((mode) => (
          <Pressable key={mode.id} onPress={() => setDirection(mode.id)} style={[styles.mode, direction === mode.id && styles.modeOn]}>
            <Text style={[styles.modeText, direction === mode.id && styles.modeTextOn]}>{mode.label}</Text>
          </Pressable>
        ))}
      </View>
      {note ? <Muted>{note}</Muted> : null}
      {query.trim() && result.hits.length === 0 ? (
        <Card>
          <Muted>در دیکشنری آفلاین نیست.</Muted>
          <PrimaryButton
            label="جستجو با جمنای و افزودن"
            onPress={() => {
              if (!auth.session) {
                setNote("برای جستجوی آنلاین از تب لغات وارد شوید.");
                return;
              }
              setNote("در حال پرسیدن از جمنای…");
              enrichWord({ word: query, save: true })
                .then((saved) => setNote(saved.alreadyExisted ? "از قبل در لایتنر بود." : `اضافه شد: ${saved.enrichment.persian_meaning}`))
                .catch((caught: unknown) => setNote(caught instanceof Error ? caught.message : "جستجو ناموفق بود."));
            }}
          />
        </Card>
      ) : null}
      {result.hits.map((hit) => (
        <Card key={`${hit.english}-${hit.pos}`}>
          <Pressable onPress={() => openWord(hit.english)}>
            <Text style={styles.en}>{hit.english}</Text>
          </Pressable>
          <Text style={styles.pos}>{hit.pos ?? result.direction}</Text>
          <Text style={styles.fa}>{hit.persian.join("، ")}</Text>
          {hit.glosses[0] ? <InteractiveEnglishText text={hit.glosses[0]} onWord={openWord} style={styles.gloss} /> : null}
          <PrimaryButton
            tone="ghost"
            label="افزودن به لایتنر"
            onPress={() => {
              if (!auth.session) {
                setNote("اول وارد حساب شوید تا واژه ذخیره شود.");
                return;
              }
              enrichWord({ word: hit.english, save: true })
                .then((saved) => setNote(saved.alreadyExisted ? `${hit.english} از قبل ذخیره شده بود.` : `${hit.english} به خانه ۱ رفت.`))
                .catch((caught: unknown) => setNote(caught instanceof Error ? caught.message : "افزودن ناموفق بود."));
            }}
          />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: theme.colors.line,
    backgroundColor: theme.colors.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: theme.fonts.persian,
    fontSize: 16,
    color: theme.colors.ink,
    textAlign: "right",
  },
  modes: { flexDirection: "row", gap: 8 },
  mode: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.line, paddingVertical: 8, alignItems: "center", backgroundColor: theme.colors.card },
  modeOn: { backgroundColor: theme.colors.teal, borderColor: theme.colors.teal },
  modeText: { fontFamily: theme.fonts.persianMedium, color: theme.colors.ink, fontSize: 12 },
  modeTextOn: { color: theme.colors.white },
  en: { fontFamily: theme.fonts.englishBold, fontSize: 22, color: theme.colors.tealDark },
  pos: { fontFamily: theme.fonts.english, color: theme.colors.muted, fontSize: 12 },
  fa: { fontFamily: theme.fonts.persian, fontSize: 16, lineHeight: 28, textAlign: "right", writingDirection: "rtl", color: theme.colors.ink },
  gloss: { fontSize: 14, lineHeight: 22, color: theme.colors.muted },
});
