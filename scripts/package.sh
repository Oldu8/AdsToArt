#!/bin/sh
# Zip only what the extension needs, for upload to the Chrome Web Store.
# Run via `npm run package` (does a production build first).
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/adstoart-$VERSION.zip"
mkdir -p dist
rm -f "$OUT"
zip -qr "$OUT" manifest.json build icons/icon16.png icons/icon48.png icons/icon128.png images -x '*.DS_Store' '*.map'
echo "$OUT ($(du -h "$OUT" | cut -f1))"
