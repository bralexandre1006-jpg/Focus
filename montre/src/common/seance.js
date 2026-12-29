export const TEST = { i: 'test', n: 'Séance test', x: [
  { i: 'a', n: 'Développé couché', l: '8–12', z: 20, s: [[60, 10], [60, 10], [60, 8]] },
  { i: 'b', n: 'Tirage vertical', l: '8–12', z: 20, s: [[52.5, 10], [52.5, 10], [52.5, 9], [50, 9]] }] }

export const pl = (n, m) => n + ' ' + m + (n > 1 ? 's' : '')
export const f = n => ('' + Math.round(n * 100) / 100).replace('.', ',')
export const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (x < 10 ? '0' : '') + x }

export const fresh = r => ({ i: '' + Date.now(), r: r.i, n: r.n, b: Date.now(), c: 0, rest: 0, len: 0,
  x: r.x.map(e => ({ i: e.i, n: e.n, l: e.l, z: e.z, s: e.s.map(p => ({ k: +p[0] || 0, r: +p[1] || 0, k0: +p[0] || 0, r0: +p[1] || 0, d: 0 })) })) })

export const doneCount = w => w.x.reduce((t, e) => t + e.s.filter(s => s.d).length, 0)

export const rowsOf = x => { const c = x.s.findIndex(s => !s.d)
  return x.s.map((s, k) => { const g = s.k !== s.k0 ? s.k - s.k0 : s.r - s.r0
    return { k: 's' + k, no: s.d ? '' : '' + (k + 1), kg: f(s.k), reps: '' + s.r, bg: s.d ? 'done' : k === c ? 'cur' : 'todo', c: s.d || k === c ? 'vh' : 'vt',
      df: s.d ? (g ? (g > 0 ? '+' : '-') + f(Math.abs(g)) : '=') : '', dc: g < 0 ? 'dn' : 'up' } }) }

export const listOf = w => w.x.map((e, k) => { const n = e.s.filter(s => s.d).length, ok = n === e.s.length
  return { k: 'x' + k, no: '' + (k + 1), n: e.n, d: n + '/' + e.s.length, ok, c: k === w.c ? 'xcur' : '', q: k === w.c ? 'xqc' : '', t: k === w.c ? 'xtc' : '' } })

export const result = (w, end) => { const x = w.x.map(e => ({ i: e.i, n: e.n, s: e.s.filter(s => s.d).map(s => [s.k, s.r]) })).filter(e => e.s.length)
  return x.length ? { t: 'W', i: w.i, r: w.r, n: w.n, b: w.b, e: end, x } : null }
