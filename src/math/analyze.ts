/** Finds the interesting places on a curve: where it crosses zero, turns, bends and breaks. */
import { View } from './graph'
export type Spot = { type: 'zero' | 'max' | 'min' | 'bend' | 'break'; x: number; y: number }
export type Report = { spots: Spot[]; lo: number; hi: number; area: number; mean: number; even: 'even' | 'odd' | ''; period: number }

function bis(f: (x: number) => number, a: number, b: number) { let fa = f(a); for (let i = 0; i < 60; i++) { const m = (a + b) / 2, fm = f(m); if (fm > 0 === fa > 0) { a = m; fa = fm } else b = m } return (a + b) / 2 }
export function analyze(f: (x: number) => number, w: View): Report {
  const N = 1200, h = (w.x1 - w.x0) / N, off = h * 0.31831, xs: number[] = [], ys: number[] = [], spots: Spot[] = [], H = w.y1 - w.y0
  for (let i = -1; i <= N; i++) { const x = w.x0 + off + i * h; xs.push(x); ys.push(f(x)) }
  const e = Math.max(1e-6, h * 1e-3), d1 = (x: number) => (f(x + e) - f(x - e)) / (2 * e), inR = (x: number) => x >= w.x0 - h && x <= w.x1 + h
  const e2 = h * 0.5, d2 = (x: number) => (f(x + e2) - 2 * f(x) + f(x - e2)) / (e2 * e2)
  let lo = Infinity, hi = -Infinity, area = 0, cnt = 0, h1 = h
  const flat = ys.every((y) => !isFinite(y) || Math.abs(y - ys[5]) < 1e-12)
  for (let i = 1; i < ys.length; i++) {
    const a = ys[i - 1], b = ys[i]
    if (isFinite(b) && xs[i] >= w.x0 && xs[i] <= w.x1) { lo = Math.min(lo, b); hi = Math.max(hi, b); cnt++ }
    if (!isFinite(a) || !isFinite(b)) { if (isFinite(a) !== isFinite(b) && inR(xs[i])) spots.push({ type: 'break', x: xs[i], y: isFinite(a) ? a : b }); continue }
    let jump = false
    if (Math.abs(b - a) > H * 0.04) { let p = xs[i - 1], q = xs[i]; for (let k = 0; k < 24; k++) { const m = (p + q) / 2, fm = f(m); if (!isFinite(fm)) break; if (Math.abs(fm - f(p)) > Math.abs(f(q) - fm)) q = m; else p = m } if (!(Math.abs(f(q) - f(p)) < Math.abs(b - a) * 0.4)) { jump = true; spots.push({ type: 'break', x: (p + q) / 2, y: a }) } }
    if (jump || flat) continue
    if (a > 0 !== b > 0) { const x = bis(f, xs[i - 1], xs[i]); if (Math.abs(f(x)) < 1e-3 * H) spots.push({ type: 'zero', x, y: 0 }) }
  }
  if (!flat) for (let i = 1; i < ys.length - 1; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]]
    if (!isFinite(a + b + c)) continue
    if ((b > a && b >= c) || (b < a && b <= c)) {
      const up = b > a, s = up ? 1 : -1; let p = xs[i - 1], q = xs[i + 1]
      for (let k = 0; k < 60; k++) { const m1 = p + (q - p) * 0.382, m2 = p + (q - p) * 0.618; if (s * f(m1) > s * f(m2)) q = m2; else p = m1 }
      const x = (p + q) / 2, y = f(x)
      if (Math.abs(y - b) < H * 0.5 && isFinite(y) && !spots.some((t) => t.type === 'break' && Math.abs(t.x - x) < 2 * h)) { spots.push({ type: up ? 'max' : 'min', x, y }); if (Math.abs(y) < 1e-9 * H + 1e-9 && !spots.some((t) => t.type === 'zero' && Math.abs(t.x - x) < h)) spots.push({ type: 'zero', x, y: 0 }) }
    }
  }
  if (!flat) { let prev = d2(xs[1]); for (let i = 2; i < xs.length - 1; i++) { const c = d2(xs[i]); if (isFinite(prev) && isFinite(c) && prev > 0 !== c > 0 && Math.abs(c - prev) * h * h > 1e-9 * H && Math.max(Math.abs(c), Math.abs(prev)) * h < 40 * H) { const x = bis(d2, xs[i - 1], xs[i]); if (!spots.some((t) => t.type === 'break' && Math.abs(t.x - x) < 3 * h) && Math.abs(d1(x)) < 1e5) spots.push({ type: 'bend', x, y: f(x) }) } prev = c } }
  // symmetry and period
  let ev = true, od = true, n = 0
  for (let i = 1; i < 40; i++) { const x = (i / 40) * Math.max(1, Math.abs(w.x1)) * 0.97, p = f(x), q = f(-x); if (!isFinite(p) && !isFinite(q)) continue; n++; const t = 1e-6 * (1 + Math.abs(p)); if (!(Math.abs(p - q) < t)) ev = false; if (!(Math.abs(p + q) < t)) od = false }
  let period = 0
  if (!flat) {
    const same = (T: number) => { let k = 0; for (let i = 0; i < 24; i++) { const x = 0.173 + i * 0.377, p = f(x), q = f(x + T); if (!isFinite(p) || !isFinite(q)) continue; k++; if (Math.abs(p - q) > 1e-5 * (1 + Math.abs(p))) return false } return k > 8 }
    const pi = Math.PI
    const cand = new Set<number>(); for (let k = 1; k <= 24; k++) for (const q of [1, 2, 3, 4, 5, 6, 7, 8]) { cand.add((k * pi) / q); cand.add(k / q) }
    const mx = spots.filter((s) => s.type === 'max'); for (let i = 1; i < Math.min(8, mx.length); i++) cand.add(mx[i].x - mx[0].x)
    for (const T of [...cand].sort((a, b) => a - b)) if (T > 0.02 && same(T)) { period = T; break }
  }
  const order = { break: 0, zero: 1, max: 2, min: 3, bend: 4 }
  // area: midpoints on a fine even grid; a curve that runs off to infinity has no honest answer here
  { const n = 4000, q = (w.x1 - w.x0) / n; let c = 0, big = 0; area = 0; for (let i = 0; i < n; i++) { const y = f(w.x0 + (i + 0.5) * q); if (isFinite(y)) { area += y * q; c++; big = Math.max(big, Math.abs(y)) } } for (const x of [w.x0, w.x1, ...spots.filter((s) => (s.type === 'max' || s.type === 'min') && s.x >= w.x0 && s.x <= w.x1).map((s) => s.x)]) { const y = f(x); if (isFinite(y)) { lo = Math.min(lo, y); hi = Math.max(hi, y) } } if (Math.abs(area) < 1e-9 * big * (w.x1 - w.x0)) area = 0; if (spots.some((s) => s.type === 'break') && big > 40 * H) { area = NaN; lo = lo < -20 * H ? -Infinity : lo; hi = hi > 20 * H ? Infinity : hi } cnt = c; h1 = q }
  return { spots: spots.filter((s) => s.x >= w.x0 - 1e-9 && s.x <= w.x1 + 1e-9).sort((a, b) => a.x - b.x || order[a.type] - order[b.type]), lo, hi, area, mean: cnt ? area / (cnt * h1) : NaN, even: n < 5 || flat ? '' : ev ? 'even' : od ? 'odd' : '', period }
}
