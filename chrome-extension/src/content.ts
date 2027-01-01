import { normalizeHeadword } from "../../shared/src/leitner.ts";
import { enrichWord, type EnrichResponse } from "./api.ts";

const HOST_ID = "leitner-english-host";

const css = `
  :host { all: initial; display: block; }
  * { box-sizing: border-box; font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  .anchor { position: fixed; z-index: 2147483646; pointer-events: auto; }
  .button, .card { pointer-events: auto; }
  .button {
    border: 0;
    background: #0e7c66;
    color: white;
    border-radius: 999px;
    padding: 6px 10px;
    font: 600 12px/1 "Segoe UI", sans-serif;
    letter-spacing: 0.01em;
    box-shadow: 0 8px 20px rgba(14, 124, 102, 0.28);
    cursor: pointer;
  }
  .button:hover { background: #0a5c4c; }
  .card {
    width: min(340px, calc(100vw - 24px));
    max-height: min(440px, 70vh);
    overflow: auto;
    margin-top: 8px;
    background: #fffdf8;
    color: #1a2332;
    border: 1px solid #e2d9cc;
    border-radius: 16px;
    box-shadow: 0 18px 50px rgba(26, 35, 50, 0.18);
    padding: 14px;
  }
  .badge {
    display: inline-block;
    background: #e5f4ef;
    color: #0a5c4c;
    border-radius: 999px;
    padding: 3px 8px;
    font: 600 11px/1.2 "Segoe UI", sans-serif;
  }
  .badge.warn { background: #fff4e4; color: #8a5a10; }
  h2 { margin: 8px 0 0; font-size: 22px; letter-spacing: -0.03em; direction: ltr; unicode-bidi: isolate; }
  .meta, .muted { margin: 4px 0 0; color: #5c6b73; font: 12px/1.4 "Segoe UI", sans-serif; }
  .fa { direction: rtl; text-align: right; font-size: 16px; margin: 8px 0 0; }
  h3 { margin: 12px 0 4px; font: 600 11px/1 "Segoe UI", sans-serif; letter-spacing: 0.08em; text-transform: uppercase; color: #5c6b73; }
  ol { margin: 0; padding-left: 18px; }
  ol.rtl { padding-left: 0; padding-right: 18px; direction: rtl; text-align: right; }
  li { margin: 4px 0; font-size: 13px; line-height: 1.4; }
  .error { color: #8d2f2f; font: 13px/1.4 "Segoe UI", sans-serif; direction: rtl; text-align: right; }
  .loading { direction: rtl; text-align: right; }
  .spin { width: 16px; height: 16px; border: 2px solid #e2d9cc; border-top-color: #0e7c66; border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
`;

interface Point {
  x: number;
  y: number;
}

let host: HTMLElement | null = null;
let shadow: ShadowRoot | null = null;
let anchor: HTMLElement | null = null;
let currentWord = "";
let currentContext = "";
let adding = false;

function ensureHost(): void {
  if (host?.isConnected && shadow && anchor) return;
  host = document.createElement("div");
  host.id = HOST_ID;
  host.style.all = "initial";
  host.style.display = "block";
  shadow = host.attachShadow({ mode: "open" });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  shadow.adoptedStyleSheets = [sheet];
  anchor = document.createElement("div");
  anchor.className = "anchor";
  anchor.hidden = true;
  shadow.append(anchor);
  (document.documentElement || document.body).append(host);
}

function hide(): void {
  adding = false;
  if (anchor) {
    anchor.hidden = true;
    anchor.replaceChildren();
  }
  currentWord = "";
}

function place(point: Point): void {
  if (!anchor) return;
  const width = 340;
  const left = Math.min(Math.max(8, point.x), window.innerWidth - width - 8);
  const top = Math.max(8, point.y);
  anchor.style.left = `${left}px`;
  anchor.style.top = `${top}px`;
  anchor.hidden = false;
}

function button(text: string): HTMLButtonElement {
  const node = document.createElement("button");
  node.className = "button";
  node.type = "button";
  node.textContent = text;
  return node;
}

function eventHitsHost(event: Event): boolean {
  if (!host) return false;
  const target = event.target;
  if (target === host) return true;
  if (target instanceof Node && (host.contains(target) || shadow?.contains(target))) return true;
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  if (path.includes(host) || (shadow != null && path.includes(shadow))) return true;
  if (event instanceof MouseEvent && anchor && !anchor.hidden) {
    const rect = anchor.getBoundingClientRect();
    if (
      rect.width > 0 &&
      rect.height > 0 &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom
    ) {
      return true;
    }
  }
  return false;
}

function showLauncher(rect: DOMRect, word: string, context: string): void {
  ensureHost();
  if (!anchor) return;
  adding = false;
  currentWord = word;
  currentContext = context;
  anchor.replaceChildren();
  const launch = button("+ Leitner");
  launch.addEventListener("mousedown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  launch.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    startAdd(word, context);
  });
  anchor.append(launch);
  place({ x: rect.left, y: Math.max(8, rect.top - 36) });
}

