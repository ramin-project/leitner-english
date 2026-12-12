import { Literata_500Medium, Literata_700Bold } from "@expo-google-fonts/literata";
import { Vazirmatn_400Regular, Vazirmatn_500Medium, Vazirmatn_700Bold } from "@expo-google-fonts/vazirmatn";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { useFonts } from "expo-font";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import dictionaryAsset from "./assets/dictionary.db";
import { WordSheetProvider } from "./src/components/WordSheet";
import { markDictionaryReady, prepareDictionary } from "./src/dictionary/bootstrap";
import { AuthProvider } from "./src/lib/auth";
import { RootNavigator } from "./src/navigation/Root";
import { theme } from "./src/theme";

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: theme.colors.bg,
    card: theme.colors.card,
    text: theme.colors.ink,
    border: theme.colors.line,
    primary: theme.colors.teal,
  },
};

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Vazirmatn_400Regular,
    Vazirmatn_500Medium,
    Vazirmatn_700Bold,
    Literata_500Medium,
    Literata_700Bold,
  });
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState("");

  useEffect(() => {
    prepareDictionary()
      .then(() => setReady(true))
      .catch((caught: unknown) => setBootError(caught instanceof Error ? caught.message : "Dictionary failed to open."));
  }, []);

  if (bootError) {
    return (
      <View style={styles.boot}>
        <Text style={styles.bootText}>{bootError}</Text>
      </View>
    );
  }
  if ((!fontsLoaded && !fontError) || !ready) {
    return (
      <View style={styles.boot}>
        <Text style={styles.mark}>L</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SQLiteProvider
        databaseName="dictionary.db"
        assetSource={{ assetId: dictionaryAsset }}
        onInit={async (db) => {
          const count = await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) AS c FROM entries");
          if (!count || count.c < 1000) throw new Error("Offline dictionary did not load.");
          await markDictionaryReady();
        }}
      >
        <AuthProvider>
          <WordSheetProvider>
            <NavigationContainer theme={navigationTheme}>
              <StatusBar style="dark" />
              <RootNavigator />
            </NavigationContainer>
          </WordSheetProvider>
        </AuthProvider>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: { flex: 1, backgroundColor: theme.colors.bg, alignItems: "center", justifyContent: "center" },
  mark: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: theme.colors.teal,
    color: theme.colors.white,
    textAlign: "center",
    lineHeight: 72,
    fontSize: 40,
    overflow: "hidden",
  },
  bootText: { color: theme.colors.danger, padding: 24, textAlign: "center" },
});
