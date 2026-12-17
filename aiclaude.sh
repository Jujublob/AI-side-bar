#!/data/data/com.termux/files/usr/bin/sh
# aiclaude — Claude Code via le pont local, avec les 17 modèles dans /model.
export ANTHROPIC_BASE_URL=http://127.0.0.1:8789
export ANTHROPIC_AUTH_TOKEN=local
export ANTHROPIC_MODEL=anthropic/claude-sonnet-5.5
export ANTHROPIC_SMALL_FAST_MODEL=anthropic/claude-haiku-5.5

P="${PREFIX:-/data/data/com.termux/files/usr}"
export TMPDIR="${TMPDIR:-$P/tmp}"
export CLAUDE_CODE_TMPDIR="$TMPDIR"
export USE_BUILTIN_RIPGREP=0
export DISABLE_AUTOUPDATER=1
mkdir -p "$TMPDIR"

MODELS_JSON=$(curl -s -m 5 http://127.0.0.1:8789/v1/models || true)
[ -n "$MODELS_JSON" ] && node "$P/bin/cc-model-picker.js" || true

exec claude "$@"
