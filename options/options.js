const $ = (id) => document.getElementById(id);
const tokenEl = $("token");
const showEl = $("show");
const saveBtn = $("save");
const saveMsg = $("save-msg");
const enabledEl = $("enabled");
const statusEl = $("status");

const KEYS = ["discordBotToken", "claudeRelayEnabled"];

function syncGet() {
  return chrome.storage.sync.get(KEYS).catch(() => ({}));
}
function localGet() {
  return chrome.storage.local.get(KEYS).catch(() => ({}));
}

Promise.all([syncGet(), localGet()]).then(([s, l]) => {
  const token = l.discordBotToken ?? s.discordBotToken;
  if (token) tokenEl.value = token;
  enabledEl.checked = (s.claudeRelayEnabled ?? l.claudeRelayEnabled) !== false;
});

function persist(values) {
  const ops = [];
  if ("discordBotToken" in values) {
    ops.push(chrome.storage.local.set({ discordBotToken: values.discordBotToken }));
    ops.push(chrome.storage.sync.remove("discordBotToken").catch(() => {}));
  }
  if ("claudeRelayEnabled" in values) {
    ops.push(chrome.storage.local.set({ claudeRelayEnabled: values.claudeRelayEnabled }));
    ops.push(
      chrome.storage.sync
        .set({ claudeRelayEnabled: values.claudeRelayEnabled })
        .catch(() => {})
    );
  }
  return Promise.all(ops);
}

saveBtn.addEventListener("click", () => {
  const token = tokenEl.value.trim();
  persist({ discordBotToken: token, claudeRelayEnabled: enabledEl.checked })
    .then(() => {
      saveMsg.textContent = "✓ enregistré";
      setTimeout(() => (saveMsg.textContent = ""), 2500);
    })
    .catch((err) => {
      saveMsg.textContent = `erreur: ${err.message}`;
    });
});

enabledEl.addEventListener("change", () => {
  persist({ claudeRelayEnabled: enabledEl.checked });
});

showEl.addEventListener("change", () => {
  tokenEl.type = showEl.checked ? "text" : "password";
});

const STATE_LABELS = {
  running: "✅ Relais actif — surveillance du salon toutes les 4 s",
  off: "⏸️ Relais désactivé",
  no_token: "⚠️ Aucun token enregistré — colle le token du bot ci-dessus",
  error: "❌ Erreur",
};

function fmtAge(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `il y a ${s} s`;
  return `il y a ${Math.round(s / 60)} min`;
}

function renderStatus(st) {
  if (!st) {
    statusEl.textContent = "En attente d'activité du service worker…";
    return;
  }
  let text = STATE_LABELS[st.state] ?? st.state;
  if (st.state === "error" && st.detail) text += `\n${st.detail}`;
  if (st.ts) text += `\nDernière activité : ${fmtAge(st.ts)}`;
  statusEl.textContent = text;
}

function refreshStatus() {
  chrome.storage.local
    .get("relayStatus")
    .then((v) => renderStatus(v.relayStatus))
    .catch(() => {});
}

refreshStatus();
setInterval(refreshStatus, 2000);
