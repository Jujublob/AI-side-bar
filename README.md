# InfinityAI

## claude-ai-sidebar — l'extension fusionnée

`claude-ai-sidebar/` contient une seule extension qui fusionne **Claude** (Claude for Chrome) et **AI Sidebar**, avec la connexion à claude.ai supprimée.

### Ce qui a été fait

- **Une seule extension** : la base est AI Sidebar (v1.50.3), qui fournit le side panel, le service worker et les backends IA (serveurs aisidebar.pro + api.openai.com).
- **Identité Claude** : nom « Claude », description « Claude in Chrome — powered by AI Sidebar », icône Claude (celle de l'extension Claude 1.0.112) sur toutes les tailles (16/32/48/64/128), titre du bouton « Open Claude ».
- **Raccourci clavier de Claude** : `Ctrl+E` (`Command+E` sur Mac) ouvre le side panel (comme l'extension Claude d'origine).
- **Connexion à claude.ai supprimée** : aucun code, permission, hôte ou content script de l'extension Claude (claude.ai, api.anthropic.com, login OAuth Anthropic) n'est inclus. Ce sont les IA d'AI Sidebar qui servent de moteur à « Claude ».
- **Nettoyage** : suppression de `_metadata/`, de `update_url`, des fichiers `.br` précompressés et des fichiers `Zone.Identifier` ; rebranding des 52 locales (`appName`/`shortDesc`) ; version 1.51.0.

### Installation (Chrome / Edge / Brave)

1. Ouvrir `chrome://extensions`
2. Activer le « Mode développeur »
3. « Charger l'extension non empaquetée » → sélectionner le dossier `claude-ai-sidebar/`

Ou charger l'archive : `Claude_AI-Sidebar_merged_1.56.0.zip` (dézipper puis charger le dossier).

> **Important** : après chaque mise à jour qui touche le manifest (permissions, panneau par défaut), **supprimer puis re-ajouter** l'extension dans `chrome://extensions` pour que le nouveau manifeste soit pris en compte.

### Claude Agent — manipulation du web avec vision (intégré au panneau v1.55.0)

L'extension fusionnée inclut un **mode agent** : les IA d'AI Sidebar peuvent manipuler le web comme Claude for Chrome, mais sans claude.ai.

- **Interface (v1.55.0) — un seul panneau : celui d'AI Sidebar, avec les outils par-dessus** : l'icône de la barre d'outils et `Ctrl+E` ouvrent l'interface de chat d'AI Sidebar d'origine (visuel, sélecteur de modèles, historique, tout est natif). L'accès web est intégré DANS ce panneau : chaque requête de chat est automatiquement enrichie (protocole agent + état de la page active avec éléments [ref] + screenshot), le modèle répond ses actions JSON qui sont exécutées dans l'onglet actif, et l'observation est renvoyée dans le chat, étape après étape (jusqu'à 25), comme Claude for Chrome.
- **Interrupteur** : petit bouton flottant « 🕷 Agent : ON/OFF » en bas à droite du panneau (état mémorisé). Sur OFF, le panneau se comporte exactement comme l'AI Sidebar d'origine.
- **Correctifs v1.54.0 (l'Agent ne répondait plus)** : le serveur d'AI Sidebar exige une connexion WebSocket de facturation **ouverte en permanence** (`503 user_offline` sinon) — l'Agent maintient désormais cette connexion avec reconnexion automatique ; le choix du modèle est une vraie liste déroulante alimentée par le serveur (plus d'ID invalide → `400 invalid_model`) ; l'effort de raisonnement n'est envoyé que lorsqu'il est connu pour le modèle.
- **Accès navigateur permanent (v1.53.3)** : `<all_urls>` est désormais une permission d'installation (`host_permissions`), plus de demande de permission à l'exécution — l'agent peut agir sur n'importe quel site dès l'installation, sans invite.
- **Modèles** (v1.53.1) : liste chargée dynamiquement depuis le serveur (WebSocket `billing.aisidebar.pro`), IDs préfixés par fournisseur (`anthropic/claude-sonnet-5.5`, `openai/gpt-6.2-sol`, …) ; effort de raisonnement adapté à chaque modèle.
- **Extension officielle** (v1.53.1) : la clé publique officielle d'AI Sidebar est épinglée dans le manifest (`key`), pour que les serveurs aisidebar.pro acceptent la version non empaquetée (ID d'extension `caeogdckpklcgibfiemagcabnhnacehg`).
- **Fonctionnement** : boucle agent côté client. Chaque étape : capture de l'état de la page (URL, titre, éléments interactifs numérotés [ref], texte visible) → envoi au modèle via l'API de chat d'AI Sidebar (`chat.aisidebar.pro/api/v1/chat`, session partagée avec le panneau de chat) → le modèle répond une action JSON (`click`, `type`+`submit`, `select`, `scroll`, `navigate`, `back`, `newTab`, `read`, `wait`, `done`, `fail`) → exécution dans l'onglet via `chrome.scripting` → nouvelle observation. Jusqu'à 25 étapes, bouton Arrêter.
- **Session** : réutilise la session `@aichatpro/session` du panneau de chat ; sinon crée une session anonyme (`auth/anon`) et gère le refresh.
- **Modèle** : par défaut `anthropic/claude-sonnet-5.5`, liste dynamique dans le panneau agent.
- **Vision par screenshot** (v1.53.0) : chaque observation est accompagnée d'une capture PNG de l'onglet visible (case « Screenshot à chaque étape », désactivable), réutilisant le mécanisme natif d'AI Sidebar (`page-capture:request` → `chrome.tabs.captureVisibleTab`). L'image part au modèle au format natif d'AI Sidebar (part `{type:"file", mediaType, url:"data:image/png;base64,…"}`) ; le modèle peut aussi la demander via l'action `{"action":"screenshot"}`.
- **Implémentation (v1.55.0)** : `agent/page-agent.js` (script injecté dans la page du panneau : hook sur le `fetch` du chat → injection protocole + snapshot + screenshot, lecture SSE de la réponse, exécution des actions via `chrome.scripting`, auto-continuation via le composer) ; `agent/sw-agent.js` (bridge minimal, importé en fin de `assets/main.ts-CJ-L997r.js`).

