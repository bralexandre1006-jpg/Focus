"""Copie de test : ajoute demo.js et l'accès aux pages dans index.html. Usage : demo.py index.html"""
import os, sys

NAMES = 'go openOv closeOv weekStory monthStory bilanClose rtOpen rtClose rpClose yrOpen yrClose yzOpen yzClose openBadges wrOpen openAdd openRecipe openIng startWorkout hideWo startRest stopRest showSummary sumClose openExStats exKey openRoutine openNews openEx nutriParse doBackup'.split()
p = sys.argv[1]
s = open(p, encoding='utf8').read()
js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'demo.js'), encoding='utf8').read()
end = '})();\n</script>\n</body>'
if s.count('<head>') != 1 or s.count(end) != 1:
    sys.exit('demo.py : repères introuvables')
s = s.replace(end, 'window.__T = { ' + ', '.join(NAMES) + ', stack: () => stack, S: () => S };\n' + end)
open(p, 'w', encoding='utf8').write(s.replace('<head>', '<head><meta charset="utf-8"><script>' + js + '</script>'))
