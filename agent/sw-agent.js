const AGENT_PANEL_PATH = "agent/agent.html";
const CHAT_PANEL_PATH = "src/apps/sidepanel/index.html";

async function windowIdFor(tabId) {
  if (tabId != null) {
    try {
      return (await chrome.tabs.get(tabId)).windowId;
    } catch {
      /* tab gone, fall through */
    }
  }
  return (await chrome.windows.getCurrent()).id;
}

async function openPanel(path, tabId) {
  await chrome.sidePanel.setOptions({ path });
  await chrome.sidePanel.open({ windowId: await windowIdFor(tabId) });
}

async function openAgentPanel(tabId) {
  await openPanel(AGENT_PANEL_PATH, tabId);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "claude-agent-open",
    title: "Claude Agent sur cette page",
    contexts: ["page", "selection"],
  });
});

setTimeout(() => {
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: false })
    .catch(() => {});
}, 0);

chrome.action.onClicked.addListener(async (tab) => {
  await openAgentPanel(tab?.id);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "open-agent-panel") {
    await openAgentPanel(tab?.id);
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "claude-agent-open") {
    await openAgentPanel(tab?.id);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "claude-agent:switch-panel") {
    openPanel(CHAT_PANEL_PATH, sender.tab?.id)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  return false;
});
