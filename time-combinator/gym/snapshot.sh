#!/bin/sh
# Puts a version of the game that isn't live yet beside the gym, so its scenes can say `next: "<name>"`:
#   time-combinator/gym/snapshot.sh goo origin/claude/some-branch
# Run it again whenever that branch has changed. It has no page of its own on purpose: opened as a game, it would write
# over the solves and edited levels of the real one.
set -e
name=$1 ref=$2; cd "$(git rev-parse --show-toplevel)/time-combinator"; to=gym/next/$name
rm -rf "$to"; mkdir -p "$to"
for f in $(git ls-tree --name-only "$ref" ./ | grep -E '\.(js|css)$'); do git show "$ref:./$f" > "$to/$f"; done
git show "$ref:./index.html" | sed 's#"\.\./shared/#"../../../../shared/#g' > "$to/page.txt"
perl -pi -e 's#`sounds/#`../../../sounds/#g' "$to/sound.js"
echo "$ref $(git rev-parse --short "$ref")" > "$to/from.txt"
