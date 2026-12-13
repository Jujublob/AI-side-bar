const AGENT_PANEL_URL = chrome.runtime.getURL("agent/agent.html");
const GOTO_AGENT_MSG = "claude-agent:goto-agent";

function gotoAgent() {
  location.href = AGENT_PANEL_URL;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === GOTO_AGENT_MSG) {
    gotoAgent();
  }
});

function mountReturnButton() {
  if (document.getElementById("claude-agent-return")) return;
  const btn = document.createElement("button");
  btn.id = "claude-agent-return";
  btn.textContent = "Agent";
  btn.title = "Revenir à Claude Agent (Ctrl+E)";
  btn.style.cssText = [
    "position:fixed",
    "bottom:88px",
    "right:10px",
    "z-index:2147483647",
    "padding:6px 14px",
    "border-radius:999px",
    "border:1px solid rgba(255,255,255,.22)",
    "background:#1f1e1d",
    "color:#f5f4f3",
    "font:600 12px/1 system-ui,sans-serif",
    "cursor:pointer",
    "box-shadow:0 2px 10px rgba(0,0,0,.4)",
    "opacity:.85",
  ].join(";");
  btn.addEventListener("mouseenter", () => (btn.style.opacity = "1"));
  btn.addEventListener("mouseleave", () => (btn.style.opacity = ".85"));
  btn.addEventListener("click", gotoAgent);
  document.body.appendChild(btn);
}

if (document.body) {
  mountReturnButton();
} else {
  document.addEventListener("DOMContentLoaded", mountReturnButton);
}