function sentenceAround(selection: Selection): string {
  const text = selection.anchorNode?.textContent ?? "";
  const offset = selection.anchorOffset;
  const start = Math.max(0, offset - 80);
  const end = Math.min(text.length, offset + 120);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

function handleSelection(): void {
  if (adding) return;
  const selection = window.getSelection();
  const raw = selection?.toString() ?? "";
  const word = normalizeHeadword(raw);
  if (!selection || !word || selection.rangeCount === 0 || selection.isCollapsed) {
    if (anchor && anchor.querySelector(".card") == null) hide();
    return;
  }
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;
  showLauncher(rect, word, sentenceAround(selection));
}

function startAdd(word: string, context: string): void {
  adding = true;
  const sourceUrl = location.href;
  chrome.runtime.sendMessage(
    { type: "OPEN_ADD_WORD", word, context, sourceUrl },
    (response: { opened?: boolean } | undefined) => {
      if (chrome.runtime.lastError || !response?.opened) {
        void openCard(word, context);
        return;
      }
      hide();
    },
  );
}

async function openCard(word: string, context: string): Promise<void> {
  ensureHost();
  if (!anchor) return;
  adding = true;
  currentWord = word;
  currentContext = context;
  anchor.replaceChildren();
  const card = document.createElement("div");
  card.className = "card";
  const row = document.createElement("div");
  row.className = "loading";
  row.style.display = "flex";
  row.style.alignItems = "center";
  row.style.gap = "8px";
  const spin = document.createElement("div");
  spin.className = "spin";
  const loading = document.createElement("p");
  loading.className = "muted";
  loading.textContent = "در حال جستجو و ذخیره…";
  row.append(spin, loading);
  card.append(row);
  anchor.append(card);
  place({ x: 16, y: 16 });
  const selection = window.getSelection();
  if (selection && selection.rangeCount > 0) {
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (rect.width || rect.height) place({ x: rect.left, y: rect.bottom + 8 });
  }

  try {
    const result = await enrichWord({
      word,
      context,
      source_url: location.href,
      save: true,
    });
    renderResult(card, result);
  } catch (caught) {
    card.replaceChildren();
    const message = document.createElement("p");
    message.className = "error";
    message.textContent = caught instanceof Error ? caught.message : "ذخیره این واژه انجام نشد.";
    card.append(message);
  }
}

function renderResult(card: HTMLElement, result: EnrichResponse): void {
  card.replaceChildren();
  const badge = document.createElement("span");
  badge.className = result.alreadyExisted ? "badge warn" : "badge";
  badge.textContent = result.alreadyExisted ? "از قبل در لایتنر بود" : "به جعبه ۱ اضافه شد";
  const title = document.createElement("h2");
  title.textContent = result.enrichment.word;
  card.append(badge, title);
  const meta = [result.enrichment.part_of_speech, result.enrichment.phonetic].filter(Boolean).join(" · ");
  if (meta) {
    const line = document.createElement("p");
    line.className = "meta";
    line.textContent = meta;
    card.append(line);
  }
  const meaning = document.createElement("p");
  meaning.className = "fa";
  meaning.textContent = result.enrichment.persian_meaning;
  card.append(meaning);
  card.append(list("English", result.enrichment.english_examples, false));
  card.append(list("فارسی، با همان واژه انگلیسی", result.enrichment.persian_mixed_examples, true));
}

function list(title: string, items: string[], rtl: boolean): HTMLElement {
  const wrap = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = title;
  const ol = document.createElement("ol");
  if (rtl) ol.className = "rtl";
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    ol.append(li);
  }
  wrap.append(heading, ol);
  return wrap;
}

document.addEventListener(
  "mouseup",
  (event) => {
    if (eventHitsHost(event) || adding) return;
    window.setTimeout(handleSelection, 0);
  },
  true,
);
document.addEventListener("keyup", () => window.setTimeout(handleSelection, 0), true);
document.addEventListener(
  "mousedown",
  (event) => {
    if (!host) return;
    if (eventHitsHost(event)) return;
    hide();
  },
  true,
);
document.addEventListener(
  "scroll",
  () => {
    if (adding) return;
    if (anchor && !anchor.querySelector(".card")) hide();
  },
  true,
);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SHOW_IN_PAGE") {
    const word = normalizeHeadword(String(message.word ?? ""));
    if (!word) return;
    void openCard(word, String(message.context ?? ""));
    sendResponse({ ok: true });
    return;
  }
  if (message?.type !== "ADD_SELECTION") return;
  const word = normalizeHeadword(String(message.text ?? ""));
  if (!word) return;
  startAdd(word, currentContext);
  sendResponse({ ok: true });
});
