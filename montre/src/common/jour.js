import { W } from './chiffres.js'

const NOM = { ',': 'v', '-': 'm' }
export const esp = v => ('' + v).replace(/\B(?=(\d{3})+$)/g, ' ')

/* un nombre = n cases d'images fixes, pour garder la police de Focus sans recréer d'éléments */
export const cases = (v, k, n, large) => { const t = '' + v, o = []
  for (let i = 0; i < n; i++) { const c = t[i]
    o.push(c === undefined ? { s: '', w: 0, m: 0 } : { s: '/common/' + k + (NOM[c] || c) + '.png', w: W[k][c], m: large && i && (t.length - i) % 3 === 0 ? large : 0 }) }
  return o }

export const jourDe = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)

/* autre jour : on garde les objectifs et le poids, le reste repart de zéro */
export const vue = (d, jour) => d.d === jour ? d : { d: jour, s: 0, g: d.g, k: 0, kg: d.kg, p: 0, w: d.w, x: 0 }
