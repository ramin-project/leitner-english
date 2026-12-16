import { connectWithCode, enrichWord, loadDashboard, signOut, type Dashboard, type EnrichResponse } from "./api.ts";
import { getSession } from "./storage.ts";

const popupRoot = document.querySelector<HTMLElement>("#app");
if (!popupRoot) throw new Error("Missing popup root");
const app: HTMLElement = popupRoot;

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
  const session = await getSession();
  app.replaceChildren();

  const brand = el("div", "brand");
  brand.append(el("div", "mark", "L"));
  const titles = el("div");
  titles.append(el("h1", undefined, "Leitner English"), el("p", "sub", "Save a word. Review it until it sticks."));
  brand.append(titles);
  app.append(brand);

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
      el("p", "hint", "در اپ گوشی: تنظیمات ← اتصال افزونه کروم. کد را اینجا بنویسید. Sign-up stays in the phone app."),
      field("کد اتصال", code),
    );
    const submit = el("button", "primary", busy ? "در حال اتصال…" : "اتصال");
    submit.type = "button";
    submit.disabled = busy;
    submit.addEventListener("click", async () => {
      busy = true;
      error = "";
      lookup = null;
      try {
        await connectWithCode(code.value);
      } catch (caught) {
        error = caught instanceof Error ? caught.message : "اتصال ناموفق بود.";
      } finally {
        busy = false;
        await render();
      }
    });
    auth.append(submit);
    app.append(auth);
    return;
  }

  let dashboard: Dashboard | null = null;
  let dashboardError = "";
  try {
    dashboard = await loadDashboard();
  } catch (caught) {
    dashboardError = caught instanceof Error ? caught.message : "Could not load your words.";
  }
  if (dashboardError) app.append(el("div", "error", dashboardError));

  const account = el("section", "card");
  account.append(el("p", "hint", dashboard?.email || session.email || "متصل به حساب گوشی"));
  const stats = el("div", "stats");
  const total = el("div", "stat");
  total.append(el("b", undefined, String(dashboard?.total ?? "–")), el("span", undefined, "Saved words"));
  const due = el("div", "stat");
  due.append(el("b", undefined, String(dashboard?.due ?? "–")), el("span", undefined, "Due now"));
  stats.append(total, due);
  const out = el("button", "ghost", "قطع اتصال");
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
