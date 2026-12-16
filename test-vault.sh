#!/bin/bash
set -eu
cd "$(dirname "$0")"
mkdir -p .sandbox/test-profile
testdir=$(mktemp -d "$PWD/.sandbox/run.XXXXXX")
vault="$testdir/vault"
plugin="$vault/.obsidian/plugins/destiny-writing-desk"
mkdir -p "$plugin"
cp styles.css manifest.json "$plugin/"
cat main.js smoke.js > "$plugin/main.js"
echo '["destiny-writing-desk"]' > "$vault/.obsidian/community-plugins.json"
printf '{"vaults":{"dededede01234567":{"path":"%s","ts":%s000,"open":true}},"frame":"custom"}' "$vault" "$(date +%s)" > .sandbox/test-profile/obsidian.json
echo "$vault" > .sandbox/latest
echo "$vault/report.json"
touch "$vault/.obsidian/test-once"
if [ "${1:-}" = "--project" ]; then
  mkdir -p "$vault/10Destiney" "$vault/10Destiney/物品"
  touch "$vault/10Destiney/第3章.md" "$vault/10Destiney/物品/道具.md"
  echo '{"projectFolder":"10Destiney"}' > "$plugin/data.json"
fi
