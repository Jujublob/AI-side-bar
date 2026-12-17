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

Le script installe tout en **100 % natif Termux, sans proot ni Debian** :
node/git/ripgrep, Claude Code (binaire officiel glibc fait tourner par
glibc-runner + patchelf), Codex CLI (paquet Termux officiel), Vibe (via `uv`),
les wrappers `aiclaude`/`aivibe`/`aicodex` et les raccourcis `ai`, `ia` et
`ai-web` dans le PATH Termux (`$PREFIX/bin`), utilisables depuis n'importe quel
dossier. Relancer le script = mettre à jour.

**3. Lancer tout** (démarre le pont s'il n'est pas déjà lancé, puis l'IA choisie) :

```sh
ai                # Claude Code (défaut)
ai claude         # Claude Code (pareil)
ai mistral        # Vibe Code (Mistral)
ai codex          # Codex CLI (OpenAI)
ia claude         # alias : ia = ai (ia mistral, ia codex...)
```

Le dossier de départ : toujours la racine Termux (`/data/data/com.termux/files/home`).
Pour partir d'un autre dossier : `AI_DIR=/chemin ai claude`.

Arguments passés à l'IA choisie, ex. : `ai claude --resume <id-de-session>`.

Log du pont : `~/.aisidebar.log` — session du pont :
`~/.config/aisidebar-bridge/session.json`.

## Avec Vibe Code (Mistral)

Lanceur : `ai mistral` (ou `ia mistral`) — le wrapper `aivibe` crée la config
au premier lancement si `~/.vibe/config.toml` n'existe pas encore :

```toml
active_model = "anthropic/claude-sonnet-5.5"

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

## Avec Codex CLI (OpenAI)

Lanceur : `ai codex` (ou `ia codex`) — le wrapper `aicodex` crée
`~/.codex/config.toml` au premier lancement (provider `aisidebar` pointant vers
`http://127.0.0.1:8789/v1`, API **responses**, modèle de départ
`openai/gpt-6.2-sol`). Si une ancienne config contient encore `wire_api = "chat"`
(supprimé par OpenAI, discussion #7782), `aicodex` la répare automatiquement.
Change de modèle dans Codex avec `/model` (tous les modèles du pont marchent).

Le pont expose l'API OpenAI **Responses** (`POST /v1/responses`, stream et
non-stream, tool calls compris) — testée par `test-responses.mjs`
(26 checks, amont simulé, sans réseau) et validée en direct contre un vrai
modèle.

Codex n'est pas installé ? `pkg install codex` (paquet Termux officiel, compilé
pour Android — fait automatiquement par `install-termux.sh`).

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

## Avoir un vibe récent (3.x), 100 % natif

`pip install mistral-vibe` échoue sur Termux direct (wheels aarch64 android),
mais **`uv` le fait très bien** — avec le `uv` patché Android si besoin (le
script `install-termux.sh` fait tout ça automatiquement) :

```sh
pkg install python uv   # sinon : le deb communautaire uv-termux-fix
export UV_TOOL_BIN_DIR="$PREFIX/bin"
uv tool install --python "$PREFIX/bin/python3" mistral-vibe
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

Depuis `aiclaude.sh` (donc `ai claude`), c'est **automatique** : le sélecteur
`/model` de Claude Code est rempli avec les vrais modèles servis par le pont
(réglage `modelPicker` de `~/.claude/settings.json`, régénéré à chaque
lancement). Ouvre `/model` et choisis ; tu peux aussi taper directement
`/model openai/gpt-6.2-sol`.

Les 17 modèles (liste à jour : `node aisidebar.mjs --models`) :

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

## Hébergé sur Cloudflare Workers (pour partager avec des amis sans donner le code)

Le même pont tourne sur Cloudflare Workers (plan gratuit, pas de carte bancaire,
jamais d'endormissement). Le code ne quitte que vers TON compte Cloudflare :
tes amis reçoivent une URL + un jeton, jamais le code.

Fichiers : `worker.js` (le pont adapté au runtime Workers), `wrangler.toml`.

Déploiement (Node requis) :

1. Créer le namespace KV et noter l'id affiché :
   `npx wrangler kv namespace create KV`
2. Remplacer l'id placeholder dans `wrangler.toml` (`[[kv_namespaces]]`).
3. Définir les jetons (secrets, jamais dans le repo) :
   - `npx wrangler secret put BRIDGE_TOKENS` → `jetonAmi1,jetonAmi2`
   - `npx wrangler secret put BRIDGE_TOKENS_ADMIN` (optionnel) → jeton sans limite de débit
4. `npx wrangler login` (ouvre un navigateur), puis `npx wrangler deploy`.
5. Tester : `curl https://aisidebar-bridge.<sous-domaine>.workers.dev/health`

Comportement spécifique à la version Workers :

- Session anonyme et liste des modèles persistées dans **KV** (au lieu de
  `session.json`) ; rafraîchissement auto identique.
- Le WebSocket billing (présence « en ligne » exigée par le serveur chat) est
  ouvert **pendant chaque appel chat** puis refermé — Workers ne garde pas de
  processus vivant entre les requêtes. La liste des modèles est récupérée via le
  même WS puis mise en cache 12 h ; repli sur une liste en dur si le WS échoue.
- **Gate jetons** : `BRIDGE_TOKENS` (401 sans bon jeton), `/health` et `/` ouverts.
  Jeton via `Authorization: Bearer <jeton>` ou `x-api-key`.
- **Limite anti-abus** : `RATE_PER_SEC` (défaut 1) requêtes/seconde **par jeton**,
  429 au-delà — comptées exactement par un Durable Object SQLite (`RateLimiter`,
  inclus au plan gratuit). Les jetons `BRIDGE_TOKENS_ADMIN` passent sans limite.
- Limites du plan gratuit Workers : 100 000 requêtes/jour, 10 ms CPU/requête —
  largement suffisant pour quelques utilisateurs.

Config d'un ami (Claude Code, n'importe quel terminal) :

```bash
export ANTHROPIC_BASE_URL=https://aisidebar-bridge.<sous-domaine>.workers.dev
export ANTHROPIC_AUTH_TOKEN=son-jeton
export ANTHROPIC_MODEL=anthropic/claude-sonnet-5.5
claude
```

Test local du worker avec les mocks : `wrangler dev -c wrangler.test.toml
--port 8791 --local` (mocks sur le port 9920, cf. archives des tests).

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
