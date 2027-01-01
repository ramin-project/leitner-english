// ../shared/src/leitner.ts
var PHRASE = /^[a-z]+(?:['-][a-z]+)?(?: [a-z]+(?:['-][a-z]+)?){0,2}$/;
function normalizeHeadword(input) {
  const trimmed = input.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
  const word = trimmed.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!word || word.length > 60 || !PHRASE.test(word)) return null;
  return word;
}

// src/pending.ts
var PENDING_KEY = "pendingAdd";
var PENDING_TTL_MS = 3e4;
var POPUP_PORT = "leitner-popup";

// src/background.ts
var popupPort = null;
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "add-to-leitner",
      title: "\u0627\u0641\u0632\u0648\u062F\u0646 \u0628\u0647 \u0644\u0627\u06CC\u062A\u0646\u0631",
      contexts: ["selection"]
    });
  });
});
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== POPUP_PORT) return;
  popupPort = port;
  port.onDisconnect.addListener(() => {
    if (popupPort === port) popupPort = null;
  });
});
async function rememberPending(pending) {
  await chrome.storage.session.set({ [PENDING_KEY]: pending });
}
async function takePending() {
  const stored = await chrome.storage.session.get(PENDING_KEY);
  const pending = stored[PENDING_KEY];
  await chrome.storage.session.remove(PENDING_KEY);
  if (!pending?.word) return null;
  if (Date.now() - pending.at > PENDING_TTL_MS) return null;
  return pending;
}
async function openExtensionPopup(windowId) {
  if (typeof chrome.action.openPopup !== "function") return false;
  try {
    if (windowId === void 0) await chrome.action.openPopup();
    else await chrome.action.openPopup({ windowId });
    return true;
  } catch {
    return false;
  }
}
async function showInPage(tabId, pending, frameId) {
  const payload = {
    type: "SHOW_IN_PAGE",
    word: pending.word,
    context: pending.context,
    sourceUrl: pending.sourceUrl
  };
  const options = frameId === void 0 ? {} : { frameId };
  await chrome.tabs.sendMessage(tabId, payload, options).catch(() => {
  });
}
async function deliverAdd(pending, tabId, windowId, frameId, fallbackInPage) {
  await rememberPending(pending);
  if (popupPort) {
    try {
      await chrome.runtime.sendMessage({ type: "PENDING_ADD", pending });
      await chrome.storage.session.remove(PENDING_KEY);
      return { opened: true };
    } catch {
      popupPort = null;
    }
  }
  const opened = await openExtensionPopup(windowId);
  if (opened) return { opened: true };
  await chrome.storage.session.remove(PENDING_KEY);
  if (fallbackInPage && tabId !== void 0) await showInPage(tabId, pending, frameId);
  return { opened: false };
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "add-to-leitner" || !tab?.id || !info.selectionText) return;
  const word = normalizeHeadword(info.selectionText);
  if (!word) return;
  const pending = {
    word,
    context: info.selectionText,
    sourceUrl: info.pageUrl || tab.url || "",
    at: Date.now()
  };
  void deliverAdd(pending, tab.id, tab.windowId, info.frameId, true);
});
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "TAKE_PENDING_ADD") {
    void takePending().then((pending2) => sendResponse({ pending: pending2 }));
    return true;
  }
  if (message?.type !== "OPEN_ADD_WORD") return;
  const word = normalizeHeadword(String(message.word ?? ""));
  if (!word) {
    sendResponse({ opened: false });
    return;
  }
  const pending = {
    word,
    context: String(message.context ?? ""),
    sourceUrl: String(message.sourceUrl ?? sender.tab?.url ?? ""),
    at: Date.now()
  };
  void deliverAdd(pending, sender.tab?.id, sender.tab?.windowId, sender.frameId, false).then(sendResponse);
  return true;
});
