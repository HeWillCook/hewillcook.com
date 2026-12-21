#!/usr/bin/env bash
# One-command build & deploy for hewillcook.com
set -euo pipefail

SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SITE_DIR"

# Optional per-machine overrides (gitignored):
#   HEWILLCOOK_DEPLOY_TARGET=oven|cloudflare
#   HEWILLCOOK_OVEN_HOST=oven
#   HEWILLCOOK_OVEN_PATH=/var/www/hewillcook
#   HEWILLCOOK_CF_PROJECT=hewillcook
if [ -f "$SITE_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$SITE_DIR/.env"
  set +a
fi

TARGET="${HEWILLCOOK_DEPLOY_TARGET:-auto}"
OVEN_HOST="${HEWILLCOOK_OVEN_HOST:-oven}"
OVEN_PATH="${HEWILLCOOK_OVEN_PATH:-/var/www/hewillcook}"
CF_PROJECT="${HEWILLCOOK_CF_PROJECT:-hewillcook}"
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
done < <(find "$SITE_DIR/src/content/writing" -maxdepth 3 -name '*.md' ! -path '*/.obsidian/*' ! -path '*/_templates/*' ! -name 'README.md' -print0)

echo "  Posts      $PUBLISHED published ($DRAFTS drafts skipped)"

if [ ! -d "$SITE_DIR/node_modules" ]; then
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
  elif [ -n "${CLOUDFLARE_API_TOKEN:-}" ] || [ -f "$HOME/Library/Preferences/.wrangler/config/default.toml" ]; then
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
    if [ "$DRY_RUN" -eq 1 ]; then
      echo "  Deploy     [dry-run] npx wrangler pages deploy dist --project-name $CF_PROJECT"
    else
      echo "  Deploy     uploading dist/ to Cloudflare Pages ($CF_PROJECT)..."
      npx --yes wrangler pages deploy "$SITE_DIR/dist" --project-name "$CF_PROJECT"
      echo "  Live       https://hewillcook.com"
    fi
    ;;
  local-only)
    echo
    echo "  Build verified locally (no remote deploy target configured yet)."
    echo "  To enable one-command live publishing, configure either:"
    echo "    • Oven (recommended): add 'Host oven' to ~/.ssh/config (see deploy/DEPLOY.md)"
    echo "    • Cloudflare Pages:   run 'npx wrangler login' once, then 'cook publish --target cloudflare'"
    echo "    • Local preview:      cd $SITE_DIR && npm run preview"
    ;;
  *)
    echo "Unknown target: $TARGET (expected auto, oven, or cloudflare)" >&2
    exit 2
    ;;
esac
