export interface TextPart {
  text: string;
  hit: boolean;
}

export interface EnglishToken {
  type: "word" | "text";
  value: string;
}

const WORD = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;

export function tokenizeEnglish(text: string): EnglishToken[] {
  const tokens: EnglishToken[] = [];
  let last = 0;
  for (const match of text.matchAll(WORD)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ type: "text", value: text.slice(last, index) });
    tokens.push({ type: "word", value: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) });
  return tokens;
}

export function splitByWord(text: string, word: string): TextPart[] {
  const needle = word.trim();
  if (!needle) return [{ text, hit: false }];
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(^|[^A-Za-z])(${escaped})(?![A-Za-z])`, "gi");
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    const prefix = match[1] ?? "";
    const hit = match[2] ?? "";
    const hitStart = index + prefix.length;
    if (hitStart > last) parts.push({ text: text.slice(last, hitStart), hit: false });
    if (hit) parts.push({ text: hit, hit: true });
    last = hitStart + hit.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts.length > 0 ? parts : [{ text, hit: false }];
}
