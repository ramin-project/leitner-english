import { StyleSheet, Text, type TextStyle } from "react-native";
import { splitByWord, tokenizeEnglish } from "../../../shared/src/text";
import { theme } from "../theme";

export function InteractiveEnglishText({
  text,
  highlight,
  onWord,
  style,
}: {
  text: string;
  highlight?: Set<string>;
  onWord: (word: string) => void;
  style?: TextStyle;
}) {
  const tokens = tokenizeEnglish(text);
  return (
    <Text style={[styles.english, style]}>
      {tokens.map((token, index) =>
        token.type === "word" ? (
          <Text
            key={`${token.value}-${index}`}
            style={[styles.tappable, highlight?.has(token.value.toLowerCase()) && styles.hit]}
            onPress={() => onWord(token.value)}
          >
            {token.value}
          </Text>
        ) : (
          <Text key={`gap-${index}`}>{token.value}</Text>
        ),
      )}
    </Text>
  );
}

export function MixedSentence({
  sentence,
  word,
  onWord,
}: {
  sentence: string;
  word: string;
  onWord: (word: string) => void;
}) {
  const parts = splitByWord(sentence, word);
  return (
    <Text style={styles.persian}>
      {parts.map((part, index) =>
        part.hit ? (
          <Text key={`hit-${index}`} style={styles.hit} onPress={() => onWord(part.text)}>
            {part.text}
          </Text>
        ) : (
          <Text key={`fa-${index}`}>{part.text}</Text>
        ),
      )}
    </Text>
  );
}

const styles = StyleSheet.create({
  english: {
    fontFamily: theme.fonts.english,
    fontSize: 17,
    lineHeight: 28,
    color: theme.colors.ink,
    writingDirection: "ltr",
    textAlign: "left",
  },
  persian: {
    fontFamily: theme.fonts.persian,
    fontSize: 16,
    lineHeight: 30,
    color: theme.colors.ink,
    writingDirection: "rtl",
    textAlign: "right",
  },
  tappable: { color: theme.colors.tealDark },
  hit: {
    backgroundColor: "#F3E2B8",
    color: theme.colors.ink,
    fontFamily: theme.fonts.englishBold,
  },
});
