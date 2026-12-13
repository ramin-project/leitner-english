import { useCallback, useLayoutEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { AuthForm } from "../components/AuthForm";
import { Card, ErrorText, Loading, Muted, PrimaryButton, Screen } from "../components/ui";
import { enrichWord, loadWords } from "../lib/api";
import { useAuth } from "../lib/auth";
import { faNumber, theme } from "../theme";
import type { WordRow } from "../types";
import type { WordsStackParamList } from "../navigation/types";

export function WordsScreen() {
  const auth = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<WordsStackParamList>>();
  const [words, setWords] = useState<WordRow[]>([]);
  const [query, setQuery] = useState("");
  const [box, setBox] = useState(0);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const reload = useCallback(async () => {
    if (!auth.session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setWords(await loadWords());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "فهرست واژه‌ها باز نشد.");
    } finally {
      setLoading(false);
    }
  }, [auth.session]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => navigation.navigate("Settings")}>
          <Text style={styles.settings}>تنظیمات</Text>
        </Pressable>
      ),
    });
  }, [navigation]);

  if (!auth.session) {
    return (
      <Screen>
        <AuthForm />
      </Screen>
    );
  }

  const filtered = words.filter((word) => {
    const needle = query.trim().toLowerCase();
    const matchesText = !needle || word.word.includes(needle) || word.persian_meaning.includes(query.trim());
    return matchesText && (box === 0 || word.box_number === box);
  });
  const boxes = [...new Set(words.map((word) => word.box_number))].sort((a, b) => a - b);

  return (
    <Screen>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? <Muted>{notice}</Muted> : null}
      <TextInput value={query} onChangeText={setQuery} placeholder="جستجو" placeholderTextColor={theme.colors.muted} style={styles.input} />
      <View style={styles.filters}>
        <Pressable onPress={() => setBox(0)} style={[styles.chip, box === 0 && styles.chipOn]}>
          <Text style={styles.chipText}>همه</Text>
        </Pressable>
        {boxes.map((number) => (
          <Pressable key={number} onPress={() => setBox(number)} style={[styles.chip, box === number && styles.chipOn]}>
            <Text style={styles.chipText}>{`خانه ${faNumber(number)}`}</Text>
          </Pressable>
        ))}
      </View>
      <Card>
        <Muted>افزودن دستی</Muted>
        <TextInput value={draft} onChangeText={setDraft} placeholder="resilient" placeholderTextColor={theme.colors.muted} style={styles.input} autoCapitalize="none" />
        <PrimaryButton
          label="افزودن به لایتنر"
          onPress={() => {
            setNotice("");
            enrichWord({ word: draft, save: true })
              .then(async (saved) => {
                setNotice(saved.alreadyExisted ? "این واژه از قبل بود و معنی‌اش تازه شد." : "به خانه ۱ اضافه شد.");
                setDraft("");
                await reload();
              })
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "افزودن ناموفق بود."));
          }}
        />
      </Card>
      {loading ? <Loading /> : null}
      {filtered.map((word) => (
        <Pressable key={word.id} onPress={() => navigation.navigate("WordDetail", { id: word.id })}>
          <Card>
            <View style={styles.row}>
              <Text style={styles.badge}>{`خانه ${faNumber(word.box_number)}`}</Text>
              <View style={styles.copy}>
                <Text style={styles.word}>{word.word}</Text>
                <Text style={styles.fa}>{word.persian_meaning}</Text>
              </View>
            </View>
          </Card>
        </Pressable>
      ))}
      {!loading && filtered.length === 0 ? <Muted>واژه‌ای با این فیلتر نیست.</Muted> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  settings: { fontFamily: theme.fonts.persianMedium, color: theme.colors.teal, paddingHorizontal: 8 },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: 12,
    backgroundColor: theme.colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: theme.fonts.persian,
    color: theme.colors.ink,
    textAlign: "right",
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" },
  chip: { borderRadius: 99, borderWidth: 1, borderColor: theme.colors.line, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: theme.colors.card },
  chipOn: { backgroundColor: theme.colors.tealSoft, borderColor: theme.colors.teal },
  chipText: { fontFamily: theme.fonts.persian, color: theme.colors.ink },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  copy: { flex: 1, alignItems: "flex-end" },
  word: { fontFamily: theme.fonts.englishBold, fontSize: 18, color: theme.colors.ink },
  fa: { fontFamily: theme.fonts.persian, textAlign: "right", color: theme.colors.muted },
  badge: { fontFamily: theme.fonts.persian, backgroundColor: theme.colors.goldSoft, color: "#8A5A10", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 99, overflow: "hidden" },
});
