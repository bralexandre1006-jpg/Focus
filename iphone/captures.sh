#!/bin/bash
# Ouvre Focus dans le simulateur, filme une visite de chaque page et la photographie.
set -u
APP="$1"; OUT="$2"; ID=com.alexandre.focus; mkdir -p "$OUT"
DEV=$(xcrun simctl list devices available | grep -E '^ +iPhone' | grep -vE 'Air|Max|Plus|SE|e \(' | tail -1 | grep -oE '[0-9A-F-]{36}')
echo "Simulateur : $(xcrun simctl list devices | grep "$DEV")"
xcrun simctl boot "$DEV"; xcrun simctl bootstatus "$DEV" -b
xcrun simctl install "$DEV" "$APP" || exit 1
xcrun simctl launch "$DEV" $ID || exit 1
sleep 25; xcrun simctl io "$DEV" screenshot "$OUT/00-premier-lancement.png"
xcrun simctl terminate "$DEV" $ID; xcrun simctl uninstall "$DEV" $ID

# Copie de test : mêmes fichiers, avec les données d'exemple et la visite dans la page
rm -rf demo && mkdir demo && cp -R "$APP" demo/App.app
python3 - "$(dirname "$0")/demo.js" demo/App.app/public/index.html <<'PY'
import sys
js, p = open(sys.argv[1], encoding='utf8').read(), sys.argv[2]
s = open(p, encoding='utf8').read()
assert '<head>' in s
open(p, 'w', encoding='utf8').write(s.replace('<head>', '<head><meta charset="utf-8"><script>' + js + '</script>', 1))
PY
xcrun simctl install "$DEV" demo/App.app || exit 1
xcrun simctl status_bar "$DEV" override --time 9:41 --batteryState charged --batteryLevel 100
xcrun simctl io "$DEV" recordVideo --codec h264 --force "$OUT/visite.mp4" & REC=$!
sleep 4
xcrun simctl launch --stdout="$PWD/$OUT/console.txt" --stderr="$PWD/$OUT/console-err.txt" "$DEV" $ID -captures
for i in $(seq 1 16); do sleep 4; xcrun simctl io "$DEV" screenshot "$OUT/$(printf %02d "$i")-visite.png" 2>/dev/null; done
kill -INT $REC; wait $REC
grep -h '\[visite\]' "$OUT"/console*.txt | cut -c1-400
xcrun simctl spawn "$DEV" launchctl list | grep -q $ID || { echo "Focus s'est fermé tout seul"; exit 1; }
