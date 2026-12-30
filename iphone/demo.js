// Copie de test seulement : remplit Focus d'exemples, visite chaque page et vérifie la mise en page, les alertes et les vibrations.
(function () {
  var Q = Promise.resolve(), FS = function () { return Capacitor.Plugins.Filesystem; };
  var log = function () { var t = '[visite] ' + [].slice.call(arguments).join(' '); console.log(t);
    Q = Q.then(function () { return FS().appendFile({ path: 'visite.log', data: t + '\n', directory: 'DOCUMENTS', encoding: 'utf8' }); }).catch(function () {}); };
  addEventListener('error', function (e) { log('ERREUR', e.message, e.filename, e.lineno); });
  addEventListener('unhandledrejection', function (e) { log('REJET', e.reason && (e.reason.message || e.reason)); });
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var $ = function (s) { return document.querySelector(s); };
  var click = function (s) { var b = typeof s === 'string' ? $(s) : s; if (!b) throw new Error('introuvable : ' + s); b.click(); };
  // Le script de captures lit « etape », photographie, puis écrit le même texte dans « fait »
  var shot = async function (n) {
    await Q; await FS().writeFile({ path: 'etape', data: n, directory: 'DOCUMENTS', encoding: 'utf8' });
    for (var i = 0; i < 200; i++) {
      await wait(150);
      try { if (String((await FS().readFile({ path: 'fait', directory: 'DOCUMENTS', encoding: 'utf8' })).data).trim() === n) return; } catch (e) {}
    }
    log('photo sautee', n);
  };
  var css = function (v) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;height:env(' + v + ')'; document.body.appendChild(d); var h = d.offsetHeight; d.remove(); return h; };
  // Boutons sous l'encoche ou la barre du bas, textes qui sortent de l'écran
  var audit = function (n) {
    var st = css('safe-area-inset-top'), sb = css('safe-area-inset-bottom'), bad = [], vh = window.visualViewport ? visualViewport.height : innerHeight;
    document.querySelectorAll('button,input,textarea,[role=button],.press,h3,h4,b,span,small,p').forEach(function (e) {
      if (bad.length > 7) return;
      var r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3 || r.bottom <= 0 || r.top >= vh) return;
      var x = r.left + r.width / 2, y = r.top + r.height / 2, T = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, x)), Math.min(vh - 1, Math.max(0, y)));
      if (!T || !(e === T || e.contains(T) || T.contains(e))) return;
      var tap = /^(BUTTON|INPUT|TEXTAREA)$/.test(e.tagName) || e.getAttribute('role') === 'button', own = [].some.call(e.childNodes, function (c) { return c.nodeType === 3 && c.data.trim(); });
      if (!tap && !own) return;
      var id = (e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className.baseVal || e.className).split(' ')[0]) + ' "' + (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 22) + '"';
      var scr = false; for (var q = e.parentElement; q && q !== document.body; q = q.parentElement) { var c = getComputedStyle(q); if (/auto|scroll/.test(c.overflowX) && q.scrollWidth > q.clientWidth + 2) scr = true; }
      if (r.top < st - 1 && r.top > 0) bad.push('encoche ' + id + ' ' + Math.round(r.top));
      if (tap && sb && r.bottom > vh - 6 && r.top < vh - 30 && !scr && vh === innerHeight) bad.push('bas ' + id + ' ' + Math.round(r.bottom));
      if (own && !scr && (r.left < -2 || r.right > innerWidth + 2)) bad.push('cote ' + id + ' ' + Math.round(r.left) + '>' + Math.round(r.right));
      if (own && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).textOverflow !== 'ellipsis') bad.push('texte ' + id + ' ' + e.scrollWidth + '/' + e.clientWidth);
    });
    var s = $('.screen.on'); log('page', n, 'defile=' + (s ? s.scrollHeight - s.clientHeight : '?'), bad.length ? 'A VOIR ' + bad.join(' | ') : 'ok');
  };
  var P = function () { return Capacitor.Plugins; };
  var step = async function (n, f, ms) { try { await f(); await wait(ms || 1500); audit(n); await shot(n); } catch (e) { log('ERREUR', n, e.message || e); } };
  var closeAll = async function () { var T = window.__T; for (var i = 0; i < 4; i++) { var t = T.stack().slice(-1)[0]; if (!t) break; T.closeOv(t); await wait(500); } document.activeElement && document.activeElement.blur(); await wait(300); };

  var natif = async function () {
    var S = P().StepCounter, H = P().Haptics, L = P().LocalNotifications, r;
    log('modules', Object.keys(P()).join(','));
    log('zones', innerWidth + 'x' + innerHeight, 'haut', css('safe-area-inset-top'), 'bas', css('safe-area-inset-bottom'), navigator.userAgent);
    r = await S.isAvailable(); log('capteur', JSON.stringify(r)); r = await S.getDailySteps({ days: 7 }); log('pas', JSON.stringify(r));
    log('sante', JSON.stringify(await P().Health.status()));
    for (var s of ['LIGHT', 'MEDIUM', 'HEAVY']) await H.impact({ style: s }); await H.notification({ type: 'SUCCESS' }); log('vibrations ok');
    for (var x of ['bip', 'cloche', 'gong', 'sifflet', 'arcade', 'systeme', 'vibre']) { await S.restPreview({ sound: x }); await wait(250); } log('sons ok');
    var cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1000; cv.height = 620; g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 620); g.fillStyle = '#000'; g.font = '44px Helvetica';
    [['Valeurs nutritionnelles', '100 g'], ['Énergie', '1540 kJ / 367 kcal'], ['Matières grasses', '6,4 g'], ['dont saturés', '2,1 g'], ['Glucides', '7,3 g'], ['dont sucres', '5,0 g'], ['Protéines', '70 g']].forEach(function (l, i) { g.fillText(l[0], 40, 70 + i * 82); g.fillText(l[1], 560, 70 + i * 82); });
    r = await P().Ocr.recognize({ base64: cv.toDataURL('image/jpeg', 0.9) }); log('lecture photo', JSON.stringify(window.__T.nutriParse(r.lines || [])));
    log('autorisation alertes', JSON.stringify(await L.checkPermissions()));
    await wait(1500); r = (await L.getPending()).notifications; log('alertes prevues', r.length);
    r.forEach(function (n) { log('  alerte', n.title, '/', n.body.replace(/\n/g, ' · '), JSON.stringify(n.schedule || {})); });
  };
  var rest = async function () {
    var S = P().StepCounter, L = P().LocalNotifications, n = function (l) { return l.filter(function (x) { return x.title === 'Repos terminé'; }).length; };
    await L.removeAllDeliveredNotifications();
    await S.restStart({ end: Date.now() + 4000, label: 'Tirage', sound: 'bip' }); log('repos prevu', n((await L.getPending()).notifications));
    await S.restStart({ end: Date.now() + 5000, label: 'Tirage', sound: 'vibre' }); log('repos modifie, prevu', n((await L.getPending()).notifications));
    await S.restStop(); await wait(300); log('repos annule, prevu', n((await L.getPending()).notifications));
    await S.restStart({ end: Date.now() + 3000, label: 'Tirage', sound: 'gong' }); await wait(4500); log('repos sonne app ouverte', n((await L.getDeliveredNotifications()).notifications));
    await L.removeAllDeliveredNotifications(); await S.restStart({ end: Date.now() + 9000, label: 'Tirage', sound: 'cloche' });
    var end = Date.now() + 12000, cache = 0, vu = function () { if (document.hidden) cache++; }; document.addEventListener('visibilitychange', vu);
    await shot('arriere-plan'); while (Date.now() < end || document.hidden) await wait(300); await wait(1500); log('passages en arriere-plan', cache); log('repos sonne app en arriere-plan', n((await L.getDeliveredNotifications()).notifications));
  };
  var ile = async function () {
    await P().StepCounter.restStart({ end: Date.now() + 75000, label: 'Tirage vertical', sound: 'bip' }); await wait(1500);
    await shot('minuteur-ile'); for (var i = 0; i < 50 && !document.hidden; i++) await wait(200); while (document.hidden) await wait(300); await wait(1500); await P().StepCounter.restStop();
  };
  var visite = async function () {
    var T = window.__T, pages = ['meals', 'stats', 'history', 'glog', 'routines', 'exlib', 'gstats', 'settings'];
    await wait(5500);
    try { await natif(); } catch (e) { log('ERREUR natif', e.message || e); }
    await step('01-accueil', function () { T.go('today'); });
    for (var i = 0; i < pages.length; i++) await (function (g) { return step('1' + i + '-' + g, function () { click('[data-go=' + g + ']'); return wait(700).then(function () { if (!$('#s-' + g).classList.contains('on')) throw new Error('page pas ouverte'); }); }, 2000); })(pages[i]);
    T.go('today'); await wait(600);
    await step('20-menu-bilans', function () { click('#rpB'); }, 800); T.rpClose(); await wait(400);
    await step('21-bilan-semaine', function () { T.weekStory(); }, 4500); T.bilanClose(); await wait(500);
    await step('22-bilan-mois', function () { T.monthStory(0); }, 4500); T.bilanClose(); await wait(500);
    await step('23-retro', function () { T.rtOpen(new Date().getFullYear()); }, 2500); T.rtClose(); await wait(500);
    await step('24-calendrier', function () { T.yrOpen(); }, 2500);
    await step('25-calendrier-mois', function () { T.yzOpen(new Date().getMonth()); }, 1800); T.yzClose(); await wait(600); T.yrClose(); await wait(500);
    await step('26-badges', function () { T.openBadges(); }, 2500); await closeAll();
    await step('27-poids', function () { T.wrOpen(); }, 1500); await closeAll();
    T.go('stats'); await wait(1500);
    await step('28-graphique-poids', function () { click('#wExp'); }, 1500); if ($('.wfs-x')) click('.wfs-x'); await wait(500);
    T.go('today'); await wait(600);
    await step('30-ajout', function () { T.openAdd('lunch'); }, 1200);
    await step('31-ajout-aliments', function () { click('#addSeg [data-m=quick]'); }, 900);
    await step('32-ajout-recherche-clavier', function () { $('#qSearch').focus(); }, 1800);
    log('clavier', 'kb=' + document.body.classList.contains('kb'), 'hauteur', innerHeight, Math.round(visualViewport.height));
    document.activeElement.blur(); await wait(700);
    await step('33-aliment-valeurs', function () { click('#nuList .nq'); }, 1800);
    await step('33b-aliment-calories', function () { click('#nuRef'); }, 1800); await closeAll();
    T.go('meals'); await wait(1200);
    await step('34-recette', function () { T.openRecipe('r1'); }, 1500);
    await step('35-ingredient', function () { T.openIng(null); }, 1800); await closeAll();
    await step('36-mes-aliments', function () { click('#accFoods .acc-h'); }, 1200); await closeAll();
    await step('40-seance-lancement', function () { T.startWorkout('A'); }, 1200);
    await step('41-seance', function () {}, 2600);
    await step('42-seance-clavier', function () { var w = $('#woBody .wi'); w.focus(); }, 1800); document.activeElement.blur(); await wait(700);
    await step('43-repos', function () { T.startRest(90, 'Tirage', true); }, 2500); T.stopRest(false);
    T.hideWo(); await wait(500); T.go('today'); await step('44-accueil-seance-en-cours', function () {}, 800);
    await step('45-fin-de-seance', function () { T.showSummary(T.S().workouts.slice(-1)[0]); }, 3500); T.sumClose(); await wait(500);
    T.go('gstats'); await wait(1500);
    await step('46-progression-exercice', function () { T.openExStats(T.exKey('Tirage vertical')); }, 1500); await closeAll();
    T.go('routines'); await wait(900); await step('47-routine', function () { T.openRoutine('A'); }, 1500); await closeAll();
    T.go('exlib'); await wait(2500); await step('48-exercice', function () { T.openEx(window.FOCUS_EXLIB.ex.find(function (x) { return x[4] === 'Dos'; })[0]); }, 2500); await closeAll();
    await step('49-nouveautes', function () { T.openNews(true); }, 1200); await closeAll();
    T.go('settings'); await wait(900);
    await step('50-reglages-bas', function () { var s = $('#s-settings'); s.scrollTop = s.scrollHeight; }, 900);
    try { await P().Filesystem.mkdir({ path: 'Focus', directory: 'DOCUMENTS', recursive: true }); } catch (e) {}
    try { await T.doBackup(true); log('sauvegarde', JSON.stringify(T.S().backup), (await FS().readdir({ path: 'Focus', directory: 'DOCUMENTS' })).files.map(function (f) { return f.name + ' ' + f.size; }).join(',')); } catch (e) { log('ERREUR sauvegarde', e.message); }
    try { await rest(); } catch (e) { log('ERREUR repos', e.message || e); }
    try { await ile(); } catch (e) { log('ERREUR minuteur', e.message || e); }
    T.go('today'); await wait(700); log('FIN'); await shot('fin');
  };
  addEventListener('load', function () { visite().catch(function (e) { log('ERREUR visite', e.message || e); shot('fin'); }); });

  if (localStorage.getItem('demo')) return;
  var days = {}, p = function (n) { return String(n).padStart(2, '0'); }, n = Date.now();
  var meal = function (s, nm, k, a, b, c) { return { id: s + nm, slot: s, name: nm, portions: 1, kcal: k, p: a, c: b, f: c }; };
  for (var i = 0; i < 300; i++) {
    var d = new Date(); d.setDate(d.getDate() - i); var st = 5200 + (i * 1373) % 6100;
    days[d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())] = { steps: st, ss: st, calories: i % 9 === 8 ? 0 : 1650 + (i * 211) % 800,
      weight: i ? Math.round((76 + i * 0.03 + (i % 3) * 0.15) * 10) / 10 : null, workout: i % 2 === 1 || undefined,
      meals: i ? [] : [meal('breakfast', 'Omelette', 363, 29, 2, 26), meal('lunch', 'Pâtes bolognaise', 900, 48, 102, 32), meal('snack', 'Skyr nature', 92, 16, 6, 0)] };
    if (!i) days[Object.keys(days)[0]].calories = 1355;
  }
  var foods = {}; [['Skyr nature', 10, 4, 0.2, 57], ['Lait entier', 3.3, 4.7, 3.6, 64], ['100% Real Whey Protein Chocolat', 70, 7.3, 6.4, 367], ['Poulet', 23, 0, 2, 110], ['Riz cuit', 2.7, 28, 0.3, 130], ['Banane', 1.1, 23, 0.3, 89], ['Avoine', 13, 60, 7, 370], ['Œuf', 12.5, 0.7, 10, 145], ['Beurre de cacahuète', 25, 16, 50, 600], ['Pain complet', 9, 41, 3, 240]].forEach(function (f, i) {
    foods[f[0].toLowerCase()] = { name: f[0], p: f[1], c: f[2], f: f[3], kcal: f[4], last: n - i * 1e6 }; });
  var recipes = [['Shaker', '🥤', 555], ['Omelette', '🍳', 363], ['Pâtes bolognaise', '🍝', 900], ['Tacos poulet', '🌮', 742]].map(function (r, i) {
    return { id: 'r' + i, name: r[0], emoji: r[1], portions: 1, fav: !i, ingredients: [{ name: 'Base', qty: 100, unit: 'g', kcal: r[2], p: 40, c: 50, f: 20 }, { name: 'Lait entier', qty: 200, unit: 'g', kcal: 64, p: 3.3, c: 4.7, f: 3.6 }] }; });
  var E = [
    ['A', 'Séance Haut', [['Tirage vertical', 'Dos', 60], ['Développé couché', 'Pecs', 55], ['Élévations latérales', 'Épaules', 9]]],
    ['B', 'Séance Bas', [['Presse à cuisses', 'Quadriceps', 130], ['Leg curl', 'Ischios', 45], ['Crunch', 'Abdos', 30]]]];
  var W = Array.from({ length: 60 }, function (_, j) {
    var t = E[j % 2], s = n - (j * 2 + 1) * 864e5;
    return { id: 'o' + j, rid: t[0], name: t[1], start: s, end: s + 36e5, min: 58 + j % 9, ex: t[2].map(function (e) {
      return { name: e[0], cat: e[1], sets: [1, 2, 3].map(function () { return { kg: Math.max(4, e[2] - Math.floor(j / 6) * 2.5), reps: 9 - j % 2, done: true }; }) };
    }) };
  });
  var R = E.map(function (t) { return { id: t[0], name: t[1], ex: t[2].map(function (e, i) { return { id: t[0] + i, name: e[0], cat: e[1], sets: 3, repMin: 8, repMax: 12, rest: 90, uni: false, note: '', cfg: '' }; }) }; });
  W.reverse();
  localStorage.setItem('demo', '1');
  localStorage.setItem('focus.v1', JSON.stringify({ v: 2, onboarded: true, days: days, foods: foods, recipes: recipes, workouts: W, routines: R, profile: { name: 'Alex', height: 178, startWeight: 85, targetWeight: 72, stepGoal: 9000, calGoal: 2200, proteinGoal: 150 },
    settings: { recap: false, accent: 'bleu', reminders: [{ time: '08:00', label: 'Pèse-toi', on: true, days: [] }, { time: '18:30', label: 'Séance', on: true, days: [0, 2, 4] }] } }));
})();
