async function openAgentPanel(tab) {
  const windowId = tab?.windowId;
  try {
    if (windowId != null) {
      await chrome.sidePanel.open({ windowId });
    } else {
      const win = await chrome.windows.getCurrent();
      await chrome.sidePanel.open({ windowId: win.id });
    }
  } catch {
    /* panel already open or gesture rejected */
  }
  chrome.runtime.sendMessage({ type: "claude-agent:goto-agent" }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "claude-agent-open",
    title: "Claude Agent sur cette page",
    contexts: ["page", "selection"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "claude-agent-open") {
    await openAgentPanel(tab);
  }
});
