#!/bin/sh
set -e
cd "$(dirname "$0")"
V=$(date +%Y%m%d%H%M%S)
npx esbuild src/app.js --bundle --format=esm --minify --target=es2020,safari15 --outfile=site/app.js --log-level=warning
sed "s/__VERSION__/tb-$V/" src/sw.js > site/sw.js
sed -i -E "s#src=\"app\.js[^\"]*\"#src=\"app.js?v=$V\"#" site/index.html
echo "build $V"; ls -la site/app.js
