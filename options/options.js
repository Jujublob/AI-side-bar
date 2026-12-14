const $ = (id) => document.getElementById(id);
const tokenEl = $("token");
const showEl = $("show");
const saveBtn = $("save");
const saveMsg = $("save-msg");
const enabledEl = $("enabled");
const statusEl = $("status");
const inviteBtn = $("invite");
const testBtn = $("test");
const testResultEl = $("test-result");
const bridgeUrlEl = $("bridge-url");
const bridgeSecretEl = $("bridge-secret");
const bridgeSaveBtn = $("bridge-save");
const bridgeShowEl = $("bridge-show");
const bridgeMsgEl = $("bridge-msg");
const bridgeStatusEl = $("bridge-status");

const CHANNEL_ID = "1581774502713495712";
const GUILD_ID = "1581067732093370521";
const INVITE_PERMISSIONS = 68608;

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

bridgeShowEl.addEventListener("change", () => {
  bridgeSecretEl.type = bridgeShowEl.checked ? "text" : "password";
});

chrome.storage.local.get(["bridgeUrl", "bridgeSecret"]).then((v) => {
  if (v.bridgeUrl) bridgeUrlEl.value = v.bridgeUrl;
  if (v.bridgeSecret) bridgeSecretEl.value = v.bridgeSecret;
});

bridgeSaveBtn.addEventListener("click", () => {
  chrome.storage.local
    .set({ bridgeUrl: bridgeUrlEl.value.trim(), bridgeSecret: bridgeSecretEl.value.trim() })
    .then(() => {
      bridgeMsgEl.textContent = "✓ enregistré — connexion…";
      setTimeout(() => (bridgeMsgEl.textContent = ""), 2500);
    })
    .catch((err) => {
      bridgeMsgEl.textContent = `erreur: ${err.message}`;
    });
});

const BRIDGE_STATE_LABELS = {
  connected: "✅ Pont direct connecté — réponses instantanées",
  connecting: "⏳ Connexion au bridge…",
  disconnected: "🔌 Déconnecté — nouvelle tentative en cours (bridge lancé ?)",
  no_url: "⚠️ Aucune URL de bridge — lance ./start.sh dans termux et colle l'URL affichée",
  no_secret: "⚠️ Secret manquant — colle le secret affiché par ./start.sh",
  error: "❌ Erreur",
};

function renderBridgeStatus(st) {
  if (!st) {
    bridgeStatusEl.textContent = "En attente d'activité du service worker…";
    return;
  }
  let text = BRIDGE_STATE_LABELS[st.state] ?? st.state;
  if (st.state === "error" && st.detail) text += `\n${st.detail}`;
  if (st.ts) text += `\nDernière activité : ${fmtAge(st.ts)}`;
  bridgeStatusEl.textContent = text;
}

function refreshBridgeStatus() {
  chrome.storage.local
    .get("bridgeStatus")
    .then((v) => renderBridgeStatus(v.bridgeStatus))
    .catch(() => {});
}
refreshBridgeStatus();
setInterval(refreshBridgeStatus, 2000);

function appIdFromToken(token) {
  try {
    let b64 = token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const id = atob(b64);
    return /^\d+$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

inviteBtn.addEventListener("click", () => {
  const appId = appIdFromToken(tokenEl.value.trim());
  if (!appId) {
    testResultEl.textContent =
      "❌ Token non reconnu — colle d'abord le token du bot dans le champ ci-dessus.";
    return;
  }
  testResultEl.textContent = `Ouverture de l'invitation pour l'application ${appId}…`;
  chrome.tabs.create({
    url: `https://discord.com/oauth2/authorize?client_id=${appId}&scope=bot&permissions=${INVITE_PERMISSIONS}`,
  });
});

testBtn.addEventListener("click", async () => {
  testResultEl.textContent = "Test en cours…";
  const token = tokenEl.value.trim();
  try {
    const meRes = await fetch("https://discord.com/api/v9/users/@me", {
      headers: { Authorization: `Bot ${token}` },
    });
    if (meRes.status === 401) {
      testResultEl.textContent =
        "❌ 401 : token invalide — re-colle le token du bot (portail développeur → Bot → Reset Token).";
      return;
    }
    if (!meRes.ok) {
      testResultEl.textContent = `❌ HTTP ${meRes.status} sur /users/@me`;
      return;
    }
    const me = await meRes.json();
    let line = `Token = bot « ${me.username} » (${me.id}).`;
    let present = null;
    const gsRes = await fetch("https://discord.com/api/v9/users/@me/guilds", {
      headers: { Authorization: `Bot ${token}` },
    });
    if (gsRes.ok) {
      const guilds = await gsRes.json().catch(() => []);
      present = Array.isArray(guilds) && guilds.some((g) => g.id === GUILD_ID);
      line += present
        ? " Bot présent sur le serveur « IA terminal »."
        : " Bot ABSENT du serveur « IA terminal ».";
    }
    const res = await fetch(
      `https://discord.com/api/v9/channels/${CHANNEL_ID}/messages?limit=1`,
      { headers: { Authorization: `Bot ${token}` } }
    );
    if (res.ok) {
      const msgs = await res.json().catch(() => []);
      testResultEl.textContent =
        `✅ Accès OK — ${Array.isArray(msgs) ? msgs.length : 0} message(s) récent(s) visible(s). ` +
        `Connecté en tant que « ${me.username} ». Tout est prêt !`;
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 403) {
      testResultEl.textContent =
        `❌ 403 (${data.message ?? "Missing Permissions"}). ${line}\n` +
        (present
          ? "→ Permissions du salon insuffisantes : clique sur « Inviter le bot sur le serveur » et autorise (ça met à jour ses permissions)."
          : "→ Ce n'est probablement pas le bon bot (le bridge Termux, lui, tourne avec Blobot) : colle le token de Blobot, ou invite ce bot via le bouton.");
      return;
    }
    if (res.status === 404) {
      testResultEl.textContent = `❌ 404 : salon introuvable — vérifie l'identifiant du salon. ${line}`;
      return;
    }
    testResultEl.textContent = `❌ HTTP ${res.status} : ${data.message ?? "erreur Discord"}. ${line}`;
  } catch (err) {
    testResultEl.textContent = `❌ Échec réseau : ${err?.message ?? err}`;
  }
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
