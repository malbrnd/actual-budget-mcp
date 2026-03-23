#!/usr/bin/env bash
set -e

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ ! -f "$PROJECT_DIR/.env" ]; then
  echo "Error: .env not found. Copy .env.example and fill in your values:"
  echo "  cp .env.example .env"
  exit 1
fi

ENTRY="$PROJECT_DIR/dist/index.js"

if [ ! -f "$ENTRY" ]; then
  echo "Error: dist/index.js not found. Run 'npm run build' first."
  exit 1
fi

# Load .env vars into the shell
set -a
# shellcheck source=/dev/null
source "$PROJECT_DIR/.env"
set +a

if [ -z "$ACTUAL_SERVER_URL" ] || [ -z "$ACTUAL_PASSWORD" ] || [ -z "$ACTUAL_SYNC_ID" ]; then
  echo "Error: .env is missing one or more required values:"
  echo "  ACTUAL_SERVER_URL, ACTUAL_PASSWORD, ACTUAL_SYNC_ID"
  exit 1
fi

# Remove existing registration if present, then re-add
claude mcp remove "actual-budget" -s local 2>/dev/null || true

claude mcp add "actual-budget" \
  -e ACTUAL_SERVER_URL="$ACTUAL_SERVER_URL" \
  -e ACTUAL_PASSWORD="$ACTUAL_PASSWORD" \
  -e ACTUAL_SYNC_ID="$ACTUAL_SYNC_ID" \
  -- node "$ENTRY"

echo "MCP server 'actual-budget' registered successfully."
echo "Restart Claude Code to pick up the new server."
