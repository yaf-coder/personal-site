#!/bin/sh
# Install Taste Skill (github.com/Leonxlnx/taste-skill) into .claude/skills.
#
# It is about 120 MB, mostly images and icons, so it is not committed. This
# script fetches one pinned commit and copies the skill in. The folder is in
# .gitignore. Run it once after cloning, and again after changing PIN.
#
# We remove the Stop hook the skill declares in its SKILL.md. The team decided
# to run design checks by hand and in CI, not on every turn.
#
# Usage: sh scripts/setup-taste-skill.sh

set -eu

REPO=https://github.com/Leonxlnx/taste-skill.git
PIN=bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb

root=$(cd "$(dirname "$0")/.." && pwd)
dest="$root/.claude/skills/design-taste-frontend"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git -C "$tmp" init -q
git -C "$tmp" remote add origin "$REPO"
git -C "$tmp" fetch -q --depth 1 origin "$PIN"
git -C "$tmp" checkout -q FETCH_HEAD

rm -rf "$dest"
cp -R "$tmp/skills/taste-skill" "$dest"
cp "$tmp/LICENSE" "$dest/LICENSE"

# Drop the hooks block from the SKILL.md front matter: from the "hooks:" line
# up to the next line that is not indented.
awk '
  NR == 1 && $0 == "---" { fm = 1; print; next }
  fm && $0 == "---" { fm = 0; skip = 0; print; next }
  fm && /^hooks:/ { skip = 1; next }
  fm && skip && /^[[:space:]]/ { next }
  { skip = 0; print }
' "$dest/SKILL.md" > "$tmp/SKILL.md"
mv "$tmp/SKILL.md" "$dest/SKILL.md"

if grep -q '^hooks:' "$dest/SKILL.md"; then
  echo "setup-taste-skill: could not remove the hook from SKILL.md" >&2
  exit 1
fi

echo "Taste Skill installed at .claude/skills/design-taste-frontend (commit ${PIN%"${PIN#???????}"}), without its hook."
