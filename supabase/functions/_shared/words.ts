const PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;

export function normalizeHeadword(input: string): string | null {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

export function asStringArray(value: unknown, exact?: number): string[] | null {
  if (!Array.isArray(value)) return null;
  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (exact != null && items.length !== exact) return null;
  return items;
}
