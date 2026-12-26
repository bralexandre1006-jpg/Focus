#!/bin/bash
# Ouvre Focus dans le simulateur et photographie chaque page.
set -u
APP="$1"; OUT="$2"; mkdir -p "$OUT"
DEV=$(xcrun simctl list devices available | grep -E '^ +iPhone' | grep -vE 'Air|Max|Plus|SE|e \(' | tail -1 | grep -oE '[0-9A-F-]{36}')
echo "Simulateur : $(xcrun simctl list devices | grep "$DEV")"
xcrun simctl boot "$DEV"; xcrun simctl bootstatus "$DEV" -b
xcrun simctl install "$DEV" "$APP" || exit 1
xcrun simctl launch "$DEV" com.alexandre.focus || exit 1
sleep 12; xcrun simctl io "$DEV" screenshot "$OUT/00-premier-lancement.png"
SEED="$(cat "$(dirname "$0")/demo.js")"
xcrun simctl terminate "$DEV" com.alexandre.focus
SIMCTL_CHILD_FOCUS_JS="$SEED" xcrun simctl launch "$DEV" com.alexandre.focus
sleep 20
i=1
for P in today meals stats history glog routines exlib gstats settings; do
  xcrun simctl terminate "$DEV" com.alexandre.focus
  SIMCTL_CHILD_FOCUS_JS="var b=document.querySelector('[data-go=$P]');b&&b.click()" xcrun simctl launch "$DEV" com.alexandre.focus
  sleep 13; xcrun simctl io "$DEV" screenshot "$OUT/0$i-$P.png"; i=$((i+1))
done
# Visite filmée : lancement puis pages l'une après l'autre
xcrun simctl terminate "$DEV" com.alexandre.focus
xcrun simctl io "$DEV" recordVideo --codec h264 --force "$OUT/visite.mp4" & REC=$!
sleep 3
SIMCTL_CHILD_FOCUS_JS="['meals','stats','history','glog','routines','exlib','gstats','settings','today'].forEach(function(g,i){setTimeout(function(){var b=document.querySelector('[data-go='+g+']');b&&b.click()},i*3000)})" xcrun simctl launch "$DEV" com.alexandre.focus
sleep 40; kill -INT $REC; wait $REC
xcrun simctl spawn "$DEV" log show --last 4m --predicate 'process == "App"' --style compact 2>/dev/null | grep -iE 'error|fatal|exception|⚡️' | head -80 > "$OUT/journal.txt"
xcrun simctl spawn "$DEV" launchctl list | grep -q com.alexandre.focus || { echo "Focus s'est fermé tout seul"; exit 1; }
