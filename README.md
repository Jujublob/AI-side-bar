# InfinityAI

## claude-ai-sidebar — l'extension fusionnée

`claude-ai-sidebar/` contient une seule extension qui fusionne **Claude** (Claude for Chrome) et **AI Sidebar**, avec la connexion à claude.ai supprimée.

### Ce qui a été fait

- **Une seule extension** : la base est AI Sidebar (v1.50.3), qui fournit le side panel, le service worker et les backends IA (serveurs aisidebar.pro + api.openai.com).
- **Identité Claude** : nom « Claude », description « Claude in Chrome — powered by AI Sidebar », icône Claude (celle de l'extension Claude 1.0.112) sur toutes les tailles (16/32/48/64/128), titre du bouton « Open Claude ».
- **Raccourci clavier de Claude** : `Ctrl+E` (`Command+E` sur Mac) ouvre le panneau **Claude Agent** (le panneau par défaut), comme le raccourci de l'extension Claude d'origine.
- **Connexion à claude.ai supprimée** : aucun code, permission, hôte ou content script de l'extension Claude (claude.ai, api.anthropic.com, login OAuth Anthropic) n'est inclus. Ce sont les IA d'AI Sidebar qui servent de moteur à « Claude ».
- **Nettoyage** : suppression de `_metadata/`, de `update_url`, des fichiers `.br` précompressés et des fichiers `Zone.Identifier` ; rebranding des 52 locales (`appName`/`shortDesc`) ; version 1.51.0.

### Installation (Chrome / Edge / Brave)

1. Ouvrir `chrome://extensions`
2. Activer le « Mode développeur »
3. « Charger l'extension non empaquetée » → sélectionner le dossier `claude-ai-sidebar/`

Ou charger l'archive : `Claude_AI-Sidebar_merged_1.54.0.zip` (dézipper puis charger le dossier).

> **Important** : après chaque mise à jour qui touche le manifest (permissions, panneau par défaut), **supprimer puis re-ajouter** l'extension dans `chrome://extensions` pour que le nouveau manifeste soit pris en compte.

### Claude Agent — manipulation du web avec vision (v1.53.0)

L'extension fusionnée inclut un **mode agent** : les IA d'AI Sidebar peuvent manipuler le web comme Claude for Chrome, mais sans claude.ai.

- **Interface (v1.54.0) — le chat AI Sidebar est le panneau par défaut** : l'icône de la barre d'outils et `Ctrl+E` (`Command+E` sur Mac) ouvrent l'interface de chat d'AI Sidebar (l'interface d'origine, avec son sélecteur de modèles et le « partage de page »). L'Agent reste accessible en un clic : bouton flottant « Agent » en bas à droite du chat, menu contextuel « Claude Agent sur cette page », ou bouton « Chat » de l'Agent pour revenir.
- **Correctifs v1.54.0 (l'Agent ne répondait plus)** : le serveur d'AI Sidebar exige une connexion WebSocket de facturation **ouverte en permanence** (`503 user_offline` sinon) — l'Agent maintient désormais cette connexion avec reconnexion automatique ; le choix du modèle est une vraie liste déroulante alimentée par le serveur (plus d'ID invalide → `400 invalid_model`) ; l'effort de raisonnement n'est envoyé que lorsqu'il est connu pour le modèle.
- **Accès navigateur permanent (v1.53.3)** : `<all_urls>` est désormais une permission d'installation (`host_permissions`), plus de demande de permission à l'exécution — l'agent peut agir sur n'importe quel site dès l'installation, sans invite.
- **Modèles** (v1.53.1) : liste chargée dynamiquement depuis le serveur (WebSocket `billing.aisidebar.pro`), IDs préfixés par fournisseur (`anthropic/claude-sonnet-5.5`, `openai/gpt-6.2-sol`, …) ; effort de raisonnement adapté à chaque modèle.
- **Extension officielle** (v1.53.1) : la clé publique officielle d'AI Sidebar est épinglée dans le manifest (`key`), pour que les serveurs aisidebar.pro acceptent la version non empaquetée (ID d'extension `caeogdckpklcgibfiemagcabnhnacehg`).
- **Fonctionnement** : boucle agent côté client. Chaque étape : capture de l'état de la page (URL, titre, éléments interactifs numérotés [ref], texte visible) → envoi au modèle via l'API de chat d'AI Sidebar (`chat.aisidebar.pro/api/v1/chat`, session partagée avec le panneau de chat) → le modèle répond une action JSON (`click`, `type`+`submit`, `select`, `scroll`, `navigate`, `back`, `newTab`, `read`, `wait`, `done`, `fail`) → exécution dans l'onglet via `chrome.scripting` → nouvelle observation. Jusqu'à 25 étapes, bouton Arrêter.
- **Session** : réutilise la session `@aichatpro/session` du panneau de chat ; sinon crée une session anonyme (`auth/anon`) et gère le refresh.
- **Modèle** : par défaut `anthropic/claude-sonnet-5.5`, liste dynamique dans le panneau agent.
- **Vision par screenshot** (v1.53.0) : chaque observation est accompagnée d'une capture PNG de l'onglet visible (case « Screenshot à chaque étape », désactivable), réutilisant le mécanisme natif d'AI Sidebar (`page-capture:request` → `chrome.tabs.captureVisibleTab`). L'image part au modèle au format natif d'AI Sidebar (part `{type:"file", mediaType, url:"data:image/png;base64,…"}`) ; le modèle peut aussi la demander via l'action `{"action":"screenshot"}`.
- **Implémentation** : `agent/agent.html|css|js` (panneau + boucle agent), `agent/sw-agent.js` (bridge service worker, importé en fin de `assets/main.ts-CJ-L997r.js`), `agent/panel-bridge.js` (injecté dans la page de chat : bouton flottant « Agent »), `side_panel.default_path = "src/apps/sidepanel/index.html"`.

### Limites connues

- Les fonctionnalités d'agent de l'extension Claude (contrôle du navigateur via claude.ai) ne sont pas reprises telles quelles : leur intelligence tournait côté serveur claude.ai. À la place, l'extension intègre son propre agent (voir « Claude Agent ») piloté par les modèles d'AI Sidebar, avec vision par screenshot et lecture du DOM.
- La connexion/abonnement à aisidebar.pro reste nécessaire pour les modèles servis par AI Sidebar.

### Contenu du dépôt

- `Claude_1.0.112.zip` — extension Claude d'origine (référence)
- `AI Sidebar_ your AI assistant in every tab_1.50.3 (1).zip` — AI Sidebar d'origine (référence)
- `claude-ai-sidebar/` — extension fusionnée (à charger)
- `Claude_AI-Sidebar_merged_1.54.0.zip` — archive de l'extension fusionnée
