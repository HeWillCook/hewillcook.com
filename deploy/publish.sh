#!/usr/bin/env bash
# Build, open a writing PR, or deploy hewillcook.com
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
DO_PR=0
FORCE=0

usage() {
  cat <<'EOF'
Usage: publish.sh [options]

  --pr         Create a post/<slug> (or writing/<date>) branch, commit writing/
               changes, push, and open a PR for approval & merge
  --dry-run    Build and show what would upload (or PR) without making changes
  --force      Skip the git branch / origin/main freshness check
  -h, --help   Show this help
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --pr)
      DO_PR=1
      shift
      ;;
    --commit)
      echo "Option '--commit' was removed because 'main' is protected." >&2
      echo "Use '--pr' instead to commit writing/ on a branch and open a pull request." >&2
      exit 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --force)
      FORCE=1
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

# Check git sync before deploying locally (or branching for a PR) so Counter
# never overwrites a newer Oven deploy from a stale or non-main checkout.
if [ -d "$SITE_DIR/.git" ]; then
  BRANCH="$(git rev-parse --abbrev-ref HEAD)"
  if [ "$DO_PR" -eq 0 ] && [ "$BRANCH" != "main" ]; then
    if [ "$DRY_RUN" -eq 1 ]; then
      echo "  Warning    on branch '$BRANCH' (not main); local deploy requires main or --force"
    elif [ "$FORCE" -eq 0 ]; then
      echo "Refusing to deploy from branch '$BRANCH' (expected 'main')." >&2
      echo "Switch to 'main' (or pass --force to deploy this branch anyway)." >&2
      exit 1
    fi
  fi

  if git remote get-url origin >/dev/null 2>&1; then
    if git fetch --quiet origin main 2>/dev/null; then
      BEHIND="$(git rev-list --count HEAD..origin/main)"
      if [ "$BEHIND" -gt 0 ]; then
        if [ "$DRY_RUN" -eq 1 ]; then
          echo "  Warning    local '$BRANCH' is $BEHIND commit(s) behind origin/main"
        elif [ "$FORCE" -eq 0 ]; then
          echo "Refusing to continue: local '$BRANCH' is $BEHIND commit(s) behind origin/main." >&2
          echo "Run 'git pull --ff-only origin main' first (or pass --force)." >&2
          exit 1
        fi
      fi
    elif [ "$DRY_RUN" -eq 0 ] && [ "$FORCE" -eq 0 ]; then
      echo "Refusing to continue: could not fetch origin/main." >&2
      echo "Check your network connection or pass --force." >&2
      exit 1
    fi
  fi
fi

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

# Friendly warning if writing/posts/ has changed since the 3D cube screenshot was captured
CUBE_BLOG_SHOT="$SITE_DIR/public/cube/text2.webp"
if [ -f "$CUBE_BLOG_SHOT" ]; then
  NEWER_POST_FILES="$(find "$SITE_DIR/writing/posts" -type f ! -name 'README.md' -newer "$CUBE_BLOG_SHOT" 2>/dev/null || true)"
  if [ -n "$NEWER_POST_FILES" ]; then
    echo "  Note       writing/posts/ is newer than public/cube/text2.webp"
    echo "             Run 'npm run opening -- --pictures' to refresh the 3D cube screenshot."
  fi
fi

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

if [ "$DO_PR" -eq 1 ]; then
  if [ ! -d "$SITE_DIR/.git" ]; then
    echo "Cannot open PR: $SITE_DIR is not a git repository." >&2
    exit 1
  fi

  WRITING_CHANGES="$(git status --porcelain -- writing/)"
  if [ -z "$WRITING_CHANGES" ]; then
    echo "  Git        no changes under writing/ to open a PR for"
    exit 0
  fi

  STAGED_OUTSIDE="$(git diff --cached --name-only -- ':(exclude)writing/' || true)"
  if [ -n "$STAGED_OUTSIDE" ]; then
    echo "Refusing to open writing PR: unrelated files are already staged:" >&2
    echo "$STAGED_OUTSIDE" >&2
    exit 1
  fi

  # Pick post/<slug> when changes touch a single post, otherwise writing/<date>
  SLUGS="$(
    printf '%s\n' "$WRITING_CHANGES" \
      | sed -E 's/^.. //' \
      | sed -E 's/^"//; s/"$//' \
      | sed -nE 's#^writing/posts/([^/]+)/.*#\1#p; s#^writing/posts/([^/]+)\.md$#\1#p' \
      | grep -vx 'README' \
      | sort -u || true
  )"
  SLUG_COUNT=0
  if [ -n "$SLUGS" ]; then
    SLUG_COUNT="$(printf '%s\n' "$SLUGS" | wc -l | tr -d ' ')"
  fi

  TODAY="$(date +%Y-%m-%d)"
  if [ "$SLUG_COUNT" -eq 1 ]; then
    SINGLE_SLUG="$SLUGS"
    PR_BRANCH="post/$SINGLE_SLUG"
    POST_TITLE=""
    for candidate in "$SITE_DIR/writing/posts/$SINGLE_SLUG/index.md" "$SITE_DIR/writing/posts/$SINGLE_SLUG.md"; do
      if [ -f "$candidate" ]; then
        POST_TITLE="$(sed -nE 's/^title:[[:space:]]*"?([^"]*)"?[[:space:]]*$/\1/p' "$candidate" | head -n 1 || true)"
        break
      fi
    done
    PR_TITLE="Post: ${POST_TITLE:-$SINGLE_SLUG}"
  else
    PR_BRANCH="writing/$TODAY"
    PR_TITLE="Writing update ($TODAY)"
  fi

  if git show-ref --verify --quiet "refs/heads/$PR_BRANCH" || git show-ref --verify --quiet "refs/remotes/origin/$PR_BRANCH"; then
    PR_BRANCH="${PR_BRANCH}-$(date +%H%M%S)"
  fi

  if [ "$DRY_RUN" -eq 1 ]; then
    echo "  PR (dry)   would create branch '$PR_BRANCH' with title '$PR_TITLE'"
    echo "  Files:"
    printf '%s\n' "$WRITING_CHANGES" | sed 's/^/    /'
    exit 0
  fi

  git checkout -b "$PR_BRANCH"
  git add -- writing/
  git commit -m "$PR_TITLE"
  git push -u origin "$PR_BRANCH"
  echo "  Git        pushed branch '$PR_BRANCH'"

  if command -v gh >/dev/null 2>&1; then
    PR_URL="$(gh pr create --base main --head "$PR_BRANCH" --title "$PR_TITLE" --body "Published from \`writing/\` via \`deploy/publish.sh --pr\`.")"
    echo "  PR         $PR_URL"
    echo "  Next       Click Approve & merge in The Pass to publish via Oven."
  else
    echo "  Note       gh CLI not found; open a PR for '$PR_BRANCH' on GitHub."
  fi
  exit 0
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
