#!/bin/sh
set -e
cd "$(dirname "$0")"
V=$(date +%Y%m%d%H%M%S)
npx esbuild src/app.js --bundle --format=esm --minify --target=es2020,safari15 --outfile=docs/app.js --log-level=warning
sed "s/__VERSION__/tb-$V/" src/sw.js > docs/sw.js
echo "build $V"; ls -la docs/app.js
