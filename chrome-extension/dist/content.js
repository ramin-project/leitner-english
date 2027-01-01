// ../shared/src/leitner.ts
var PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;
function normalizeHeadword(input) {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

// src/config.ts
var SUPABASE_URL = "https://atqkftzetzekhvmneybg.supabase.co";
var SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0cWtmdHpldHpla2h2bW5leWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDMzOTAsImV4cCI6MjExMjY3OTM5MH0.kMFYa5ZW9cxbaCEP8skgTIq4NCeskH4D8JP_4O--drw";

// src/storage.ts
var SESSION_KEY = "session";
var LEGACY_KEYS = ["supabaseUrl", "supabaseAnonKey"];
async function getSession() {
  const stored = await chrome.storage.local.get(SESSION_KEY);
  const session = stored[SESSION_KEY];
  if (!session?.access_token || !session.refresh_token) return null;
  return session;
}
async function saveSession(session) {
  await chrome.storage.local.remove(LEGACY_KEYS);
  if (!session) {
    await chrome.storage.local.remove(SESSION_KEY);
    return;
  }
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}

// src/api.ts
function sessionFrom(payload, email) {
  if (!payload.access_token || !payload.refresh_token) {
    throw new Error("\u0646\u0634\u0633\u062A \u0633\u0627\u062E\u062A\u0647 \u0646\u0634\u062F. \u0627\u0632 \u0627\u067E \u06A9\u062F \u062A\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F. / No session was returned.");
  }
  const expiresAt = payload.expires_at && payload.expires_at > 1e10 ? Math.floor(payload.expires_at / 1e3) : payload.expires_at;
  return {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: expiresAt ?? Math.floor(Date.now() / 1e3) + (payload.expires_in ?? 3600),
    email: payload.email || payload.user?.email || email
  };
}
async function validSession() {
  const current = await getSession();
  if (!current) throw new Error("\u0627\u0648\u0644 \u0627\u0641\u0632\u0648\u0646\u0647 \u0631\u0627 \u0628\u0627 \u06A9\u062F \u0627\u067E \u0648\u0635\u0644 \u06A9\u0646\u06CC\u062F. / Connect with the code from the phone app.");
  if (current.expires_at * 1e3 > Date.now() + 6e4) return current;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: current.refresh_token })
  });
  const payload = await response.json();
  if (!response.ok) {
    await saveSession(null);
    throw new Error("\u0646\u0634\u0633\u062A \u062A\u0645\u0627\u0645 \u0634\u062F. \u0627\u0632 \u0627\u067E \u06A9\u062F \u062A\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F. / Session expired. Enter a new code.");
  }
  const next = sessionFrom(payload, current.email);
  await saveSession(next);
  return next;
}
async function enrichWord(input) {
  const normalized = normalizeHeadword(input.word);
  if (!normalized) throw new Error("Select one to three English words.");
  const session = await validSession();
  const response = await fetch(`${SUPABASE_URL}/functions/v1/enrich-word`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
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
var host = null;
var shadow = null;
var anchor = null;
var currentWord = "";
var currentContext = "";
var adding = false;
function ensureHost() {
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
function hide() {
  adding = false;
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
function eventHitsHost(event) {
  if (!host) return false;
  const target = event.target;
  if (target === host) return true;
  if (target instanceof Node && (host.contains(target) || shadow?.contains(target))) return true;
  const path = typeof event.composedPath === "function" ? event.composedPath() : [];
  if (path.includes(host) || shadow != null && path.includes(shadow)) return true;
  if (event instanceof MouseEvent && anchor && !anchor.hidden) {
    const rect = anchor.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) {
      return true;
    }
  }
  return false;
}
function showLauncher(rect, word, context) {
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
function sentenceAround(selection) {
  const text = selection.anchorNode?.textContent ?? "";
  const offset = selection.anchorOffset;
  const start = Math.max(0, offset - 80);
  const end = Math.min(text.length, offset + 120);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}
function handleSelection() {
  if (adding) return;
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
function startAdd(word, context) {
  adding = true;
  const sourceUrl = location.href;
  chrome.runtime.sendMessage(
    { type: "OPEN_ADD_WORD", word, context, sourceUrl },
    (response) => {
      if (chrome.runtime.lastError || !response?.opened) {
        void openCard(word, context);
        return;
      }
      hide();
    }
  );
}
async function openCard(word, context) {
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
  loading.textContent = "\u062F\u0631 \u062D\u0627\u0644 \u062C\u0633\u062A\u062C\u0648 \u0648 \u0630\u062E\u06CC\u0631\u0647\u2026";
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
    message.textContent = caught instanceof Error ? caught.message : "\u0630\u062E\u06CC\u0631\u0647 \u0627\u06CC\u0646 \u0648\u0627\u0698\u0647 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.";
    card.append(message);
  }
}
function renderResult(card, result) {
  card.replaceChildren();
  const badge = document.createElement("span");
  badge.className = result.alreadyExisted ? "badge warn" : "badge";
  badge.textContent = result.alreadyExisted ? "\u0627\u0632 \u0642\u0628\u0644 \u062F\u0631 \u0644\u0627\u06CC\u062A\u0646\u0631 \u0628\u0648\u062F" : "\u0628\u0647 \u062C\u0639\u0628\u0647 \u06F1 \u0627\u0636\u0627\u0641\u0647 \u0634\u062F";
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
  card.append(list("\u0641\u0627\u0631\u0633\u06CC\u060C \u0628\u0627 \u0647\u0645\u0627\u0646 \u0648\u0627\u0698\u0647 \u0627\u0646\u06AF\u0644\u06CC\u0633\u06CC", result.enrichment.persian_mixed_examples, true));
}
function list(title, items, rtl) {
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
  true
);
document.addEventListener("keyup", () => window.setTimeout(handleSelection, 0), true);
document.addEventListener(
  "mousedown",
  (event) => {
    if (!host) return;
    if (eventHitsHost(event)) return;
    hide();
  },
  true
);
document.addEventListener(
  "scroll",
  () => {
    if (adding) return;
    if (anchor && !anchor.querySelector(".card")) hide();
  },
  true
);
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "SHOW_IN_PAGE") {
    const word2 = normalizeHeadword(String(message.word ?? ""));
    if (!word2) return;
    void openCard(word2, String(message.context ?? ""));
    sendResponse({ ok: true });
    return;
  }
  if (message?.type !== "ADD_SELECTION") return;
  const word = normalizeHeadword(String(message.text ?? ""));
  if (!word) return;
  startAdd(word, currentContext);
  sendResponse({ ok: true });
});
