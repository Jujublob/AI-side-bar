const GOTO_AGENT_MSG = "claude-agent:goto-agent";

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
  chrome.runtime.sendMessage({ type: GOTO_AGENT_MSG }).catch(() => {});
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "claude-agent-open",
    title: "Claude Agent sur cette page",
    contexts: ["page", "selection"],
  });
});

chrome.action.onClicked.addListener(async (tab) => {
  await openAgentPanel(tab);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "open-agent-panel") {
    await openAgentPanel(tab);
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "claude-agent-open") {
    await openAgentPanel(tab);
  }
});
