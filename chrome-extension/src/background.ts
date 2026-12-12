chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "add-to-leitner",
      title: "Add to Leitner English",
      contexts: ["selection"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "add-to-leitner" || !tab?.id || !info.selectionText) return;
  chrome.tabs.sendMessage(tab.id, { type: "ADD_SELECTION", text: info.selectionText }).catch(() => {
    // The page may not allow content scripts (for example chrome:// pages).
  });
});
