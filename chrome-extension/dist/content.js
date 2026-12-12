// ../shared/src/leitner.ts
var PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;
function normalizeHeadword(input) {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

// src/storage.ts
var URL_KEY = "supabaseUrl";
var ANON_KEY = "supabaseAnonKey";
var SESSION_KEY = "session";
async function getConfig() {
  const stored = await chrome.storage.local.get([URL_KEY, ANON_KEY]);
  return {
    url: String(stored[URL_KEY] ?? "").replace(/\/$/, ""),
    anonKey: String(stored[ANON_KEY] ?? "")
  };
}
async function getSession() {
  const stored = await chrome.storage.local.get(SESSION_KEY);
  const session = stored[SESSION_KEY];
  if (!session?.access_token || !session.refresh_token) return null;
  return session;
}
async function saveSession(session) {
  if (!session) {
    await chrome.storage.local.remove(SESSION_KEY);
    return;
  }
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}
function configReady(config) {
  return config.url.startsWith("https://") && config.anonKey.length > 20;
}

// src/api.ts
async function requireConfig() {
  const config = await getConfig();
  if (!configReady(config)) {
    throw new Error("Add your Supabase URL and anon key in the extension popup.");
  }
  return config;
}
function sessionFrom(payload, email) {
  if (!payload.access_token || !payload.refresh_token) {
    throw new Error("Confirm your email, then sign in. Supabase did not return a session.");
  }
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Math.floor(Date.now() / 1e3) + (payload.expires_in ?? 3600),
    email: payload.user?.email || email
  };
}
async function validSession() {
  const config = await requireConfig();
  const current = await getSession();
  if (!current) throw new Error("Sign in from the extension popup first.");
  if (current.expires_at * 1e3 > Date.now() + 6e4) return current;
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: current.refresh_token })
  });
  const payload = await response.json();
  if (!response.ok) {
    await saveSession(null);
    throw new Error("Your session expired. Sign in again.");
  }
  const next = sessionFrom(payload, current.email);
  await saveSession(next);
  return next;
}
async function enrichWord(input) {
  const normalized = normalizeHeadword(input.word);
  if (!normalized) throw new Error("Select one to three English words.");
  const config = await requireConfig();
  const session = await validSession();
  const response = await fetch(`${config.url}/functions/v1/enrich-word`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ ...input, word: normalized })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Could not look up that word.");
  return payload;
}

// src/content.ts
var HOST_ID = "leitner-english-host";
var css = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; }
  .anchor { position: fixed; z-index: 2147483646; }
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
  h2 { margin: 8px 0 0; font-size: 22px; letter-spacing: -0.03em; }
  .meta, .muted { margin: 4px 0 0; color: #5c6b73; font: 12px/1.4 "Segoe UI", sans-serif; }
  .fa { direction: rtl; text-align: right; font-size: 16px; margin: 8px 0 0; }
  h3 { margin: 12px 0 4px; font: 600 11px/1 "Segoe UI", sans-serif; letter-spacing: 0.08em; text-transform: uppercase; color: #5c6b73; }
  ol { margin: 0; padding-left: 18px; }
  li { margin: 4px 0; font-size: 13px; line-height: 1.4; }
  .error { color: #8d2f2f; font: 13px/1.4 "Segoe UI", sans-serif; }
  .spin { width: 16px; height: 16px; border: 2px solid #e2d9cc; border-top-color: #0e7c66; border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
`;
var host = null;
var shadow = null;
var anchor = null;
var currentWord = "";
var currentContext = "";
function ensureHost() {
  if (host?.isConnected && shadow && anchor) return;
  host = document.createElement("div");
  host.id = HOST_ID;
  host.style.all = "initial";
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
function hide() {
  if (anchor) {
    anchor.hidden = true;
    anchor.replaceChildren();
  }
  currentWord = "";
}
function place(point) {
  if (!anchor) return;
  const width = 340;
  const left = Math.min(Math.max(8, point.x), window.innerWidth - width - 8);
  const top = Math.max(8, point.y);
  anchor.style.left = `${left}px`;
  anchor.style.top = `${top}px`;
  anchor.hidden = false;
}
function button(text) {
  const node = document.createElement("button");
  node.className = "button";
  node.type = "button";
  node.textContent = text;
  return node;
}
function showLauncher(rect, word, context) {
  ensureHost();
  if (!anchor) return;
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
    void openCard(word, context);
  });
  anchor.append(launch);
  place({ x: rect.left, y: Math.max(8, rect.top - 36) });
}
function sentenceAround(selection) {
  const text = selection.anchorNode?.textContent ?? "";
  const offset = selection.anchorOffset;
  const start = Math.max(0, offset - 80);
  const end = Math.min(text.length, offset + 120);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}
function handleSelection() {
  const selection = window.getSelection();
  const raw = selection?.toString() ?? "";
  const word = normalizeHeadword(raw);
  if (!selection || !word || selection.rangeCount === 0 || selection.isCollapsed) {
    if (anchor && anchor.querySelector(".card") == null) hide();
    return;
  }
  const rect = selection.getRangeAt(0).getBoundingClientRect();
  if (!rect || rect.width === 0 && rect.height === 0) return;
  showLauncher(rect, word, sentenceAround(selection));
}
async function openCard(word, context) {
  ensureHost();
  if (!anchor) return;
  anchor.replaceChildren();
  const card = document.createElement("div");
  card.className = "card";
  const row = document.createElement("div");
  row.style.display = "flex";
  row.style.alignItems = "center";
  row.style.gap = "8px";
  const spin = document.createElement("div");
  spin.className = "spin";
  const loading = document.createElement("p");
  loading.className = "muted";
  loading.textContent = `Looking up \u201C${word}\u201D\u2026`;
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
      save: true
    });
    renderResult(card, result);
  } catch (caught) {
    card.replaceChildren();
    const message = document.createElement("p");
    message.className = "error";
    message.textContent = caught instanceof Error ? caught.message : "Could not save that word.";
    card.append(message);
  }
}
function renderResult(card, result) {
  card.replaceChildren();
  const badge = document.createElement("span");
  badge.className = result.alreadyExisted ? "badge warn" : "badge";
  badge.textContent = result.alreadyExisted ? "Already in Leitner" : "Added to Box 1";
  const title = document.createElement("h2");
  title.textContent = result.enrichment.word;
  card.append(badge, title);
  const meta = [result.enrichment.part_of_speech, result.enrichment.phonetic].filter(Boolean).join(" \xB7 ");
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
  card.append(list("Persian, with the English word", result.enrichment.persian_mixed_examples, true));
}
function list(title, items, rtl) {
  const wrap = document.createElement("section");
  const heading = document.createElement("h3");
  heading.textContent = title;
  const ol = document.createElement("ol");
  if (rtl) ol.style.direction = "rtl";
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    ol.append(li);
  }
  wrap.append(heading, ol);
  return wrap;
}
document.addEventListener("mouseup", () => window.setTimeout(handleSelection, 0), true);
document.addEventListener("keyup", () => window.setTimeout(handleSelection, 0), true);
document.addEventListener("mousedown", (event) => {
  if (!host) return;
  if (event.composedPath().includes(host)) return;
  hide();
}, true);
document.addEventListener("scroll", () => {
  if (anchor && !anchor.querySelector(".card")) hide();
}, true);
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "ADD_SELECTION") return;
  const word = normalizeHeadword(String(message.text ?? ""));
  if (!word) return;
  const rect = new DOMRect(window.innerWidth / 2 - 160, 72, 0, 0);
  showLauncher(rect, word, "");
  void openCard(word, currentContext);
  sendResponse({ ok: true });
});
