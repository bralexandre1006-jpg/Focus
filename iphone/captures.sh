#!/bin/bash
# Ouvre Focus dans le simulateur, visite chaque page (demo.js), la photographie et relève les erreurs.
set -u
APP="$1"; OUT="$2"; ID=com.alexandre.focus; HERE="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$OUT"
list() { xcrun simctl list devices available | grep -E '^ +iPhone'; }
uuid() { grep -oE '[0-9A-F-]{36}' | tail -1; }
BIG=$(list | grep -vE 'Air|Max|Plus|SE|e \(' | uuid)
RT=$(xcrun simctl list runtimes | grep -oE 'com.apple.CoreSimulator.SimRuntime.iOS-[0-9-]+' | tail -1)
SMALL=$(xcrun simctl create 'Petit iPhone' com.apple.CoreSimulator.SimDeviceType.iPhone-SE-3rd-generation "$RT" || list | grep -E 'e \(' | uuid)
xcrun simctl list devices | grep -E "$BIG|$SMALL"

# Copie de test : mêmes fichiers, avec les données d'exemple et la visite dans la page
rm -rf demo && mkdir demo && cp -R "$APP" demo/App.app
python3 "$HERE/demo.py" demo/App.app/public/index.html || exit 1

visite() { # appareil, dossier, film
  local DEV="$1" DIR="$2" REC="" DOC E="" LAST="" T0
  mkdir -p "$DIR"
  xcrun simctl boot "$DEV"; xcrun simctl bootstatus "$DEV" -b > /dev/null
  xcrun simctl install "$DEV" "$APP" || return 1
  xcrun simctl launch "$DEV" $ID || return 1
  sleep 25; xcrun simctl io "$DEV" screenshot "$DIR/00-premier-lancement.png" 2> /dev/null
  xcrun simctl terminate "$DEV" $ID; xcrun simctl uninstall "$DEV" $ID
  xcrun simctl install "$DEV" demo/App.app || return 1
  xcrun simctl status_bar "$DEV" override --time 9:41 --batteryState charged --batteryLevel 100
  DOC="$(xcrun simctl get_app_container "$DEV" $ID data)/Documents"; mkdir -p "$DOC"
  if [ "$3" = film ]; then xcrun simctl io "$DEV" recordVideo --codec h264 --force "$DIR/visite.mp4" & REC=$!; sleep 3; fi
  xcrun simctl launch "$DEV" $ID -captures
  T0=$SECONDS
  while [ "$E" != fin ] && [ $((SECONDS - T0)) -lt 720 ]; do
    sleep 0.2; E=$(cat "$DOC/etape" 2> /dev/null)
    if [ -n "$E" ] && [ "$E" != "$LAST" ]; then
      LAST="$E"
      xcrun simctl io "$DEV" screenshot "$DIR/$E.png" > /dev/null 2>&1
      printf %s "$E" > "$DOC/fait"
      if [ "$E" = arriere-plan ] || [ "$E" = minuteur-ile ]; then
        xcrun simctl launch "$DEV" com.apple.Preferences > /dev/null; if [ "$E" = minuteur-ile ]; then sleep 9; else sleep 11; fi
        xcrun simctl io "$DEV" screenshot "$DIR/$E.png" > /dev/null 2>&1
        xcrun simctl launch "$DEV" $ID > /dev/null
      fi
    fi
  done
  if [ -n "$REC" ]; then kill -INT $REC; wait $REC; fi
  echo "===== $DIR"; cp "$DOC/visite.log" "$DIR/visite.log"; cat "$DIR/visite.log" "$DOC/minuteur.log"; cp -R "$DOC/widgets" "$DIR/" 2> /dev/null
  xcrun simctl spawn "$DEV" launchctl list | grep -q $ID || { echo "Focus s'est fermé tout seul"; return 1; }
  xcrun simctl shutdown "$DEV"
  [ "$E" = fin ] || { echo "Visite pas terminée, arrêt à : $LAST"; return 1; }
}
visite "$BIG" "$OUT" film; A=$?
visite "$SMALL" "$OUT/petit" photo; B=$?
! grep -hE 'ERREUR|REJET' "$OUT/visite.log" "$OUT/petit/visite.log" && [ $A = 0 ] && [ $B = 0 ]
