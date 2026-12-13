import { enrichWord, loadDashboard, signIn, signOut, signUp, type Dashboard, type EnrichResponse } from "./api.ts";
import { getConfig, getSession, saveConfig } from "./storage.ts";

const popupRoot = document.querySelector<HTMLElement>("#app");
if (!popupRoot) throw new Error("Missing popup root");
const app: HTMLElement = popupRoot;

let mode: "signin" | "signup" = "signin";
let busy = false;
let error = "";
let lookup: EnrichResponse | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function field(label: string, input: HTMLInputElement): HTMLElement {
  const wrap = el("label");
  wrap.append(label, input);
  return wrap;
}

async function render(): Promise<void> {
  const [config, session] = await Promise.all([getConfig(), getSession()]);
  app.replaceChildren();

  const brand = el("div", "brand");
  brand.append(el("div", "mark", "L"));
  const titles = el("div");
  titles.append(el("h1", undefined, "Leitner English"), el("p", "sub", "Save a word. Review it until it sticks."));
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
    el("p", "hint", "Project URL and the anon key from Supabase → Settings → API. The same project as the phone app."),
    field("Supabase URL", url),
    field("Anon key", anon),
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
    const submit = el("button", "primary", busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in");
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

  let dashboard: Dashboard | null = null;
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
  total.append(el("b", undefined, String(dashboard?.total ?? "–")), el("span", undefined, "Saved words"));
  const due = el("div", "stat");
  due.append(el("b", undefined, String(dashboard?.due ?? "–")), el("span", undefined, "Due now"));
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
      text.append(el("strong", undefined, word.word), el("div", "fa", word.persian_meaning));
      row.append(text, el("span", "badge", `Box ${word.box_number}`));
      recentCard.append(row);
    }
  }
  app.append(recentCard);

  const add = el("section", "card");
  const manual = document.createElement("input");
  manual.placeholder = "resilient";
  add.append(el("p", "hint", "Look up and save"), field("English word", manual));
  const addButton = el("button", "primary", busy ? "Looking up…" : "Add to Leitner");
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

function renderLookup(result: EnrichResponse): HTMLElement {
  const box = el("div", "result");
  const badge = result.alreadyExisted ? "Already in Leitner" : "Added to Box 1";
  box.append(el("span", "badge", badge));
  box.append(el("h1", undefined, result.enrichment.word));
  if (result.enrichment.phonetic || result.enrichment.part_of_speech) {
    box.append(el("p", "sub", [result.enrichment.part_of_speech, result.enrichment.phonetic].filter(Boolean).join(" · ")));
  }
  box.append(el("p", "fa", result.enrichment.persian_meaning));
  const examples = el("ul");
  for (const sentence of result.enrichment.english_examples) examples.append(el("li", undefined, sentence));
  box.append(examples);
  return box;
}

void render();
