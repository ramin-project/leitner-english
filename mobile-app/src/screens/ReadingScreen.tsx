import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { AuthForm } from "../components/AuthForm";
import { InteractiveEnglishText } from "../components/InteractiveEnglishText";
import { useWordSheet } from "../components/WordSheet";
import { Card, ErrorText, Loading, Muted, PrimaryButton, Screen } from "../components/ui";
import { generateParagraph, loadParagraphs, loadWords } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDay, localDateKey, theme } from "../theme";
import { normalizeParagraph, type ParagraphRow } from "../types";

export function ReadingScreen() {
  const auth = useAuth();
  const { openWord } = useWordSheet();
  const [paragraphs, setParagraphs] = useState<ParagraphRow[]>([]);
  const [active, setActive] = useState<ParagraphRow | null>(null);
  const [learned, setLearned] = useState<Set<string>>(new Set());
  const [showPersian, setShowPersian] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const today = localDateKey();

  const load = useCallback(async () => {
    if (!auth.session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [history, words] = await Promise.all([loadParagraphs(), loadWords()]);
      setParagraphs(history);
      setLearned(new Set(words.map((word) => word.word.toLowerCase())));
      const cached = history.find((item) => item.date === today) ?? null;
      if (cached) {
        setActive(cached);
        setNotice(null);
      } else {
        const generated = await generateParagraph({ date: today });
        setNotice(generated.notice);
        if (generated.paragraph) {
          const paragraph = normalizeParagraph(generated.paragraph);
          setActive(paragraph);
          setParagraphs((prev) => [paragraph, ...prev.filter((item) => item.date !== today)]);
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "متن امروز ساخته نشد.");
    } finally {
      setLoading(false);
    }
  }, [auth.session, today]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function regenerate() {
    setLoading(true);
    setError("");
    try {
      const generated = await generateParagraph({ date: today, forceRegenerate: true });
      setNotice(generated.notice);
      if (generated.paragraph) {
        const paragraph = normalizeParagraph(generated.paragraph);
        setActive(paragraph);
        setParagraphs((prev) => [paragraph, ...prev.filter((item) => item.id !== paragraph.id && item.date !== today)]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ساخت دوباره ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }

  if (!auth.session) {
    return (
      <Screen>
        <AuthForm />
      </Screen>
    );
  }

  return (
    <Screen>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? <Muted>{notice}</Muted> : null}
      {loading ? <Loading label="در حال آماده کردن متن" /> : null}
      {active ? (
        <Card>
          <Text style={styles.date}>{formatDay(active.date)}</Text>
          <InteractiveEnglishText text={active.english_paragraph} highlight={learned} onWord={openWord} />
          <PrimaryButton tone="ghost" label={showPersian ? "پنهان کردن ترجمه" : "ترجمه فارسی"} onPress={() => setShowPersian((value) => !value)} />
          {showPersian ? <Text style={styles.persian}>{active.persian_translation}</Text> : null}
          <PrimaryButton label="ساخت دوباره متن امروز" onPress={() => void regenerate()} />
        </Card>
      ) : null}
      {paragraphs.length > 1 ? <Muted>روزهای قبل</Muted> : null}
      {paragraphs
        .filter((item) => item.id !== active?.id)
        .map((item) => (
          <Pressable key={item.id} onPress={() => setActive(item)}>
            <Card>
              <Text style={styles.date}>{formatDay(item.date)}</Text>
              <Muted>{item.used_words.join(" · ")}</Muted>
            </Card>
          </Pressable>
        ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  date: { fontFamily: theme.fonts.persianMedium, textAlign: "right", color: theme.colors.tealDark },
  persian: {
    fontFamily: theme.fonts.persian,
    fontSize: 16,
    lineHeight: 30,
    textAlign: "right",
    writingDirection: "rtl",
    color: theme.colors.ink,
  },
});
