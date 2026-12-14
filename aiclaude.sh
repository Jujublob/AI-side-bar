#!/bin/sh
export ANTHROPIC_BASE_URL=http://127.0.0.1:8789
export ANTHROPIC_AUTH_TOKEN=local
export ANTHROPIC_MODEL=anthropic/claude-sonnet-5.5
export ANTHROPIC_SMALL_FAST_MODEL=anthropic/claude-haiku-5.5
exec claude "$@"
