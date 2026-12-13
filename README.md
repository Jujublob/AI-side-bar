# Claude Code ⇄ Discord Bridge

Programme pour **termux** : branche `claude-code-discord-bridge` du dépôt [Jujublob/InfinityAI](https://github.com/Jujublob/InfinityAI).

Il permet à **Claude Code** (ton programme termux) d'utiliser les **IA de l'extension navigateur « Claude »** (merge Claude / AI Sidebar, branche `claude-ai-sidebar`) comme modèle, en passant par le bot Discord et le salon **#termux** du serveur **IA terminal**.

## Fonctionnement

```
Claude Code (termux)
   │  API Anthropic locale (http://127.0.0.1:8787)
   ▼
bridge.mjs ── poste la requête COMPLÈTE (system + tous les messages) dans #termux,
   │           découpée en messages marqués [CC:Q:<id>:i/n] (via le bot)
   ▼
salon #termux (IA terminal)
   ▼
extension navigateur « Claude » ── réassemble les morceaux, envoie la conversation
   │                               complète aux IA d'AI Sidebar
   ▼
l'extension poste la réponse en reply du 1er message de la requête,
découpée en messages marqués [CC:A:<id>:i/n]
   ▼
bridge.mjs ── réassemble les morceaux (match par reply Discord) et renvoie la réponse à Claude Code
```

## Installation (termux)

Nécessite **Node.js 18 ou plus** (pour le `fetch` global) :

```sh
pkg install nodejs
git clone -b claude-code-discord-bridge https://github.com/Jujublob/InfinityAI
cd InfinityAI
```

## Lancement

```sh
DISCORD_BOT_TOKEN="token-de-ton-bot" ./start.sh
```

Options (variables d'environnement, toutes optionnelles sauf le token) :

| Variable            | Défaut                | Rôle                                    |
|---------------------|-----------------------|-----------------------------------------|
| `DISCORD_BOT_TOKEN` | — (requis)            | Token du bot Discord                    |
| `DISCORD_CHANNEL_ID`| `1581774502713495712` | Salon #termux (serveur IA terminal)     |
| `PORT`              | `8787`                | Port du serveur local                   |
| `POLL_MS`           | `2000`                | Intervalle de polling des réponses      |
| `BRIDGE_TIMEOUT_MS` | `180000`              | Abandon si pas de réponse (3 min)       |

## Brancher Claude Code dessus

Dans termux, avant de lancer `claude` :

```sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export ANTHROPIC_AUTH_TOKEN=bridge
claude
```

Claude Code enverra alors toutes ses requêtes de modèle au bridge, qui les fera transiter par le salon Discord et l'extension navigateur.

## Côté navigateur (une seule fois)

1. Charger l'extension v1.57.1+ (branche `claude-ai-sidebar` ou zip `Claude_AI-Sidebar_merged_1.57.1.zip`).
2. `chrome://extensions` → **Claude** → Détails → **Options de l'extension** → coller **le même token de bot** → Enregistrer.
3. Vérifier que le statut affiche « ✅ Relais actif ».
4. Laisser le navigateur ouvert (le relais tourne en arrière-plan, pas besoin d'onglet Discord).

## Limites connues

- **Texte seul** : les appels d'outils (tool use) de Claude Code ne passent pas par un salon Discord — le modèle renvoie du texte. Claude Code fonctionnera en mode conversation ; les opérations agents complexes peuvent être dégradées.
- **Découpage Discord** : requêtes et réponses sont découpées en messages de ~1800 caractères (marqués `[CC:...]`) et réassemblées automatiquement des deux côtés.
- **Une requête à la fois** : les requêtes parallèles de Claude Code sont mises en file d'attente.
- **Latence** : ~4 s (polling extension) + ~2 s (polling bridge) minimum par échange, plus le temps de poster les morceaux si la requête est grosse.
- **Démarrage à froid** : au lancement de l'extension, l'historique existant du salon est ignoré (seuls les messages postés après sont traités). Poste ta requête Claude Code après que la page d'options affiche « ✅ Relais actif ».
- **Sécurité** : le token du bot est stocké uniquement dans `chrome.storage.local` (plus de sync Google). Le salon #termux doit rester privé : n'importe qui y écrivant peut injecter des prompts au modèle.
