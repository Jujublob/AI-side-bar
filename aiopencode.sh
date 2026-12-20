#!/data/data/com.termux/files/usr/bin/sh
# aiopencode — OpenCode via le pont local ; tous les modèles du pont sont sélectionnables (/models).
# v1 (opencode1) en priorité : la v2 a un bug de serveur interne sur Termux (issue Hope2333#50).
export AISIDEBAR_KEY=local
OC=opencode1
command -v opencode1 >/dev/null 2>&1 || OC=opencode
CFGDIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
mkdir -p "$CFGDIR"
BASE="http://127.0.0.1:8789"

IDS="$(curl -s -m 5 "$BASE/v1/models" 2>/dev/null | jq -r '[.data[].id] | join("\n")' 2>/dev/null || true)"
[ -z "$IDS" ] && IDS="anthropic/claude-sonnet-5.5"
DEF="$(printf '%s\n' "$IDS" | grep -i 'sonnet' | head -n 1)"
[ -z "$DEF" ] && DEF="$(printf '%s\n' "$IDS" | head -n 1)"
MAP="$(printf '%s\n' "$IDS" | jq -R 'select(length>0)' | jq -s 'map({(.): {}}) | add')"

# config générée pour les DEUX générations d'OpenCode :
#   v1 : ~/.config/opencode/config.json  (provider + npm + options)
#   v2 : ~/.config/opencode/opencode.json (providers + package + settings)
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

for CFG in "$CFGDIR/config.json" "$CFGDIR/opencode.json"; do
  if [ ! -f "$CFG" ] || grep -q 'AISidebar (local)' "$CFG"; then
    gen > "$CFG" 2>/dev/null || true
  fi
done

exec "$OC" "$@"
