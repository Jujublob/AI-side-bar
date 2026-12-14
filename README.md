# InfinityAI — les IA de ton extension, directement dans le terminal

`aisidebar.mjs` se connecte **directement aux serveurs de l'extension « Claude »
(AI Sidebar)** en simulant parfaitement l'extension (même ID, mêmes headers,
même session anonyme, même WebSocket billing). Résultat : tes IA dans le
terminal, **sans navigateur, sans extension, sans Discord**.

```
Vibe Code (ou Claude Code) ──► aisidebar.mjs (127.0.0.1:8789) ──► serveurs AI Sidebar
```

## Installation (Termux)

```sh
pkg install nodejs git
git clone https://github.com/Jujublob/InfinityAI
cd InfinityAI
node aisidebar.mjs
```

Vérifier que ça tourne :

```sh
curl http://127.0.0.1:8789/health
```

## Avec Vibe Code (Mistral)

Dans `~/.vibe/config.toml` :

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

Puis :

```sh
export AISIDEBAR_KEY=local
vibe
```

**Reasoning effort** : dans vibe, `/thinking` (off / low / medium / high / max)
change le niveau à chaud. Il est transmis à l'IA avec correction automatique si
le modèle ne le supporte pas (`max` → `high`, niveau refusé → effort gratuit du
modèle). Tu peux aussi forcer un défaut avec `export REASONING_EFFORT=high`.

**Aucune modification de vibe n'est nécessaire** : tout passe par ce fichier de
config et ce script. Les mises à jour de vibe ne cassent rien — c'est justement
pour ça qu'on ne modifie pas le programme.

## Avec Claude Code

```sh
node aisidebar.mjs &
export ANTHROPIC_BASE_URL=http://127.0.0.1:8789
export ANTHROPIC_AUTH_TOKEN=aisidebar
claude
```

(Claude Code thinking activé équivaut à `high`.)

## Variables d'environnement (toutes optionnelles)

| Variable        | Défaut                          | Rôle                              |
|-----------------|---------------------------------|-----------------------------------|
| `PORT`          | `8789`                          | Port de l'API locale (127.0.0.1)  |
| `MODEL`         | `anthropic/claude-sonnet-5.5`   | Modèle par défaut                 |
| `REASONING_EFFORT` | — (effort gratuit du modèle) | Effort de reasoning forcé         |
| `EXTENSION_ID`  | `caeogdckpklcgibfiemagcabnhnacehg` | Identité d'extension simulée   |
| `SESSION_FILE`  | `~/.config/aisidebar-bridge/session.json` | Fichier de session (chmod 600) |
| `TIMEOUT_MS`    | `300000`                        | Timeout d'un appel IA             |
| `QUIET`         | —                               | `1` pour silencieux               |

La session anonyme est persistée et réutilisée entre les redémarrages ;
rafraîchie automatiquement (401/403), recréée si nécessaire.

## Limites connues

- **Texte seul** : pas de tool use (l'API de l'extension n'en propose pas) — les
  CLIs fonctionnent en conversation ; les agents qui ont besoin d'outils
  natifs seront dégradés.
- Les quotas réels du service (gratuit) s'appliquent côté serveurs AI Sidebar.

## Mode extension (optionnel)

L'ancien pont par extension navigateur (`bridge.mjs` + `start.sh`, avec
secours Discord) reste disponible sur la branche
[`claude-code-discord-bridge`](https://github.com/Jujublob/InfinityAI/tree/claude-code-discord-bridge)
— voir `archives/README-pont-extension.md` pour sa doc.

## Archives (sauvegardes)

- `archives/Claude-original_1.0.112.zip` — l'extension Claude originale (non modifiée).
- `archives/AI-Sidebar-original_1.50.3.zip` — l'extension AI Sidebar originale (non modifiée).
- `archives/README-pont-extension.md` — la doc du pont extension/Discord.
