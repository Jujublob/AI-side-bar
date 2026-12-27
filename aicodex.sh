#!/bin/sh
# aicodex — Codex CLI (OpenAI) via le pont local ; config créée au premier lancement.
export AISIDEBAR_KEY=local
mkdir -p "$HOME/.codex"
if [ -f "$HOME/.codex/config.toml" ]; then
  # OpenAI a supprimé wire_api = "chat" (discussion #7782) : auto-réparation
  sed -i 's/^wire_api = "chat"/wire_api = "responses"/' "$HOME/.codex/config.toml" 2>/dev/null || true
fi
if [ ! -f "$HOME/.codex/config.toml" ]; then
  cat > "$HOME/.codex/config.toml" <<'EOF'
model = "openai/gpt-6.2-sol"
model_provider = "aisidebar"

[model_providers.aisidebar]
name = "aisidebar"
base_url = "http://127.0.0.1:8789/v1"
env_key = "AISIDEBAR_KEY"
wire_api = "responses"
EOF
fi
exec codex "$@"
