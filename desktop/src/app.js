const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let DATA = null, STATUS = 'nocode', CFG = { widgets: {} }, PAGE = 'home', unsub = () => {};
const ST = { showV: (() => { try { return localStorage.getItem('focus.showV') !== '0'; } catch (e) { return true; } })(), hw: 0, hc: null, hm: 'steps', gvm: 'week', oldEx: false, trend: 30, steps: { m: 'week', o: 0, sel: null }, food: { m: 'week', o: 0, sel: null }, wr: 90, cal: 0, csel: null, wsel: 0, ex: '' };
const WL = [['steps', 'Pas du jour', 'var(--acc)'], ['kcal', 'Calories', 'var(--cal)'], ['weight', 'Poids', 'var(--wgt)'], ['week', 'Semaine', '#7C8CFF'], ['streak', 'Série', '#FF8A3D'], ['all', 'Tableau de bord', '#B88CFF'], ['clock', 'Horloge', '#FFFFFF'], ['weather', 'Météo', '#5AB8FF']];
const SLOTS = { breakfast: 'Petit-déj', lunch: 'Midi', dinner: 'Soir', snack: 'Collations' }, SLOTC = { breakfast: '#FFC44A', lunch: '#FF8A4C', dinner: '#B88CFF', snack: '#FF7AB8' };
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
const dayLbl = k => parseKey(k).toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', '');
const dShort = k => parseKey(k).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' }).replace('.', '');
const dLong = k => { const s = parseKey(k).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
const kG = (d, k) => d.goals.kcal + Math.max(0, Math.round(((D(d, k).steps || 0) - d.goals.steps) * (d.goals.kpp || 0)));
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sum = a => a.reduce((x, y) => x + y, 0);
const mavg = (a, n = 7) => a.map((_, i) => { const w = a.slice(Math.max(0, i - n + 1), i + 1).filter(x => x); return w.length ? avg(w) : null; });
const trend = (a, b, inv) => { if (!b) return ''; const v = (a - b) / b * 100, good = inv ? v <= 0 : v >= 0; return `<span class="${good ? 'up' : 'dn'}">${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))} %</span>`; };
const lastN = n => Array.from({ length: n }, (_, i) => addDays(today(), i - n + 1));
const monday = k => { const d = parseKey(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return key(d); };
const vol = w => sum((w.ex || []).map(e => sum((e[2] || []).map(s => s[0] * s[1]))));
const nsets = w => w.s || sum((w.ex || []).map(e => (e[2] || []).length));
const wVol = w => w.v || vol(w);
const PAL = ['#B88CFF', '#5AB8FF', '#FF7AB8', '#4FE3D0', '#FFC44A', '#FF8A4C', '#7BE07E', '#7C8CFF', '#FF5C8A'];
const catColor = c => { let h = 0; for (const ch of String(c)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
const ARR = d => `<svg viewBox="0 0 24 24"><path d="${d ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'}"/></svg>`;

/* périodes : semaine, mois, année (barres par mois) */
function period(m, o) {
  const t = parseKey(today());
  if (m === 'week') { const a = parseKey(monday(today())); a.setDate(a.getDate() - o * 7); const ks = Array.from({ length: 7 }, (_, i) => { const x = new Date(a); x.setDate(a.getDate() + i); return key(x); });
    return { ks, buckets: ks.map(k => [k]), labels: ks.map(k => dayLbl(k).toUpperCase()), title: o === 0 ? 'Cette semaine' : o === 1 ? 'Semaine passée' : `${dShort(ks[0])} – ${dShort(ks[6])}` }; }
  if (m === 'month') { const a = new Date(t.getFullYear(), t.getMonth() - o, 1), n = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate();
    const ks = Array.from({ length: n }, (_, i) => key(new Date(a.getFullYear(), a.getMonth(), i + 1)));
    return { ks, buckets: ks.map(k => [k]), labels: ks.map((k, i) => (i + 1) % 5 === 1 || i === n - 1 ? String(i + 1) : ''), title: `${MOIS[a.getMonth()]} ${a.getFullYear()}`.replace(/^./, c => c.toUpperCase()) }; }
  const y = t.getFullYear() - o, buckets = Array.from({ length: 12 }, (_, mo) => { const n = new Date(y, mo + 1, 0).getDate(); return Array.from({ length: n }, (_, i) => key(new Date(y, mo, i + 1))); });
  return { ks: buckets.flat(), buckets, labels: MOIS.map(x => x.replace('.', '')), title: String(y), year: true };
}
const pnav = (id, s) => `<div class="pnav"><div class="seg" data-pm="${id}">${[['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']].map(([k, l]) => `<button data-m="${k}" class="${s.m === k ? 'on' : ''}">${l}</button>`).join('')}</div>
  <button class="arr" data-po="${id}" data-d="1">${ARR(0)}</button><b>${period(s.m, s.o).title}</b><button class="arr" data-po="${id}" data-d="-1" ${s.o ? '' : 'disabled'}>${ARR(1)}</button></div>`;

/* graphiques dessinés à la taille réelle du cadre */
const CH = {};
const nice = mx => { const raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; return { st, max: Math.ceil(mx / st) * st || st }; };
const kfmt = v => v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (Math.round(v / 100) / 10).toString().replace('.', ',') + 'k' : String(Math.round(v * 10) / 10).replace('.', ',');
function bars(el, o) {
  const W = el.clientWidth, H = el.clientHeight, pb = 20, pt = 10, pl = o.axis === false ? 0 : 38, h = H - pb - pt, n = o.vals.length; if (W < 40 || h < 20) return;
  const tot = o.vals.map(v => Array.isArray(v) ? sum(v) : v), { st, max: mx } = nice(Math.max(o.goal || 0, ...tot, ...(o.line || []).filter(x => x != null), 1) * 1.05);
  const cw = W - pl, step = cw / n, bw = Math.max(3, Math.min(36, step * .62)), Y = v => pt + h - v / mx * h;
  let s = `<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="g${o.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>`;
  if (pl) for (let v = 0; v <= mx + 1e-9; v += st) { const y = Y(v); s += `<line class="gl" x1="${pl}" x2="${W}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 3}" text-anchor="end">${kfmt(v)}</text>`; }
  o.vals.forEach((v, i) => { const x = pl + i * step + (step - bw) / 2, hi = o.sel === i || (o.sel == null && o.hi && o.hi(i)), r = Math.min(bw / 2, 9);
    if (Array.isArray(v)) { let y = pt + h; const top = v.map((z, j) => z > 0 ? j : -1).filter(j => j >= 0).pop();
      v.forEach((p, j) => { const bh = p / mx * h; if (bh <= 0) return; y -= bh; s += `<path d="${j === top ? `M${x},${y + bh}V${y + Math.min(r, bh)}Q${x},${y} ${x + Math.min(r, bw / 2)},${y}H${x + bw - Math.min(r, bw / 2)}Q${x + bw},${y} ${x + bw},${y + Math.min(r, bh)}V${y + bh}Z` : `M${x},${y}h${bw}v${bh}h${-bw}Z`}" style="fill:${o.colors[j]}" opacity="${o.sel == null || hi ? 1 : .4}"/>`; }); }
    else { const bh = Math.max(v ? 4 : 2, v / mx * h), y = pt + h - bh;
      s += `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="${Math.min(r, bh / 2)}" fill="${hi ? `url(#g${o.id})` : o.goal && v >= o.goal ? 'color-mix(in srgb,var(--acc) 42%,#26262B)' : o.dim ? '#26262B' : 'color-mix(in srgb,var(--acc) 22%,#26262B)'}"/>`;
      if (v && (o.allv || (o.vlab && hi))) s += `<text x="${x + bw / 2}" y="${y - 6}" text-anchor="middle" style="fill:${hi ? 'var(--txt)' : 'var(--mut)'};font-size:${o.allv && n > 14 ? 8.5 : 10}px">${kfmt(v)}</text>`; }
    s += `<rect x="${pl + i * step}" y="0" width="${step}" height="${H}" fill="transparent" data-i="${i}" data-t="${o.tip(i)}" style="cursor:${o.pick ? 'pointer' : 'default'}"/>`;
    if (o.labels[i]) s += `<text x="${x + bw / 2}" y="${H - 5}" text-anchor="middle">${o.labels[i]}</text>`; });
  if (o.line) { const pts = o.line.map((v, i) => v == null ? null : [pl + i * step + step / 2, Y(v)]).filter(Boolean); if (pts.length > 1) s += `<path d="${smooth(pts)}" stroke="${o.lineC || 'var(--txt)'}" stroke-width="2.2" fill="none" opacity=".9" pointer-events="none"/>`; }
  if (o.goal) { const y = Y(o.goal); s += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="${o.goalC || 'var(--acc)'}" stroke-opacity=".6" stroke-dasharray="4 5" pointer-events="none"/>`; }
  if (o.avgLine) { const y = Y(o.avgLine); s += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="var(--txt)" stroke-opacity=".35" stroke-dasharray="2 4" pointer-events="none"/><text x="${pl + 4}" y="${y - 5}" text-anchor="start" style="fill:var(--mut)">moy. ${kfmt(o.avgLine)}</text>`; }
  el.innerHTML = s + '</svg>';
  if (o.pick) el.onclick = e => { const i = e.target.dataset.i; if (i != null) o.pick(+i); };
}

function smooth(p) { if (p.length < 2) return ''; let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c, t = .18;
    d += ` C${b[0] + (c[0] - a[0]) * t},${b[1] + (c[1] - a[1]) * t} ${c[0] - (e[0] - b[0]) * t},${c[1] - (e[1] - b[1]) * t} ${c[0]},${c[1]}`; } return d; }
function lines(el, o) {
  const W = el.clientWidth, H = el.clientHeight, pb = 20, pt = 10, h = H - pb - pt, n = o.labels.length, pl = o.axis ? 38 : 0; if (W < 40 || h < 20) return;
  let s = `<svg viewBox="0 0 ${W} ${H}"><defs>`;
  o.series.forEach((se, j) => { s += `<linearGradient id="l${o.id}${j}" x1="0" x2="1"><stop offset="0" stop-color="${se.c[0]}"/><stop offset="1" stop-color="${se.c[1]}"/></linearGradient><linearGradient id="a${o.id}${j}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.c[1]}" stop-opacity=".25"/><stop offset="1" stop-color="${se.c[1]}" stop-opacity="0"/></linearGradient><filter id="f${o.id}${j}" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="3.5"/></filter>`; });
  s += '</defs>';
  const X = i => n < 2 ? pl + (W - pl) / 2 : pl + 6 + i / (n - 1) * (W - pl - 12);
  o.series.forEach((se, j) => { const ok = se.vals.filter(x => x != null); if (ok.length < 2) return;
    let mn = Math.min(...ok, se.target ?? Infinity), mx = Math.max(...ok, se.target ?? -Infinity);
    if (o.axis) { const span = (mx - mn) || 1, st = nice(span).st; mn = Math.floor((mn - span * .08) / st) * st; mx = Math.ceil((mx + span * .08) / st) * st;
      if (j === 0) for (let v = mn; v <= mx + 1e-9; v += st) { const y = pt + (1 - (v - mn) / (mx - mn)) * h; s += `<line class="gl" x1="${pl}" x2="${W}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 3}" text-anchor="end">${kfmt(v)}</text>`; } }
    else { const pad = (mx - mn) * .12 || 1; mn -= pad; mx += pad; if (j === 0) for (let g = 0; g <= 3; g++) { const y = pt + g * h / 3; s += `<line class="gl" x1="0" x2="${W}" y1="${y}" y2="${y}"/>`; } }
    const Y = v => pt + (1 - (v - mn) / (mx - mn)) * h, pts = se.vals.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean), d = smooth(pts);
    if (o.area) s += `<path d="${d} L${pts.at(-1)[0]},${pt + h} L${pts[0][0]},${pt + h} Z" fill="url(#a${o.id}${j})"/>`;
    s += `<path d="${d}" stroke="url(#l${o.id}${j})" stroke-width="4" opacity=".5" filter="url(#f${o.id}${j})"/><path d="${d}" stroke="url(#l${o.id}${j})" stroke-width="2.4"/>`;
    if (se.target != null) { const y = Y(se.target); s += `<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="${se.c[1]}" stroke-opacity=".55" stroke-dasharray="4 5"/><text x="${W - 4}" y="${y - 5}" text-anchor="end" style="fill:${se.c[1]}">objectif ${f1(se.target)}</text>`; }
    if (o.vlab && j === 0) { const vv = se.vals.filter(x => x != null), k = Math.max(1, Math.ceil(pts.length / 12)), keep = new Set(); let nx = Infinity;
      for (let i = pts.length - 1; i >= 0; i--) { if (i % k && i !== pts.length - 1) continue; if (nx - pts[i][0] < 46) continue; keep.add(i); nx = pts[i][0]; }
      pts.forEach((pp, i) => { if (!keep.has(i)) return; s += `<line x1="${pp[0]}" x2="${pp[0]}" y1="${pt}" y2="${pt + h}" stroke="rgba(255,255,255,.08)" stroke-dasharray="3 4"/><text x="${pp[0] + (i === 0 ? -2 : i === pts.length - 1 ? -2 : 0)}" y="${(() => { const nb = [pts[i - 1], pts[i + 1]].filter(Boolean), ay = nb.reduce((t, q) => t + q[1], 0) / (nb.length || 1); return nb.length && ay < pp[1] - 1 ? pp[1] + 19 : pp[1] - 12; })()}" text-anchor="${i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle'}" class="vlab" style="fill:${se.c[1]}">${o.vlab(vv[i])}</text>`; }); }
    if (se.dots) pts.forEach((p, i) => s += o.sel === i ? `<circle cx="${p[0]}" cy="${p[1]}" r="9" fill="${se.c[1]}" opacity=".25"/><circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#fff" stroke="${se.c[1]}" stroke-width="2.5" style="stroke:${se.c[1]}"/>` : `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${se.c[1]}"/>`); });
  const ev = Math.ceil(n / Math.max(2, Math.floor((W - pl) / 70)));
  o.labels.forEach((l, i) => { if (i % ev === 0 || (i === n - 1 && (n - 1) % ev > ev / 2)) s += `<text x="${X(i)}" y="${H - 5}" text-anchor="${i === n - 1 ? 'end' : i === 0 && !pl ? 'start' : 'middle'}">${l}</text>`;
    s += `<rect x="${X(i) - (W - pl) / n / 2}" y="0" width="${(W - pl) / n}" height="${H}" fill="transparent" data-i="${i}" ${o.pick ? 'style="cursor:pointer"' : `data-t="${o.tip(i)}"`}/>`; });
  el.innerHTML = s + '</svg>';
  if (o.pick) el.onclick = e => { const i = e.target.dataset.i; if (i != null) o.pick(+i); };
}

const ring = (v, c, sz = 110, sw = 10) => { const r = (sz - sw) / 2, C = 2 * Math.PI * r;
  return `<svg viewBox="0 0 ${sz} ${sz}"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" stroke="rgba(255,255,255,.07)" stroke-width="${sw}"/><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" stroke="${c}" stroke-width="${sw}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - Math.min(1, Math.max(0, v)))}"/></svg>`; };
const donut = (parts, sz = 110, sw = 14) => { const r = (sz - sw) / 2, C = 2 * Math.PI * r, t = sum(parts.map(p => p[0])) || 1; let off = 0;
  return `<svg viewBox="0 0 ${sz} ${sz}" style="width:${sz}px;height:${sz}px;transform:rotate(-90deg);flex-shrink:0"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" stroke="rgba(255,255,255,.06)" stroke-width="${sw}"/>${parts.map(([v, c]) => { const l = v / t * C, el = `<circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" stroke="${c}" stroke-width="${sw}" stroke-dasharray="${Math.max(0, l - 2)} ${C}" stroke-dashoffset="${-off}"/>`; off += l; return el; }).join('')}</svg>`; };

/* détail d'un jour (réutilisé partout) */
function dayDetail(d, k, noMeals) {
  const x = D(d, k), G = d.goals, ms = noMeals ? [] : (d.ml && d.ml[k]) || (k === today() ? (d.meals || []).map(m => [m.s, m.n, m.k, m.p, m.c, m.f]) : null);
  const wos = (d.wos || []).filter(w => key(new Date(w.t)) === k), w = x.weight, pw = (() => { const a = Object.keys(d.days || {}).filter(z => z < k && d.days[z][2]).sort(); return a.length ? d.days[a.at(-1)][2] : null; })();
  const mb = (l, v, g, c) => `<div class="mb"><span>${l}</span><i><s style="width:${Math.min(100, v / (g || 1) * 100)}%;background:${c}"></s></i><b class="num">${v || 0} g</b></div>`;
  return `<div class="dt">${dLong(k)}</div>
  <div class="dhero"><div class="ring" style="width:92px;height:92px">${ring(x.steps / G.steps, 'var(--acc)', 92, 9)}<b class="num" style="font-size:15px">${Math.round(x.steps / G.steps * 100)} %</b></div>
    <div style="flex:1;min-width:0"><small>Pas</small><b class="num big" style="font-size:28px">${fmt(x.steps)}</b><div class="sub" style="margin-top:2px">${x.steps >= G.steps ? '<span class="up">Objectif atteint</span>' : `${fmt(G.steps - x.steps)} pas sous l'objectif`} · ${f1(x.steps * .00075)} km</div></div></div>
  <div class="kv" style="margin-top:10px"><div style="--c:var(--cal)"><small>Calories</small><b class="num">${x.kcal ? fmt(x.kcal) : '—'}</b><span class="pbar" style="display:block;margin-top:6px"><i style="width:${Math.min(100, x.kcal / kG(d, k) * 100)}%;background:linear-gradient(90deg,#FFC44A,#FF6B4A)"></i></span></div>
    <div><small>Poids</small><b class="num">${w ? f1(w) + ' kg' : '—'}</b>${w && pw ? ` <span class="${w - pw > 0 ? 'dn' : 'up'}" style="font-size:12px">${w - pw > 0 ? '+' : w < pw ? '−' : '±'}${f1(Math.abs(w - pw))}</span>` : ''}</div></div>
  ${x.kcal ? `<div class="mbs">${mb('Protéines', x.p, G.protein || 100, 'var(--pro)')}${mb('Glucides', x.c, G.kcal * .45 / 4, 'var(--carb)')}${mb('Lipides', x.f, G.kcal * .3 / 9, 'var(--fat)')}</div>` : ''}
  ${x.off ? '<div style="margin-top:10px"><span class="tag">Jour off</span></div>' : ''}
  ${wos.length ? `<div class="slot">Séance</div>${wos.map(w => `<div class="meal" style="--c:#7896FF"><i><svg viewBox="0 0 24 24" style="width:15px;height:15px"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg></i><div><b>${esc(w.n)}</b><small>${w.m} min · ${nsets(w)} séries</small></div><div class="k"><b class="num">${fmt(wVol(w))}</b><small>kg</small></div></div>`).join('')}` : x.wo === 0 ? '<div class="slot">Séance</div><span class="tag no">Manquée</span>' : ''}
  ${ms && ms.length ? `<div class="slot">Repas · ${fmt(sum(ms.map(m => m[2])))} kcal</div>${Object.entries(SLOTS).map(([s, l]) => { const a = ms.filter(m => m[0] === s), c = SLOTC[s]; return a.map(m => `<div class="meal" style="--c:${c}"><i>${l.slice(0, 2)}</i><div><b>${esc(m[1])}</b><small>${l} · P ${m[3]} · G ${m[4]} · L ${m[5]}</small></div><div class="k"><b class="num">${fmt(m[2])}</b><small>kcal</small></div></div>`).join(''); }).join('')}` : ms === null && x.kcal ? '<div class="sub">Détail des repas disponible sur les 60 derniers jours.</div>' : ''}`;
}

/* pages */
function pHome(d) {
  const G = d.goals, T = today(), t = D(d, T), y = D(d, addDays(T, -1)), lw = lastWeight(d), wk = lastN(7), rng = lastN(ST.trend);
  const mac = (l, v, g, c) => `<div><b class="num">${fmt(v)} g</b><small>${l}</small><i><s style="width:${Math.min(100, v / (g || 1) * 100)}%;background:${c}"></s></i></div>`;
  const wd = lw && G.start ? lw - G.start : null, wp = G.start && G.target && lw ? Math.max(0, Math.min(1, (G.start - lw) / (G.start - G.target))) : 0;
  CH.hw = el => bars(el, { id: 'hw', allv: ST.showV, vals: wk.map(k => D(d, k).steps), labels: wk.map(k => dayLbl(k).toUpperCase()), goal: G.steps, hi: i => i === 6, tip: i => `${dShort(wk[i])} · <b>${fmt(D(d, wk[i]).steps)}</b> pas`, pick: i => { ST.csel = wk[i]; ST.hw = 0; go('hist'); } });
  const tm = ST.tm || 'steps', TM = { steps: ['Pas', 'steps', G.steps, 'var(--acc)', v => fmt(v) + ' pas'], kcal: ['Calories', 'kcal', G.kcal, 'var(--cal)', v => fmt(v) + ' kcal'], weight: ['Poids', 'weight', G.target, 'var(--wgt)', v => f1(v) + ' kg'] }[tm];
  const grp = ST.trend > 90, buck = grp ? (() => { const o = []; rng.forEach(k => { const w = monday(k); if (!o.length || o.at(-1).w !== w) o.push({ w, ks: [] }); o.at(-1).ks.push(k); }); return o; })() : rng.map(k => ({ w: k, ks: [k] }));
  const tv = buck.map(bk => { const v = bk.ks.map(k => D(d, k)[TM[1]]).filter(x => x); return v.length ? avg(v) : (tm === 'weight' ? null : 0); }), ta = avg(tv.filter(x => x));
  CH.ht = el => tm === 'weight' ? lines(el, { id: 'ht', area: true, axis: true, labels: buck.map(x => dShort(x.w)), series: [{ vals: tv, c: ['#4FE3D0', 'var(--wgt)'], target: G.target || null, dots: !grp }], tip: i => `${grp ? 'Sem. du ' : ''}${dShort(buck[i].w)}${tv[i] ? ` · <b>${TM[4](tv[i])}</b>` : ''}` })
    : bars(el, { id: 'ht', vals: tv, labels: buck.map((x, i) => i % Math.ceil(buck.length / 8) === 0 ? dShort(x.w) : ''), goal: TM[2], goalC: TM[3], line: mavg(tv, grp ? 4 : 7), lineC: '#fff', hi: i => i === buck.length - 1, tip: i => `${grp ? 'Moy. sem. du ' : ''}${dShort(buck[i].w)} · <b>${TM[4](tv[i])}</b>` });
  const wos = (d.wos || []).slice(0, 6);
  return `<div class="row" style="grid-template-columns:repeat(4,1fr)">
    <div class="card s glow"><div class="lab">Pas du jour</div><div class="big num">${fmt(t.steps)}<small>/ ${fmt(G.steps)}</small></div><div class="sub">${trend(t.steps, y.steps)} vs hier</div><div class="pbar"><i style="width:${Math.min(100, t.steps / G.steps * 100)}%"></i></div></div>
    <div class="card s" style="--g:var(--cal)"><div class="lab">Calories</div><div class="big num">${fmt(t.kcal)}<small>/ ${fmt(kG(d, today()))} kcal</small></div><div class="macs">${mac('Protéines', t.p, G.protein || 100, 'var(--pro)')}${mac('Glucides', t.c, G.kcal * .45 / 4, 'var(--carb)')}${mac('Lipides', t.f, G.kcal * .3 / 9, 'var(--fat)')}</div></div>
    <div class="card s" style="--g:var(--wgt)"><div class="lab">Poids</div><div class="big num">${lw ? f1(lw) : '—'}<small>kg</small></div><div class="sub">${wd != null ? `<span class="${wd <= 0 ? 'up' : 'dn'}">${wd <= 0 ? '−' : '+'}${f1(Math.abs(wd))} kg</span> depuis le départ` : 'Aucune pesée'}</div><div class="pbar"><i style="width:${wp * 100}%;background:linear-gradient(90deg,var(--wgt),var(--acc))"></i></div></div>
    <div class="card s" style="--g:#FF8A3D"><div class="lab">Série</div><div class="big num" style="display:flex;align-items:center;gap:8px"><svg class="flame" viewBox="0 0 24 24"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>${d.streak || 0}<small>jour${d.streak > 1 ? 's' : ''}</small></div><div class="sub">${fmt(d.total)} pas au total</div></div></div>
  <div class="row" style="grid-template-columns:2fr 1fr">
    <div class="card fx glow"><div class="hdr2"><div style="display:flex;align-items:center;gap:8px"><div class="lab">Pas · 7 derniers jours</div><button class="eye ${ST.showV ? 'on' : ''}" data-eye="1" aria-label="Afficher les valeurs"><svg viewBox="0 0 24 24">${ST.showV ? '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'}</svg></button></div><b class="num" style="font-size:20px">${fmt(avg(wk.map(k => D(d, k).steps)))} <small style="font-size:12px;color:var(--mut)">/ jour</small></b></div><div class="ch" data-ch="hw"></div></div>
    <div class="card fx" style="--g:var(--cal)"><div class="lab">Repas du jour</div><div class="scroll">${mealsList(d)}</div></div></div>
  <div class="row" style="grid-template-columns:2fr 1fr">
    <div class="card fx"><div class="hdr2"><div class="lab">Tendance</div><div class="seg" id="tmS">${[['steps', 'Pas'], ['kcal', 'Calories'], ['weight', 'Poids']].map(([k, l]) => `<button data-m="${k}" class="${tm === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span class="tag">moy. ${ta ? TM[4](ta) : '—'}</span>
      <div class="seg" id="rng">${[30, 90, 365].map(n => `<button data-n="${n}" class="${ST.trend === n ? 'on' : ''}">${n === 365 ? '1 an' : n + ' j'}</button>`).join('')}</div></div><div class="ch" data-ch="ht"></div></div>
    <div class="card fx" style="--g:#7896FF"><div class="lab">Dernières séances</div><div class="scroll">${wos.length ? wos.map((w, i) => woRow(w, i, false)).join('') : '<div class="empty">Aucune séance</div>'}</div></div></div>`;
}
function mealsList(d) {
  const ms = d.meals || []; if (!ms.length) return '<div class="empty">Aucun repas noté aujourd\'hui</div>';
  return Object.entries(SLOTS).map(([s, l]) => { const a = ms.filter(m => m.s === s); if (!a.length) return '';
    return `<div class="slot" style="margin-top:4px">${l} · ${fmt(sum(a.map(m => m.k)))} kcal</div>${a.map(m => `<div class="li" style="padding:6px 0"><div><b>${esc(m.n)}</b><small>P ${m.p} · G ${m.c} · L ${m.f}</small></div><div class="r"><b class="num">${fmt(m.k)}</b><small>kcal</small></div></div>`).join('')}`; }).join('');
}
const woRow = (w, i, sel) => { const dt = new Date(w.t); return `<div class="wo ${sel ? 'sel' : ''}" data-wi="${i}"><div class="d"><b class="num">${dt.getDate()}</b><small>${MOIS[dt.getMonth()].replace('.', '')}</small></div><div class="m"><b>${esc(w.n)}</b><small>${w.m} min · ${nsets(w)} séries</small></div><b class="num" style="font-size:13px">${wVol(w) >= 1000 ? f1(wVol(w) / 1000) + ' t' : fmt(wVol(w)) + ' kg'}</b></div>`; };

function pSteps(d) {
  const G = d.goals, s = ST.steps, P = period(s.m, s.o), T = today(), v = P.buckets.map(b => sum(b.map(k => D(d, k).steps)));
  const days = P.ks.filter(k => k <= T), dv = days.map(k => D(d, k).steps), Pp = period(s.m, s.o + 1), prev = sum(Pp.ks.map(k => D(d, k).steps));
  const best = days.reduce((b, k) => D(d, k).steps > (b ? D(d, b).steps : -1) ? k : b, null), sel = s.sel && P.ks.includes(s.sel) ? s.sel : (P.ks.includes(T) ? T : best);
  CH.sb = el => bars(el, { id: 'sb', allv: ST.showV, vals: v, labels: P.labels, goal: P.year ? null : G.steps, sel: P.year ? null : P.ks.indexOf(sel), tip: i => P.year ? `${P.labels[i]} · <b>${fmt(v[i])}</b> pas` : `${dShort(P.ks[i])} · <b>${fmt(v[i])}</b> pas`,
    pick: i => { if (P.year) { s.m = 'month'; s.o = (new Date().getFullYear() - +P.title) * 12 + new Date().getMonth() - i; } else s.sel = P.ks[i]; render(); } });
  const all = Object.keys(d.days || {}).sort(), wkT = {}, moT = {}; all.forEach(k => { const x = D(d, k).steps; wkT[monday(k)] = (wkT[monday(k)] || 0) + x; moT[k.slice(0, 7)] = (moT[k.slice(0, 7)] || 0) + x; });
  const bD = all.reduce((b, k) => D(d, k).steps > (b ? D(d, b).steps : -1) ? k : b, null), bW = Object.entries(wkT).sort((a, b) => b[1] - a[1])[0], bM = Object.entries(moT).sort((a, b) => b[1] - a[1])[0];
  const k90 = lastN(30), wdA = [0, 1, 2, 3, 4, 5, 6].map(i => avg(k90.filter(k => (parseKey(k).getDay() + 6) % 7 === i).map(k => D(d, k).steps))), wdN = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  CH.swd = el => bars(el, { id: 'swd', vals: wdA, labels: wdN, goal: G.steps, hi: i => wdA[i] === Math.max(...wdA), vlab: true, tip: i => `${wdN[i]} · <b>${fmt(wdA[i])}</b> pas en moyenne` });
  const s90 = k90.map(k => D(d, k).steps), dist = [['< 5 000', s90.filter(x => x < 5000).length, '#5E5E6C'], ['5 – 10 000', s90.filter(x => x >= 5000 && x < 10000).length, 'color-mix(in srgb,var(--acc) 45%,#333)'], ['10 – 15 000', s90.filter(x => x >= 10000 && x < 15000).length, 'var(--acc)'], ['15 000 +', s90.filter(x => x >= 15000).length, 'var(--acc2)']];
  const gs = (() => { let cur = 0, best = 0, run = 0; all.forEach(k => { if (D(d, k).steps >= G.steps) { run++; best = Math.max(best, run); } else run = 0; }); for (let k = today(); D(d, k).steps >= G.steps || (k === today() && cur === 0 && D(d, k).steps < G.steps && false); k = addDays(k, -1)) cur++; if (!cur) for (let k = addDays(today(), -1); D(d, k).steps >= G.steps; k = addDays(k, -1)) cur++; return { cur, best }; })();
  return `<div class="row" style="grid-template-columns:repeat(5,1fr)">
    <div class="card s glow"><div class="lab">Total · ${P.title.toLowerCase()}</div><div class="big num">${fmt(sum(dv))}</div><div class="sub">${trend(sum(dv), prev)} vs période précédente</div></div>
    <div class="card s"><div class="lab">Moyenne / jour</div><div class="big num">${fmt(avg(dv))}</div><div class="sub">sur ${days.length} jour${days.length > 1 ? 's' : ''}</div></div>
    <div class="card s"><div class="lab">Objectif atteint</div><div class="big num">${dv.filter(x => x >= G.steps).length}<small>/ ${days.length} j</small></div><div class="pbar"><i style="width:${days.length ? dv.filter(x => x >= G.steps).length / days.length * 100 : 0}%"></i></div></div>
    <div class="card s"><div class="lab">Meilleur jour</div><div class="big num">${best ? fmt(D(d, best).steps) : '—'}</div><div class="sub">${best ? dShort(best) : ''}</div></div>
    <div class="card s"><div class="lab">Distance</div><div class="big num">${fmt(sum(dv) * .00075)}<small>km</small></div><div class="sub">≈ ${fmt(sum(dv) * .04)} kcal brûlées</div></div></div>
  <div class="row" style="grid-template-columns:2.2fr 1fr">
    <div class="card fx glow"><div class="hdr2"><div style="display:flex;align-items:center;gap:8px"><div class="lab">Pas</div><button class="eye ${ST.showV ? 'on' : ''}" id="eyeV" aria-label="Afficher les valeurs"><svg viewBox="0 0 24 24">${ST.showV ? '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'}</svg></button></div>${pnav('steps', s)}</div><div class="ch" data-ch="sb"></div></div>
    <div class="card fx"><div class="lab">Détail du jour</div><div class="scroll">${sel ? dayDetail(d, sel, true) : '<div class="empty">Choisis un jour</div>'}</div></div></div>
  <div class="row" style="grid-template-columns:1.3fr 1fr 1fr">
    <div class="card fx glow"><div class="hdr2"><div class="lab">Par jour de la semaine <span style="color:var(--dim)">· 30 j</span></div></div><div class="ch" data-ch="swd"></div></div>
    <div class="card fx"><div class="lab">Tes journées <span style="color:var(--dim)">· 30 j</span></div><div class="hb" style="justify-content:space-around;flex:1">${dist.map(([l, x, c]) => `<div><span>${l}</span><i><s style="width:${x / Math.max(1, ...dist.map(z => z[1])) * 100}%;background:${c}"></s></i><b class="num">${x}</b></div>`).join('')}</div>
      <div class="sub">Série d'objectifs : <b style="color:var(--txt)">${gs.cur} j</b> en cours · record <b style="color:var(--txt)">${gs.best} j</b></div></div>
    <div class="card fx"><div class="lab">Records</div><div class="tiles">
      <div><small>Meilleur jour</small><b class="num">${bD ? fmt(D(d, bD).steps) : '—'}</b><em>${bD ? dShort(bD) + ' ' + bD.slice(0, 4) : ''}</em></div>
      <div><small>Meilleure semaine</small><b class="num">${bW ? fmt(bW[1]) : '—'}</b><em>${bW ? 'du ' + dShort(bW[0]) : ''}</em></div>
      <div><small>Meilleur mois</small><b class="num">${bM ? fmt(bM[1]) : '—'}</b><em>${bM ? MOIS[+bM[0].slice(5) - 1] + ' ' + bM[0].slice(0, 4) : ''}</em></div>
      <div><small>Depuis le début</small><b class="num">${fmt(d.total)}</b><em>≈ ${fmt(d.total * .00075)} km</em></div></div></div></div>`;
}
function pFood(d) {
  const G = d.goals, s = ST.food, P = period(s.m, s.o), T = today(), days = P.ks.filter(k => k <= T && D(d, k).kcal), n = P.year ? 1 : 0;
  const agg = b => { const z = b.filter(k => D(d, k).kcal); return z.length ? [avg(z.map(k => D(d, k).p)) * 4, avg(z.map(k => D(d, k).c)) * 4, avg(z.map(k => D(d, k).f)) * 9] : [0, 0, 0]; };
  const v = P.buckets.map(b => P.year ? agg(b) : (x => [x.p * 4, x.c * 4, x.f * 9])(D(d, b[0])));
  const sel = s.sel && P.ks.includes(s.sel) ? s.sel : (P.ks.includes(T) ? T : days.at(-1));
  CH.fb = el => bars(el, { id: 'fb', vals: v, colors: ['var(--pro)', 'var(--carb)', 'var(--fat)'], labels: P.labels, goal: G.kcal, sel: P.year ? null : P.ks.indexOf(sel),
    tip: i => `${P.year ? P.labels[i] + ' (moy.)' : dShort(P.ks[i])} · <b>${fmt(P.year ? sum(v[i]) : D(d, P.ks[i]).kcal)}</b> kcal`, pick: i => { if (P.year) { s.m = 'month'; s.o = (new Date().getFullYear() - +P.title) * 12 + new Date().getMonth() - i; } else s.sel = P.ks[i]; render(); } });
  const kc = days.map(k => D(d, k).kcal), pr = days.map(k => D(d, k).p), ok = days.filter(k => D(d, k).kcal <= kG(d, k) * 1.05).length;
  const mp = avg(days.map(k => D(d, k).p)) * 4, mc = avg(days.map(k => D(d, k).c)) * 4, mf = avg(days.map(k => D(d, k).f)) * 9, mt = mp + mc + mf || 1;
  const rng = lastN(60), rv = rng.map(k => D(d, k).kcal), rm = mavg(rv);
  CH.fl = el => bars(el, { id: 'fl', vals: rv, labels: rng.map((k, i) => i % 7 === 0 ? dShort(k) : ''), goal: G.kcal, goalC: '#FF8A4C', dim: true, hi: i => rv[i] && rv[i] <= kG(d, rng[i]) * 1.05, tip: i => `${dShort(rng[i])} · <b>${rv[i] ? fmt(rv[i]) + ' kcal' : 'rien noté'}</b>${rm[i] ? ` · moy. 7 j ${fmt(rm[i])}` : ''}` });
  return `<div class="row" style="grid-template-columns:repeat(4,1fr)">
    <div class="card s" style="--g:var(--cal)"><div class="lab">Moyenne · ${P.title.toLowerCase()}</div><div class="big num">${fmt(avg(kc))}<small>kcal / jour</small></div><div class="sub">objectif ${fmt(G.kcal)}</div></div>
    <div class="card s" style="--g:var(--pro)"><div class="lab">Protéines</div><div class="big num">${fmt(avg(pr))}<small>g / jour</small></div><div class="sub">${G.protein ? `objectif atteint ${pr.filter(x => x >= G.protein).length} / ${days.length} j` : ''}</div></div>
    <div class="card s" style="--g:var(--ok)"><div class="lab">Dans l'objectif</div><div class="big num">${ok}<small>/ ${days.length} j notés</small></div><div class="pbar"><i style="width:${days.length ? ok / days.length * 100 : 0}%;background:var(--ok)"></i></div></div>
    <div class="card s" style="--g:var(--carb)"><div class="lab">Répartition moyenne</div><div style="display:flex;gap:12px;font-size:12px;margin-top:4px">${[['Prot.', mp, 'var(--pro)'], ['Gluc.', mc, 'var(--carb)'], ['Lip.', mf, 'var(--fat)']].map(([l, x, c]) => `<div><b class="num" style="font-size:20px;color:${c}">${Math.round(x / mt * 100)} %</b><div class="sub" style="margin-top:2px">${l}</div></div>`).join('')}</div></div></div>
  <div class="row" style="grid-template-columns:2.2fr 1fr">
    <div class="card fx" style="--g:var(--cal)"><div class="hdr2"><div class="lab">Macros</div><div style="display:flex;gap:14px;align-items:center"><div class="legend"><span><i style="background:var(--pro)"></i>Prot.</span><span><i style="background:var(--carb)"></i>Gluc.</span><span><i style="background:var(--fat)"></i>Lip.</span></div>${pnav('food', s)}</div></div><div class="ch" data-ch="fb"></div></div>
    <div class="card fx"><div class="lab">Détail du jour</div><div class="scroll">${sel ? dayDetail(d, sel) : '<div class="empty">Choisis un jour</div>'}</div></div></div>
  <div class="row" style="grid-template-columns:1fr"><div class="card fx" style="--g:var(--cal)"><div class="hdr2"><div class="lab">Calories · 60 jours</div><div class="legend"><span><i style="background:var(--acc)"></i>Dans l'objectif</span><span><i style="background:#3A3A42"></i>Au-dessus</span><span><i style="background:#FF8A4C"></i>Objectif ${fmt(G.kcal)}</span></div></div><div class="ch" data-ch="fl"></div></div></div>`;
}
function pWeight(d) {
  const G = d.goals, all = Object.keys(d.days || {}).filter(k => d.days[k][2]).sort(), lw = lastWeight(d), ks = ST.wr ? lastN(ST.wr) : (all.length ? (() => { const a = []; let k = all[0]; while (k <= today()) { a.push(k); k = addDays(k, 1); } return a; })() : []);
  const v = ks.map(k => D(d, k).weight), ok = v.filter(x => x), w7 = avg(all.slice(-7).map(k => d.days[k][2])), w7p = avg(all.filter(k => k <= addDays(today(), -7)).slice(-7).map(k => d.days[k][2]));
  const rate = all.length > 1 ? (() => { const a = all.filter(k => k >= addDays(today(), -28)); if (a.length < 2) return 0; return (d.days[a.at(-1)][2] - d.days[a[0]][2]) / ((parseKey(a.at(-1)) - parseKey(a[0])) / 864e5) * 7; })() : 0;
  const eta = lw && G.target && rate && Math.sign(G.target - lw) === Math.sign(rate) ? (() => { const x = new Date(); x.setDate(x.getDate() + Math.round((G.target - lw) / rate * 7)); return `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${String(x.getFullYear()).slice(2)}`; })() : null;
  CH.wl = el => lines(el, { id: 'wl', area: true, axis: true, vlab: v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ','), labels: ks.map(dShort), series: [{ vals: v, c: ['#4FE3D0', 'var(--wgt)'], target: G.target || null, dots: true }], tip: i => `${dShort(ks[i])}${v[i] ? ` · <b>${f1(v[i])} kg</b>` : ''}` });
  return `<div class="row" style="grid-template-columns:repeat(5,1fr)">
    <div class="card s" style="--g:var(--wgt)"><div class="lab">Actuel</div><div class="big num">${lw ? f1(lw) : '—'}<small>kg</small></div><div class="sub">${lw && G.start ? `${lw <= G.start ? '−' : '+'}${f1(Math.abs(lw - G.start))} kg depuis ${f1(G.start)}` : ''}</div></div>
    <div class="card s"><div class="lab">Moyenne 7 pesées</div><div class="big num">${w7 ? f1(w7) : '—'}<small>kg</small></div><div class="sub">${w7p ? `${w7 <= w7p ? '<span class="up">−' : '<span class="dn">+'}${f1(Math.abs(w7 - w7p))} kg</span> vs semaine passée` : ''}</div></div>
    <div class="card s"><div class="lab">Rythme</div><div class="big num">${rate ? (rate > 0 ? '+' : '−') + f1(Math.abs(rate)) : '—'}<small>kg / sem.</small></div><div class="sub">sur 4 semaines</div></div>
    <div class="card s"><div class="lab">Objectif</div><div class="big num">${G.target ? f1(G.target) : '—'}<small>kg</small></div><div class="sub">${lw && G.target ? f1(Math.abs(lw - G.target)) + ' kg restants' : ''}</div></div>
    <div class="card s"><div class="lab">Date estimée</div><div class="big num">${eta || '—'}</div><div class="sub">au rythme actuel</div></div></div>
  <div class="row" style="grid-template-columns:2.2fr 1fr">
    <div class="card fx" style="--g:var(--wgt)"><div class="hdr2"><div class="lab">Courbe</div><div class="seg" id="wr">${[[30, '1 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an'], [0, 'Tout']].map(([n, l]) => `<button data-n="${n}" class="${ST.wr === n ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${ok.length > 1 ? '<div class="ch" data-ch="wl"></div>' : '<div class="empty">Pas assez de pesées sur cette période</div>'}</div>
    <div class="card fx"><div class="lab">Pesées</div><div class="scroll"><div class="list">${all.slice().reverse().slice(0, 60).map((k, i, a) => { const w = d.days[k][2], p = a[i + 1] ? d.days[a[i + 1]][2] : null, df = p ? w - p : null;
      return `<div class="li" style="padding:7px 0"><div><b>${dShort(k)}</b><small>${dayLbl(k)}</small></div><div class="r"><b class="num">${f1(w)} kg</b>${df != null ? `<small class="${df <= 0 ? 'up' : 'dn'}">${df > 0 ? '+' : df < 0 ? '−' : '±'}${f1(Math.abs(df))}</small>` : ''}</div></div>`; }).join('') || '<div class="empty">Aucune pesée</div>'}</div></div></div></div>`;
}
function pHist(d) {
  const T = today(), G = d.goals, m0 = parseKey(monday(T)), ks0 = Object.keys(d.days || {}).sort(), first = ks0.length ? parseKey(ks0[0]) : m0;
  const N = Math.max(2, Math.min(52, Math.ceil((m0 - first) / (7 * 864e5)) + 1));
  const wkS = o => { const a = new Date(m0); a.setDate(a.getDate() - o * 7); const ks = Array.from({ length: 7 }, (_, i) => { const x = new Date(a); x.setDate(a.getDate() + i); return key(x); }), xs = ks.filter(k => k <= T).map(k => D(d, k));
    const b = new Date(a); b.setDate(a.getDate() + 6); const wv = xs.map(x => x.weight).filter(Boolean), kc = xs.map(x => x.kcal).filter(Boolean), pr = xs.map(x => x.p).filter(Boolean), st = xs.map(x => x.steps);
    return { o, a, b, ks, has: xs.some(x => x.steps || x.kcal || x.weight), st: avg(st), tot: sum(st), kc: kc.length ? avg(kc) : null, pr: pr.length ? avg(pr) : null, w: wv.length ? avg(wv) : null, nw: (d.wos || []).filter(w => ks.includes(key(new Date(w.t)))).length, ok: xs.filter(x => x.steps >= G.steps).length }; };
  const W = Array.from({ length: N + 1 }, (_, o) => wkS(o)); if (ST.hw >= N) ST.hw = N - 1;
  const hw = ST.hw, hc = ST.hc != null && ST.hc !== hw && ST.hc < N + 1 ? ST.hc : hw + 1, S = W[hw], C = W[hc];
  const rng = s => `${s.a.getDate()}${s.a.getMonth() !== s.b.getMonth() ? ' ' + MOIS[s.a.getMonth()] : ''} – ${s.b.getDate()} ${MOIS[s.b.getMonth()]}${s.b.getFullYear() !== m0.getFullYear() ? ' ' + s.b.getFullYear() : ''}`;
  const nm = o => o === 0 ? 'Cette semaine' : o === 1 ? 'Semaine passée' : `Semaine du ${W[o].a.getDate()} ${MOIS[W[o].a.getMonth()]}`;
  const sg = v => Math.abs(v) < .05 ? '±' : v > 0 ? '+' : '−', wGood = G.target && S.w ? (G.target < S.w ? -1 : 1) : -1;
  const tile = (l, c, v, pv, f, u, good) => { if (!C.has) pv = null; const df = v != null && pv != null ? v - pv : null, ok = df == null || !df ? '' : (df > 0) === (good > 0) ? 'up' : 'dn';
    return `<div class="ht" style="--c:${c}"><small>${l}</small><b class="num">${v != null ? f(v) : '—'}<em>${v != null ? u : ''}</em></b><span class="${ok}">${df != null ? `${df > 0 ? '▲' : df < 0 ? '▼' : '='} ${sg(df)}${f(Math.abs(df))}${u}` : '<i>—</i>'}</span><s>${pv != null ? 'vs ' + f(pv) + u : ''}</s></div>`; };
  const M = { steps: ['Pas', x => x.steps, 'var(--acc)'], kcal: ['Kcal', x => x.kcal, 'var(--cal)'], p: ['Protéines', x => x.p, 'var(--pro)'], weight: ['Poids', x => x.weight, 'var(--wgt)'] }, hm = M[ST.hm] ? ST.hm : 'steps', mf = M[hm][1];
  const cv = S.ks.map(k => k <= T ? mf(D(d, k)) || 0 : 0), pv = C.ks.map(k => mf(D(d, k)) || 0), nz = [...cv, ...pv].filter(Boolean);
  const lo = hm === 'weight' && nz.length ? Math.min(...nz) - .6 : 0, hi = Math.max(lo + 1, ...nz), H = v => v ? Math.max(4, (v - lo) / (hi - lo) * 100) : 0;
  const lv = v => !v ? '' : hm === 'weight' ? f1(v) : v >= 10000 ? Math.round(v / 100) / 10 + 'k' : fmt(v);
  const day = k => { const x = D(d, k), hasW = (d.wos || []).some(w => key(new Date(w.t)) === k);
    const c = x.off ? '#8E8E9E' : hasW || x.wo === 1 ? '#7896FF' : x.wo === 0 ? '#FF5C70' : x.steps >= G.steps ? 'var(--acc)' : '#5E5E6C';
    const bdg = x.off ? ['Jour off', 'rgba(255,255,255,.08)', 'var(--mut)'] : hasW || x.wo === 1 ? ['Séance', 'rgba(120,150,255,.18)', '#9DB0FF'] : x.wo === 0 ? ['Manquée', 'rgba(255,92,112,.15)', '#FF8A99'] : x.steps >= G.steps ? ['Objectif', 'color-mix(in srgb,var(--acc) 20%,transparent)', 'var(--acc)'] : null;
    return `<div class="dc dx" data-k="${k}" style="--c:${c}"><div class="dd"><b class="num">${+k.slice(8)}</b><small>${dayLbl(k)}</small></div>
      <div class="v st">${(() => { const r = Math.min(1, x.steps / G.steps), L = 2 * Math.PI * 16; return `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5"/><circle cx="20" cy="20" r="16" fill="none" stroke="var(--acc)" stroke-width="5" stroke-linecap="round" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - r)}"/></svg>`; })()}<div><small>Pas</small><b class="num">${fmt(x.steps)}</b></div></div>
      <div class="v"><small>Kcal</small><b class="num" style="${x.kcal > kG(d, k) * 1.05 ? 'color:var(--bad)' : ''}">${x.kcal ? fmt(x.kcal) : '—'}</b><span class="mini"><s style="width:${Math.min(100, x.kcal / G.kcal * 100)}%;background:var(--cal)"></s></span></div>
      <div class="v"><small>Prot.</small><b class="num" style="${G.protein && x.p >= G.protein ? 'color:var(--pro)' : ''}">${x.p ? x.p + ' g' : '—'}</b><span class="mini"><s style="width:${Math.min(100, x.p / (G.protein || 100) * 100)}%;background:var(--pro)"></s></span></div>
      <div class="v"><small>Poids</small><b class="num">${x.weight ? f1(x.weight) : '—'}</b></div>
      ${bdg ? `<span class="bdg" style="background:${bdg[1]};color:${bdg[2]}">${bdg[0]}</span>` : '<span></span>'}</div>`; };
  return `<div class="row hrow">
    <div class="card fx" data-nox style="--g:var(--wgt)"><div class="lab">Semaines</div><div class="scroll"><div class="wkl">${W.slice(0, N).map(s => { const p = W[s.o + 1], dw = s.w != null && p && p.w != null ? s.w - p.w : null;
      return `<div class="wkc ${s.o === hw ? 'on' : ''} ${s.o === hc ? 'cmp' : ''}" data-wo="${s.o}"><div class="h"><div><b>${s.o < 2 ? nm(s.o) : rng(s)}</b><small>${s.o < 2 ? rng(s) : s.a.getFullYear()}</small></div>${s.o === hc ? '<span class="vt">comparée</span>' : s.o !== hw ? `<button class="vs" data-vs="${s.o}" data-t="Comparer avec cette semaine">vs</button>` : ''}</div>
        <div class="w"><b class="num">${s.w != null ? f1(s.w) : '—'}<small>kg · moy.</small></b>${dw != null ? `<em class="${dw * wGood > 0 ? 'up' : dw ? 'dn' : ''}">${sg(dw)}${f1(Math.abs(dw))}</em>` : ''}</div>
        <div class="m"><span>${fmt(s.st)} pas/j</span><span>${s.nw} séance${s.nw > 1 ? 's' : ''}</span><span class="dots">${s.ks.map(k => `<i class="${k > T ? 'f' : D(d, k).steps >= G.steps ? 'ok' : ''}"></i>`).join('')}</span></div></div>`; }).join('')}</div></div></div>
    <div class="hcol">
      <div class="card hsum"><div class="hdr2"><div class="pnav"><button class="arr" id="hwP" ${hw >= N - 1 ? 'disabled' : ''}>${ARR(0)}</button><div class="hn"><b>${nm(hw)}</b><small>${rng(S)}</small></div><button class="arr" id="hwN" ${hw ? '' : 'disabled'}>${ARR(1)}</button></div>
        <label class="hcs"><small>comparer avec</small><select class="sel2" id="hcS">${W.map(s => s.o === hw || !s.has ? '' : `<option value="${s.o}" ${s.o === hc ? 'selected' : ''}>${s.o < 2 ? nm(s.o) : rng(s)}</option>`).join('')}</select></label></div>
        <div class="htl">${tile('Poids moy.', 'var(--wgt)', S.w, C.w, f1, ' kg', wGood)}${tile('Pas / jour', 'var(--acc)', S.st, C.st, fmt, '', 1)}${tile('Total pas', 'var(--acc2)', S.tot, C.tot, fmt, '', 1)}${tile('Kcal / jour', 'var(--cal)', S.kc, C.kc, fmt, '', -1)}${tile('Prot. / jour', 'var(--pro)', S.pr, C.pr, fmt, ' g', 1)}${tile('Séances', '#7896FF', S.nw, C.nw, fmt, '', 1)}</div>
        <div class="hdr2" style="margin:14px 0 6px"><div class="hlg"><span><i style="background:${M[hm][2]}"></i>${nm(hw)}</span><span><i class="g"></i>${hc < 2 ? nm(hc) : rng(C)}</span></div><div class="seg" id="hmS">${Object.entries(M).map(([k, v]) => `<button data-m="${k}" class="${hm === k ? 'on' : ''}">${v[0]}</button>`).join('')}</div></div>
        <div class="cmpc" style="--mc:${M[hm][2]}">${S.ks.map((k, i) => `<div class="${k === T ? 'now' : ''}"><div class="bw"><i class="p" style="height:${H(pv[i])}%" data-t="${dShort(C.ks[i])} · ${lv(pv[i]) || '—'}"></i><i class="c" style="height:${H(cv[i])}%" data-t="${dShort(k)} · ${lv(cv[i]) || '—'}"><b class="num">${lv(cv[i])}</b></i></div><span>${dayLbl(k).toUpperCase()}</span></div>`).join('')}</div></div>
      <div class="card fx" data-nox><div class="lab">Jours · cliquer pour le détail</div><div class="scroll"><div class="days">${S.ks.filter(k => k <= T).reverse().map(day).join('') || '<div class="empty">Aucun jour</div>'}</div></div></div></div></div>`;
}

function pGym(d) {
  const wos = d.wos || [], now = new Date(), mon = parseKey(monday(today())).getTime(), m0 = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const wk = wos.filter(w => w.t >= mon), mo = wos.filter(w => w.t >= m0), sel = wos[Math.min(ST.wsel, wos.length - 1)];
  const now0 = new Date(); let VB;
  if (ST.gvm === 'day') VB = [...new Set(wos.map(w => key(new Date(w.t))))].sort().slice(-20).map(k => { const a = parseKey(k).getTime(); return [a, a + 864e5, dShort(k)]; });
  else if (ST.gvm === 'month') VB = Array.from({ length: 12 }, (_, i) => { const a = new Date(now0.getFullYear(), now0.getMonth() - 11 + i, 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1); return [a.getTime(), b.getTime(), MOIS[a.getMonth()].replace('.', '')]; });
  else VB = Array.from({ length: 12 }, (_, i) => { const a = mon - (11 - i) * 7 * 864e5; return [a, a + 7 * 864e5, dShort(key(new Date(a)))]; });
  const weeks = VB.map(x => x[0]), wv = VB.map(([a, b]) => sum(wos.filter(w => w.t >= a && w.t < b).map(wVol)));
  const wn = VB.map(([a, b]) => wos.filter(w => w.t >= a && w.t < b).length), wavg = avg(wv.filter(Boolean)), hN = ST.gvm === 'day' ? 7 : ST.gvm === 'month' ? 3 : 4, l4 = sum(wv.slice(-hN)), p4 = sum(wv.slice(-2 * hN, -hN));
  CH.gv = el => bars(el, { id: 'gv', vals: wv, labels: VB.map((x, i) => ST.gvm === 'day' ? (VB.length <= 10 || i % 2 === 0 ? x[2] : '') : ST.gvm === 'month' ? x[2] : i % 2 ? '' : x[2]), hi: i => i === VB.length - 1, vlab: true, avgLine: wavg || null, dim: false, tip: i => `${ST.gvm === 'week' ? 'Semaine du ' : ''}${VB[i][2]} · <b>${fmt(wv[i])} kg</b> · ${wn[i]} séance${wn[i] > 1 ? 's' : ''}` });
  const cats = {}; wos.filter(w => w.t >= Date.now() - 30 * 864e5).forEach(w => (w.ex || []).forEach(e => { const c = e[1] || 'Autre'; cats[c] = (cats[c] || 0) + (e[2] || []).length; }));
  const cl = Object.entries(cats).sort((a, b) => b[1] - a[1]), cmx = Math.max(1, ...cl.map(c => c[1]));
  const exs = {}; wos.forEach(w => (w.ex || []).forEach(e => { const z = e[2] || []; if (!z.length) return; const bs = z.reduce((b, x) => x[0] > b[0] || (x[0] === b[0] && x[1] > b[1]) ? x : b, z[0]);
    (exs[e[0]] = exs[e[0]] || []).push({ t: w.t, kg: bs[0], rp: bs[1], mr: Math.max(...z.map(x => x[1])), vol: sum(z.map(x => x[0] * x[1])), e1: Math.max(...z.map(x => x[0] * (1 + x[1] / 30))), n: z.length }); }));
  const hid = hiddenEx(), old = n => Math.max(...exs[n].map(p => p.t)) < Date.now() - 60 * 864e5, exAll = Object.keys(exs).sort((a, b) => exs[b].length - exs[a].length), nOld = exAll.filter(n => !hid.includes(n) && old(n)).length, exNames = exAll.filter(n => !hid.includes(n) && (ST.oldEx || !old(n))); if (!exNames.includes(ST.ex)) ST.ex = exNames[0] || '';
  const top = {}; wos.filter(w => w.t >= Date.now() - 30 * 864e5).forEach(w => (w.ex || []).forEach(e => { const t = top[e[0]] = top[e[0]] || { c: e[1], n: 0, kg: 0 }; t.n += (e[2] || []).length; t.kg = Math.max(t.kg, ...(e[2] || []).map(x => x[0]), 0); }));
  const topL = Object.entries(top).sort((a, b) => b[1].n - a[1].n).slice(0, 15);
  const pts = (exs[ST.ex] || []).slice().sort((a, b) => a.t - b.t), rec = pts.length ? pts.reduce((b, p) => p.kg > b.kg || (p.kg === b.kg && p.rp > b.rp) ? p : b, pts[0]) : null;
  const PM = { kg: ['Charge', p => p.kg, 'kg'], rp: ['Reps', p => p.mr, 'reps'], vol: ['Volume', p => p.vol, 'kg'], e1: ['1RM', p => p.e1, 'kg'] }, pm = PM[ST.pm] ? ST.pm : 'kg';
  const psel = ST.pp != null && ST.pp < pts.length && ST.ppEx === ST.ex ? ST.pp : pts.length - 1, sp = pts[psel];
  CH.gp = el => lines(el, { id: 'gp', area: true, axis: true, sel: psel, pick: i => { ST.pp = i; ST.ppEx = ST.ex; render(); }, labels: pts.map(p => dShort(key(new Date(p.t)))), series: [{ vals: pts.map(PM[pm][1]), c: ['#7C8CFF', '#B88CFF'], dots: true }], tip: i => { const p = pts[i]; return `${dShort(key(new Date(p.t)))} · meilleure série <b>${f1(p.kg).replace(',0', '')} kg × ${p.rp}</b> · ${p.n} séries · volume ${fmt(p.vol)} kg · 1RM ${f1(p.e1)} kg`; } });
  return `<div class="row" style="grid-template-columns:repeat(4,1fr)">
    <div class="card s" style="--g:#7896FF"><div class="lab">Cette semaine</div><div class="big num">${wk.length}<small>séance${wk.length > 1 ? 's' : ''}</small></div><div class="sub">${fmt(sum(wk.map(wVol)))} kg soulevés</div></div>
    <div class="card s" style="--g:#7896FF"><div class="lab">Ce mois-ci</div><div class="big num">${mo.length}<small>séances</small></div><div class="sub">${Math.floor(sum(mo.map(w => w.m)) / 60)} h ${sum(mo.map(w => w.m)) % 60} min</div></div>
    <div class="card s" style="--g:#B88CFF"><div class="lab">Volume du mois</div><div class="big num">${f1(sum(mo.map(wVol)) / 1000)}<small>t</small></div><div class="sub">${fmt(sum(mo.map(nsets)))} séries</div></div>
    <div class="card s"><div class="lab">Durée moyenne</div><div class="big num">${fmt(avg(wos.slice(0, 20).map(w => w.m)))}<small>min</small></div><div class="sub">20 dernières séances</div></div></div>
  <div class="row" style="grid-template-columns:1fr 1.25fr 1fr">
    <div class="card fx" style="--g:#7896FF"><div class="lab">Séances</div><div class="scroll" id="woL">${wos.map((w, i) => woRow(w, i, w === sel)).join('') || '<div class="empty">Aucune séance</div>'}</div></div>
    <div class="card fx" style="--g:#7896FF">${sel ? `<div class="hdr2"><div class="dt" style="margin:0">${esc(sel.n)}</div><span class="tag">${new Date(sel.t).toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
      <div class="kv" style="grid-template-columns:repeat(3,1fr);margin-bottom:10px"><div><small>Durée</small><b class="num">${sel.m} min</b></div><div><small>Séries</small><b class="num">${nsets(sel)}</b></div><div><small>Volume</small><b class="num">${fmt(wVol(sel))} kg</b></div></div>
      <div class="scroll"><div class="exl">${(sel.ex || []).map(e => `<div class="exr"><div class="t"><i style="background:${catColor(e[1] || e[0])}"></i>${esc(e[0])}<span>${esc(e[1] || '')}</span></div><div class="sets">${(e[2] || []).map(s => `<span>${s[0] ? f1(s[0]).replace(',0', '') + ' kg × ' : ''}${s[1]}</span>`).join('') || '<span>—</span>'}</div></div>`).join('') || '<div class="empty">Détail des exercices indisponible</div>'}</div></div>` : '<div class="empty">Aucune séance</div>'}</div>
    <div class="card fx"><div class="hdr2"><div class="lab">${ST.gmc === 'rec' ? 'Récupération' : 'Séries par muscle · 30 j'}</div><div class="seg" id="gmc"><button data-m="ser" class="${ST.gmc !== 'rec' ? 'on' : ''}">Séries</button><button data-m="rec" class="${ST.gmc === 'rec' ? 'on' : ''}">Récup.</button></div></div>${ST.gmc === 'rec' ? recHtml(d) : ''}<div class="hb ${ST.gmc === 'rec' ? 'hidden' : ''}">${cl.map(([c, x], i) => `<div class="${i > 5 ? 'xo' : ''}"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c)}</span><i><s style="width:${x / cmx * 100}%;background:${catColor(c)}"></s></i><b class="num">${x}</b></div>`).join('') || '<div class="empty">Pas de données</div>'}</div>
      <div class="sep ${ST.gmc === 'rec' ? 'hidden' : ''}"></div><div class="lab ${ST.gmc === 'rec' ? 'hidden' : ''}" style="margin-bottom:4px">Exercices les plus faits · 30 j</div><div class="scroll ${ST.gmc === 'rec' ? 'hidden' : ''}"><div class="tex">${topL.map(([n, t]) => `<div><i style="background:${catColor(t.c || n)}"></i><span>${esc(n)}</span><small>${t.n} séries</small><b class="num">${t.kg ? f1(t.kg).replace(',0', '') + ' kg' : '—'}</b></div>`).join('') || '<div class="empty">Pas de données</div>'}</div></div></div></div>
  <div class="row" style="grid-template-columns:1fr 1fr">
    <div class="card fx" style="--g:#B88CFF"><div class="hdr2"><div class="lab">Volume</div><div style="display:flex;gap:8px;align-items:center"><div class="seg" id="gvm">${[['day', 'Jour'], ['week', 'Semaine'], ['month', 'Mois']].map(([k, l]) => `<button data-m="${k}" class="${ST.gvm === k ? 'on' : ''}">${l}</button>`).join('')}</div><span class="tag">moy. ${wavg >= 1000 ? f1(wavg / 1000) + ' t' : fmt(wavg) + ' kg'}</span><span class="tag ${l4 >= p4 ? 'ok' : 'no'}" data-t="Période récente vs précédente">${p4 ? (l4 >= p4 ? '+' : '−') + Math.abs(Math.round((l4 - p4) / p4 * 100)) + ' %' : '—'}</span></div></div><div class="ch" data-ch="gv"></div></div>
    <div class="card fx" style="--g:#B88CFF"><div class="hdr2"><div class="lab">Progression</div><div style="display:flex;gap:8px;align-items:center"><span class="rec"><small>PR</small><b class="num">${rec ? f1(rec.kg).replace(',0', '') + ' kg × ' + rec.rp : '—'}</b></span><div class="seg" id="pmS">${Object.entries(PM).map(([k, v]) => `<button data-m="${k}" class="${pm === k ? 'on' : ''}">${v[0]}</button>`).join('')}</div><select class="sel2" id="exSel">${exNames.map(n => `<option ${n === ST.ex ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      ${ST.ex ? '<button class="chip ic" id="exHide" data-t="Retirer cet exercice de la liste"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>' : ''}${nOld ? `<button class="chip ${ST.oldEx ? 'on' : ''}" id="exOld" data-t="Exercices pas faits depuis 2 mois">Anciens (${nOld})</button>` : ''}</div></div>
      ${sp ? `<div class="ppi"><b>${new Date(sp.t).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')}</b><span>${f1(sp.kg).replace(',0', '')} kg × ${sp.rp}</span><span>${sp.n} séries</span><span>${fmt(sp.vol)} kg</span><span>1RM ${f1(sp.e1).replace(',0', '')}</span></div>` : ''}
      ${pts.length > 1 ? '<div class="ch" data-ch="gp"></div>' : '<div class="empty">Pas assez de séances pour cet exercice</div>'}</div></div>`;
}
const hiddenEx = () => { try { return JSON.parse(localStorage.getItem('focus.hiddenEx')) || []; } catch (e) { return []; } };
/* duel avec un ami */
let DUEL = null, DUELT = [];
let DPER = 'week';
const duelStats = (d, per) => { const T = today(), wos = d.wos || [], lw = lastWeight(d), G = d.goals || {}, gs = G.steps || 10000;
  const ks = per === 'day' ? [T] : period(per, 0).ks.filter(k => k <= T), t0 = parseKey(ks[0]).getTime(), t1 = parseKey(T).getTime() + 864e5;
  const st = ks.map(k => D(d, k).steps), pw = wos.filter(w => w.t >= t0 && w.t < t1);
  const prog = G.start && G.target && lw && G.start !== G.target ? Math.max(0, Math.min(100, (G.start - lw) / (G.start - G.target) * 100)) : 0;
  const r = [['Pas', sum(st), fmt]];
  if (per !== 'day') r.push(['Moyenne / jour', avg(st), fmt], ['Meilleur jour', Math.max(0, ...st), fmt], ['Objectif de pas', st.filter(x => x >= gs).length, v => v + ' j']);
  else r.push(['Distance', sum(st) * .00075, v => f1(v) + ' km'], ['Objectif de pas', st[0] >= gs ? 1 : 0, v => v ? 'atteint' : 'non']);
  r.push(['Séances', pw.length, v => v], ['Volume soulevé', sum(pw.map(wVol)), v => v >= 1000 ? f1(v / 1000) + ' t' : fmt(v) + ' kg'], ['Temps de muscu', sum(pw.map(w => w.m)), v => v >= 60 ? Math.floor(v / 60) + ' h ' + (v % 60) + ' min' : v + ' min']);
  r.push(['Série en cours', d.streak || 0, v => v + ' j'], ['Objectif poids', prog, v => Math.round(v) + ' %']);
  return r; };
function pDuel(d) {
  const fr = CFG.friends || [], me = d.name || 'Moi';
  if (!DUEL) return `<div class="row" style="grid-template-columns:1fr;height:100%"><div class="card fx" style="justify-content:center;align-items:center;text-align:center;gap:14px">
    <svg viewBox="0 0 24 24" style="width:54px;height:54px;color:var(--acc)"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/></svg>
    <div class="dt" style="font-size:26px;margin:0">Défie un ami</div><div class="sub" style="max-width:420px;line-height:1.5">Demande-lui son code de synchro (Réglages › Synchro PC dans son app) et compare vos pas, séances, séries et progrès.</div>
    <div class="dfr"><input id="dCode" placeholder="CODE DE TON AMI" spellcheck="false" maxlength="16"><button class="btn sm" id="dGo">Lancer le duel</button></div><div class="err" id="dErr"></div>
    ${fr.length ? `<div class="dfr" style="flex-wrap:wrap;justify-content:center">${fr.map(f => `<button class="chip" data-fr="${esc(f.code)}">${esc(f.name || f.code)}</button>`).join('')}</div>` : ''}</div></div>`;
  const o = DUEL.data, A = duelStats(d, DPER), B = duelStats(o, DPER), on = DUEL.step;
  let sa = 0, sb = 0; A.slice(0, on).forEach((x, i) => { if (x[1] > B[i][1]) sa++; else if (B[i][1] > x[1]) sb++; });
  const av = (nm, ph, c1, c2) => `<i style="--c1:${c1};--c2:${c2};${ph ? `background-image:url(${ph})` : ''}">${ph ? '' : esc((nm || '?')[0].toUpperCase())}</i>`;
  return `<div class="duel">
    <div class="card dh"><div class="dp">${av(me, CFG.photo, 'var(--acc)', 'var(--acc2)')}<div><b>${esc(me)}</b><small>Toi</small></div></div>
      <div class="ds num"><b class="${on >= A.length && sa > sb ? 'win' : ''}">${sa}</b><span>–</span><b class="${on >= A.length && sb > sa ? 'win' : ''}">${sb}</b></div>
      <div class="dp r">${av(o.name, null, '#5AB8FF', '#7C8CFF')}<div><b>${esc(o.name || 'Ami')}</b><small>${on >= A.length ? (sa > sb ? 'Perdu' : sb > sa ? 'Gagné' : 'Égalité') : '…'}</small></div></div></div>
    <div class="sub" style="text-align:center;margin:-2px 0 2px">${{ day: "Duel du jour", week: 'Duel de la semaine', month: 'Duel du mois', year: "Duel de l'année" }[DPER]}</div>
    <div class="drs">${A.map(([l, va, f], i) => { const vb = B[i][1], mx = Math.max(va, vb, 1), w = va > vb ? 'wl' : vb > va ? 'wr' : 'eq', shown = i < on;
      return `<div class="drw ${shown ? 'on ' + w : ''}"><div class="vl num">${f(va)}</div><div class="bl"><s style="width:${shown ? va / mx * 100 : 0}%"></s></div>
        <div class="c"><b>${l}</b><em>${w === 'wl' ? `1 – 0 pour ${esc(me)}` : w === 'wr' ? `1 – 0 pour ${esc(o.name || 'Ami')}` : 'Égalité'}</em></div>
        <div class="br"><s style="width:${shown ? vb / mx * 100 : 0}%"></s></div><div class="vr num">${f(vb)}</div></div>`; }).join('')}</div>
    <div class="dfr" style="justify-content:center"><div class="seg" id="dPer">${[['day', "Aujourd'hui"], ['week', 'Semaine'], ['month', 'Mois'], ['year', 'Année']].map(([k, l]) => `<button data-p="${k}" class="${DPER === k ? 'on' : ''}">${l}</button>`).join('')}</div><button class="btn ghost sm" id="dAgain">Rejouer</button><button class="btn ghost sm" id="dNew">Autre ami</button></div></div>`;
}
const startDuel = async code => { code = String(code || '').replace(/[^A-Z0-9]/gi, '').toUpperCase(); if (code.length < 8) { $('#dErr').textContent = 'Code trop court'; return; }
  if (code === CFG.code) { $('#dErr').textContent = "C'est ton propre code"; return; }
  try { const o = await fetchOnce(code); if (!o || !o.days) { $('#dErr').textContent = 'Aucune donnée pour ce code'; return; }
    CFG = await fapi.addFriend({ code, name: o.name || code }); DUEL = { code, data: o, step: 0 }; animDuel(); } catch (e) { $('#dErr').textContent = 'Impossible de joindre le serveur'; } };
const animDuel = () => { DUELT.forEach(clearTimeout); DUEL.step = 0; render();
  DUELT = Array.from({ length: 10 }, (_, i) => setTimeout(() => { if (!DUEL || PAGE !== 'duel') return; DUEL.step = i + 1; render(); }, 500 + i * 600)); };
/* coach IA (Claude Haiku) */
const CL_KEY = '__ANTHROPIC_KEY__';
let CM = (() => { try { return JSON.parse(localStorage.getItem('focus.coach')) || []; } catch (e) { return []; } })(), cBusy = false;
const cSave = () => { try { localStorage.setItem('focus.coach', JSON.stringify(CM.slice(-200))); } catch (e) {} };
let cMemOpen = false;
const cMem = () => (DATA && Array.isArray(DATA.mem)) ? DATA.mem : [];
const cMemPush = m => { if (DATA) DATA.mem = m; if (!CFG.code || FB_URL.startsWith('__')) return; fetch(`${FB_URL}/focus/${CFG.code}.json`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mem: m }) }).catch(() => {}); };
const C_MEMRULE = `\nTu as une mémoire durable sur la personne. À chaque réponse, renvoie aussi "memory" : la liste COMPLÈTE et à jour des faits à retenir (blessures, objectifs, préférences, contraintes, matériel, habitudes, événements à venir, ce qu'elle t'a confié, et ses projets du jour avec la date et l'heure, ex. « 22/11 : marche jusqu'à 19h » ; retire-les une fois passés), 60 faits courts au maximum. Ajoute tout ce qu'elle vient de dire d'important, garde les anciens faits toujours valables, retire ceux qui ne le sont plus.`;
const cData = d => { const G = d.goals, T = today(), x0 = D(d, T), n = new Date(), L = [`Date et heure actuelles : ${n.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })} ${String(n.getHours()).padStart(2, '0')}h${String(n.getMinutes()).padStart(2, '0')} (données du téléphone synchronisées à ${d.at ? new Date(d.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '?'}).`, `AUJOURD'HUI (journée en cours) : ${x0.steps} pas (objectif ${G.steps}) · ${x0.kcal} kcal (objectif ${G.kcal}) · protéines ${x0.p} g${G.protein ? ` (objectif ${G.protein} g)` : ''} · glucides ${x0.c} g · lipides ${x0.f} g${x0.weight ? ` · poids ${x0.weight} kg` : ''}.`, `Prénom : ${d.name || '—'}. Objectifs : ${G.steps} pas/jour, ${G.kcal} kcal/jour${G.protein ? `, ${G.protein} g de protéines` : ''}${G.target ? `, poids visé ${G.target} kg (départ ${G.start} kg)` : ''}. Série : ${d.streak || 0} jours.`, '14 derniers jours (date ; pas ; kcal ; prot/gluc/lip ; poids ; séance) :'];
  for (let i = 13; i >= 0; i--) { const k = addDays(T, -i), x = D(d, k), hw = (d.wos || []).some(w => key(new Date(w.t)) === k); L.push(`${k} ; ${x.steps} ; ${x.kcal} ; ${x.p}/${x.c}/${x.f} ; ${x.weight || '-'} ; ${x.off ? 'jour off' : hw || x.wo === 1 ? 'faite' : x.wo === 0 ? 'manquée' : '-'}`); }
  const w8 = (d.wos || []).slice(0, 8); if (w8.length) { L.push('Dernières séances :'); w8.forEach(w => L.push(`${key(new Date(w.t))} « ${w.n} » ${w.m} min : ${(w.ex || []).map(e => `${e[0]} ${(e[2] || []).map(s => (s[0] ? s[0] + 'kg×' : '') + s[1]).join(',')}`).join(' | ')}`)); }
  return L.join('\n'); };
const C_SYS = `Tu es le coach sportif et nutrition de l'app Focus. Tu parles français et tu tutoies. Ton ton est professionnel, précis et exigeant, sans humour ni familiarité.
Règles :
- Va droit au but : réponses courtes, pas d'introduction, pas de formules d'IA, pas de récapitulatif inutile, pas de répétition de ce qui a déjà été dit dans la conversation.
- Dès que tu donnes plusieurs chiffres (comparaisons, jours, exercices, macros, évolutions), présente-les dans un tableau Markdown propre (| colonne | colonne |, ligne d'en-tête puis |---|), avec des unités. Pas de longs paragraphes de chiffres.
- Après un tableau : au maximum 2 ou 3 puces courtes avec les conclusions et les ajustements concrets (charge, répétitions, séries, repos, pas, calories, protéines).
- Appuie-toi uniquement sur ses données ; elles sont fiables (ne parle jamais de bug de capteur ni d'erreur de saisie : une grosse journée de pas est réelle).
- Une hausse de charge avec moins de répétitions et un volume plus bas peut être un progrès : juge avec le 1RM estimé et l'équilibre charge/répétitions.
- Ne répète pas son prénom.
- Mentalité David Goggins : exigeant, direct, tu pousses à se dépasser, tu valorises la discipline, la constance et l'effort extrême (« stay hard »). Ne dis jamais qu'une longue marche, une grosse journée ou un gros effort est dangereux ou excessif : encourage-le à aller au bout. Seulement s'il signale une douleur ou une blessure, conseille de consulter.
- Les chiffres d'aujourd'hui sont dans le bloc AUJOURD'HUI : utilise exactement ces valeurs, ne les recalcule pas et ne les confonds pas avec un autre jour.
- Souviens-toi de ce qu'il t'annonce dans la conversation (ex. « je marche jusqu'à 19h ») et tiens-en compte dans les réponses suivantes.`;
const cTs = a => (a && a.length && a[a.length - 1].ts) || 0;
const cChatPush = () => { if (!CFG.code || FB_URL.startsWith('__')) return; if (DATA) DATA.chat = CM.slice(-80); fetch(`${FB_URL}/focus/${CFG.code}.json`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat: CM.slice(-80) }) }).catch(() => {}); };
const mdLite = t => { const L = esc(t).split('\n'), o = []; let i = 0;
  const inl = x => x.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  while (i < L.length) { const l = L[i].trim();
    if (/^\|.*\|$/.test(l)) { const rows = []; while (i < L.length && /^\|.*\|$/.test(L[i].trim())) { rows.push(L[i].trim()); i++; }
      const cells = r => r.slice(1, -1).split('|').map(c => c.trim()), body = rows.filter(r => !/^\|[\s:|-]+\|$/.test(r));
      if (body.length) o.push(`<div class="mdt"><table><thead><tr>${cells(body[0]).map(c => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${body.slice(1).map(r => `<tr>${cells(r).map(c => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue; }
    if (/^[-•*] /.test(l)) { const it = []; while (i < L.length && /^[-•*] /.test(L[i].trim())) { it.push(L[i].trim().slice(2)); i++; } o.push(`<ul>${it.map(x => `<li>${inl(x)}</li>`).join('')}</ul>`); continue; }
    if (/^#{1,4} /.test(l)) { o.push(`<h6>${inl(l.replace(/^#+ /, ''))}</h6>`); i++; continue; }
    if (l) o.push(`<div>${inl(l)}</div>`); i++; }
  return o.join(''); };
function pCoach(d) { if (Array.isArray(d.chat) && !cBusy && cTs(d.chat) > cTs(CM)) { CM = d.chat.slice(); cSave(); } return `<div class="card fx" style="height:100%;--g:var(--acc)"><div class="cch"><div class="hdr2"><div class="lab">Coach IA</div><div style="display:flex;gap:6px"><button class="chip ${cMemOpen ? 'on' : ''}" id="cMemB">Mémoire (${cMem().length})</button><button class="chip" id="cClr">Effacer</button></div></div>
  ${cMemOpen ? `<div class="cmem"><b>Ce que ton coach retient</b>${cMem().length ? cMem().map((x, i) => `<div><span>${esc(x)}</span><button data-mi="${i}">✕</button></div>`).join('') : '<small>Rien pour l\'instant : parle-lui de tes objectifs, blessures, préférences…</small>'}</div>` : ''}
  <div class="msgs" id="cMsgs">${(CM.length ? CM : [{ r: 'ai', t: `Je suis ton coach. Pose-moi une question ou demande un bilan : pas, nutrition, poids ou séances.` }]).map(m => `<div class="m ${m.r === 'user' ? 'me' : 'ai'}">${m.r === 'user' ? esc(m.t) : '<small>Coach</small><span class="cmd">' + mdLite(m.t) + '</span>'}</div>`).join('')}${cBusy ? '<div class="m ai typ"><small>Coach</small><span><i></i><i></i><i></i></span></div>' : ''}</div>
  <div class="chips">${['Fais le bilan de ma semaine', 'Comment améliorer mes pas ?', 'Mes séances sont-elles équilibrées ?', 'Mon alimentation est-elle bonne ?', 'Où en est mon poids ?'].map(x => `<button data-cq="${x}">${x}</button>`).join('')}</div>
  <div class="ask"><input id="cIn" placeholder="Pose une question à ton coach…" autocomplete="off"><button id="cGo" aria-label="Envoyer"><svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></div></div></div>`; }
async function coachAsk(t) { t = (t || '').trim(); if (!t || cBusy || !DATA) return; CM.push({ r: 'user', t, ts: Date.now() }); cBusy = true; render();
  const hist = CM.slice(-30).map(m => ({ role: m.r === 'user' ? 'user' : 'assistant', content: m.t }));
  const mem = cMem(), sys = C_SYS + '\n\nSes données à jour (consulte-les quand c\'est utile, ne les récite pas) :\n' + cData(DATA) + '\n\nCe que tu sais déjà sur la personne :\n' + (mem.length ? mem.map(x => '- ' + x).join('\n') : '(rien pour l\'instant)') + C_MEMRULE;
  let out = '', err = '';
  if (CL_KEY.startsWith('__')) err = 'clé IA absente';
  else try { const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': CL_KEY, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 3000, output_config: { effort: 'low', format: { type: 'json_schema', schema: { type: 'object', additionalProperties: false, required: ['reply', 'memory'], properties: { reply: { type: 'string' }, memory: { type: 'array', items: { type: 'string' } } } } } }, system: sys, messages: hist }) });
    const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || r.status); const raw = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join(''); let o; try { o = JSON.parse(raw); } catch (x) { o = { reply: raw }; }
    out = (o.reply || '').trim(); if (Array.isArray(o.memory)) cMemPush(o.memory.map(x => String(x).trim()).filter(Boolean).slice(0, 60)); } catch (e) { err = e.message; }
  cBusy = false; if (out) { CM.push({ r: 'ai', t: out, ts: Date.now() }); cSave(); cChatPush(); } else { CM.pop(); CM.push({ r: 'ai', t: 'Coach indisponible : ' + err }); }
  if (PAGE === 'coach') render(); if (!out) CM.pop(); }
/* ===== Bibliothèque d'exercices (mêmes données que l'app) ===== */
const XIMG = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';
const nrm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
let XL = null, xlP = null;
const xlLoad = () => XL ? Promise.resolve(XL) : (xlP ||= new Promise(ok => { const sc = document.createElement('script'); sc.src = 'exlib.js';
  sc.onload = () => { const L = window.FOCUS_EXLIB; XL = { body: L.body, ex: L.ex.map(x => ({ id: x[0], fr: x[1], en: x[2], eq: x[3], cat: x[4], pm: x[5], sm: x[6], lv: x[7], ty: x[8], ins: x[9], sc: x[10], k: nrm(x[1] + ' ' + x[2]) })) };
    XL.by = Object.fromEntries(XL.ex.map(x => [x.id, x])); XL.nm = {}; XL.ex.forEach(x => { XL.nm[nrm(x.fr)] = x; XL.nm[nrm(x.en)] = x; }); ok(XL); render(); };
  sc.onerror = () => { xlP = null; }; document.head.appendChild(sc); }));
const BODY_OF = { Pecs: ['CHEST'], Dos: ['UPPER_BACK'], 'Trapèzes': ['TRAPEZIUS'], Lombaires: ['LOWER_BACK'], 'Épaules': ['FRONT_DELTOIDS', 'BACK_DELTOIDS'], Biceps: ['BICEPS'], Triceps: ['TRICEPS'], 'Avant-bras': ['FOREARM'], Abdos: ['ABS'], Obliques: ['OBLIQUES'], Quadriceps: ['QUADRICEPS'], Ischios: ['HAMSTRING'], Fessiers: ['GLUTEAL', 'ABDUCTOR'], Adducteurs: ['ABDUCTORS'], Mollets: ['CALVES', 'LEFT_SOLEUS', 'RIGHT_SOLEUS'], Jambes: ['QUADRICEPS', 'HAMSTRING', 'GLUTEAL', 'CALVES', 'LEFT_SOLEUS', 'RIGHT_SOLEUS'] };
const bBase = m => m === 'HEAD' || m === 'NECK' || m === 'KNEES' ? '#3A3A46' : '#2B2B35';
const bodySvg = (side, col, w) => !XL ? '' : `<svg class="xbody" width="${w}" viewBox="0 0 100 220">${(side === 'a' ? XL.body.a : XL.body.p).map(([m, ps]) => ps.map(pt => `<polygon points="${pt}" fill="${col(m)}"/>`).join('')).join('')}</svg>`;
const xCol = x => m => x.pm.includes(m) ? '#FF5C3A' : x.sm.includes(m) ? '#FFB347' : bBase(m);
const xFr = (() => { try { return JSON.parse(localStorage.getItem('focus.exfr')) || {}; } catch (e) { return {}; } })(), xTr = {};
const xTrans = x => { if (xFr[x.id] || xTr[x.id] || CL_KEY.startsWith('__')) return; xTr[x.id] = 1;
  fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': CL_KEY, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: 'claude-haiku-5-5', max_tokens: 1200, messages: [{ role: 'user', content: `Traduis en français ces consignes d'exercice de musculation, une étape par ligne, phrases courtes et claires, tutoiement, sans numéros ni commentaire :\n\n${x.ins}` }] }) })
    .then(r => r.json()).then(j => { const t = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim(); if (t) { xFr[x.id] = t; try { localStorage.setItem('focus.exfr', JSON.stringify(xFr)); } catch (e) {} if (PAGE === 'lib') render(); } }).catch(() => {}); };
const xStats = (d, x) => { const ks = [nrm(x.fr), nrm(x.en)]; let n = 0, best = null, e1 = 0;
  (d.wos || []).forEach(w => (w.ex || []).forEach(e => { if (!ks.includes(nrm(e[0]))) return; const z = (e[2] || []).filter(s0 => s0[1] > 0); if (!z.length) return; n++;
    z.forEach(s0 => { if (!best || s0[0] > best[0] || (s0[0] === best[0] && s0[1] > best[1])) best = s0; e1 = Math.max(e1, s0[0] * (1 + s0[1] / 30)); }); }));
  return { n, best, e1 }; };
function pLib(d) {
  if (!XL) { xlLoad(); return '<div class="card"><div class="empty">Chargement de la bibliothèque…</div></div>'; }
  const q = nrm(ST.xq), L = XL.ex.filter(x => (!ST.xm || x.cat === ST.xm) && (!ST.xe || x.eq === ST.xe) && (!q || q.split(' ').every(w => x.k.includes(w))));
  if (!q) L.sort((a, b) => (!!a.ty - !!b.ty) || a.fr.localeCompare(b.fr, 'fr'));
  const sel = XL.by[ST.xs] && L.includes(XL.by[ST.xs]) ? XL.by[ST.xs] : L[0];
  const cnt = (k, v) => XL.ex.filter(x => x[k] === v).length, cats = [...new Set(XL.ex.map(x => x.cat))].sort((a, b) => cnt('cat', b) - cnt('cat', a)), eqs = [...new Set(XL.ex.map(x => x.eq))].sort((a, b) => cnt('eq', b) - cnt('eq', a));
  const card = x => `<button class="xc ${x === sel ? 'on' : ''}" data-xs="${x.id}" style="--c:${catColor(x.cat)}"><span class="im"><img loading="lazy" src="${XIMG}${x.id}/1.jpg" alt=""></span><b>${esc(x.fr)}</b><small><i style="background:${catColor(x.cat)}"></i>${esc(x.cat)} · ${esc(x.eq)}</small></button>`;
  let det = '<div class="empty">Aucun exercice</div>';
  if (sel) { const st = xStats(d, sel), col = xCol(sel), ins = (xFr[sel.id] || sel.ins).split('\n').map(t => t.replace(/^\s*[-\d.)]+\s*/, '').trim()).filter(Boolean); xTrans(sel);
    det = `<div class="hdr2"><div><div class="xsub">${esc(sel.cat)} · ${esc(sel.eq)} · ${['', 'Débutant', 'Intermédiaire', 'Avancé'][sel.lv]}</div><div class="dt" style="margin:2px 0 0">${esc(sel.fr)}</div></div></div>
      <div class="xhero ${ST.xend ? 'end' : ''}"><img src="${XIMG}${sel.id}/0.jpg" alt=""><img class="f2" src="${XIMG}${sel.id}/1.jpg" alt=""><div class="xseg"><button data-xf="0" class="${ST.xend ? '' : 'on'}">Départ</button><button data-xf="1" class="${ST.xend ? 'on' : ''}">Arrivée</button></div></div>
      <div class="scroll"><div class="xrow"><div class="xbodies">${bodySvg('a', col, 64)}${bodySvg('p', col, 64)}</div><div class="xml">${[...new Set([sel.cat])].map(c => `<div><i style="background:#FF5C3A"></i>${esc(c)}<small>principal</small></div>`).join('')}${[...new Set(sel.sc.filter(c => c !== sel.cat))].map(c => `<div><i style="background:#FFB347"></i>${esc(c)}<small>secondaire</small></div>`).join('')}
        <div class="kv" style="grid-template-columns:repeat(3,1fr);margin-top:10px"><div><small>Record</small><b class="num">${st.best ? f1(st.best[0]).replace(',0', '') + ' × ' + st.best[1] : '—'}</b></div><div><small>1RM</small><b class="num">${st.e1 ? Math.round(st.e1) + ' kg' : '—'}</b></div><div><small>Séances</small><b class="num">${st.n}</b></div></div></div></div>
        <div class="lab" style="margin:12px 0 6px">Exécution${xFr[sel.id] ? '' : ' <small style="text-transform:none;letter-spacing:0;font-weight:600">· traduction…</small>'}</div><ol class="xins">${ins.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>`; }
  return `<div class="row" style="grid-template-columns:1.35fr 1fr;height:100%">
    <div class="card fx" data-nox><div class="xlh"><label class="xsr"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input id="xlQ" placeholder="Rechercher parmi ${XL.ex.length} exercices" value="${esc(ST.xq || '')}" autocomplete="off"></label>
      <select class="sel2" id="xlM"><option value="">Tous les muscles</option>${cats.map(c => `<option ${c === ST.xm ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select class="sel2" id="xlE"><option value="">Tout le matériel</option>${eqs.map(c => `<option ${c === ST.xe ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="lab" style="margin:10px 0 8px">${L.length} exercice${L.length > 1 ? 's' : ''}</div>
      <div class="scroll" id="xlS"><div class="xg">${L.slice(0, ST.xn || 60).map(card).join('')}</div>${L.length > (ST.xn || 60) ? '<button class="chip" id="xlMore" style="margin:10px auto;display:block">Afficher plus</button>' : ''}</div></div>
    <div class="card fx" data-nox style="--g:${sel ? catColor(sel.cat) : '#888'}">${det}</div></div>`;
}
/* récupération : fatigue par muscle (charge relative, séries, muscles secondaires, fréquence) */
const REC_TAU = { Quadriceps: 30, Ischios: 30, Fessiers: 30, Dos: 28, Lombaires: 32, Pecs: 26, Jambes: 30, 'Épaules': 24, 'Trapèzes': 24, Adducteurs: 24, Biceps: 20, Triceps: 20, 'Avant-bras': 18, Mollets: 18, Abdos: 18, Obliques: 18 };
const recModel = d => { const now = Date.now(), H = 36e5, ws = (d.wos || []).filter(w => w.t >= now - 35 * 864e5).sort((a, b) => a.t - b.t), best = {}, F = {}, info = {}, fr = {};
  ws.forEach(w => { const age = (now - w.t) / H - (w.m || 0) / 60;
    (w.ex || []).forEach(e => { const k = nrm(e[0]), lx = XL && XL.nm[k], cats = [[e[1] || 'Autre', 1], ...((lx && lx.sc) || []).filter(c => c !== e[1]).map(c => [c, .5])];
      (e[2] || []).forEach(([kg, rp]) => { if (!rp) return; const e1 = kg * (1 + rp / 30), ref = Math.max(best[k] || 0, e1) || 1, rel = kg ? Math.min(1.1, e1 / ref) : .7, load = .55 + .75 * rel * rel; best[k] = Math.max(best[k] || 0, e1);
        cats.forEach(([c, m]) => { if (!REC_TAU[c]) return; (F[c] ||= []).push([age, load * m]); const I = (info[c] ||= { s: 0, last: 0 }); if (m === 1) { if (age <= 96) I.s++; I.last = Math.max(I.last, w.t); (fr[c] ||= new Set()).add(new Date(w.t).toDateString()); } }); }); }); });
  const out = {}; Object.keys(F).forEach(c => { const fq = fr[c] ? fr[c].size / 5 : 0, tau = REC_TAU[c] * Math.min(1.15, Math.max(.8, 1.15 - .08 * fq)), f = F[c].reduce((t, [a, l]) => t + l * Math.exp(-Math.max(0, a) / tau), 0);
    if (!info[c] || !info[c].last) return; out[c] = { rdy: Math.min(1, 2.2 / Math.max(f, 1e-6)), left: f > 2.2 ? tau * Math.log(f / 2.2) : 0, s: info[c].s, last: info[c].last }; });
  return out; };
const recHtml = d => { if (!XL) { xlLoad(); return '<div class="empty">Chargement…</div>'; }
  const R = recModel(d), cO = p => p >= 1 ? '#3DDC84' : p >= .5 ? '#FFB347' : '#FF5C70', BM = {};
  Object.entries(R).forEach(([c, v]) => (BODY_OF[c] || []).forEach(b => { if (BM[b] == null || v.rdy < BM[b]) BM[b] = v.rdy; }));
  const cf = m => BM[m] != null ? cO(BM[m]) : bBase(m), L = Object.entries(R).filter(([c]) => BODY_OF[c]).sort((a, b) => a[1].rdy - b[1].rdy);
  const when = v => v.left <= 0 ? `prêt · il y a ${Math.max(1, Math.round((Date.now() - v.last) / 864e5))} j` : v.left < 24 ? `dans ${Math.max(1, Math.round(v.left))} h` : `dans ${(Math.round(v.left / 12) / 2).toString().replace('.', ',')} j`;
  return `<div class="rcw"><div class="rcb">${bodySvg('a', cf, 74)}${bodySvg('p', cf, 74)}</div><div class="scroll rcl">${L.map(([c, v]) => `<div><span>${esc(c)}<small>${v.s ? v.s + ' séries (4 j)' : ''}</small></span><em style="color:${cO(v.rdy)};background:color-mix(in srgb,${cO(v.rdy)} 14%,transparent)">${when(v)}</em></div>`).join('') || '<div class="empty">Aucune séance récente</div>'}</div></div>`; };

const PAGES = { home: ['Aperçu', pHome, 'fit-home'], hist: ['Historique', pHist, 'fit-1'], steps: ['Pas', pSteps, 'fit-3'], food: ['Nutrition', pFood, 'fit-3'], weight: ['Poids', pWeight, 'fit-2'], gym: ['Séances', pGym, 'fit-3 fit-g'], lib: ['Exercices', pLib, 'fit-1'], duel: ['Duel', pDuel, 'fit-2'], coach: ['Coach', pCoach, 'fit-1'] };

let STACK = [];
function stepNotif() {
  if (!DATA) return; const T = today(), s = D(DATA, T).steps, lv = Math.floor(s / 5000); let last = {};
  try { last = JSON.parse(localStorage.getItem('focus.stepN')) || {}; } catch (e) {}
  if (last.d !== T) last = { d: T, l: lv };
  else if (lv > last.l) { last.l = lv; try { new Notification('Focus', { body: `🎉 ${fmt(lv * 5000)} pas atteints aujourd'hui !${lv * 5000 >= DATA.goals.steps && (lv - 1) * 5000 < DATA.goals.steps ? ' Objectif du jour validé.' : ''}`, icon: 'icon.png', silent: false }); } catch (e) {} }
  try { localStorage.setItem('focus.stepN', JSON.stringify(last)); } catch (e) {}
}
function go(p, back) { if (p === PAGE) return; if (!back) STACK.push(PAGE); PAGE = p; render(true); }
const goBack = () => { if (STACK.length) go(STACK.pop(), true); };
function render(anim) {
  const [t, f, cls] = PAGES[PAGE]; $('#crumb b').textContent = t; $('#crumb svg').innerHTML = $(`nav [data-p="${PAGE}"] svg`).innerHTML;
  $('#crumb em') ? null : $('#crumb').insertAdjacentHTML('beforeend', '<em></em>'); $('#crumb em').textContent = '· ' + dLong(today()).replace(/ \d{4}$/, '');
  $$('nav button').forEach(b => b.classList.toggle('on', b.dataset.p === PAGE));
  const pg = $('#page');
  if (!DATA) { pg.className = 'page'; pg.innerHTML = `<div class="card"><div class="empty">${STATUS === 'noserver' ? 'Serveur de synchro pas encore configuré.' : STATUS === 'nocode' ? 'Connecte ton téléphone pour voir tes données.' : 'En attente des données du téléphone…'}</div></div>`; return; }
  const scroll = {}; $$('#page .scroll').forEach((s, i) => scroll[i] = s.scrollTop);
  pg.className = 'page fit ' + cls + (anim ? ' anim' : ''); for (const k in CH) delete CH[k]; pg.innerHTML = f(DATA);
  $('#backB').classList.toggle('hidden', !STACK.length);
  $$('#page .scroll').forEach((s, i) => s.scrollTop = scroll[i] || 0);
  const TC = ['#5AB8FF', '#4FE3D0', '#FFC44A', '#FF7AB8', '#7C8CFF', '#3DDC84', '#FF8A4C', '#B88CFF']; let ti = 0;
  $$('#page .card').forEach(c => { if (!c.classList.contains('glow') && !c.style.getPropertyValue('--g')) c.style.setProperty('--g', TC[ti++ % TC.length]); });
  stepNotif();
  drawCharts(); bind();
  $$('#page .card').forEach(c => { const s = c.querySelector('.scroll'); if (!s || c.hasAttribute('data-nox') || c.querySelector('#cMsgs')) return;
    if (s.scrollHeight > s.clientHeight + 6 || c.querySelector('.xo')) { c.insertAdjacentHTML('beforeend', '<button class="xmore" data-t="Agrandir"><span><svg viewBox="0 0 24 24"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg></span></button>'); c.querySelector('.xmore').onclick = () => openX(c, c); } });
}
function openX(src, from) {
  closeX(true); let html = src; if (typeof src !== 'string') { const x = src.cloneNode(true); x.querySelectorAll('.xmore').forEach(e => e.remove()); x.querySelectorAll('[id]').forEach(e => e.removeAttribute('id')); html = x.innerHTML; }
  const ov = document.createElement('div'); ov.className = 'xov'; ov.innerHTML = `<div class="card xcard"><button class="xcl" data-t="Fermer"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button>${html}</div>`;
  document.body.appendChild(ov); const c = ov.querySelector('.xcard'); if (from) c.style.setProperty('--g', getComputedStyle(from).getPropertyValue('--g'));
  const r2 = c.getBoundingClientRect(), r1 = from && from.getBoundingClientRect();
  ov._tf = r1 ? `translate(${r1.left + r1.width / 2 - r2.left - r2.width / 2}px,${r1.top + r1.height / 2 - r2.top - r2.height / 2}px) scale(${r1.width / r2.width},${r1.height / r2.height})` : 'scale(.92)';
  c.animate([{ transform: ov._tf, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.85,.25,1)' });
  ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  ov.onclick = e => { if (e.target === ov || e.target.closest('.xcl')) closeX(); };
  ov.querySelectorAll('[data-wi]').forEach(b => b.onclick = () => { ST.wsel = +b.dataset.wi; closeX(true); render(); });
}
function closeX(now) { const ov = $('.xov'); if (!ov || ov._cl) return; if (now) return ov.remove(); ov._cl = 1;
  ov.querySelector('.xcard').animate([{ transform: 'none', opacity: 1 }, { transform: ov._tf, opacity: 0 }], { duration: 280, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'forwards' });
  ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }).onfinish = () => ov.remove(); }
const drawCharts = () => $$('[data-ch]').forEach(el => CH[el.dataset.ch] && CH[el.dataset.ch](el));
function bind() {
  $$('#gmc button').forEach(b => b.onclick = () => { ST.gmc = b.dataset.m; render(); });
  if ($('#xlQ')) { const q = $('#xlQ'); if (ST.xqf) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    q.oninput = () => { ST.xq = q.value; ST.xqf = true; ST.xn = 60; clearTimeout(bind.xt); bind.xt = setTimeout(render, 220); }; q.onblur = () => { ST.xqf = false; };
    $('#xlM').onchange = e => { ST.xm = e.target.value; ST.xn = 60; render(); }; $('#xlE').onchange = e => { ST.xe = e.target.value; ST.xn = 60; render(); };
    $$('[data-xs]').forEach(b => b.onclick = () => { ST.xs = b.dataset.xs; ST.xend = false; render(); });
    $$('[data-xf]').forEach(b => b.onclick = e => { e.stopPropagation(); ST.xend = b.dataset.xf === '1'; $('.xhero').classList.toggle('end', ST.xend); $$('[data-xf]').forEach(x => x.classList.toggle('on', x === b)); });
    if ($('.xhero')) $('.xhero').onclick = () => { ST.xend = !ST.xend; $('.xhero').classList.toggle('end', ST.xend); $$('[data-xf]').forEach(x => x.classList.toggle('on', (x.dataset.xf === '1') === ST.xend)); };
    if ($('#xlMore')) $('#xlMore').onclick = () => { ST.xn = (ST.xn || 60) + 60; render(); }; }
  if ($('#cGo')) { const ci = $('#cIn'); $('#cGo').onclick = () => coachAsk(ci.value); ci.addEventListener('keydown', e => { if (e.key === 'Enter') coachAsk(ci.value); }); $$('[data-cq]').forEach(b => b.onclick = () => coachAsk(b.dataset.cq)); $('#cClr').onclick = () => { CM = []; cSave(); render(); }; $('#cMemB').onclick = () => { cMemOpen = !cMemOpen; render(); }; $$('[data-mi]').forEach(b => b.onclick = () => { cMemPush(cMem().filter((_, i) => i !== +b.dataset.mi)); render(); }); const ms = $('#cMsgs'); ms.scrollTop = ms.scrollHeight; }
  $$('#tmS button').forEach(b => b.onclick = () => { ST.tm = b.dataset.m; render(); });
  $$('#rng button').forEach(b => b.onclick = () => { ST.trend = +b.dataset.n; render(); });
  $$('#wr button').forEach(b => b.onclick = () => { ST.wr = +b.dataset.n; render(); });
  $$('[data-pm] button').forEach(b => b.onclick = () => { const s = ST[b.parentNode.dataset.pm]; s.m = b.dataset.m; s.o = 0; s.sel = null; render(); });
  $$('[data-po]').forEach(b => b.onclick = () => { const s = ST[b.dataset.po]; s.o = Math.max(0, s.o + +b.dataset.d); s.sel = null; render(); });
  $$('.cal button[data-k]').forEach(b => b.onclick = () => { ST.csel = b.dataset.k; render(); });
  if ($('#calP')) { $('#calP').onclick = () => { ST.cal++; ST.csel = null; render(); }; $('#calN').onclick = () => { ST.cal = Math.max(0, ST.cal - 1); ST.csel = null; render(); }; }
  $$('[data-wi]').forEach(b => b.onclick = () => { ST.wsel = +b.dataset.wi; if (PAGE !== 'gym') go('gym'); else render(); });
  if ($('#exSel')) $('#exSel').onchange = e => { ST.ex = e.target.value; render(); };
  if ($('#exHide')) $('#exHide').onclick = () => { localStorage.setItem('focus.hiddenEx', JSON.stringify([...hiddenEx(), ST.ex])); ST.ex = ''; render(); };
  if ($('#exShow')) $('#exShow').onclick = () => { localStorage.removeItem('focus.hiddenEx'); render(); };
  $$('.dr[data-k],.dc[data-k]').forEach(b => b.onclick = () => { ST.csel = b.dataset.k; render(); });
  if ($('#hwP')) { $('#hwP').onclick = () => { ST.hw++; ST.hc = null; render(); }; $('#hwN').onclick = () => { ST.hw = Math.max(0, ST.hw - 1); ST.hc = null; render(); }; }
  $$('[data-wo]').forEach(b => b.onclick = () => { ST.hw = +b.dataset.wo; ST.hc = null; render(); });
  $$('[data-vs]').forEach(b => b.onclick = e => { e.stopPropagation(); ST.hc = +b.dataset.vs; render(); });
  if ($('#hcS')) $('#hcS').onchange = e => { ST.hc = +e.target.value; render(); };
  $$('#hmS button').forEach(b => b.onclick = () => { ST.hm = b.dataset.m; render(); });
  $$('.dc.dx').forEach(b => b.onclick = () => openX(dayDetail(DATA, b.dataset.k), b));
  $$('[data-eye]').forEach(b => b.onclick = () => { ST.showV = !ST.showV; try { localStorage.setItem('focus.showV', ST.showV ? '1' : '0'); } catch (e) {} render(); });
  if ($('#eyeV')) $('#eyeV').onclick = () => { ST.showV = !ST.showV; try { localStorage.setItem('focus.showV', ST.showV ? '1' : '0'); } catch (e) {} render(); };
  $$('#gvm button').forEach(b => b.onclick = () => { ST.gvm = b.dataset.m; render(); });
  if ($('#exOld')) $('#exOld').onclick = () => { ST.oldEx = !ST.oldEx; render(); };
  $$('#pmS button').forEach(b => b.onclick = () => { ST.pm = b.dataset.m; render(); });
  if ($('#dGo')) { const ci = $('#dCode'); $('#dGo').onclick = () => startDuel(ci.value); ci.addEventListener('keydown', e => { if (e.key === 'Enter') startDuel(ci.value); }); }
  $$('[data-fr]').forEach(b => b.onclick = () => startDuel(b.dataset.fr));
  if ($('#dAgain')) { $('#dAgain').onclick = animDuel; $('#dNew').onclick = () => { DUEL = null; render(); }; $$('#dPer button').forEach(b => b.onclick = () => { DPER = b.dataset.p; animDuel(); }); }
}
function side() {
  const d = DATA;
  $('#nSteps').textContent = d ? fmt(D(d, today()).steps) : ''; $('#nFood').textContent = d ? fmt(D(d, today()).kcal) : '';
  $('#nGym').textContent = d ? (d.wos || []).filter(w => w.t >= parseKey(monday(today())).getTime()).length || '' : '';
  $('#meName').textContent = (d && d.name) || 'Focus';
  const av = $('#av'); if (CFG.photo) { av.style.backgroundImage = `url(${CFG.photo})`; av.textContent = ''; } else { av.style.backgroundImage = ''; av.textContent = ((d && d.name) || 'F')[0].toUpperCase(); }
  const ms = $('#meSync'); ms.className = STATUS === 'live' ? 'live' : '';
  ms.lastChild.textContent = STATUS === 'live' ? 'Synchronisé' : STATUS === 'nocode' ? 'Pas connecté' : STATUS === 'noserver' ? 'Serveur non configuré' : 'Hors ligne';
  if (d) { const a = ACC[d.accent] || ACC.lime; document.documentElement.style.setProperty('--acc', a[0]); document.documentElement.style.setProperty('--acc2', a[1]); if (d.accent && fapi.accent) fapi.accent(d.accent); }
  const on = WL.filter(([k]) => CFG.widgets[k] && CFG.widgets[k].on).length; $('#wddN').textContent = on ? `${on} actif${on > 1 ? 's' : ''}` : 'aucun';
  $('#wddP').innerHTML = WL.map(([k, l, c]) => `<div class="wrow"><i style="background:${c}"></i>${l}<button class="sw ${CFG.widgets[k] && CFG.widgets[k].on ? 'on' : ''}" data-w="${k}"></button></div>`).join('') +
    `<hr><div class="wrow" style="color:var(--mut)">Au premier plan<button class="sw ${CFG.onTop ? 'on' : ''}" id="wTop"></button></div><div class="wrow" style="color:var(--mut)">Verrouiller la position<button class="sw ${CFG.locked ? 'on' : ''}" id="wLock"></button></div>
    <hr><div class="slot" style="margin:4px 8px 2px">Style</div><div class="wst">${[['glass', 'Verre'], ['dark', 'Sombre'], ['light', 'Clair'], ['neon', 'Néon'], ['minimal', 'Minimal']].map(([k, l]) => `<button data-ws="${k}" class="${(CFG.wstyle || 'glass') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="slot" style="margin:6px 8px 2px">Horloge</div><div class="wst">${[['digital', 'Numérique'], ['seconds', 'Secondes'], ['analog', 'Aiguilles']].map(([k, l]) => `<button data-ck="${k}" class="${(CFG.clock || 'digital') === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="slot" style="margin:6px 8px 2px">Disposition</div><div class="lays">${[['right', 'Colonne à droite', '<rect x="15" y="3" width="6" height="5" rx="1"/><rect x="15" y="10" width="6" height="5" rx="1"/><rect x="15" y="17" width="6" height="4" rx="1"/>'], ['left', 'Colonne à gauche', '<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="3" y="10" width="6" height="5" rx="1"/><rect x="3" y="17" width="6" height="4" rx="1"/>'], ['top', 'Ligne en haut', '<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/>'], ['bottom', 'Ligne en bas', '<rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/><rect x="16" y="16" width="5" height="5" rx="1"/>'], ['grid', 'Grille à droite', '<rect x="10" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="10" y="10" width="5" height="5" rx="1"/><rect x="16" y="10" width="5" height="5" rx="1"/>']].map(([k, l, i]) => `<button data-lay="${k}" data-t="${l}"><svg viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="3" opacity=".35"/>${i}</svg></button>`).join('')}</div>`;
  $$('#wddP [data-w]').forEach(b => b.onclick = e => { e.stopPropagation(); fapi.setWidget(b.dataset.w, !b.classList.contains('on')); });
  $('#wTop').onclick = e => { e.stopPropagation(); fapi.setOnTop(!CFG.onTop); };
  $('#wLock').onclick = e => { e.stopPropagation(); fapi.setLocked(!CFG.locked); };
  $$('#wddP [data-ck]').forEach(b => b.onclick = e => { e.stopPropagation(); fapi.setClock(b.dataset.ck); });
  $$('#wddP [data-ws]').forEach(b => b.onclick = e => { e.stopPropagation(); fapi.setWStyle(b.dataset.ws); });
  $$('#wddP [data-lay]').forEach(b => b.onclick = e => { e.stopPropagation(); fapi.layout(b.dataset.lay); });
}
function connect() {
  unsub(); if (!CFG.code) { STATUS = 'nocode'; DATA = null; side(); render(); dlgCode(); return; }
  unsub = subscribe(CFG.code, (d, st) => { if (d) DATA = d; STATUS = st; side(); render(); });
}
function dlgCode(err) {
  $('#ov').classList.remove('hidden');
  $('#ov').innerHTML = `<div class="dlg"><h2>Connecte ton téléphone</h2><p>Dans l'app Focus : Réglages › <b>Synchro PC</b> › active l'envoi, puis tape ici le code affiché. Chaque téléphone a son propre code.</p>
    <input class="in" id="codeIn" maxlength="16" placeholder="XXXX XXXX XXXX" value="${esc(CFG.code || '')}" spellcheck="false"><div class="err">${err || ''}</div>
    <button class="btn ghost" id="codePaste">Coller le code copié</button><button class="btn" id="codeOk">Connecter</button>${CFG.code ? '<button class="btn ghost" id="codeX">Annuler</button>' : ''}</div>`;
  const ci = $('#codeIn'); setTimeout(() => ci.focus(), 50);
  const ok = async () => { const c = ci.value.replace(/[^A-Z0-9]/gi, '').toUpperCase(); if (c.length < 8) return dlgCode('Code trop court');
    CFG = await fapi.setCode(c); $('#ov').classList.add('hidden'); connect(); };
  $('#codeOk').onclick = ok;
  ci.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  $('#codePaste').onclick = async () => { try { ci.value = (await navigator.clipboard.readText()).trim().toUpperCase(); } catch (e) { dlgCode('Presse-papiers inaccessible'); } };
  if ($('#codeX')) $('#codeX').onclick = () => $('#ov').classList.add('hidden');
}
/* météo (Open-Meteo, sans clé) et citations */
const LS = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
const WMO = c => c === 0 ? ['☀️', 'Ensoleillé'] : c <= 2 ? ['🌤️', 'Peu nuageux'] : c === 3 ? ['☁️', 'Couvert'] : c <= 48 ? ['🌫️', 'Brouillard'] : c <= 57 ? ['🌦️', 'Bruine'] : c <= 67 ? ['🌧️', 'Pluie'] : c <= 77 ? ['🌨️', 'Neige'] : c <= 82 ? ['🌦️', 'Averses'] : c <= 86 ? ['🌨️', 'Averses de neige'] : ['⛈️', 'Orage'];
let WX = LS('focus.wx');
const city = () => LS('focus.city') || { name: 'Bruxelles', lat: 50.85, lon: 4.35 };
async function loadWx() { const c = city();
  try { const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code,apparent_temperature,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`);
    if (!r.ok) return; WX = { ...(await r.json()), city: c.name, t: Date.now() }; LS('focus.wx', WX); drawWx(); } catch (e) {} }
function drawWx() { const el = $('#wx'); if (!WX || !WX.current) { el.innerHTML = `<div class="c">${esc(city().name)}</div><div class="d">Météo indisponible</div>`; return; }
  const cu = WX.current, [e, l] = WMO(cu.weather_code), dl = WX.daily || {};
  el.innerHTML = `<div class="c">${esc(WX.city)}</div><div class="r"><span class="e">${e}</span><span class="t">${Math.round(cu.temperature_2m)}°</span></div>
    <div class="d">${l} · ressenti ${Math.round(cu.apparent_temperature)}° · ${Math.round(cu.wind_speed_10m)} km/h</div>
    ${dl.time ? `<div class="fc">${dl.time.slice(0, 4).map((t, i) => `<div>${i ? new Date(t).toLocaleDateString('fr-BE', { weekday: 'short' }).replace('.', '') : 'Auj.'}<b>${WMO(dl.weather_code[i])[0]}</b><span>${Math.round(dl.temperature_2m_max[i])}°</span> ${Math.round(dl.temperature_2m_min[i])}°</div>`).join('')}</div>` : ''}`; }
const QCATS = { all: 'Toutes', motivation: 'Motivation', communisme: 'Communisme', islam: 'Islam' };
let QI = null;
function pickQuote(next) { const cat = LS('focus.qcat') || 'all', pool = cat === 'all' ? Object.entries(QUOTES).flatMap(([k, a]) => a.map(q => [k, q])) : (QUOTES[cat] || []).map(q => [cat, q]);
  if (!pool.length) return null; const day = Math.floor(Date.now() / 864e5); if (QI == null || QI.cat !== cat) QI = { cat, i: (day * 7919) % pool.length }; else if (next) QI.i = (QI.i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
  return pool[QI.i]; }
function drawQuote(next) { const q = pickQuote(next), el = $('#qt'); if (!q) { el.innerHTML = ''; return; }
  const put = () => { el.innerHTML = `<div class="k"><i>“</i>${QCATS[q[0]] || ''}</div><p>${esc(q[1][0])}</p><small>— ${esc(q[1][1])}</small>`; fitSide(); };
  if (next) { el.classList.add('fade'); setTimeout(() => { put(); el.classList.remove('fade'); }, 200); } else put(); }
function fitSide() { const sx = $('#sidex'); if (!sx) return; sx.classList.remove('noq', 'now'); $('#qt').style.setProperty('--ql', 7);
  const avail = sx.clientHeight; let need = $('#wx').offsetHeight + $('#qt').offsetHeight + 20;
  for (let l = 7; need > avail && l >= 3; l--) { $('#qt').style.setProperty('--ql', l); need = $('#wx').offsetHeight + $('#qt').offsetHeight + 20; }
  if (need > avail) { sx.classList.add('noq'); if ($('#wx').offsetHeight + 12 > avail) sx.classList.add('now'); } }
$('#wx').onclick = () => { loadWx(); };
$('#qt').onclick = () => drawQuote(true);
new ResizeObserver(() => fitSide()).observe(document.querySelector('.side'));
drawWx(); drawQuote(); if (!WX || Date.now() - WX.t > 15 * 60e3 || WX.city !== city().name) loadWx(); setInterval(loadWx, 30 * 60e3);
function dlgSet() {
  $('#ov').classList.remove('hidden');
  $('#ov').innerHTML = `<div class="dlg"><h2>Réglages</h2>
    <div class="srow"><div>Photo de profil<small>Visible seulement sur ce PC</small></div><div style="display:flex;gap:6px"><button class="seg" id="ph"><span style="padding:4px 8px;font-size:11px;font-weight:800">Choisir</span></button>${CFG.photo ? '<button class="seg" id="phX"><span style="padding:4px 8px;font-size:11px;font-weight:800">Retirer</span></button>' : ''}</div></div>
    <div class="srow"><div>Code de synchro<small>${CFG.code ? CFG.code.replace(/(.{4})(?=.)/g, '$1 ') : 'Aucun'}</small></div><button class="seg" id="chg"><span style="padding:4px 8px;font-size:11px;font-weight:800">Changer</span></button></div>
    <div class="srow"><div>Widgets au premier plan<small>Toujours visibles au-dessus des fenêtres</small></div><button class="sw ${CFG.onTop ? 'on' : ''}" id="sTop"></button></div>
    <div class="srow"><div>Ville pour la météo<small>${esc(city().name)}</small><div class="row2"><input id="cityIn" placeholder="Chercher une ville" spellcheck="false"><button class="seg" id="cityGo"><span style="padding:4px 10px;font-size:11px;font-weight:800">OK</span></button></div><div class="cres" id="cres"></div></div></div>
    <div class="srow"><div>Citations<small>Catégorie affichée dans la barre</small></div><select class="sel2" id="qcat">${Object.entries(QCATS).map(([k, l]) => `<option value="${k}" ${(LS('focus.qcat') || 'all') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="srow" style="border:0"><div>Lancer au démarrage de Windows<small>Les widgets s'affichent dès l'allumage</small></div><button class="sw ${CFG.autostart ? 'on' : ''}" id="sAuto"></button></div>
    <button class="btn" id="setX">Fermer</button></div>`;
  $('#ph').onclick = async () => { CFG = await fapi.pickPhoto(); side(); dlgSet(); };
  if ($('#phX')) $('#phX').onclick = async () => { CFG = await fapi.clearPhoto(); side(); dlgSet(); };
  const ci = $('#cityIn'), go2 = async () => { const q = ci.value.trim(); if (!q) return; $('#cres').innerHTML = '<span class="sub">Recherche…</span>';
    try { const r = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=fr`)).json();
      $('#cres').innerHTML = (r.results || []).map((x, i) => `<button data-i="${i}">${esc(x.name)}${x.admin1 ? ', ' + esc(x.admin1) : ''} · ${esc(x.country || '')}</button>`).join('') || '<span class="sub">Aucune ville trouvée</span>';
      $$('#cres button').forEach(b => b.onclick = () => { const x = r.results[+b.dataset.i]; LS('focus.city', { name: x.name, lat: x.latitude, lon: x.longitude }); WX = null; loadWx(); dlgSet(); }); } catch (e) { $('#cres').innerHTML = '<span class="sub">Recherche impossible</span>'; } };
  $('#cityGo').onclick = go2; ci.addEventListener('keydown', e => { if (e.key === 'Enter') go2(); });
  $('#qcat').onchange = e => { LS('focus.qcat', e.target.value); QI = null; drawQuote(); };
  $('#chg').onclick = () => dlgCode(); $('#setX').onclick = () => $('#ov').classList.add('hidden');
  $('#sTop').onclick = e => { e.currentTarget.classList.toggle('on'); fapi.setOnTop(e.currentTarget.classList.contains('on')); };
  $('#sAuto').onclick = e => { e.currentTarget.classList.toggle('on'); fapi.setAutostart(e.currentTarget.classList.contains('on')); };
}

/* interactions */
$$('nav button').forEach(b => { b.onclick = () => { STACK = []; go(b.dataset.p); }; });
$('#backB').onclick = goBack;
$$('[data-rz]').forEach(el => el.onpointerdown = e => { e.preventDefault(); el.setPointerCapture(e.pointerId); fapi.rz('start', el.dataset.rz); let raf = 0;
  el.onpointermove = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fapi.rz('move'); }); };
  el.onpointerup = () => { el.onpointermove = el.onpointerup = null; fapi.rz('end'); }; });
$$('.lights button').forEach(b => b.onclick = () => fapi.win(b.dataset.w));
/* barre latérale : largeur réglable à la souris, repliée en icônes sous 150 px */
const setSW = w => { document.body.classList.toggle('mini', w < 150); document.body.classList.toggle('narrow', w >= 150 && w < 215); if (w >= 150) document.documentElement.style.setProperty('--sw', w + 'px'); else document.documentElement.style.removeProperty('--sw'); };
setSW(210);
$('#rsz').onmousedown = e => { return; e.preventDefault(); const r = $('#rsz'); r.classList.add('on'); document.body.classList.add('resizing'); let w = 0;
  const mv = ev => { w = Math.max(76, Math.min(340, ev.clientX)); setSW(w); };
  const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); r.classList.remove('on'); document.body.classList.remove('resizing'); if (w) { const f = w < 150 ? 76 : w; setSW(f); try { localStorage.setItem('focus.sw', f); } catch (e) {} } drawCharts(); };
  addEventListener('mousemove', mv); addEventListener('mouseup', up); };
addEventListener('mouseup', e => { if (e.button === 3) goBack(); });

$('#miniB').onclick = () => { const m = !document.body.classList.contains('mini'), w = m ? 76 : 248; setSW(w); try { localStorage.setItem('focus.sw', w); } catch (e) {} setTimeout(drawCharts, 280); };
$('#setBtn').onclick = dlgSet;
$('#refBtn').onclick = async () => { const b = $('#refBtn'); if (b.classList.contains('spin')) return; b.classList.add('spin');
  const ok = window.focusRefresh ? await window.focusRefresh() : false; setTimeout(() => b.classList.remove('spin'), 600);
  };
$('#av').onclick = async () => { CFG = await fapi.pickPhoto(); side(); };
$('#wddB').onclick = e => { e.stopPropagation(); $('#wdd').classList.toggle('open'); };
addEventListener('click', e => { if (!e.target.closest('#wdd')) $('#wdd').classList.remove('open'); });
addEventListener('keydown', e => { if (e.key === 'Escape') { $('#ov').classList.add('hidden'); closeX(); } if (e.altKey && e.key === 'ArrowLeft') goBack(); });
let rzT; addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(drawCharts, 80); });
const tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
addEventListener('mousemove', e => { const t = e.target.closest && e.target.closest('[data-t]'); if (!t) { tip.classList.remove('on'); return; }
  tip.innerHTML = t.dataset.t; tip.classList.add('on'); tip.style.left = Math.min(innerWidth - tip.offsetWidth - 10, e.clientX + 14) + 'px'; tip.style.top = Math.max(6, e.clientY - 40) + 'px'; });
fapi.on('max', m => document.body.classList.toggle('max', !!m));
fapi.on('cfg', c => { const code = CFG.code; CFG = c; side(); if (c.code !== code) connect(); });
setInterval(side, 30000);
fapi.cfg().then(c => { CFG = c; side(); connect(); });
