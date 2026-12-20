#!/data/data/com.termux/files/usr/bin/sh
# aiopencode — OpenCode via le pont local ; tous les modèles du pont sont sélectionnables (/models).
# v1 (opencode1) en priorité : la v2 a un bug de serveur interne sur Termux (issue Hope2333#50).
export AISIDEBAR_KEY=local
OC=opencode1
command -v opencode1 >/dev/null 2>&1 || OC=opencode
BASE="http://127.0.0.1:8789"
DIAG="$HOME/.aiopencode-diag.log"
CFG="$HOME/.config/opencode/opencode.json"
mkdir -p "$HOME/.config/opencode"

IDS="$(curl -s -m 5 "$BASE/v1/models" 2>/dev/null | jq -r '[.data[].id] | join("\n")' 2>/dev/null || true)"
[ -z "$IDS" ] && IDS="anthropic/claude-sonnet-5.5"
DEF="$(printf '%s\n' "$IDS" | grep -i 'sonnet' | head -n 1)"
[ -z "$DEF" ] && DEF="$(printf '%s\n' "$IDS" | head -n 1)"
MAP="$(printf '%s\n' "$IDS" | jq -R 'select(length>0)' | jq -s 'map({(.): {}}) | add')"

# config aux DEUX formats (v1 : provider+npm+options ; v2 récent : providers+package+settings)
gen() {
  jq -n --argjson m "$MAP" --arg d "$DEF" '{
    "$schema": "https://opencode.ai/config.json",
    "model": ("aisidebar/" + $d),
    "provider": {
      "aisidebar": {
        "name": "AISidebar (local)",
        "npm": "@ai-sdk/openai-compatible",
        "options": { "baseURL": "http://127.0.0.1:8789/v1", "apiKey": "local" },
        "models": $m
      }
    },
    "providers": {
      "aisidebar": {
        "name": "AISidebar (local)",
        "package": "@opencode/ai/providers/openai-compatible",
        "settings": { "baseURL": "http://127.0.0.1:8789/v1", "apiKey": "local" },
        "models": $m
      }
    }
  }'
}

if gen > "$CFG.tmp" 2>/dev/null && [ -s "$CFG.tmp" ]; then
  mv "$CFG.tmp" "$CFG"
  cp "$CFG" "$HOME/.config/opencode/config.json"
  if [ -n "${XDG_CONFIG_HOME:-}" ] && [ "$XDG_CONFIG_HOME" != "$HOME/.config" ]; then
    mkdir -p "$XDG_CONFIG_HOME/opencode"
    cp "$CFG" "$XDG_CONFIG_HOME/opencode/opencode.json" 2>/dev/null
  fi
else
  rm -f "$CFG.tmp"
fi

# chemin de config imposé à OpenCode : plus aucune dépendance à la découverte XDG
export OPENCODE_CONFIG="$CFG"

# auto-vérification : si les modèles du pont n'apparaissent pas, tout est consigné pour diagnostic
if ! "$OC" models 2>/dev/null | grep -q '^aisidebar/'; then
  {
    echo "=== $(date) — modèles aisidebar ABSENTS ($OC)"
    echo "HOME=$HOME XDG_CONFIG_HOME=${XDG_CONFIG_HOME:-<non défini>}"
    echo "OPENCODE_CONFIG=$OPENCODE_CONFIG"
    ls -la "$HOME/.config/opencode" 2>&1
    echo "--- $CFG (300 premiers octets) :"
    head -c 300 "$CFG" 2>&1
    echo
    echo "--- $OC models | head -5 :"
    "$OC" models 2>&1 | head -n 5
  } > "$DIAG" 2>&1
  echo "* modèles du pont absents — envoie-moi la sortie de : cat ~/.aiopencode-diag.log"
else
  rm -f "$DIAG"
fi

exec "$OC" "$@"
