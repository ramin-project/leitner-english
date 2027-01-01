// src/config.ts
var SUPABASE_URL = "https://atqkftzetzekhvmneybg.supabase.co";
var SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0cWtmdHpldHpla2h2bW5leWJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDMzOTAsImV4cCI6MjExMjY3OTM5MH0.kMFYa5ZW9cxbaCEP8skgTIq4NCeskH4D8JP_4O--drw";

// ../shared/src/leitner.ts
var PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;
function normalizeHeadword(input) {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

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
function authError(payload, fallback) {
  return payload.error_description || payload.msg || payload.message || payload.error || fallback;
}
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
async function connectWithCode(code) {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/redeem-extension-code`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ code })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(authError(payload, "\u0627\u062A\u0635\u0627\u0644 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F. / Could not connect."));
  const session = sessionFrom(payload, "");
  await saveSession(session);
  return session;
}
async function signOut() {
  const session = await getSession();
  if (session) {
    await fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` }
    }).catch(() => void 0);
  }
  await saveSession(null);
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
async function rest(path, prefer) {
  const session = await validSession();
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${session.access_token}`,
    Accept: "application/json"
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers });
  if (response.status === 401) {
    await saveSession(null);
    throw new Error("\u0646\u0634\u0633\u062A \u062A\u0645\u0627\u0645 \u0634\u062F. \u0627\u0632 \u0627\u067E \u06A9\u062F \u062A\u0627\u0632\u0647 \u0628\u06AF\u06CC\u0631\u06CC\u062F. / Session expired. Enter a new code.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "Could not reach Supabase.");
  }
  return response;
}
function countFrom(response) {
  const header = response.headers.get("content-range");
  const match = header?.match(/\/(\d+)\s*$/);
  return match ? Number(match[1]) : 0;
}
async function loadDashboard() {
  const session = await validSession();
  const now = encodeURIComponent((/* @__PURE__ */ new Date()).toISOString());
  const [totalResponse, dueResponse, recentResponse] = await Promise.all([
    rest("words?select=id&limit=1", "count=exact"),
    rest(`words?select=id&next_review_at=lte.${now}&limit=1`, "count=exact"),
    rest("words?select=word,persian_meaning,box_number,created_at&order=created_at.desc&limit=5")
  ]);
  return {
    email: session.email,
    total: countFrom(totalResponse),
    due: countFrom(dueResponse),
    recent: await recentResponse.json()
  };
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

// src/pending.ts
var POPUP_PORT = "leitner-popup";

// src/popup.ts
var popupRoot = document.querySelector("#app");
if (!popupRoot) throw new Error("Missing popup root");
var app = popupRoot;
var busy = false;
var error = "";
var lookup = null;
var pending = null;
var pendingState = "idle";
var pendingResult = null;
var pendingError = "";
var enrichGeneration = 0;
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function field(label, input) {
  const wrap = el("label");
  wrap.append(label, input);
  return wrap;
}
function pendingCard() {
  if (!pending || pendingState === "idle") return null;
  const card = el("section", "card pending");
  const word = el("h1", "en-word", pending.word);
  card.append(word);
  if (pendingState === "loading") {
    const row = el("div", "loading");
    row.append(el("div", "spin"), el("p", "hint", "\u062F\u0631 \u062D\u0627\u0644 \u062C\u0633\u062A\u062C\u0648 \u0648 \u0630\u062E\u06CC\u0631\u0647\u2026"));
    card.append(row);
    return card;
  }
  if (pendingState === "error") {
    card.append(el("div", "error rtl", pendingError || "\u0630\u062E\u06CC\u0631\u0647 \u0627\u06CC\u0646 \u0648\u0627\u0698\u0647 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F."));
    return card;
  }
  if (pendingResult) card.append(renderLookup(pendingResult));
  return card;
}
async function render() {
  const session = await getSession();
  app.replaceChildren();
  const brand = el("div", "brand");
  brand.append(el("div", "mark", "L"));
  const titles = el("div");
  titles.append(el("h1", void 0, "Leitner English"), el("p", "sub", "Save a word. Review it until it sticks."));
  brand.append(titles);
  app.append(brand);
  const activePending = pendingCard();
  if (activePending) app.append(activePending);
  if (error) app.append(el("div", "error", error));
  if (!session) {
    const auth = el("section", "card");
    const code = document.createElement("input");
    code.className = "code-input";
    code.placeholder = "AB23 CD4E";
    code.autocomplete = "one-time-code";
    code.spellcheck = false;
    code.maxLength = 12;
    code.autocapitalize = "characters";
    auth.append(
      el("p", "hint", "\u062F\u0631 \u0627\u067E \u06AF\u0648\u0634\u06CC: \u062A\u0646\u0638\u06CC\u0645\u0627\u062A \u2190 \u0627\u062A\u0635\u0627\u0644 \u0627\u0641\u0632\u0648\u0646\u0647 \u06A9\u0631\u0648\u0645. \u06A9\u062F \u0631\u0627 \u0627\u06CC\u0646\u062C\u0627 \u0628\u0646\u0648\u06CC\u0633\u06CC\u062F. Sign-up stays in the phone app."),
      field("\u06A9\u062F \u0627\u062A\u0635\u0627\u0644", code)
    );
    const submit = el("button", "primary", busy ? "\u062F\u0631 \u062D\u0627\u0644 \u0627\u062A\u0635\u0627\u0644\u2026" : "\u0627\u062A\u0635\u0627\u0644");
    submit.type = "button";
    submit.disabled = busy;
    submit.addEventListener("click", async () => {
      busy = true;
      error = "";
      lookup = null;
      try {
        await connectWithCode(code.value);
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "\u0627\u062A\u0635\u0627\u0644 \u0646\u0627\u0645\u0648\u0641\u0642 \u0628\u0648\u062F.";
      } finally {
        busy = false;
        await render();
      }
    });
    auth.append(submit);
    app.append(auth);
    return;
  }
  let dashboard = null;
  let dashboardError = "";
  try {
    dashboard = await loadDashboard();
  } catch (caught) {
    dashboardError = caught instanceof Error ? caught.message : "Could not load your words.";
  }
  if (dashboardError) app.append(el("div", "error", dashboardError));
  const account = el("section", "card");
  account.append(el("p", "hint", dashboard?.email || session.email || "\u0645\u062A\u0635\u0644 \u0628\u0647 \u062D\u0633\u0627\u0628 \u06AF\u0648\u0634\u06CC"));
  const stats = el("div", "stats");
  const total = el("div", "stat");
  total.append(el("b", void 0, String(dashboard?.total ?? "\u2013")), el("span", void 0, "Saved words"));
  const due = el("div", "stat");
  due.append(el("b", void 0, String(dashboard?.due ?? "\u2013")), el("span", void 0, "Due now"));
  stats.append(total, due);
  const out = el("button", "ghost", "\u0642\u0637\u0639 \u0627\u062A\u0635\u0627\u0644");
  out.type = "button";
  out.addEventListener("click", async () => {
    await signOut();
    lookup = null;
    error = "";
    await render();
  });
  account.append(stats, out);
  app.append(account);
  const recentCard = el("section", "card");
  recentCard.append(el("p", "hint", "Recently added"));
  if (!dashboard?.recent.length) {
    recentCard.append(el("p", "sub", "No words yet. Select one on a page or add it below."));
  } else {
    for (const word of dashboard.recent) {
      const row = el("div", "word");
      const text = el("div");
      text.append(el("strong", void 0, word.word), el("div", "fa", word.persian_meaning));
      row.append(text, el("span", "badge", `Box ${word.box_number}`));
      recentCard.append(row);
    }
  }
  app.append(recentCard);
  const add = el("section", "card");
  const manual = document.createElement("input");
  manual.placeholder = "resilient";
  add.append(el("p", "hint", "Look up and save"), field("English word", manual));
  const addButton = el("button", "primary", busy ? "Looking up\u2026" : "Add to Leitner");
  addButton.type = "button";
  addButton.disabled = busy;
  addButton.addEventListener("click", async () => {
    busy = true;
    error = "";
    lookup = null;
    await render();
    try {
      lookup = await enrichWord({ word: manual.value, save: true });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Lookup failed";
    } finally {
      busy = false;
      await render();
    }
  });
  add.append(addButton);
  if (lookup) add.append(renderLookup(lookup));
  app.append(add);
}
function renderLookup(result) {
  const box = el("div", "result");
  const badge = result.alreadyExisted ? "\u0627\u0632 \u0642\u0628\u0644 \u062F\u0631 \u0644\u0627\u06CC\u062A\u0646\u0631 \u0628\u0648\u062F" : "\u0628\u0647 \u062C\u0639\u0628\u0647 \u06F1 \u0627\u0636\u0627\u0641\u0647 \u0634\u062F";
  box.append(el("span", "badge", badge));
  box.append(el("h1", "en-word", result.enrichment.word));
  if (result.enrichment.phonetic || result.enrichment.part_of_speech) {
    box.append(el("p", "sub", [result.enrichment.part_of_speech, result.enrichment.phonetic].filter(Boolean).join(" \xB7 ")));
  }
  box.append(el("p", "fa", result.enrichment.persian_meaning));
  const english = el("ul");
  for (const sentence of result.enrichment.english_examples) english.append(el("li", void 0, sentence));
  box.append(el("p", "hint", "English examples"), english);
  const mixed = el("ul", "rtl");
  for (const sentence of result.enrichment.persian_mixed_examples) mixed.append(el("li", void 0, sentence));
  box.append(el("p", "hint", "\u062C\u0645\u0644\u0647\u200C\u0647\u0627\u06CC \u0641\u0627\u0631\u0633\u06CC"), mixed);
  return box;
}
async function beginPending(next) {
  pending = next;
  pendingState = "loading";
  pendingError = "";
  pendingResult = null;
  const generation = ++enrichGeneration;
  await render();
  try {
    const result = await enrichWord({
      word: next.word,
      context: next.context,
      source_url: next.sourceUrl,
      save: true
    });
    if (generation !== enrichGeneration) return;
    pendingResult = result;
    pendingState = "done";
  } catch (caught) {
    if (generation !== enrichGeneration) return;
    pendingState = "error";
    pendingError = caught instanceof Error ? caught.message : "\u0630\u062E\u06CC\u0631\u0647 \u0627\u06CC\u0646 \u0648\u0627\u0698\u0647 \u0627\u0646\u062C\u0627\u0645 \u0646\u0634\u062F.";
  }
  await render();
}
chrome.runtime.connect({ name: POPUP_PORT });
chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "PENDING_ADD" || !message.pending) return;
  void beginPending(message.pending);
});
async function boot() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "TAKE_PENDING_ADD" });
    if (response?.pending) {
      await beginPending(response.pending);
      return;
    }
  } catch {
  }
  await render();
}
void boot();
