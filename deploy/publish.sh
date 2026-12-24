#!/usr/bin/env bash
# One-command build & deploy for hewillcook.com
set -euo pipefail

SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SITE_DIR"

# Optional per-machine overrides (gitignored):
#   HEWILLCOOK_DEPLOY_TARGET=oven|cloudflare
#   HEWILLCOOK_OVEN_HOST=oven
#   HEWILLCOOK_OVEN_PATH=/var/www/hewillcook
if [ -f "$SITE_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$SITE_DIR/.env"
  set +a
fi

TARGET="${HEWILLCOOK_DEPLOY_TARGET:-auto}"
OVEN_HOST="${HEWILLCOOK_OVEN_HOST:-oven}"
OVEN_PATH="${HEWILLCOOK_OVEN_PATH:-/var/www/hewillcook}"
DRY_RUN=0
DO_COMMIT=0

usage() {
  cat <<'EOF'
Usage: publish.sh [options]

  --target auto|oven|cloudflare   Choose deploy target (default: auto)
  --commit                        Git commit & push changes before deploying
  --dry-run                       Build and show what would upload without deploying
  -h, --help                      Show this help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --target)
      TARGET="${2:-}"
      shift 2
      ;;
    --target=*)
      TARGET="${1#*=}"
      shift
      ;;
    --commit)
      DO_COMMIT=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

echo "Precision Forge  /  hewillcook.com publish"
echo

# Count published posts vs drafts
PUBLISHED=0
DRAFTS=0
while IFS= read -r -d '' file; do
  if grep -qE '^draft:[[:space:]]*true' "$file"; then
    DRAFTS=$((DRAFTS + 1))
  else
    PUBLISHED=$((PUBLISHED + 1))
  fi
done < <(find "$SITE_DIR/writing/posts" -maxdepth 3 -name '*.md' ! -name 'README.md' -print0)

echo "  Posts      $PUBLISHED published ($DRAFTS drafts skipped)"

if [ ! -x "$SITE_DIR/node_modules/.bin/cf" ]; then
  echo "  Deps       installing npm packages..."
  npm install --silent
fi

echo "  Build      running astro build..."
npm run build --silent

if [ ! -f "$SITE_DIR/dist/index.html" ]; then
  echo "Build failed: dist/index.html missing." >&2
  exit 1
fi

SIZE=$(du -sh "$SITE_DIR/dist" | awk '{print $1}')
echo "  Output     dist/ ready ($SIZE)"

if [ "$DO_COMMIT" -eq 1 ] && [ -d "$SITE_DIR/.git" ]; then
  if [ -n "$(git status --porcelain)" ]; then
    git add -A
    git commit -m "Publish site update ($(date +%Y-%m-%d))"
    if git remote get-url origin >/dev/null 2>&1; then
      git push
    fi
    echo "  Git        committed changes"
  else
    echo "  Git        working tree clean"
  fi
fi

# Resolve auto target
if [ "$TARGET" = "auto" ]; then
  if ssh -G "$OVEN_HOST" 2>/dev/null | grep -qiE '^hostname ' && \
     [ "$(ssh -G "$OVEN_HOST" 2>/dev/null | awk '/^hostname /{print $2}')" != "$OVEN_HOST" ]; then
    TARGET="oven"
  elif npx --no-install cf auth whoami 2>/dev/null | grep -q '"authenticated": true'; then
    TARGET="cloudflare"
  else
    TARGET="local-only"
  fi
fi

case "$TARGET" in
  oven)
    if [ "$DRY_RUN" -eq 1 ]; then
      echo "  Deploy     [dry-run] rsync -az --delete dist/ $OVEN_HOST:$OVEN_PATH/"
      rsync -azn --delete "$SITE_DIR/dist/" "$OVEN_HOST:$OVEN_PATH/" || true
    else
      echo "  Deploy     syncing dist/ -> $OVEN_HOST:$OVEN_PATH/ ..."
      rsync -az --delete "$SITE_DIR/dist/" "$OVEN_HOST:$OVEN_PATH/"
      echo "  Live       https://hewillcook.com"
    fi
    ;;
  cloudflare)
    # Name, domains and 404 handling come from deploy/cloudflare/cloudflare.config.ts.
    cd "$SITE_DIR/deploy/cloudflare"
    [ -x node_modules/.bin/cf ] || npm install --silent
    if [ "$DRY_RUN" -eq 1 ]; then
      npx --no-install cf deploy --dry-run
    else
      echo "  Deploy     uploading dist/ to Cloudflare..."
      npx --no-install cf deploy
      echo "  Live       https://hewillcook.com"
    fi
    ;;
  local-only)
    echo
    echo "  Build verified locally (no remote deploy target configured yet)."
    echo "  To enable one-command live publishing, configure either:"
    echo "    • Oven (recommended): add 'Host oven' to ~/.ssh/config (see deploy/DEPLOY.md)"
    echo "    • Cloudflare:         run 'npx cf auth login' once, then 'cook publish'"
    echo "    • Local preview:      cd $SITE_DIR && npm run preview"
    ;;
  *)
    echo "Unknown target: $TARGET (expected auto, oven, or cloudflare)" >&2
    exit 2
    ;;
esac
