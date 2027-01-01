import { normalizeHeadword } from "../../shared/src/leitner.ts";
import { PENDING_KEY, PENDING_TTL_MS, POPUP_PORT, type PendingAdd } from "./pending.ts";

let popupPort: chrome.runtime.Port | null = null;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "add-to-leitner",
      title: "افزودن به لایتنر",
      contexts: ["selection"],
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

async function rememberPending(pending: PendingAdd): Promise<void> {
  await chrome.storage.session.set({ [PENDING_KEY]: pending });
}

async function takePending(): Promise<PendingAdd | null> {
  const stored = await chrome.storage.session.get(PENDING_KEY);
  const pending = stored[PENDING_KEY] as PendingAdd | undefined;
  await chrome.storage.session.remove(PENDING_KEY);
  if (!pending?.word) return null;
  if (Date.now() - pending.at > PENDING_TTL_MS) return null;
  return pending;
}

async function openExtensionPopup(windowId?: number): Promise<boolean> {
  if (typeof chrome.action.openPopup !== "function") return false;
  try {
    if (windowId === undefined) await chrome.action.openPopup();
    else await chrome.action.openPopup({ windowId });
    return true;
  } catch {
    return false;
  }
}

async function showInPage(tabId: number, pending: PendingAdd, frameId?: number): Promise<void> {
  const payload = {
    type: "SHOW_IN_PAGE",
    word: pending.word,
    context: pending.context,
    sourceUrl: pending.sourceUrl,
  };
  const options = frameId === undefined ? {} : { frameId };
  await chrome.tabs.sendMessage(tabId, payload, options).catch(() => {
    // The page may not allow content scripts (for example chrome:// pages).
  });
}

async function deliverAdd(
  pending: PendingAdd,
  tabId: number | undefined,
  windowId: number | undefined,
  frameId: number | undefined,
  fallbackInPage: boolean,
): Promise<{ opened: boolean }> {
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
  if (fallbackInPage && tabId !== undefined) await showInPage(tabId, pending, frameId);
  return { opened: false };
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "add-to-leitner" || !tab?.id || !info.selectionText) return;
  const word = normalizeHeadword(info.selectionText);
  if (!word) return;
  const pending: PendingAdd = {
    word,
    context: info.selectionText,
    sourceUrl: info.pageUrl || tab.url || "",
    at: Date.now(),
  };
  void deliverAdd(pending, tab.id, tab.windowId, info.frameId, true);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "TAKE_PENDING_ADD") {
    void takePending().then((pending) => sendResponse({ pending }));
    return true;
  }

  if (message?.type !== "OPEN_ADD_WORD") return;
  const word = normalizeHeadword(String(message.word ?? ""));
  if (!word) {
    sendResponse({ opened: false });
    return;
  }
  const pending: PendingAdd = {
    word,
    context: String(message.context ?? ""),
    sourceUrl: String(message.sourceUrl ?? sender.tab?.url ?? ""),
    at: Date.now(),
  };
  void deliverAdd(pending, sender.tab?.id, sender.tab?.windowId, sender.frameId, false).then(sendResponse);
  return true;
});
