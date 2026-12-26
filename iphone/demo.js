(function () {
  var log = function () { console.log('[visite] ' + [].slice.call(arguments).join(' ')); };
  addEventListener('error', function (e) { log('ERREUR', e.message, e.filename, e.lineno); });
  addEventListener('unhandledrejection', function (e) { log('REJET', e.reason && (e.reason.message || e.reason)); });
  // Une page toutes les 5 s, à partir de 8 s
  var pages = ['meals', 'stats', 'history', 'glog', 'routines', 'exlib', 'gstats', 'settings', 'today'];
  addEventListener('load', function () {
    var S = Capacitor.Plugins.StepCounter;
    log('modules', Object.keys(Capacitor.Plugins).join(','));
    log('zones', innerWidth + 'x' + innerHeight, 'haut', getComputedStyle(document.documentElement).getPropertyValue('--st'));
    if (S) S.isAvailable().then(function (r) { log('capteur', JSON.stringify(r)); return S.getDailySteps({ days: 3 }); }).then(function (r) { log('pas', JSON.stringify(r)); });
    if (Capacitor.Plugins.Health) Capacitor.Plugins.Health.status().then(function (r) { log('sante', JSON.stringify(r)); });
    pages.forEach(function (g, i) { setTimeout(function () { var b = document.querySelector('[data-go=' + g + ']'); if (b) b.click(); log('page', g, !!b); }, 8000 + i * 5000); });
  });
  if (localStorage.getItem('demo')) return;
  var days = {}, p = function (n) { return String(n).padStart(2, '0'); };
  for (var i = 0; i < 30; i++) {
    var d = new Date(); d.setDate(d.getDate() - i);
    days[d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())] = {
      steps: 5200 + (i * 1373) % 6100, ss: 5200 + (i * 1373) % 6100, weight: Math.round((76 + i * 0.06 + (i % 3) * 0.15) * 10) / 10, meals: []
    };
  }
  var n = Date.now(), T = [
    ['Push', [['Développé incliné', 'Pecs', 28], ['Pecfly', 'Pecs', 50], ['Élévations latérales', 'Épaules', 10]]],
    ['Pull', [['Rowing', 'Dos', 60], ['Tirage vertical', 'Dos', 65], ['Curl biceps', 'Biceps', 14]]],
    ['Jambes', [['Leg extension', 'Quadriceps', 55], ['Leg curl', 'Ischios', 45], ['Crunch', 'Abdos', 30]]]];
  var W = Array.from({ length: 9 }, function (_, j) {
    var t = T[j % 3], s = n - (j * 2 + 1) * 864e5;
    return { id: 'o' + j, name: t[0], start: s, end: s + 36e5, min: 58 + j, ex: t[1].map(function (e) {
      return { name: e[0], cat: e[1], sets: [1, 2, 3].map(function () { return { kg: e[2] - j, reps: 9 }; }) };
    }) };
  });
  localStorage.setItem('demo', '1');
  log('donnees d\'exemple');
  localStorage.setItem('focus.v1', JSON.stringify({ v: 2, onboarded: true, days: days, workouts: W, routines: [], settings: { recap: false, accent: 'bleu' } }));
})();
