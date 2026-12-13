import * as Speech from "expo-speech";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { applyForgot, applyKnewIt, buildReviewQueue, summarizeBoxes, type LeitnerSettings } from "../../../shared/src/leitner";
import { InteractiveEnglishText, MixedSentence } from "../components/InteractiveEnglishText";
import { useWordSheet } from "../components/WordSheet";
import { AuthForm } from "../components/AuthForm";
import { Card, ErrorText, Loading, Muted, PrimaryButton, Screen } from "../components/ui";
import { loadSettings, loadWords, toReviewCard } from "../lib/api";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { faNumber, theme } from "../theme";
import type { WordRow } from "../types";

export function ReviewScreen() {
  const auth = useAuth();
  const { openWord } = useWordSheet();
  const [words, setWords] = useState<WordRow[]>([]);
  const [settings, setSettings] = useState<LeitnerSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [queue, setQueue] = useState<WordRow[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [phase, setPhase] = useState<"overview" | "card" | "done">("overview");
  const [knew, setKnew] = useState(0);
  const [forgot, setForgot] = useState(0);
  const [saving, setSaving] = useState(false);

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const reload = useCallback(async () => {
    if (!auth.session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [nextWords, nextSettings] = await Promise.all([loadWords(), loadSettings()]);
      setWords(nextWords);
      setSettings(nextSettings);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "بارگذاری واژه‌ها ناموفق بود.");
    } finally {
      setLoading(false);
    }
  }, [auth.session]);

  useFocusEffect(
    useCallback(() => {
      if (phase === "overview") void reload();
    }, [phase, reload]),
  );

  if (!auth.session) {
    return (
      <Screen>
        <AuthForm />
      </Screen>
    );
  }
  if (loading) return <Loading />;
  if (!settings) {
    return (
      <Screen>
        <ErrorText>{error || "تنظیمات لایتنر پیدا نشد."}</ErrorText>
      </Screen>
    );
  }

  const now = new Date();
  const summaries = summarizeBoxes(words.map(toReviewCard), settings, now, timeZone);
  const dueQueue = buildReviewQueue(words.map(toReviewCard), settings, { now, timeZone });
  const current = queue[index];

  function start() {
    const byId = new Map(words.map((word) => [word.id, word]));
    setQueue(dueQueue.flatMap((card) => { const word = byId.get(card.id); return word ? [word] : []; }));
    setIndex(0);
    setFlipped(false);
    setKnew(0);
    setForgot(0);
    setPhase(dueQueue.length ? "card" : "done");
  }

  async function answer(remembered: boolean) {
    if (!current || saving) return;
    setSaving(true);
    setError("");
    const progress = {
      boxNumber: current.box_number,
      reviewCount: current.review_count,
      correctCount: current.correct_count,
      wrongCount: current.wrong_count,
    };
    const update = remembered
      ? applyKnewIt(progress, settings!, new Date(), timeZone)
      : applyForgot(progress, settings!, new Date(), timeZone);
    const { error: writeError } = await supabase
      .from("words")
      .update({
        box_number: update.boxNumber,
        next_review_at: update.nextReviewAt,
        last_reviewed_at: update.lastReviewedAt,
        review_count: update.reviewCount,
        correct_count: update.correctCount,
        wrong_count: update.wrongCount,
      })
      .eq("id", current.id);
    setSaving(false);
    if (writeError) {
      setError(writeError.message);
      return;
    }
    setWords((prev) =>
      prev.map((word) =>
        word.id === current.id
          ? {
              ...word,
              box_number: update.boxNumber,
              next_review_at: update.nextReviewAt,
              last_reviewed_at: update.lastReviewedAt,
              review_count: update.reviewCount,
              correct_count: update.correctCount,
              wrong_count: update.wrongCount,
            }
          : word,
      ),
    );
    if (remembered) setKnew((value) => value + 1);
    else setForgot((value) => value + 1);
    if (index + 1 >= queue.length) setPhase("done");
    else {
      setIndex((value) => value + 1);
      setFlipped(false);
    }
  }

  return (
    <Screen>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {phase === "overview" ? (
        <>
          <Muted>
            {`سقف مرور ${faNumber(settings.dailyReviewLimit)} · واژه تازه ${faNumber(settings.newWordsPerDay)} · ${
              settings.wrongAnswerAction === "reset_to_box_1" ? "اشتباه برمی‌گردد خانه ۱" : "اشتباه یک خانه عقب می‌رود"
            }`}
          </Muted>
          <View style={styles.boxes}>
            {summaries.map((box) => (
              <View key={box.boxNumber} style={[styles.box, { borderTopColor: theme.colors.boxes[box.boxNumber - 1] }]}>
                <Text style={styles.boxLabel}>{`خانه ${faNumber(box.boxNumber)}`}</Text>
                <Text style={styles.boxTotal}>{faNumber(box.total)}</Text>
                <Text style={styles.boxDue}>{`${faNumber(box.due)} موعد امروز`}</Text>
              </View>
            ))}
          </View>
          <PrimaryButton label={dueQueue.length ? `شروع مرور (${faNumber(dueQueue.length)})` : "واژه‌ای برای امروز نیست"} disabled={!dueQueue.length} onPress={start} />
        </>
      ) : null}

      {phase === "card" && current ? (
        <>
          <Muted>{`${faNumber(index + 1)} از ${faNumber(queue.length)}`}</Muted>
          <Pressable onPress={() => setFlipped((value) => !value)}>
            <Card>
              {!flipped ? (
                <>
                  <Text style={styles.word}>{current.word}</Text>
                  <Text style={styles.meta}>{[current.part_of_speech, current.phonetic].filter(Boolean).join(" · ")}</Text>
                  <PrimaryButton tone="ghost" label="تلفظ" onPress={() => Speech.speak(current.word, { language: "en-US" })} />
                  <Muted>برای دیدن معنی بزنید</Muted>
                </>
              ) : (
                <>
                  <Text style={styles.meaning}>{current.persian_meaning}</Text>
                  <Text style={styles.section}>مثال انگلیسی</Text>
                  {current.english_examples.map((sentence) => (
                    <InteractiveEnglishText key={sentence} text={sentence} onWord={openWord} style={styles.example} />
                  ))}
                  <Text style={styles.section}>فارسی روزمره</Text>
                  {current.persian_mixed_examples.map((sentence) => (
                    <MixedSentence key={sentence} sentence={sentence} word={current.word} onWord={openWord} />
                  ))}
                </>
              )}
            </Card>
          </Pressable>
          <View style={styles.actions}>
            <View style={styles.action}>
              <PrimaryButton tone="terracotta" label="یادم نبود" disabled={saving} onPress={() => void answer(false)} />
            </View>
            <View style={styles.action}>
              <PrimaryButton label="بلد بودم" disabled={saving} onPress={() => void answer(true)} />
            </View>
          </View>
        </>
      ) : null}

      {phase === "done" ? (
        <Card>
          <Text style={styles.meaning}>مرور تمام شد</Text>
          <Muted>{`${faNumber(knew)} بلد بودید و ${faNumber(forgot)} را باید دوباره ببینید.`}</Muted>
          <PrimaryButton
            label="بازگشت به خانه‌ها"
            onPress={() => {
              setPhase("overview");
              void reload();
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  boxes: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  box: {
    width: "31%",
    backgroundColor: theme.colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderTopWidth: 4,
    padding: 10,
    gap: 2,
  },
  boxLabel: { fontFamily: theme.fonts.persianMedium, color: theme.colors.ink, textAlign: "right" },
  boxTotal: { fontFamily: theme.fonts.englishBold, fontSize: 22, color: theme.colors.ink },
  boxDue: { fontFamily: theme.fonts.persian, color: theme.colors.muted, fontSize: 11, textAlign: "right" },
  word: { fontFamily: theme.fonts.englishBold, fontSize: 36, color: theme.colors.ink },
  meta: { fontFamily: theme.fonts.english, color: theme.colors.muted },
  meaning: { fontFamily: theme.fonts.persianBold, fontSize: 26, textAlign: "right", color: theme.colors.ink, lineHeight: 40 },
  section: { fontFamily: theme.fonts.persianMedium, color: theme.colors.muted, textAlign: "right", marginTop: 8 },
  example: { fontSize: 15, lineHeight: 24 },
  actions: { flexDirection: "row", gap: 8 },
  action: { flex: 1 },
});
