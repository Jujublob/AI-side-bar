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

## Installation complète depuis zéro (autre appareil)

Sur un appareil neuf (Chromebook/Android + Termux) :

**1. Termux + GitHub (le repo est privé)** — dans Termux :

```sh
pkg install -y git gh
gh auth login          # choix : GitHub.com → HTTPS → navigateur
```

**2. Cloner et tout installer en une fois** :

```sh
mkdir -p ~/projets
gh repo clone Jujublob/InfinityAI ~/projets/InfinityAI
cd ~/projets/InfinityAI
sh install-termux.sh
```

Le script installe node/git/proot-distro dans Termux, Debian en proot,
node + Claude Code + le wrapper `aiclaude` dans le proot, et les raccourcis
`ai` / `ai-web` installés dans le PATH Termux (`$PREFIX/bin`), utilisables
depuis n'importe quel dossier.

**3. Lancer tout** (démarre le pont s'il n'est pas déjà lancé, puis Claude Code) :

```sh
ai
```

Arguments passés à Claude Code, ex. : `ai --resume <id-de-session>`.

Log du pont : `~/.aisidebar.log` — session du pont :
`~/.config/aisidebar-bridge/session.json`.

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

## Choisir un modèle (les 17 disponibles)

La commande `/model` de vibe liste et change de modèle. Pour que **tous** les
modèles des serveurs AI Sidebar soient proposés, génère la config complète :

```sh
node aisidebar.mjs --print-config > ~/.vibe/config.toml   # régénère tout le fichier
node aisidebar.mjs --models                               # juste la liste
```

`--print-config` écrit un bloc `[[models]]` par modèle réel, avec
`alias = nom complet` (vibe affiche donc le vrai nom, ex.
`anthropic/claude-sonnet-5.5`). Tu peux aussi consulter
`GET http://127.0.0.1:8789/v1/models` (format OpenAI).

**Reasoning effort** : dans vibe, `/thinking` (off / low / medium / high / max)
change le niveau à chaud. Il est transmis à l'IA avec correction automatique si
le modèle ne le supporte pas (`max` → `high`, niveau refusé → effort gratuit du
modèle). Tu peux aussi forcer un défaut avec `export REASONING_EFFORT=high`.

## Outils : l'IA peut coder (bash, fichiers...)

L'API de l'extension ignore le champ `tools` — le pont **traduit donc les
outils en texte**, sans rien exécuter lui-même :

