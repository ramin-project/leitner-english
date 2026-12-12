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
async function saveConfig(config) {
  await chrome.storage.local.set({
    [URL_KEY]: config.url.replace(/\/$/, ""),
    [ANON_KEY]: config.anonKey.trim()
  });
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
function authError(payload, fallback) {
  return payload.error_description || payload.msg || payload.message || payload.error || fallback;
}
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
async function signIn(email, password) {
  const config = await requireConfig();
  const response = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(authError(payload, "Could not sign in."));
  const session = sessionFrom(payload, email);
  await saveSession(session);
  return session;
}
async function signUp(email, password) {
  const config = await requireConfig();
  const response = await fetch(`${config.url}/auth/v1/signup`, {
    method: "POST",
    headers: { apikey: config.anonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(authError(payload, "Could not create the account."));
  const session = sessionFrom(payload, email);
  await saveSession(session);
  return session;
}
async function signOut() {
  const config = await getConfig();
  const session = await getSession();
  if (session && configReady(config)) {
    await fetch(`${config.url}/auth/v1/logout`, {
      method: "POST",
      headers: { apikey: config.anonKey, Authorization: `Bearer ${session.access_token}` }
    }).catch(() => void 0);
  }
  await saveSession(null);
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
async function rest(path, prefer) {
  const config = await requireConfig();
  const session = await validSession();
  const headers = {
    apikey: config.anonKey,
    Authorization: `Bearer ${session.access_token}`,
    Accept: "application/json"
  };
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(`${config.url}/rest/v1/${path}`, { headers });
  if (response.status === 401) {
    await saveSession(null);
    throw new Error("Your session expired. Sign in again.");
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

// src/popup.ts
var popupRoot = document.querySelector("#app");
if (!popupRoot) throw new Error("Missing popup root");
var app = popupRoot;
var mode = "signin";
var busy = false;
var error = "";
var lookup = null;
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
async function render() {
  const [config, session] = await Promise.all([getConfig(), getSession()]);
  app.replaceChildren();
  const brand = el("div", "brand");
  brand.append(el("div", "mark", "L"));
  const titles = el("div");
  titles.append(el("h1", void 0, "Leitner English"), el("p", "sub", "Save a word. Review it until it sticks."));
  brand.append(titles);
  app.append(brand);
  if (error) app.append(el("div", "error", error));
  const connection = el("section", "card");
  const url = document.createElement("input");
  url.value = config.url;
  url.placeholder = "https://YOUR_PROJECT.supabase.co";
  url.autocomplete = "off";
  const anon = document.createElement("input");
  anon.value = config.anonKey;
  anon.placeholder = "anon public key";
  anon.autocomplete = "off";
  connection.append(
    el("p", "hint", "Project URL and the anon key from Supabase \u2192 Settings \u2192 API. The same project as the phone app."),
    field("Supabase URL", url),
    field("Anon key", anon)
  );
  const save = el("button", "ghost", "Save connection");
  save.type = "button";
  save.addEventListener("click", async () => {
    error = "";
    await saveConfig({ url: url.value.trim(), anonKey: anon.value.trim() });
    error = "";
    await render();
  });
  connection.append(save);
  app.append(connection);
  if (!session) {
    const auth = el("section", "card");
    const email = document.createElement("input");
    email.type = "email";
    email.placeholder = "you@example.com";
    email.autocomplete = "username";
    const password = document.createElement("input");
    password.type = "password";
    password.placeholder = "At least 6 characters";
    password.autocomplete = mode === "signup" ? "new-password" : "current-password";
    auth.append(field("Email", email), field("Password", password));
    const row = el("div", "row");
    const submit = el("button", "primary", busy ? "Please wait\u2026" : mode === "signup" ? "Create account" : "Sign in");
    submit.type = "button";
    submit.disabled = busy;
    const toggle = el("button", "ghost", mode === "signup" ? "Have an account?" : "Create account");
    toggle.type = "button";
    toggle.addEventListener("click", () => {
      mode = mode === "signup" ? "signin" : "signup";
      error = "";
      void render();
    });
    submit.addEventListener("click", async () => {
      busy = true;
      error = "";
      lookup = null;
      await saveConfig({ url: url.value.trim(), anonKey: anon.value.trim() });
      try {
        if (mode === "signup") await signUp(email.value.trim(), password.value);
        else await signIn(email.value.trim(), password.value);
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "Auth failed";
      } finally {
        busy = false;
        await render();
      }
    });
    row.append(submit, toggle);
    auth.append(row);
    app.append(auth);
    return;
  }
  let dashboard = null;
  try {
    dashboard = await loadDashboard();
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "Could not load your words.";
  }
  if (error && !app.querySelector(".error")) app.prepend(el("div", "error", error));
  const account = el("section", "card");
  account.append(el("p", "hint", dashboard?.email || session.email));
  const stats = el("div", "stats");
  const total = el("div", "stat");
  total.append(el("b", void 0, String(dashboard?.total ?? "\u2013")), el("span", void 0, "Saved words"));
  const due = el("div", "stat");
  due.append(el("b", void 0, String(dashboard?.due ?? "\u2013")), el("span", void 0, "Due now"));
  stats.append(total, due);
  const out = el("button", "ghost", "Sign out");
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
  const badge = result.alreadyExisted ? "Already in Leitner" : "Added to Box 1";
  box.append(el("span", "badge", badge));
  box.append(el("h1", void 0, result.enrichment.word));
  if (result.enrichment.phonetic || result.enrichment.part_of_speech) {
    box.append(el("p", "sub", [result.enrichment.part_of_speech, result.enrichment.phonetic].filter(Boolean).join(" \xB7 ")));
  }
  box.append(el("p", "fa", result.enrichment.persian_meaning));
  const examples = el("ul");
  for (const sentence of result.enrichment.english_examples) examples.append(el("li", void 0, sentence));
  box.append(examples);
  return box;
}
void render();
