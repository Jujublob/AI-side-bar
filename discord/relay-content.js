(() => {
  "use strict";
  if (window.__claudeDiscordRelay) return;
  window.__claudeDiscordRelay = true;

  const GUILD_ID = "1581067732093370521";
  const CHANNEL_ID = "1581774502713495712";
  const LI_PREFIX = `chat-messages-${CHANNEL_ID}-`;
  const RECENT_WINDOW_MS = 90 * 1000;
  const WARMUP_MS = 4000;
  const MAX_BATCH = 3;

  let enabled = true;
  let warmup = true;
  const seen = new Set();
  const echoTexts = [];
  let lastAuthor = "inconnu";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const normalize = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
  const LOG = (...a) => console.log("[Claude Relay]", ...a);

  chrome.storage.local
    .get("claudeRelayEnabled")
    .then((v) => {
      if (typeof v?.claudeRelayEnabled === "boolean") enabled = v.claudeRelayEnabled;
      renderPillState();
    })
    .catch(() => {});

  function inTargetChannel() {
    const hash = location.hash || "";
    const path = location.pathname || "";
    return hash.includes(`/${CHANNEL_ID}`) || path.includes(`/${CHANNEL_ID}`);
  }

  function rememberEcho(text) {
    const norm = normalize(text);
    if (norm) {
      echoTexts.push(norm);
      if (echoTexts.length > 30) echoTexts.shift();
    }
  }

  function isEcho(text) {
    const norm = normalize(text);
    return echoTexts.some(
      (e) => norm.startsWith(e.slice(0, 80)) || e.startsWith(norm.slice(0, 80))
    );
  }

  function extractAuthor(li) {
    const el =
      li.querySelector("h3 span[class*='username']") ||
      li.querySelector("h3 [class*='headerText'] span");
    const name = el?.textContent?.trim();
    if (name) {
      lastAuthor = name.slice(0, 60);
      return lastAuthor;
    }
    return lastAuthor;
  }

  function handle(li, requireTime = false) {
    if (seen.has(li.id)) return;
    seen.add(li.id);
    if (seen.size > 800) {
      const it = seen.values().next();
      seen.delete(it.value);
    }
    if (warmup || !enabled || !inTargetChannel()) return;
    const contentEl = li.querySelector("div[id^='message-content']");
    const text = contentEl?.innerText?.trim();
    if (!text) return;
    const timeEl = li.querySelector("time[datetime]");
    if (timeEl) {
      const ts = Date.parse(timeEl.getAttribute("datetime"));
      if (Number.isFinite(ts) && Date.now() - ts > RECENT_WINDOW_MS) return;
    } else if (requireTime) {
      return;
    }
    if (isEcho(text)) return;
    const author = extractAuthor(li);
    LOG("message capturé de", author, "→", JSON.stringify(text.slice(0, 60)));
    try {
      chrome.runtime.sendMessage({
        type: "claude-relay:message",
        text: text.slice(0, 4000),
        author,
      });
    } catch {
      LOG("extension injoignable (contexte invalide)");
    }
  }

  const observer = new MutationObserver((mutations) => {
    const added = [];
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches?.(`li[id^='${LI_PREFIX}']`)) added.push(n);
        else if (n.querySelectorAll) {
          for (const li of n.querySelectorAll(`li[id^='${LI_PREFIX}']`)) added.push(li);
        }
      }
    }
    if (!added.length) return;
    if (warmup) {
      for (const li of added) seen.add(li.id);
      return;
    }
    if (added.length > MAX_BATCH) {
      for (const li of added) handle(li, true);
      return;
    }
    for (const li of added) handle(li);
  });

  function startObserver() {
    const target = document.body;
    if (target) observer.observe(target, { childList: true, subtree: true });
    else
      document.addEventListener(
        "DOMContentLoaded",
        () => observer.observe(document.body, { childList: true, subtree: true }),
        { once: true }
      );
  }

  function findEditor() {
    return (
      document.querySelector("div[class*='slateTextArea'][data-slate-editor='true']") ||
      document.querySelector("[data-slate-editor='true'][role='textbox']")
    );
  }

  function postedRecently(norm) {
    const prefix = norm.slice(0, 80);
    const contents = document.querySelectorAll(
      `li[id^='${LI_PREFIX}'] div[id^='message-content']`
    );
    for (const el of contents) {
      const t = normalize(el.innerText);
      if (t && (t.startsWith(prefix) || prefix.startsWith(t))) return true;
    }
    return false;
  }

  function waitForPosted(norm, timeoutMs = 5000) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      const iv = setInterval(() => {
        if (postedRecently(norm) || Date.now() - t0 > timeoutMs) {
          clearInterval(iv);
          resolve(Date.now() - t0 <= timeoutMs);
        }
      }, 300);
    });
  }

  async function sendToChannel(text) {
    if (!inTargetChannel()) {
      location.hash = `#/channels/${GUILD_ID}/${CHANNEL_ID}`;
      await sleep(2500);
    }
    const norm = normalize(text);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const editor = findEditor();
      if (!editor) {
        await sleep(1500);
        continue;
      }
      editor.focus();
      const inserted = document.execCommand("insertText", false, text);
      if (
        !inserted ||
        !(normalize(editor.textContent).includes(norm.slice(0, 40)) ||
          editor.textContent.includes(text.slice(0, 40)))
      ) {
        editor.dispatchEvent(
          new InputEvent("beforeinput", {
            inputType: "insertText",
            data: text,
            bubbles: true,
            cancelable: true,
          })
        );
      }
      await sleep(200);
      const enter = {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        bubbles: true,
        cancelable: true,
      };
      editor.dispatchEvent(new KeyboardEvent("keydown", enter));
      editor.dispatchEvent(new KeyboardEvent("keyup", enter));
      const posted = await waitForPosted(norm);
      if (posted) return true;
      await sleep(1200);
    }
    return false;
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.type === "claude-relay:reply") {
      LOG("réponse de l'IA reçue →", JSON.stringify(String(msg.text ?? "").slice(0, 60)));
      rememberEcho(msg.text);
      sendToChannel(msg.text)
        .then((ok) => {
          LOG(ok ? "réponse postée dans le salon" : "ÉCHEC de l'envoi dans le salon");
          sendResponse({ ok });
        })
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  });

  function renderPillState() {
    const pill = document.getElementById("claude-relay-pill");
    if (!pill) return;
    pill.textContent = enabled ? "🔗 Salon IA : ON" : "🔗 Salon IA : OFF";
    pill.style.borderColor = enabled
      ? "rgba(88,101,242,.9)"
      : "rgba(255,255,255,.2)";
    pill.title = enabled
      ? "Le salon envoie chaque message à l'IA (cliquer pour désactiver)"
      : "Relais désactivé (cliquer pour activer)";
  }

  function mountPill() {
    if (document.getElementById("claude-relay-pill")) return;
    const pill = document.createElement("button");
    pill.id = "claude-relay-pill";
    pill.style.cssText = [
      "position:fixed",
      "bottom:80px",
      "left:10px",
      "z-index:2147483647",
      "padding:4px 10px",
      "border-radius:999px",
      "border:1px solid rgba(88,101,242,.9)",
      "background:#1e1f22",
      "color:#f2f3f5",
      "font:600 11px/1.4 system-ui,sans-serif",
      "cursor:pointer",
      "opacity:.8",
      "box-shadow:0 2px 8px rgba(0,0,0,.4)",
    ].join(";");
    pill.addEventListener("click", () => {
      enabled = !enabled;
      chrome.storage.local.set({ claudeRelayEnabled: enabled }).catch(() => {});
      renderPillState();
    });
    document.body.appendChild(pill);
    renderPillState();
  }

  function init() {
    LOG("content script actif sur discord.com — salon cible", CHANNEL_ID);
    try {
      chrome.runtime.sendMessage({ type: "claude-relay:hello" });
    } catch {
      LOG("extension injoignable (recharger l'extension ?)");
    }
    mountPill();
    startObserver();
    setTimeout(() => {
      warmup = false;
      LOG("période d'échauffement terminée — surveillance active");
    }, WARMUP_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
