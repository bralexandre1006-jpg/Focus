(function () {
  if (localStorage.getItem('demo')) return;
  var days = {}, p = function (n) { return String(n).padStart(2, '0'); };
  for (var i = 0; i < 30; i++) {
    var d = new Date(); d.setDate(d.getDate() - i);
    days[d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())] = {
      steps: 5200 + (i * 1373) % 6100, ss: 5200 + (i * 1373) % 6100, weight: Math.round((76 + i * 0.06 + (i % 3) * 0.15) * 10) / 10, meals: []
    };
  }
  localStorage.setItem('demo', '1');
  localStorage.setItem('focus.v1', JSON.stringify({ v: 2, onboarded: true, days: days, workouts: [], routines: [], settings: { recap: false, accent: 'bleu' } }));
  location.reload();
})();
