# Claude Code ⇄ Extension « Claude »

Programme pour **termux** : branche `claude-code-discord-bridge` du dépôt [Jujublob/InfinityAI](https://github.com/Jujublob/InfinityAI).

Il permet à **Claude Code** (ton programme termux) d'utiliser les **IA de l'extension navigateur « Claude »** (merge Claude / AI Sidebar, branche `claude-ai-sidebar`) comme modèle, par **pont direct WebSocket** (recommandé) ou, en secours, par le bot Discord et le salon **#termux** du serveur **IA terminal**.

## Fonctionnement (pont direct, recommandé)

```
Claude Code (termux)
   │  API Anthropic locale (http://127.0.0.1:8787)
   ▼
bridge.mjs ── pousse la requête complète en WebSocket (instantané)
   ▲
   │  ws://<ip>:8788/ws  + secret partagé (BRIDGE_SECRET)
   ▼
extension navigateur « Claude » ── envoie la conversation aux IA d'AI Sidebar
   ▼
réponse renvoyée immédiatement (push, pas de polling)
```

Avantages : pas de bot Discord, pas de token, pas de 403, pas de découpage
2000 caractères, pas de rate limit, latence quasi nulle.

## Fonctionnement (secours Discord)

Même chaîne en passant par le salon #termux : requêtes marquées `[CC:Q:<id>:i/n]`,
réponses marquées `[CC:A:<id>:i/n]` en reply Discord. Utilisé uniquement quand
aucune extension n'est connectée au pont direct.

## Installation (termux)

Nécessite **Node.js 18 ou plus** (pour le `fetch` global) :

```sh
pkg install nodejs
git clone -b claude-code-discord-bridge https://github.com/Jujublob/InfinityAI
cd InfinityAI
```

## Lancement

```sh
./start.sh
```

Le bridge affiche :
- l'**URL du pont** à coller dans l'extension (ex. `ws://100.115.92.3:8788/ws`) —
  détectée automatiquement parmi les interfaces réseau ;
- le **secret** du pont (généré, ou celui de `BRIDGE_SECRET` si tu le définis).

Options (variables d'environnement, toutes optionnelles) :

| Variable            | Défaut                | Rôle                                        |
|---------------------|-----------------------|---------------------------------------------|
| `BRIDGE_SECRET`     | généré à chaque boot  | Mot de passe du pont direct                 |
| `WS_PORT`           | `8788`                | Port du pont WebSocket (0.0.0.0)            |
| `DISCORD_BOT_TOKEN` | —                     | Active le secours Discord si défini         |
| `DISCORD_CHANNEL_ID`| `1581774502713495712` | Salon #termux (secours)                     |
| `PORT`              | `8787`                | Port de l'API locale (127.0.0.1)            |
| `POLL_MS`           | `2000`                | Polling Discord (secours)                   |
| `BRIDGE_TIMEOUT_MS` | `180000`              | Abandon si pas de réponse                   |

Côté extension : **Options → « 1. Pont direct »** → coller l'URL + le secret →
**Connecter**. Le statut doit passer à « ✅ Pont direct connecté ».

Le pont écoute sur toutes les interfaces (protégé par le secret) : un
terminal du téléphone peut donc aussi joindre le bridge sur le Wi-Fi local.
L'API locale pour Claude Code reste limitée à `127.0.0.1`.

## Brancher Claude Code dessus

Dans termux, avant de lancer `claude` :

```sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8787
export ANTHROPIC_AUTH_TOKEN=bridge
claude
```

Claude Code enverra alors toutes ses requêtes de modèle au bridge, qui les
poussera à l'extension (pont direct) — ou au salon Discord si le pont direct
est hors service.

## Côté navigateur (une seule fois)

1. Charger l'extension (branche `claude-ai-sidebar`).
2. `chrome://extensions` → **Claude** → Détails → **Options de l'extension**.
3. **Pont direct** : coller l'URL et le secret affichés par `./start.sh` → **Connecter** → statut « ✅ ».
4. Laisser le navigateur ouvert (le pont tourne en service worker).

Le secours Discord (si tu veux l'activer aussi) : coller le token du bot dans
la section « 2 » et vérifier « ✅ Relais actif ».

## Limites connues

- **Texte seul** : les appels d'outils (tool use) de Claude Code ne passent pas — le modèle renvoie du texte. Claude Code fonctionne en mode conversation ; les opérations agents complexes peuvent être dégradées.
- **Une requête à la fois** : les requêtes parallèles de Claude Code sont mises en file d'attente (côté bridge).
- **IP du pont** : si l'IP du conteneur Android change (rare), le bridge le réaffiche au démarrage — mets à jour l'URL dans l'extension.
- **Sécurité** : le pont direct est protégé par le secret mais écoute sur le réseau local ; ne le lance que sur un réseau de confiance. Le secret reste dans `chrome.storage.local`.
- **Secours Discord** : même limites queavant (découpage ~1800 caractères, polling, rate limits).
