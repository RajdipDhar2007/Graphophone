/** Draws graphs as solid metal: follows the curve closely, stops at gaps, and wraps a round wire around it. */
import * as THREE from 'three'
import type { Built } from '../math/graph'

export type Box = { lo: THREE.Vector3; hi: THREE.Vector3 }
export type Stroke = { p: number[]; u: number[] }
type V3 = [number, number, number]

/** Follow the curve, adding points where it moves fast and breaking where it jumps. `map` turns graph units into the scene. */
export function trace(b: Built, map: (p: V3) => V3, inside: (p: V3) => boolean, n = 1300, far = 0.16): Stroke[] {
  const out: Stroke[] = []; let cur: Stroke | null = null
  const at = (u: number) => map(b.at(u)), ok = (p: V3) => isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]) && inside(p)
  const push = (p: V3, u: number) => { if (!cur) out.push((cur = { p: [], u: [] })); cur.p.push(p[0], p[1], p[2]); cur.u.push(u) }
  const cut = () => { cur = null }
  if (b.steps) return []
  const step = (p: V3, u: number, q: V3, v: number, d: number) => {
    const a = ok(p), c = ok(q)
    if (!a && !c) { if (d < 3) { const m = (u + v) / 2, r = at(m); if (ok(r)) { step(p, u, r, m, d + 1); step(r, m, q, v, d + 1) } else cut() } else cut(); return }
    if (a !== c) { // the edge of the board, or the edge of the domain
      let g = a ? u : v, h = a ? v : u; for (let i = 0; i < 18; i++) { const m = (g + h) / 2; if (ok(at(m))) g = m; else h = m }
      if (a) { const e = at(g); if (Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) < far * 3 || d > 8) push(e, g); else { const m = (u + g) / 2; const r = at(m); if (ok(r)) { step(p, u, r, m, d + 1); step(r, m, e, g, d + 1) } } cut() } else { cut(); push(at(g), g); const e = at(g); if (Math.hypot(e[0] - q[0], e[1] - q[1], e[2] - q[2]) > far && d < 9) { const m = (g + v) / 2, r = at(m); if (ok(r)) { step(e, g, r, m, d + 1); step(r, m, q, v, d + 1); return } } push(q, v) }
      return
    }
    const D = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
    if (D > far && d < 13) { const m = (u + v) / 2, r = at(m); step(p, u, r, m, d + 1); step(r, m, q, v, d + 1); return }
    if (D > far * 0.9 && d >= 13) { cut(); push(q, v); return }
    push(q, v)
  }
  const br = [...b.breaks], e = 1e-9
  let u = 0, p = at(0); if (ok(p)) push(p, 0)
  for (let i = 1; i <= n; i++) {
    const v = i / n
    while (br.length && br[0] <= v) { const k = br.shift()!, q = at(k - e); step(p, u, q, k, 0); cut(); u = k; p = at(k + e); if (ok(p)) push(p, u) }
    const q = at(v === 1 ? 1 - e : v); step(p, u, q, v, 0); p = q; u = v
  }
  return out.filter((s) => s.u.length > 1).map(thin)
}
/** drop points that add nothing on straight stretches */
function thin(s: Stroke): Stroke {
  const n = s.u.length; if (n < 4) return s
  const P = s.p, r: Stroke = { p: [P[0], P[1], P[2]], u: [s.u[0]] }; let a = 0
  for (let i = 1; i < n - 1; i++) {
    const ax = P[i * 3] - P[a * 3], ay = P[i * 3 + 1] - P[a * 3 + 1], az = P[i * 3 + 2] - P[a * 3 + 2], bx = P[i * 3 + 3] - P[i * 3], by = P[i * 3 + 4] - P[i * 3 + 1], bz = P[i * 3 + 5] - P[i * 3 + 2], la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz)
    if (la < 1e-5) continue
    const c = (ax * bx + ay * by + az * bz) / (la * lb || 1)
    if (c < 0.9994 || la > 0.13) { r.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); r.u.push(s.u[i]); a = i }
  }
  r.p.push(P[n * 3 - 3], P[n * 3 - 2], P[n * 3 - 1]); r.u.push(s.u[n - 1]); return r
}
const SEG = 10
/** a round wire with rounded ends */
export function tube(strokes: Stroke[], R: number, geo = new THREE.BufferGeometry()): THREE.BufferGeometry {
  let n = 0; for (const s of strokes) n += s.u.length + 4
  const V = n * (SEG + 1), pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), au = new Float32Array(V), idx: number[] = []
  let r = 0
  const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Vector3(), prev = new THREE.Vector3()
  const ring = (x: number, y: number, z: number, rad: number, lean: number, u: number, join: boolean) => {
    const b = r * (SEG + 1); for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), i = b + k, nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s, l = Math.sqrt(1 - lean * lean); pos[i * 3] = x + nx * rad; pos[i * 3 + 1] = y + ny * rad; pos[i * 3 + 2] = z + nz * rad; nor[i * 3] = nx * l + T.x * lean; nor[i * 3 + 1] = ny * l + T.y * lean; nor[i * 3 + 2] = nz * l + T.z * lean; au[i] = u }
    if (join) for (let k = 0; k < SEG; k++) { const a = b - SEG - 1 + k, c = b + k; idx.push(a, a + 1, c, a + 1, c + 1, c) } r++
  }
  for (const s of strokes) {
    const m = s.u.length, P = s.p
    for (let i = 0; i < m; i++) {
      const a = Math.max(0, i - 1), c = Math.min(m - 1, i + 1); T.set(P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]); if (T.lengthSq() < 1e-16) T.copy(prev); T.normalize()
      if (i === 0) { Q.set(0, 0, 1); if (Math.abs(T.z) > 0.9) Q.set(0, 1, 0); N.crossVectors(Q, T).normalize() } else { N.addScaledVector(T, -N.dot(T)); if (N.lengthSq() < 1e-8) N.crossVectors(Q, T); N.normalize() }
      B.crossVectors(T, N); prev.copy(T)
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], u = s.u[i]
      if (i === 0) { ring(x - T.x * R, y - T.y * R, z - T.z * R, 0.001, -1 + 1e-6, u, false); ring(x - T.x * R * 0.6, y - T.y * R * 0.6, z - T.z * R * 0.6, R * 0.8, -0.6, u, true) }
      ring(x, y, z, R, 0, u, true)
      if (i === m - 1) { ring(x + T.x * R * 0.6, y + T.y * R * 0.6, z + T.z * R * 0.6, R * 0.8, 0.6, u, true); ring(x + T.x * R, y + T.y * R, z + T.z * R, 0.001, 1 - 1e-6, u, true) }
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aU', new THREE.BufferAttribute(au, 1)); geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 30)
  return geo
}
