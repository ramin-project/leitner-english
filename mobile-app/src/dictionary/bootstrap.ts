import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SQLite from "expo-sqlite";

export const DICTIONARY_VERSION = "1";
const KEY = "dictionary-bundle-version";

export async function prepareDictionary(): Promise<void> {
  const current = await AsyncStorage.getItem(KEY);
  if (current !== DICTIONARY_VERSION) {
    await SQLite.deleteDatabaseAsync("dictionary.db").catch(() => undefined);
  }
}

export async function markDictionaryReady(): Promise<void> {
  await AsyncStorage.setItem(KEY, DICTIONARY_VERSION);
}
