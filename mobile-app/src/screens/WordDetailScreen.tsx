import * as Speech from "expo-speech";
import { useCallback, useState } from "react";
import { Alert, StyleSheet, Text } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { InteractiveEnglishText, MixedSentence } from "../components/InteractiveEnglishText";
import { useWordSheet } from "../components/WordSheet";
import { Card, ErrorText, Loading, Muted, PrimaryButton, Screen } from "../components/ui";
import { supabase } from "../lib/supabase";
import { faNumber, formatDay, theme } from "../theme";
import { normalizeWord, type WordRow } from "../types";
import type { WordsStackParamList } from "../navigation/types";

export function WordDetailScreen() {
  const route = useRoute<RouteProp<WordsStackParamList, "WordDetail">>();
  const navigation = useNavigation<NativeStackNavigationProp<WordsStackParamList>>();
  const { openWord } = useWordSheet();
  const [word, setWord] = useState<WordRow | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: readError } = await supabase.from("words").select("*").eq("id", route.params.id).maybeSingle();
    if (readError) setError(readError.message);
    else setWord(data ? normalizeWord(data as WordRow) : null);
  }, [route.params.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (error) {
    return (
      <Screen>
        <ErrorText>{error}</ErrorText>
      </Screen>
    );
  }
  if (!word) return <Loading />;

  return (
    <Screen>
      <Card>
        <Text style={styles.word}>{word.word}</Text>
        <Text style={styles.meta}>{[word.part_of_speech, word.phonetic].filter(Boolean).join(" · ")}</Text>
        <Text style={styles.meaning}>{word.persian_meaning}</Text>
        <Muted>{`خانه ${faNumber(word.box_number)} · درست ${faNumber(word.correct_count)} · غلط ${faNumber(word.wrong_count)}`}</Muted>
        <Muted>{`مرور بعدی ${formatDay(word.next_review_at.slice(0, 10))}`}</Muted>
        <PrimaryButton tone="ghost" label="تلفظ" onPress={() => Speech.speak(word.word, { language: "en-US" })} />
      </Card>
      <Text style={styles.section}>مثال انگلیسی</Text>
      {word.english_examples.map((sentence) => (
        <Card key={sentence}>
          <InteractiveEnglishText text={sentence} onWord={openWord} />
        </Card>
      ))}
      <Text style={styles.section}>فارسی روزمره</Text>
      {word.persian_mixed_examples.map((sentence) => (
        <Card key={sentence}>
          <MixedSentence sentence={sentence} word={word.word} onWord={openWord} />
        </Card>
      ))}
      <PrimaryButton
        tone="terracotta"
        label="حذف واژه"
        onPress={() => {
          Alert.alert("حذف واژه", `«${word.word}» از لایتنر حذف شود؟`, [
            { text: "انصراف", style: "cancel" },
            {
              text: "حذف",
              style: "destructive",
              onPress: () => {
                void supabase
                  .from("words")
                  .delete()
                  .eq("id", word.id)
                  .then(({ error: deleteError }) => {
                    if (deleteError) setError(deleteError.message);
                    else navigation.goBack();
                  });
              },
            },
          ]);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  word: { fontFamily: theme.fonts.englishBold, fontSize: 34, color: theme.colors.ink },
  meta: { fontFamily: theme.fonts.english, color: theme.colors.muted },
  meaning: { fontFamily: theme.fonts.persianBold, fontSize: 24, textAlign: "right", lineHeight: 38, color: theme.colors.ink },
  section: { fontFamily: theme.fonts.persianMedium, textAlign: "right", color: theme.colors.muted },
});
