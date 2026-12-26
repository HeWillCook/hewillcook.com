#!/usr/bin/env bash
# Build public/will-cook-resume.pdf from deploy/resume.tex: npm run resume
# Another source can go after it: npm run resume -- ~/path/to/file.tex. A phone number in it is taken out.
set -euo pipefail

SITE_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="${1:-$SITE_DIR/deploy/resume.tex}"
PHONE='\(?[0-9]{3}\)?[ .-]*[0-9]{3}[ .-][0-9]{4}'
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

sed -E \
  -e "s/ *\\\\quad \\\$\|\\\$ \\\\quad $PHONE//" \
  -e 's/(\\usepackage\[hidelinks\]\{hyperref\})/\1\\hypersetup{pdftitle={Will Cook, Resume},pdfauthor={Will Cook}}/' \
  "$SOURCE" > "$WORK/resume.tex"

if grep -qE "$PHONE" "$WORK/resume.tex"; then
  echo "Stopped: the résumé still contains a phone number." >&2
  exit 1
fi

pdflatex -interaction=nonstopmode -halt-on-error -output-directory "$WORK" "$WORK/resume.tex" > "$WORK/out.log" || {
  tail -20 "$WORK/out.log" >&2
  exit 1
}
cp "$WORK/resume.pdf" "$SITE_DIR/public/will-cook-resume.pdf"
echo "Wrote public/will-cook-resume.pdf"
