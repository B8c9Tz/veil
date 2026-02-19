#!/usr/bin/env bash
# ============================================================
# llm-browser-skill — install.sh
# Installs the /browse Claude Code skill on Linux / macOS
# ============================================================

set -euo pipefail

SKILL_DIR="$HOME/.claude/skills/llm-browser"
COMMANDS_DIR="$HOME/.claude/commands"

# ── Colours ─────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

info()    { echo -e "${CYAN}[info]${RESET}  $*"; }
success() { echo -e "${GREEN}[ok]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[warn]${RESET}  $*"; }
error()   { echo -e "${RED}[error]${RESET} $*" >&2; }
die()     { error "$*"; exit 1; }

echo ""
echo -e "${BOLD}llm-browser-skill installer${RESET}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── Check Node.js ─────────────────────────────────────────────
info "Checking Node.js..."
if ! command -v node &>/dev/null; then
  die "Node.js not found. Install it from https://nodejs.org (v18 or later required)."
fi
NODE_VER=$(node -e "process.stdout.write(process.versions.node)")
info "Node.js $NODE_VER found."

MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
if [ "$MAJOR" -lt 18 ]; then
  die "Node.js v18+ required. You have $NODE_VER."
fi

# ── Create skill directory ────────────────────────────────────
info "Installing skill files to $SKILL_DIR..."
mkdir -p "$SKILL_DIR"

# Copy files (works whether running from repo root or install.sh location)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cp -r "$SCRIPT_DIR/src"      "$SKILL_DIR/"
cp    "$SCRIPT_DIR/package.json" "$SKILL_DIR/"
if [ -f "$SCRIPT_DIR/package-lock.json" ]; then
  cp "$SCRIPT_DIR/package-lock.json" "$SKILL_DIR/"
fi
success "Skill files copied."

# ── Install npm dependencies ──────────────────────────────────
info "Installing npm dependencies..."
cd "$SKILL_DIR"
npm install --silent
success "npm dependencies installed."

# ── Install Playwright Chromium ───────────────────────────────
info "Installing Playwright Chromium (this may take a minute)..."
npx playwright install chromium --with-deps 2>/dev/null || npx playwright install chromium
success "Chromium installed."

# ── Install Claude Code command ───────────────────────────────
info "Installing /browse command to $COMMANDS_DIR..."
mkdir -p "$COMMANDS_DIR"
cp "$SCRIPT_DIR/commands/browse.md" "$COMMANDS_DIR/browse.md"
success "/browse command installed."

# ── Smoke test ────────────────────────────────────────────────
info "Running smoke test..."
RESULT=$(node "$SKILL_DIR/src/browser.js" --self-test 2>/dev/null)
if echo "$RESULT" | grep -q '"status": "ok"'; then
  success "Smoke test passed."
else
  warn "Smoke test returned unexpected output — Playwright may still work."
fi

# ── Done ──────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}Installation complete!${RESET}"
echo ""
echo "  Usage in Claude Code:"
echo -e "  ${CYAN}/browse https://claude.ai/share/your-link-here${RESET}"
echo ""
echo "  To uninstall:"
echo "    rm -rf $SKILL_DIR"
echo "    rm $COMMANDS_DIR/browse.md"
echo ""
