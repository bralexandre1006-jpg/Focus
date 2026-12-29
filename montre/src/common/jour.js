import { W } from './chiffres.js'

const NOM = { ',': 'v', '-': 'm' }
const LARGE = { a: 10, b: 0, c: 0, d: 8, e: 0, f: 4, g: 4 }

/* un nombre = une suite d'images, pour garder la police de Focus */
export const nb = (v, k, sep) => { let t = '' + v; if (sep) t = t.replace(/\B(?=(\d{3})+$)/g, ' ')
  const o = []; for (let i = 0; i < t.length; i++) { const c = t[i]; if (c === ' ') continue
    if (W[k][c]) o.push({ i: 'n' + i, f: k + (NOM[c] || c), w: W[k][c], m: t[i - 1] === ' ' ? LARGE[k] : 0 }) }
  return o }
export const mot = W

export const jourDe = d => d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)

/* autre jour : on garde les objectifs et le poids, le reste repart de zéro */
export const vue = (d, jour) => d.d === jour ? d : { d: jour, s: 0, g: d.g, k: 0, kg: d.kg, p: 0, w: d.w, x: 0 }

const pas = t => 1 - Math.pow(1 - t, 3)
const part = (n, a, b) => pas(Math.max(0, Math.min(1, (n - a) / (b - a))))

/* animation de lancement, une image toutes les 40 ms */
export const FIN = 38
export const scene = n => { const a = part(n, 0, 9), b = part(n, 5, 14), r = Math.round(part(n, 18, 26) * 720), m = Math.max(0, n - 28) / (FIN - 28)
  return { ax: Math.round(86 - 420 * (1 - a)), ay: Math.round(117 + 224 * (1 - a)), bx: Math.round(86 + 420 * (1 - b)),
    phase: n < 15 ? 1 : n < 18 ? 2 : r < 700 ? 3 : 4, r, rx: Math.round(216 - r / 2), ry: Math.round(257 - r / 2), py: -Math.round(m * m * 560) } }
