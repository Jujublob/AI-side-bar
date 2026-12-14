# Claude Code ⇄ Extension « Claude »

Programme pour **termux** : branche `claude-code-discord-bridge` du dépôt [Jujublob/InfinityAI](https://github.com/Jujublob/InfinityAI).

Il permet à **Claude Code** (ton programme termux) d'utiliser les **IA de l'extension navigateur « Claude »** (merge Claude / AI Sidebar, branche `claude-ai-sidebar`) comme modèle, par **connexion directe aux serveurs** (`aisidebar.mjs`, le plus simple : sans extension ni navigateur), par **pont direct WebSocket** (avec l'extension), ou, en secours, par le bot Discord et le salon **#termux** du serveur **IA terminal**.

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

## Mode 100 % terminal (sans extension, sans navigateur) : `aisidebar.mjs`

`aisidebar.mjs` fait mieux que tout le reste : il se connecte **directement aux
serveurs de l'extension** (auth.aisidebar.pro, chat.aisidebar.pro,
billing.aisidebar.pro) en simulant parfaitement l'extension — même ID
(`caeogdckpklcgibfiemagcabnhnacehg`, dérivé du `key` du manifest, donc
identique pour toute installation), mêmes headers `Origin`/`x-extension-id`,
même session anonyme + refresh, même WebSocket billing (qui rend l'utilisateur
« en ligne », sinon l'API répond `503 user_offline`). Aucun navigateur, aucune
extension, aucun Discord.

```
Claude Code ou Vibe CLI (termux)
   │  API locale http://127.0.0.1:8789
   │  /v1/messages (Anthropic)  +  /v1/chat/completions (OpenAI)
   ▼
aisidebar.mjs ──► serveurs AI Sidebar directement
```

```sh
node aisidebar.mjs
# santé : curl http://127.0.0.1:8789/health
```

Variables d'environnement (toutes optionnelles) : `PORT` (8789), `MODEL`
(`anthropic/claude-sonnet-5.5`), `EXTENSION_ID`, `AUTH_BASE`, `CHAT_BASE`,
`WS_BASE`, `SESSION_FILE`, `TIMEOUT_MS`, `QUIET=1`. La session anonyme est
persistée dans `~/.config/aisidebar-bridge/session.json` (permissions 600) et
réutilisée entre les redémarrages.

**Avec Claude Code :**

```sh
node aisidebar.mjs &
export ANTHROPIC_BASE_URL=http://127.0.0.1:8789
export ANTHROPIC_AUTH_TOKEN=aisidebar
claude
```

**Avec le CLI Vibe Code (Mistral)** — dans `~/.vibe/config.toml` :

```toml
active_model = "aisidebar-sonnet"

[[providers]]
name = "aisidebar"
api_base = "http://127.0.0.1:8789/v1"
api_key_env_var = "AISIDEBAR_KEY"   # n'importe quoi, clé locale non vérifiée
api_style = "reasoning"             # envoie reasoning_effort comme l'API AI Sidebar

[[models]]
name = "anthropic/claude-sonnet-5.5"
provider = "aisidebar"
alias = "aisidebar-sonnet"
```

puis `export AISIDEBAR_KEY=local` et lancer `vibe`.

**Reasoning effort** : dans vibe, la commande `/thinking` (off / low / medium /
high / max) change le niveau à chaud — il est transmis tel quel à l'IA, avec
correction automatique si le modèle ne le supporte pas (et `max` → `high`).
Sans choix, l'effort gratuit du modèle est appliqué (comme l'extension). Tu
peux aussi forcer un niveau par défaut avec `export REASONING_EFFORT=high`. Avec
Claude Code, activer le thinking équivaut à `high`.

Le modèle demandé est corrigé automatiquement d'après la liste reçue du
WebSocket billing.

**Aucune modification de vibe n'est nécessaire** : tout passe par ce fichier de
config et ce script. Les mises à jour de vibe (ou de Claude Code) ne cassent
donc rien — c'est justement pour ça qu'on ne modifie pas le programme.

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
