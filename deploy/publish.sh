#!/usr/bin/env bash
# One-command build & deploy for hewillcook.com
set -euo pipefail

SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SITE_DIR"

# Optional per-machine settings (gitignored)
if [ -f "$SITE_DIR/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  . "$SITE_DIR/.env"
  set +a
fi

DRY_RUN=0
DO_COMMIT=0

usage() {
  cat <<'EOF'
Usage: publish.sh [options]

  --commit     Git commit & push changes before deploying
  --dry-run    Build and show what would upload without deploying
  -h, --help   Show this help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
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

# Name, domains and 404 handling come from deploy/cloudflare/cloudflare.config.ts.
cd "$SITE_DIR/deploy/cloudflare"
[ -x node_modules/.bin/cf ] || npm install --silent
if [ "$DRY_RUN" -eq 1 ]; then
  npx --no-install cf deploy --dry-run
elif npx --no-install cf auth whoami 2>/dev/null | grep -q '"authenticated": true'; then
  echo "  Deploy     uploading dist/ to Cloudflare..."
  npx --no-install cf deploy
  echo "  Live       https://hewillcook.com"
else
  echo
  echo "  Built, but not published: this machine is not signed in to Cloudflare."
  echo "  Sign in once with 'npx cf auth login', then run 'cook publish' again."
  echo "  To look at it here: cd $SITE_DIR && npm run preview"
fi
