#!/data/data/com.termux/files/usr/bin/sh
# aiopencode — OpenCode (agent open source) via le pont local ; config créée au premier lancement.
export AISIDEBAR_KEY=local
CFG="${XDG_CONFIG_HOME:-$HOME/.config}/opencode/opencode.json"
mkdir -p "$(dirname "$CFG")"
if [ ! -f "$CFG" ]; then
  cat > "$CFG" <<'EOF'
{
  "$schema": "https://opencode.ai/config.json",
  "model": "aisidebar/anthropic/claude-sonnet-5.5",
  "provider": {
    "aisidebar": {
      "npm": "@ai-sdk/openai-compatible",
      "name": "AISidebar (local)",
      "options": {
        "baseURL": "http://127.0.0.1:8789/v1",
        "apiKey": "local"
      },
      "models": {
        "anthropic/claude-sonnet-5.5": {}
      }
    }
  }
}
EOF
fi
exec opencode "$@"
