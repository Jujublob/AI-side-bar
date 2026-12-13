# Claude Code ⇄ Discord Bridge

Programme pour **termux** : branche `claude-code-discord-bridge` du dépôt [Jujublob/InfinityAI](https://github.com/Jujublob/InfinityAI).

Il permet à **Claude Code** (ton programme termux) d'utiliser les **IA de l'extension navigateur « Claude »** (merge Claude / AI Sidebar, branche `claude-ai-sidebar`) comme modèle, en passant par le bot Discord et le salon **#termux** du serveur **IA terminal**.

## Fonctionnement

```
Claude Code (termux)
   │  API Anthropic locale (http://127.0.0.1:8787)
   ▼
bridge.mjs ── poste le prompt dans #termux (via le bot, token Discord)
   ▼
salon #termux (IA terminal)
   ▼
extension navigateur « Claude » ── envoie le message aux IA d'AI Sidebar
   ▼
l'extension poste la réponse dans #termux (avec l'identité du bot)
   ▼
bridge.mjs ── récupère la réponse et la renvoie à Claude Code
```

## Installation (termux)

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
- **~1900 caractères** par message (limite Discord), réponses tronquées à 2000 par l'extension.
- **Une requête à la fois** : les requêtes parallèles de Claude Code sont mises en file d'attente.
- **Salon partagé** : si tu discutes en même temps dans #termux, une réponse destinée à ton propre message peut être récupérée par le bridge. Le mieux : salon dédié pendant l'utilisation de Claude Code.
- **Latence** : ~4 s (polling extension) + ~2 s (polling bridge) minimum par échange.
