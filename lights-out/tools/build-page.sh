#!/bin/sh
# A copy that loads nothing from quasarbright.github.io, for hosts that block it. sh tools/build-page.sh <out folder> <path to sketches/shared>
set -e
mkdir -p "$1/shared" "$1/vendor"; cp vendor/*.js "$1/vendor/"; cp *.mjs favicon.png "$1/"; rm -f "$1/rules.test.mjs"; cp "$2/cohesion.css" "$2/cohesion.js" "$1/shared/"
sed 's#../shared/#shared/#g' index.html > "$1/index.html"
