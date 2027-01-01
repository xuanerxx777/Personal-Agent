#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-}" != "--reuse-service" ]]; then
    bash desktop/freeze.sh
fi
app="dist/AI 玩意儿.app"
resources="$app/Contents/Resources"
core="$resources/BriefService/_internal"
model=translate-en_zh-1_9
mkdir -p "$app/Contents/MacOS" "$resources" build/AppIcon.iconset
swiftc -swift-version 5 -O desktop/main.swift desktop/MorningMenu.swift desktop/MorningSchedule.swift -o "$app/Contents/MacOS/AIWanier"
swift desktop/icon.swift build/AppIcon.iconset
iconutil -c icns build/AppIcon.iconset -o "$resources/AppIcon.icns"
sed "s/__APP_VERSION__/$(cat VERSION)/" desktop/Info.plist > "$app/Contents/Info.plist"
# Sync only the runtime. Never bundle user databases, environment files or logs.
rsync -a --delete build/frozen/BriefService/ "$resources/BriefService/"
ditto static "$core/static"
mkdir -p "$core/$model/model"
for asset in model/model.bin model/config.json model/shared_vocabulary.json sentencepiece.model README.md; do
    cp "${DATA_DIR:-data}/$model/$asset" "$core/$model/$asset"
done
cp LICENSE "$resources/"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
echo "$app"
