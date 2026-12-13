# InfinityAI

## claude-ai-sidebar — l'extension fusionnée

`claude-ai-sidebar/` contient une seule extension qui fusionne **Claude** (Claude for Chrome) et **AI Sidebar**, avec la connexion à claude.ai supprimée.

### Ce qui a été fait

- **Une seule extension** : la base est AI Sidebar (v1.50.3), qui fournit le side panel, le service worker et les backends IA (serveurs aisidebar.pro + api.openai.com).
- **Identité Claude** : nom « Claude », description « Claude in Chrome — powered by AI Sidebar », icône Claude (celle de l'extension Claude 1.0.112) sur toutes les tailles (16/32/48/64/128), titre du bouton « Open Claude ».
- **Raccourci clavier de Claude** : `Ctrl+E` (`Command+E` sur Mac) ouvre/ferme le side panel, comme l'extension Claude d'origine.
- **Connexion à claude.ai supprimée** : aucun code, permission, hôte ou content script de l'extension Claude (claude.ai, api.anthropic.com, login OAuth Anthropic) n'est inclus. Ce sont les IA d'AI Sidebar qui servent de moteur à « Claude ».
- **Nettoyage** : suppression de `_metadata/`, de `update_url`, des fichiers `.br` précompressés et des fichiers `Zone.Identifier` ; rebranding des 52 locales (`appName`/`shortDesc`) ; version 1.51.0.

### Installation (Chrome / Edge / Brave)

1. Ouvrir `chrome://extensions`
2. Activer le « Mode développeur »
3. « Charger l'extension non empaquetée » → sélectionner le dossier `claude-ai-sidebar/`

Ou charger l'archive : `Claude_AI-Sidebar_merged_1.51.0.zip` (dézipper puis charger le dossier).

### Limites connues

- Les fonctionnalités d'agent de l'extension Claude (contrôle du navigateur via claude.ai) ne sont pas reprises : leur intelligence était côté serveur claude.ai et ne peut pas fonctionner sans cette connexion. Le « Claude » de l'extension fusionnée est alimenté par les modèles d'AI Sidebar.
- La connexion/abonnement à aisidebar.pro reste nécessaire pour les modèles servis par AI Sidebar.

### Contenu du dépôt

- `Claude_1.0.112.zip` — extension Claude d'origine (référence)
- `AI Sidebar_ your AI assistant in every tab_1.50.3 (1).zip` — AI Sidebar d'origine (référence)
- `claude-ai-sidebar/` — extension fusionnée (à charger)
- `Claude_AI-Sidebar_merged_1.51.0.zip` — archive de l'extension fusionnée
