const AGENT_PANEL_PATH = "agent/agent.html";
const CHAT_PANEL_PATH = "src/apps/sidepanel/index.html";

async function openAgentPanel(tabId) {
  await chrome.sidePanel.setOptions({ path: AGENT_PANEL_PATH });
  const windowId = tabId
    ? (await chrome.tabs.get(tabId)).windowId
    : (await chrome.windows.getCurrent()).id;
  await chrome.sidePanel.open({ windowId });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "claude-agent-open",
    title: "Claude Agent sur cette page",
    contexts: ["page", "selection"],
  });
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
    chrome.sidePanel
      .setOptions({ path: CHAT_PANEL_PATH })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  return false;
});