### Relais Discord — salon « termux » (v1.57.1)

L'extension fait le pont entre le salon `terminal salon / termux` (canal `1581774502713495712`) et l'IA, **entièrement en arrière-plan via l'API Discord REST avec le token de ton bot** — plus aucun onglet Discord nécessaire, plus aucun content script :

- **Configuration** : chrome://extensions → Claude → Détails → **Options de l'extension** → colle le **token du bot Discord** → Enregistrer. Le relais est **activé par défaut** (case à cocher sur la même page).
- **Chaque message du salon** (y compris ceux des bots comme TNT42.dev) est récupéré par polling toutes les ~4 s (`GET /channels/{id}/messages`, comparaison de snowflakes) et envoyé à l'IA (pipeline de chat AI Sidebar, modèle Anthropic Claude par défaut, historique de conversation conservé).
- **La réponse de l'IA est postée dans le salon** par le bot lui-même (`POST /channels/{id}/messages`).
- **Fonctionne en arrière-plan** : le service worker interroge Discord directement, tu navigues normalement sans ouvrir l'extension ni Discord.
- **Statut** : visible en direct sur la page Options (running / off / no_token / error, avec le détail : token invalide 401, permissions 403, rate limit 429…).
- Protection anti-boucle (les messages postés par le bot ne sont pas re-traités) et limitation de débit (max 30 appels IA / 10 min, file d'attente max 20 messages).
- **Sécurité** : le token n'est stocké que dans le stockage local de l'extension (`chrome.storage.local` **et** `chrome.storage.sync`, comme les conversations), il n'est jamais envoyé au chat ni publié.
- Implémentation : `discord/relay-sw.js` (polling REST + session + WebSocket billing + appel chat + file d'attente, importé dans le service worker) et `options/options.{html,js}` (page d'options).

### Limites connues

- Les fonctionnalités d'agent de l'extension Claude (contrôle du navigateur via claude.ai) ne sont pas reprises telles quelles : leur intelligence tournait côté serveur claude.ai. À la place, l'extension intègre son propre agent (voir « Claude Agent ») piloté par les modèles d'AI Sidebar, avec vision par screenshot et lecture du DOM.
- La connexion/abonnement à aisidebar.pro reste nécessaire pour les modèles servis par AI Sidebar.

### Contenu du dépôt

- `Claude_1.0.112.zip` — extension Claude d'origine (référence)
- `AI Sidebar_ your AI assistant in every tab_1.50.3 (1).zip` — AI Sidebar d'origine (référence)
- `claude-ai-sidebar/` — extension fusionnée (à charger)
- `Claude_AI-Sidebar_merged_1.56.0.zip` — archive de l'extension fusionnée
