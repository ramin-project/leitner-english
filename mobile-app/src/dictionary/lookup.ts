import type { SQLiteDatabase } from "expo-sqlite";
import {
  searchDictionary,
  type DictionaryDb,
  type DictionaryRow,
  type SearchDirection,
  type SearchResponse,
} from "../../../shared/src/dictionary";

export function searchOffline(
  db: SQLiteDatabase,
  query: string,
  direction: SearchDirection = "auto",
  limit = 30,
): SearchResponse {
  const adapter: DictionaryDb = {
    all(sql, params) {
      return db.getAllSync<DictionaryRow>(sql, params);
    },
  };
  return searchDictionary(adapter, query, direction, limit);
}

export async function dictionaryCount(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ c: number }>("SELECT COUNT(*) AS c FROM entries");
  return row?.c ?? 0;
}
