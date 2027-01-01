#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
.venv/bin/python -m PyInstaller --noconfirm --onedir --name BriefService \
  --specpath build --workpath build/service --distpath build/frozen --paths "$PWD" \
  --collect-submodules app --collect-data app --hidden-import feedparser \
  --hidden-import sentencepiece --collect-all ctranslate2 --copy-metadata langgraph \
  --add-data "$PWD/VERSION:." --add-data "$PWD/config/crawl_policy.yaml:config" \
  --add-data "$PWD/intents/exemplars.yaml:intents" desktop/server.py