- quand le CLI envoie ses définitions d'outils, le pont ajoute au prompt système
  un protocole : le modèle termine sa réponse par un bloc
  ` ```tool:NOM ` contenant le JSON des arguments ;
- le pont détecte le bloc (y compris en streaming, sans jamais l'afficher) et le
  reconvertit en vrais `tool_calls` OpenAI / `tool_use` Anthropic ;
- les résultats d'outils du CLI sont renvoyés au modèle sous forme
  `[Résultat de l'outil ...]`.

Résultat : **vibe garde tout son agentique** (bash, écriture/lecture de
fichiers, permissions dans ton propre filesystem) et les mises à jour de vibe
restent sans risque. Testé de bout en bout : vibe crée et relit de vrais
fichiers via le pont.

**Aucune modification de vibe n'est nécessaire** : tout passe par ce fichier de
config et ce script. Les mises à jour de vibe ne cassent rien — c'est justement
pour ça qu'on ne modifie pas le programme.

## Avoir un vibe récent (3.x) dans Debian proot

`pip install mistral-vibe` échoue sur Termux direct (pas de rouilles aarch64
android), mais **réussit dans Debian proot** avec Rust :

```sh
proot-distro login debian
apt update && apt install -y python3-pip rustc cargo build-essential python3-dev pkg-config
pip install mistral-vibe --break-system-packages
vibe --version
```

La config (`~/.vibe/config.toml`, `[[providers]]`/`[[models]]`, `api_style`)
est identique entre 2.9.4 et 3.2.3 : rien à changer.

## Avec Claude Code

```sh
node aisidebar.mjs &
export ANTHROPIC_BASE_URL=http://127.0.0.1:8789
export ANTHROPIC_AUTH_TOKEN=aisidebar
claude
```

(Claude Code thinking activé équivaut à `high`.)

### Tous les modèles de l'extension dans Claude Code

Ce sont les vrais modèles servis par les serveurs de l'extension — le pont
transmet l'ID exact au serveur (vérifié de bout en bout). Dans Claude Code :

```
/model openai/gpt-6.2-sol
```

Liste complète (`node aisidebar.mjs --models` pour la liste à jour) :

```
openai/gpt-6.2-sol            openai/gpt-6.1-terra          openai/gpt-6-luna
anthropic/claude-opus-5.5     anthropic/claude-sonnet-5.5   anthropic/claude-haiku-5.5
google/gemini-4-argon         google/gemini-4-carbon        google/gemini-3.8-flash
google/gemini-3.5-flash-lite  x-ai/grok-4.7                 x-ai/grok-4.6
x-ai/grok-4.5                 moonshotai/kimi-k3.1-pro      moonshotai/kimi-k3
deepseek/deepseek-v4-pro-0813 deepseek/deepseek-v4.1-flash-1017
```

Un ID inconnu retombe automatiquement sur un modèle Claude. Astuce : garder
`ANTHROPIC_SMALL_FAST_MODEL=anthropic/claude-haiku-5.5` — les tâches de fond
(titres, résumés) restent rapides et gratuites quel que soit le modèle choisi.

## WebVM (Debian dans le navigateur)

Même installation sans Termux ni proot, directement dans
[WebVM](https://webvm.io) (Debian x86_64 dans le navigateur). Deux
particularités :

- **Réseau** : WebVM n'a pas d'accès réseau direct — active la connexion
  (Tailscale) depuis l'interface WebVM avant tout, sinon le pont ne peut
  joindre aucun serveur.
- **Node récent** : le `nodejs` des dépôts Debian est trop vieux pour Claude
  Code ; le script installe node 20 (NodeSource).

```sh
git clone https://github.com/Jujublob/InfinityAI ~/projets/InfinityAI
# repo privé : utilisateur GitHub + Personal Access Token comme mot de passe
cd ~/projets/InfinityAI
sh install-webvm.sh
ai
```

Le disque WebVM est volatile par défaut : au rechargement de la page, la
session du pont disparaît mais elle se recrée toute seule au premier appel.

## Terminal dans le navigateur (Termux + tmux + ttyd)

Tout tourne dans une session tmux persistante, servie dans le navigateur par
ttyd : Claude Code survit à la fermeture de l'onglet.

```sh
pkg install -y ttyd tmux
~/projets/InfinityAI/ai-web
```

Puis ouvrir http://127.0.0.1:7681 dans le navigateur. Sur un Chromebook, si
localhost ne répond pas depuis Chrome, essayer http://100.115.92.2:7681
(adresse du pont vers le conteneur Android). Détacher : `Ctrl-b` puis `d`.
Reattacher plus tard : `tmux attach -t ia`. Variables : `AI_TMUX_SESSION`
(session, défaut `ia`), `TTYD_PORT` (défaut `7681`), `TTYD_BIND` (interface,
défaut `127.0.0.1` — mettre `0.0.0.0` pour un accès depuis un autre appareil
du réseau, **avec** `TTYD_CRED=utilisateur:motdepasse` pour protéger la page).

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
| `BIND`          | `127.0.0.1`                     | Interface d'écoute (ex. `0.0.0.0`) |
| `BRIDGE_TOKENS` | —                               | Jetons d'accès séparés par des virgules ; si défini, `/v1/*` exige un jeton (header `x-api-key` ou `Authorization: Bearer`) |

La session anonyme est persistée et réutilisée entre les redémarrages ;
rafraîchie automatiquement (401/403), recréée si nécessaire.

## Limites connues

- **Outils traduits en texte** : l'API de l'extension n'a pas de tool use natif ;
  le pont le simule (voir plus haut). Les outils avec entrées binaires/images ne
  passent pas.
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
