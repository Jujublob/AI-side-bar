#!/data/data/com.termux/files/usr/bin/sh
# aivibe — Vibe Code (Mistral) via le pont local ; config créée au premier lancement.
export AISIDEBAR_KEY=local
mkdir -p "$HOME/.vibe"
if [ ! -f "$HOME/.vibe/config.toml" ]; then
  cat > "$HOME/.vibe/config.toml" <<'EOF'
active_model = "anthropic/claude-sonnet-5.5"

[[providers]]
name = "aisidebar"
api_base = "http://127.0.0.1:8789/v1"
api_key_env_var = "AISIDEBAR_KEY"
api_style = "reasoning"
EOF
fi
exec vibe "$@"
