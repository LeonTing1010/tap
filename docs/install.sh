#!/bin/sh
set -e

# Tap installer — prefers npm (no Gatekeeper issues on macOS), falls back to
# direct binary download for environments without Node.js.
#
# After the CLI binary lands, this script auto-chains `tap bridge setup` so
# the Chrome extension can reach the CLI immediately. Bridge-setup failure
# is non-fatal — some envs don't have Chrome installed; the user still gets
# a working CLI and clear recovery instructions.

REPO="LeonTing1010/tap"
INSTALL_DIR="$HOME/.tap"

# ── Shared post-install: register Native Messaging bridge + next steps ──

check_tap_version() {
  VERSION=$("$1" --version) || return 1
  printf '%s\n' "$VERSION" | grep -Eq '^[0-9]+[.][0-9]+[.][0-9]+$'
}

setup_bridge_and_finish() {
  TAP_BIN="$1"
  if ! check_tap_version "$TAP_BIN"; then
    echo "Tap could not start from ${TAP_BIN}. Check the install path and OS diagnostics." >&2
    exit 1
  fi
  echo ""
  echo "Installed Tap ${VERSION}"
  echo ""
  echo "  binary: ${TAP_BIN}"
  echo ""
  echo "Registering Chrome extension bridge..."
  if "${TAP_BIN}" bridge setup >/dev/null 2>&1; then
    echo "  ✓ Native Messaging manifest registered"
  else
    echo "  ⚠  bridge setup failed (Chrome not installed?) — re-run manually:"
    echo "       ${TAP_BIN} bridge setup"
  fi
  echo ""
  echo "Next steps:"
  echo "  1. Install the Chrome extension (if not yet):"
  echo "       https://chromewebstore.google.com/detail/tap/llcidejeoobdegbkolbjhfoeckphldce"
  echo "  2. For Codex, run tap embed codex and choose one connection."
  echo "     Other MCP clients can launch tap mcp stdio."
  echo "  3. Run tap embed --verify to check Chrome and tap list to inspect saved flows."
  echo ""
}

# ── Strategy: npm > brew > direct binary ──

# 1. npm (fastest, no Gatekeeper issues)
if command -v npm >/dev/null 2>&1; then
  echo "Installing Tap via npm..."
  npm install -g @taprun/cli@latest 2>&1
  PREFIX=$(npm prefix -g)
  if [ -x "${PREFIX}/bin/tap" ]; then
    setup_bridge_and_finish "${PREFIX}/bin/tap"
  else
    setup_bridge_and_finish "${PREFIX}/tap"
  fi
  exit 0
fi

# 2. Homebrew (macOS — no Gatekeeper issues)
if command -v brew >/dev/null 2>&1; then
  echo "Installing Tap via Homebrew..."
  brew tap LeonTing1010/tap 2>/dev/null
  brew install taprun 2>&1
  setup_bridge_and_finish "$(brew --prefix taprun)/bin/tap"
  exit 0
fi

# 3. Direct binary download (Linux without npm, or minimal environments)
echo "npm and brew not found — falling back to direct binary download."
echo ""

BIN_DIR="/usr/local/bin"

# Detect architecture
ARCH=$(uname -m)
case "$ARCH" in
  arm64|aarch64) ARCH="arm64" ;;
  x86_64)        ARCH="x64" ;;
  *) echo "Unsupported architecture: $ARCH" && exit 1 ;;
esac

# Detect OS
OS=$(uname -s)
case "$OS" in
  Darwin) OS="macos" ;;
  Linux)  OS="linux" ;;
  *) echo "Unsupported OS: $OS" && exit 1 ;;
esac

BINARY="tap-${OS}-${ARCH}"
BASE_URL="https://github.com/${REPO}/releases/latest/download"

echo "Installing Tap..."
echo "  platform: ${OS}-${ARCH}"

mkdir -p "$INSTALL_DIR"

# Download binary
echo "  downloading ${BINARY}..."
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
curl -fsSL "${BASE_URL}/${BINARY}" -o "${TMP}/tap"
chmod +x "${TMP}/tap"

# Verify checksum
echo "  verifying checksum..."
curl -fsSL "${BASE_URL}/SHA256SUMS" -o "${TMP}/SHA256SUMS"
EXPECTED_SHA=$(awk -v name="${BINARY}" '$2 == name {print $1}' "${TMP}/SHA256SUMS")
if [ -z "$EXPECTED_SHA" ]; then
  echo "Error: checksum not found for ${BINARY} in SHA256SUMS"
  exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
  ACTUAL_SHA=$(sha256sum "${TMP}/tap" | awk '{print $1}')
else
  ACTUAL_SHA=$(shasum -a 256 "${TMP}/tap" | awk '{print $1}')
fi
if [ "$EXPECTED_SHA" != "$ACTUAL_SHA" ]; then
  echo "Error: checksum mismatch for ${BINARY}"
  echo "  expected: ${EXPECTED_SHA}"
  echo "  actual:   ${ACTUAL_SHA}"
  exit 1
fi

# Keep the release bytes intact. Fail before replacing a working installation.
if ! check_tap_version "${TMP}/tap"; then
  echo "The verified download could not start on this system." >&2
  exit 1
fi

# Install binary
if [ -w "$BIN_DIR" ]; then
  mv "${TMP}/tap" "${BIN_DIR}/tap"
else
  echo "  need sudo to install to ${BIN_DIR}"
  sudo mv "${TMP}/tap" "${BIN_DIR}/tap"
fi

setup_bridge_and_finish "${BIN_DIR}/tap"
