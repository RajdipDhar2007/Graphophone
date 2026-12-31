/** Works out what kind of graph a line of text describes, and turns it into points to draw and to play. */
import { compile, expand, FN, isConst, MathError, Node, parse, simplify, tex, vars, Fns, deriv, tokens } from './expr'

export type Kind = 'explicit' | 'inverse' | 'polar' | 'param' | 'param3' | 'psurf' | 'implicit' | 'isurf' | 'surface' | 'seq' | 'ode' | 'data' | 'slider' | 'empty'
export type View = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export type P3 = [number, number, number]
export type Mesh = { pos: Float32Array; idx: Uint32Array; val: Float32Array; uv: Float32Array }
export type Built = {
  dim: 2 | 3
  /** the playhead's position at 0..1, in graph units; NaN where there is no graph */
  at: (u: number) => P3
  /** places where a new stroke starts */
  breaks: number[]
  mesh?: () => Mesh
  /** whole-number graphs: how many separate points */
  steps?: number
  /** what u means */
  label: (u: number) => string
}
export type Graph = {
  kind: Kind; src: string; tex: string; params: string[]; name?: string; note?: string; error?: string
  value?: number; body?: Node; main?: string
  build: (v: View, P: Record<string, number>) => Built
  range?: (P: Record<string, number>) => [number, number]
  /** f as plain numbers, for analysis (explicit only) */
  f?: (P: Record<string, number>) => (x: number) => number
  slope?: Node
  points?: [number, number][]
}
export const KIND_NAME: Record<Kind, string> = { explicit: 'Curve y = f(x)', inverse: 'Curve x = g(y)', polar: 'Polar curve', param: 'Parametric curve', param3: '3D curve', psurf: 'Parametric surface', implicit: 'Implicit curve', isurf: 'Implicit surface', surface: 'Surface z = f(x, y)', seq: 'Sequence', ode: 'Differential equation', data: 'Drawn curve', slider: 'Slider', empty: '' }

const NAN3: P3 = [NaN, NaN, NaN]
const V: Node[] = ['x', 'y', 'z', 't', 'theta', 'r', 'n', 'u', 'v'].map((n) => ({ k: 'var', n }))
const RES = V.map((v: any) => v.n)
const f2 = (v: number) => (Math.abs(v) >= 1e4 || (v && Math.abs(v) < 1e-3) ? v.toExponential(2) : String(+v.toFixed(3)))

/** pulls a trailing "{0 < t < 6}" off a parametric curve and reads it as the range */
function ownRange(n: Node, v: string): { n: Node; r?: [Node, Node] } {
  if (n.k === 'piece' && n.c.length === 1 && n.c[0][0]?.k === 'cmp') {
    const c = n.c[0][0] as any
    if (c.a.length === 3 && c.a[1].k === 'var' && c.a[1].n === v && c.ops.every((o: string) => o.startsWith('<'))) return { n: n.c[0][1], r: [c.a[0], c.a[2]] }
  }
  return { n }
}
/** how many turns until a curve of sines and cosines closes; 0 if it never does within 24 */
function closes(f: (t: number) => number[], max = 24): number {
  for (let k = 1; k <= max; k++) {
    let ok = true, any = false
    for (let i = 0; i < 9 && ok; i++) { const t = 0.137 + i * 0.71, a = f(t), b = f(t + 2 * Math.PI * k); a.forEach((v, j) => { if (isFinite(v) && isFinite(b[j])) { any = true; if (Math.abs(v - b[j]) > 1e-6 * (1 + Math.abs(v))) ok = false } }) }
    if (ok && any) return k
  }
  return 0
}

/** Read one line. `fns` are functions defined on other lines. */
export function read(src: string, fns: Fns = {}): Graph {
  const none = (): Built => ({ dim: 2, at: () => NAN3, breaks: [], label: () => '' })
  const base: Graph = { kind: 'empty', src, tex: '', params: [], build: none }
  if (!src.trim()) return base
  try { return classify(src, fns, base) } catch (e: any) { return { ...base, error: e instanceof MathError ? e.message : 'I could not read that formula' } }
}
/** Definitions such as f(x) = ... so that other lines can use them. */
export function defs(lines: string[]): Fns {
  const heads = lines.map((l) => /^\s*([a-zA-Z])\s*\(\s*([a-z]+|θ)\s*(?:,\s*([a-z]+|θ)\s*)?\)\s*=(?!=)(.*)$/s.exec(l))
  const names: Record<string, unknown> = {}
  heads.forEach((h) => { if (h && h[1] !== 'r' && !RES.slice(0, 5).includes(h[1]) && h[2] !== 'n') names[h[1]] = 1 })
  const out: Fns = {}
  heads.forEach((h) => { if (h && h[1] in names && !(h[1] in out)) try { out[h[1]] = { params: [h[2], h[3]].filter(Boolean).map((p) => (p === 'θ' ? 'theta' : p)), body: parse(h[4], names) } } catch { /* the line itself shows the error */ } })
  return out
}

function classify(src: string, fns: Fns, base: Graph): Graph {
  let s = src.trim()
  // y' = f(x, y), y(0) = 1
  let m = /^\s*(?:y\s*['′’]|d\s*y\s*\/\s*d\s*x)\s*=(.*)$/s.exec(s)
  if (m) return ode(src, m[1], fns, base)
  // sequences: a(n) = ... or a_n = ...
  m = /^\s*([a-zA-Z])\s*(?:\(\s*n\s*\)|_n)\s*=(.*)$/s.exec(s)
  if (m) return seq(src, m[1], m[2], fns, base)
  let name: string | undefined, head = ''
  m = /^\s*([a-zA-Z])\s*\(\s*([a-z]+|θ)\s*(?:,\s*([a-z]+|θ)\s*)?\)\s*=(?!=)(.*)$/s.exec(s)
  if (m && !['x', 'y', 'z'].includes(m[1])) {
    const ps = [m[2], m[3]].filter(Boolean).map((p) => (p === 'θ' ? 'theta' : p))
    if (m[1] === 'r' && ps.length === 1) { s = 'r=' + m[4] }
    else {
      name = m[1]
      const body = expand(parse(m[4], fns), fns)
      head = `${name}(${ps.map((p) => (p === 'theta' ? '\\theta' : p)).join(',')})=`
      const extra = [...vars(body)].filter((v) => !ps.includes(v))
      const raw = tex(parse(m[4], fns))
      if (body.k === 'tuple') return curve(body, base, head + raw, ps[0], name)
      if (ps.length === 2) return surface(body, ps as [string, string], base, head + raw, extra, name)
      return explicit(body, ps[0], base, head + raw, name)
    }
  }
  const tree = parse(s, fns)
  if (tree.k === 'cmp' && tree.ops.length === 1) {
    const [L, R] = tree.a, op = tree.ops[0], note = op === '=' ? undefined : 'Playing the boundary of this region'
    const T = tex(tree), lv = L.k === 'var' ? L.n : ''
    const E = expand(R, fns), ev = vars(E)
    if (lv === 'y' && !ev.has('y') && !ev.has('z')) return { ...explicit(E, ev.has('x') ? 'x' : ev.has('t') ? 't' : ev.has('theta') ? 'theta' : 'x', base, T), note }
    if (lv === 'x' && !ev.has('x') && !ev.has('z')) return { ...inverse(E, base, T), note }
    if (lv === 'z' && !ev.has('z')) return { ...surface(E, ['x', 'y'], base, T, []), note }
    if (lv === 'r' && !ev.has('x') && !ev.has('y')) return { ...polar(E, ev.has('t') && !ev.has('theta') ? 't' : 'theta', base, T), note }
    if (lv && op === '=' && !RES.includes(lv) && !isConst(lv) && ![...ev].some((v) => RES.includes(v))) {
      if (ev.size) throw new MathError(`Set ${lv} to a plain number to make a slider`)
      return { ...base, kind: 'slider', tex: T, name: lv, value: compile(E, [], {})() }
    }
    const F = expand({ k: 'bin', o: '-', a: L, b: R }, fns), fv = vars(F)
    if (fv.has('z')) return isurf(F, base, T, note)
    if (lv === 'r' || fv.has('theta') || (fv.has('r') && !fv.has('x') && !fv.has('y'))) throw new MathError('Write polar curves as r = ...')
    if (!fv.has('x') && !fv.has('y')) throw new MathError('This equation has no x or y in it')
    return implicit(F, base, T, note)
  }
  if (tree.k === 'cmp') throw new MathError('Use one equals sign')
  const E = expand(tree, fns), ev = vars(E), T = tex(tree)
  if (E.k === 'tuple' || (E.k === 'piece' && E.c.length === 1 && E.c[0][1].k === 'tuple')) return curve(E, base, T)
  if (ev.has('z')) throw new MathError('Finish the equation, for example x^2 + y^2 + z^2 = 9')
  if (ev.has('x') && ev.has('y')) return surface(E, ['x', 'y'], base, 'z=' + T, [])
  if (ev.has('theta') && !ev.has('x')) return polar(E, 'theta', base, 'r=' + T)
  if (ev.has('n') && !ev.has('x') && !ev.has('t')) return seq(src, 'a', s, fns, base)
  if (ev.has('y') && !ev.has('x')) return inverse(E, base, 'x=' + T)
  return explicit(E, ev.has('x') ? 'x' : ev.has('t') ? 't' : 'x', base, 'y=' + T)
}
const pars = (n: Node | Node[], used: string[]) => { const s = new Set<string>(); (Array.isArray(n) ? n : [n]).forEach((a) => vars(a, {}, s)); const o = [...s].filter((v) => !used.includes(v)); const bad = o.find((v) => ['x', 'y', 'z'].includes(v)); if (bad) throw new MathError(`${bad} does not belong in this formula`); return o.sort() }

function explicit(E: Node, v: string, base: Graph, T: string, name?: string): Graph {
  if (E.k === 'tuple') throw new MathError('y must be a single value')
  let slope: Node | undefined
  try { slope = simplify(deriv(simplify(E), v)) } catch { /* no derivative */ }
  return {
    ...base, kind: 'explicit', tex: T, name, main: v, body: E, slope, params: pars(E, [v]), f: (P) => compile(E, [v], P),
    build(w, P) { const f = compile(E, [v], P), x = (u: number) => w.x0 + u * (w.x1 - w.x0); return { dim: 2, at: (u) => { const a = x(u); return [a, +f(a), 0] }, breaks: [], label: (u) => `${v === 'theta' ? 'θ' : v} = ${f2(x(u))}` } },
  }
}
function inverse(E: Node, base: Graph, T: string): Graph {
  return { ...base, kind: 'inverse', tex: T, main: 'y', body: E, params: pars(E, ['y']), build(w, P) { const f = compile(E, ['y'], P), y = (u: number) => w.y0 + u * (w.y1 - w.y0); return { dim: 2, at: (u) => { const b = y(u); return [+f(b), b, 0] }, breaks: [], label: (u) => `y = ${f2(y(u))}` } } }
}
function polar(E0: Node, v: string, base: Graph, T: string): Graph {
  const { n: E, r } = ownRange(E0, v), params = pars(E, [v])
  const range = (P: Record<string, number>): [number, number] => {
    if (r) return [compile(r[0], [], P)(), compile(r[1], [], P)()]
    const f = compile(E, [v], P), k = closes((t) => { const q = f(t); return [q * Math.cos(t), q * Math.sin(t)] })
    return [0, 2 * Math.PI * (k || 6)]
  }
  return { ...base, kind: 'polar', tex: T, main: v, body: E, params, range, build(_, P) { const f = compile(E, [v], P), [a, b] = range(P), t = (u: number) => a + u * (b - a); return { dim: 2, at: (u) => { const q = t(u), rr = +f(q); return [rr * Math.cos(q), rr * Math.sin(q), 0] }, breaks: [], label: (u) => `θ = ${f2(t(u) / Math.PI)}π` } } }
}
function curve(E0: Node, base: Graph, T: string, arg?: string, name?: string): Graph {
  const all = vars(E0), two = all.has('u') && all.has('v')
  const v = arg ?? (all.has('t') ? 't' : all.has('theta') ? 'theta' : all.has('u') ? 'u' : all.has('n') ? 'n' : 't')
  const { n: E, r } = ownRange(E0, v)
  if (E.k !== 'tuple') throw new MathError('Write a curve as (x, y) or (x, y, z)')
  if (E.a.length > 3) throw new MathError('A curve has two or three coordinates')
  if (two) {
    if (E.a.length !== 3) throw new MathError('A surface in u and v needs three coordinates')
    const params = pars(E.a, ['u', 'v'])
    return { ...base, kind: 'psurf', tex: T, name, params, build(_, P) {
      const f = E.a.map((a) => compile(a, ['u', 'v'], P)), TU = 2 * Math.PI, W = 14
      const pt = (a: number, b: number): P3 => [f[0](a, b), f[1](a, b), f[2](a, b)]
      return { dim: 3, at: (u) => pt(u * TU, (u * W * TU) % TU), breaks: [], label: (u) => `u = ${f2(u * 2)}π`, mesh: () => gridMesh(150, 90, (a, b) => pt(a * TU, b * TU)) }
    } }
  }
  const params = pars(E.a, [v]), d3 = E.a.length === 3
  const range = (P: Record<string, number>): [number, number] => {
    if (r) return [compile(r[0], [], P)(), compile(r[1], [], P)()]
    const f = E.a.map((a) => compile(a, [v], P)), k = closes((t) => f.map((g) => g(t)))
    return k ? [0, 2 * Math.PI * k] : d3 ? [-4 * Math.PI, 4 * Math.PI] : [0, 12 * Math.PI]
  }
  return { ...base, kind: d3 ? 'param3' : 'param', tex: T, name, main: v, params, range, build(_, P) {
    const f = E.a.map((a) => compile(a, [v], P)), [a, b] = range(P), t = (u: number) => a + u * (b - a)
    return { dim: d3 ? 3 : 2, at: (u) => { const q = t(u); return [+f[0](q), +f[1](q), d3 ? +f[2](q) : 0] }, breaks: [], label: (u) => `${v === 'theta' ? 'θ' : v} = ${f2(t(u))}` }
  } }
}
const ROWS = 9
function surface(E: Node, v: [string, string], base: Graph, T: string, _extra: string[], name?: string): Graph {
  return { ...base, kind: 'surface', tex: T, name, body: E, params: pars(E, v), build(w, P) {
    const f = compile(E, v, P), X = w.x1 - w.x0, Y = w.y1 - w.y0
    // the needle crosses the sheet in rows, front to back, turning round at each edge
    const at = (u: number): P3 => { const q = Math.min(0.999999, Math.max(0, u)) * ROWS, r = Math.floor(q), k = q - r, x = w.x0 + (r % 2 ? 1 - k : k) * X, y = w.y0 + ((r + 0.5) / ROWS) * Y; return [x, y, +f(x, y)] }
    return { dim: 3, at, breaks: Array.from({ length: ROWS - 1 }, (_, i) => (i + 1) / ROWS), label: (u) => `row ${Math.min(ROWS, 1 + Math.floor(u * ROWS))} of ${ROWS}`, mesh: () => gridMesh(170, 170, (a, b) => { const x = w.x0 + a * X, y = w.y0 + b * Y; return [x, y, +f(x, y)] }) }
  } }
}
export function gridMesh(nu: number, nv: number, f: (a: number, b: number) => P3): Mesh {
  const n = (nu + 1) * (nv + 1), pos = new Float32Array(n * 3), val = new Float32Array(n), uv = new Float32Array(n * 2), idx: number[] = []
  for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) { const p = f(k / nu, j / nv); pos.set(p, i * 3); val[i] = p[2]; uv[i * 2] = k / nu; uv[i * 2 + 1] = j / nv }
  const ok = (i: number) => isFinite(pos[i * 3]) && isFinite(pos[i * 3 + 1]) && isFinite(pos[i * 3 + 2])
  for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const a = j * (nu + 1) + k, b = a + 1, c = a + nu + 1, d = c + 1; if (ok(a) && ok(b) && ok(d)) idx.push(a, b, d); if (ok(a) && ok(d) && ok(c)) idx.push(a, d, c) }
  return { pos, idx: new Uint32Array(idx), val, uv }
}

/* ---------------------------------------------------------------- F(x, y) = 0 */
/** Marching squares with the segments joined into long strokes. */
export function contour(F: (x: number, y: number) => number, w: View, nx = 220, ny = 124): [number, number][][] {
  const X = (i: number) => w.x0 + (i / nx) * (w.x1 - w.x0) + 1.234e-9, Y = (j: number) => w.y0 + (j / ny) * (w.y1 - w.y0) + 2.345e-9, W = nx + 1
  const g = new Float64Array(W * (ny + 1))
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g[j * W + i] = F(X(i), Y(j))
  const pts = new Map<number, [number, number]>(), adj = new Map<number, number[]>()
  // edge ids: horizontal edge from (i,j) = 2k, vertical = 2k+1
  const cross = (id: number, i: number, j: number, vert: boolean) => {
    if (!pts.has(id)) {
      let ax = X(i), ay = Y(j), bx = vert ? ax : X(i + 1), by = vert ? Y(j + 1) : ay, fa = g[j * W + i]
      for (let k = 0; k < 14; k++) { const mx = (ax + bx) / 2, my = (ay + by) / 2, fm = F(mx, my); if (fm > 0 === fa > 0) { ax = mx; ay = my; fa = fm } else { bx = mx; by = my } }
      // where F runs off to infinity its sign flips too, but that is a gap in the graph and not a point of it
      if (Math.abs(fa) > Math.max(Math.abs(g[j * W + i]), 1e-9) * 1.5) return -1
      pts.set(id, [(ax + bx) / 2, (ay + by) / 2])
    }
    return id
  }
  const link = (a: number, b: number) => { if (a < 0 || b < 0) return; (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a) }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * W + i, a = g[k], b = g[k + 1], c = g[k + W + 1], d = g[k + W]
    if (!isFinite(a + b + c + d)) continue
    const m = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0)
    if (m === 0 || m === 15) continue
    // a jump through infinity is not a crossing
    const big = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)), mid = Math.abs(F((X(i) + X(i + 1)) / 2, (Y(j) + Y(j + 1)) / 2))
    if (mid > big * 4 || !isFinite(mid)) continue
    const B = () => cross(2 * k, i, j, false), R = () => cross(2 * (k + 1) + 1, i + 1, j, true), U = () => cross(2 * (k + W), i, j + 1, false), L = () => cross(2 * k + 1, i, j, true)
    const s = m > 7 ? 15 - m : m
    if (s === 1) link(L(), B()); else if (s === 2) link(B(), R()); else if (s === 3) link(L(), R()); else if (s === 4) link(R(), U()); else if (s === 6) link(B(), U()); else if (s === 7) link(L(), U())
    else { const mpos = F((X(i) + X(i + 1)) / 2, (Y(j) + Y(j + 1)) / 2) > 0; if (mpos === (m === 5)) { link(L(), U()); link(B(), R()) } else { link(L(), B()); link(R(), U()) } }
  }
  const out: [number, number][][] = [], used = new Set<number>()
  const walk = (s: number) => {
    const line = [s]; used.add(s)
    for (let c = s; ;) { const n = adj.get(c)!.find((q) => !used.has(q)); if (n === undefined) { if (line.length > 2 && adj.get(c)!.includes(s)) line.push(s); break } used.add(n); line.push(n); c = n }
    out.push(line.map((i) => pts.get(i)!))
  }
  for (const [k, a] of adj) if (a.length === 1 && !used.has(k)) walk(k)
  for (const k of adj.keys()) if (!used.has(k)) walk(k)
  return out.filter((l) => l.length > 2).sort((a, b) => b.length - a.length).slice(0, 60)
}
/** Walk along strokes at an even speed. */
function strokes(lines: P3[][]): Pick<Built, 'at' | 'breaks'> {
  const len = lines.map((l) => { const d = [0]; for (let i = 1; i < l.length; i++) d.push(d[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2])); return d })
  const tot = len.reduce((s, d) => s + d[d.length - 1], 0) || 1, st: number[] = []
  let a = 0; len.forEach((d) => { st.push(a / tot); a += d[d.length - 1] })
  return { breaks: st.slice(1), at(u) {
    if (!lines.length) return NAN3
    let i = st.length - 1; while (i > 0 && st[i] > u) i--
    const d = len[i], q = Math.min(d[d.length - 1], Math.max(0, (u - st[i]) * tot)), l = lines[i]
    let lo = 0, hi = d.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m] <= q) lo = m; else hi = m }
    const k = (q - d[lo]) / (d[hi] - d[lo] || 1), A = l[lo], B = l[hi]
    return [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]
  } }
}
function implicit(F: Node, base: Graph, T: string, note?: string): Graph {
  return { ...base, kind: 'implicit', tex: T, note, params: pars(F, ['x', 'y']), build(w, P) {
    const f = compile(F, ['x', 'y'], P)
    const l = contour(f, w).map((s) => { // start each loop at its leftmost point so loops sound alike
      const c = s.length > 3 && Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) < 1e-9
      if (c) { const b = s.slice(0, -1); let k = 0; b.forEach((p, i) => { if (p[0] < b[k][0]) k = i }); s = [...b.slice(k), ...b.slice(0, k), b[k]]; if (s.length > 4 && s[2][1] < s[0][1]) s.reverse() }
      else if (s[0][0] > s[s.length - 1][0]) s.reverse()
      return s.map(([x, y]) => [x, y, 0] as P3)
    })
    return { dim: 2, ...strokes(l), label: (u) => `${Math.round(u * 100)}% of the way round` }
  } }
}
/* ---------------------------------------------------------------- F(x, y, z) = 0, by surface nets */
function isurf(F: Node, base: Graph, T: string, note?: string): Graph {
  return { ...base, kind: 'isurf', tex: T, note, params: pars(F, ['x', 'y', 'z']), build(w, P) {
    const f = compile(F, ['x', 'y', 'z'], P)
    const lines: P3[][] = []
    for (let i = 0; i < 11; i++) { const z = w.z0 + ((i + 0.5) / 11) * (w.z1 - w.z0); contour((x, y) => f(x, y, z), w, 70, 70).slice(0, 3).forEach((l) => lines.push(l.map(([x, y]) => [x, y, z]))) }
    return { dim: 3, ...strokes(lines), label: (u) => `slice ${1 + Math.floor(u * lines.length)} of ${lines.length}`, mesh: () => nets(f, w, 60) }
  } }
}
export function nets(F: (x: number, y: number, z: number) => number, w: View, N: number): Mesh {
  const M = N + 1, g = new Float32Array(M ** 3), L = [w.x0, w.y0, w.z0], S = [(w.x1 - w.x0) / N, (w.y1 - w.y0) / N, (w.z1 - w.z0) / N], id = (i: number, j: number, k: number) => i + M * (j + M * k)
  for (let k = 0; k < M; k++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const v = F(L[0] + i * S[0], L[1] + j * S[1], L[2] + k * S[2]); g[id(i, j, k)] = v === 0 ? 1e-9 : v }
  const cell = new Int32Array(M ** 3).fill(-1), pos: number[] = [], idx: number[] = []
  const C = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]), E: [number, number][] = []
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b])
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = C.map((c) => g[id(i + c[0], j + c[1], k + c[2])]); let n = 0, x = 0, y = 0, z = 0
    if (v.some((q) => !isFinite(q))) continue
    for (const [a, b] of E) if (v[a] > 0 !== v[b] > 0) { const t = v[a] / (v[a] - v[b]); x += C[a][0] + t * (C[b][0] - C[a][0]); y += C[a][1] + t * (C[b][1] - C[a][1]); z += C[a][2] + t * (C[b][2] - C[a][2]); n++ }
    if (n) { cell[id(i, j, k)] = pos.length / 3; pos.push(L[0] + (i + x / n) * S[0], L[1] + (j + y / n) * S[1], L[2] + (k + z / n) * S[2]) }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d) }
  for (let k = 1; k < N; k++) for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const s = g[id(i, j, k)] > 0
    if (s !== g[id(i + 1, j, k)] > 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], s)
    if (s !== g[id(i, j + 1, k)] > 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], s)
    if (s !== g[id(i, j, k + 1)] > 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], s)
  }
  const n = pos.length / 3, val = new Float32Array(n), uv = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { val[i] = pos[i * 3 + 2]; uv[i * 2] = (pos[i * 3] - L[0]) / (S[0] * N); uv[i * 2 + 1] = (pos[i * 3 + 1] - L[1]) / (S[1] * N) }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), val, uv }
}

/* ---------------------------------------------------------------- sequences and differential equations */
function splitComma(s: string): string[] { const o: string[] = []; let d = 0, c = ''; for (const ch of s) { if ('([{'.includes(ch)) d++; if (')]}'.includes(ch)) d--; if ((ch === ',' || ch === ';') && d === 0) { o.push(c); c = '' } else c += ch } o.push(c); return o }
function seq(src: string, name: string, rest: string, fns: Fns, base: Graph): Graph {
  const [body, ...ini] = splitComma(rest), own = { ...fns, [name]: { params: ['n'], body: { k: 'num', v: 0 } as Node } }
  // a_n-1 and a_(n-1) both mean the earlier term
  const norm = (t: string) => t.replace(new RegExp(`(?<![a-zA-Z])${name}_(\\d+|n(?:\\s*-\\s*\\d+)?|\\([^)]*\\)|\\{[^}]*\\})`, 'g'), (_, q) => `${name}(${q.replace(/[(){}]/g, '')})`)
  const bodyN = norm(body), rec = tokens(bodyN, own).some((t, i, a) => t.v === name && a[i + 1]?.v === '(') && new RegExp(`(?<![a-zA-Z])${name}\\s*\\(`).test(bodyN)
  const init: Record<number, number> = {}
  for (const i of ini) { const m = /^\s*([a-zA-Z])\s*(?:\(\s*(-?\d+)\s*\)|_(\d+))\s*=(.*)$/s.exec(i); if (!m || m[1] !== name) throw new MathError(`Give a starting value like ${name}(0) = 1`); init[+(m[2] ?? m[3])] = compile(expand(parse(m[4], fns), fns), [], {})() }
  const tree = parse(bodyN, own), P0 = tex(tree)
  if (!rec) {
    const E = expand(tree, fns), params = pars(E, ['n'])
    return { ...base, kind: 'seq', src, tex: `${name}_n=` + P0, name, params, main: 'n', f: (P) => compile(E, ['n'], P), build(w, P) { const f = compile(E, ['n'], P); return seqBuilt(w, (n) => +f(n)) } }
  }
  if (!Object.keys(init).length) throw new MathError(`Add a starting value, for example: ${name}(0) = 1`)
  // inside the rule, a(k) reads an earlier term: each such call becomes a slot that is filled in before the rule runs
  const slots: Node[] = []
  const lift = (n: Node): Node => { if (n.k === 'call' && n.n === name) { slots.push(lift(n.a[0])); return { k: 'var', n: '@' + (slots.length - 1) } } switch (n.k) { case 'call': return { ...n, a: n.a.map(lift) }; case 'bin': case 'log': return { ...n, a: lift(n.a), b: lift(n.b) } as Node; case 'neg': return { k: 'neg', a: lift(n.a) }; case 'cmp': case 'tuple': return { ...n, a: n.a.map(lift) } as Node; case 'piece': return { k: 'piece', c: n.c.map(([c, v]) => [c && lift(c), lift(v)]) }; default: return n } }
  const E = expand(lift(tree), fns)
  const names = slots.map((_, i) => '@' + i), S2 = slots.map((s) => expand(s, fns)), params = pars([E, ...S2], ['n', ...names]), first = Math.min(...Object.keys(init).map(Number))
  const start = Object.entries(init).map(([k, v]) => `${name}_{${k}}=${v}`).join(',\\;')
  return { ...base, kind: 'seq', src, tex: `${name}_n=${tex(tree)},\\;${start}`, name, params, main: 'n', build(w, P) {
    const f = compile(E, ['n', ...names], P), ix = S2.map((s) => compile(s, ['n', ...names], P)), a = new Map<number, number>(Object.entries(init).map(([k, v]) => [+k, v]))
    for (let n = first; n <= Math.min(Math.ceil(w.x1), first + 4000); n++) if (!a.has(n)) { const got: number[] = []; ix.forEach((g) => { const k = Math.round(g(n, ...got)); got.push(k < n ? a.get(k) ?? NaN : NaN) }); a.set(n, f(n, ...got)) }
    return seqBuilt(w, (n) => a.get(n) ?? NaN)
  } }
}
function seqBuilt(w: View, f: (n: number) => number): Built {
  const a = Math.ceil(w.x0 - 1e-9), b = Math.floor(w.x1 + 1e-9), steps = Math.min(512, Math.max(1, b - a + 1)), n = (u: number) => a + Math.min(steps - 1, Math.floor(u * steps + 1e-9))
  return { dim: 2, steps, breaks: [], at: (u) => { const k = n(u); return [k, f(k), 0] }, label: (u) => `n = ${n(u)}` }
}
function ode(src: string, rest: string, fns: Fns, base: Graph): Graph {
  const [body, ini] = splitComma(rest); let x0 = 0, y0 = 1
  if (ini) { const m = /^\s*y\s*\((.*)\)\s*=(.*)$/s.exec(ini); if (!m) throw new MathError('Give a starting point like y(0) = 1'); x0 = compile(expand(parse(m[1], fns), fns), [], {})(); y0 = compile(expand(parse(m[2], fns), fns), [], {})() }
  const tree = parse(body, fns), E = expand(tree, fns), params = pars(E, ['x', 'y'])
  return { ...base, kind: 'ode', src, tex: `y'=${tex(tree)},\\;y(${f2(x0)})=${f2(y0)}`, params, main: 'x', build(w, P) {
    const f = compile(E, ['x', 'y'], P), N = 2400, h = (w.x1 - w.x0) / N, ys = new Float64Array(N + 1).fill(NaN), lim = 1e4 * Math.max(1, Math.abs(w.y1), Math.abs(w.y0))
    const run = (d: number) => {
      let x = x0, y = y0, i = d > 0 ? Math.ceil((x0 - w.x0) / h - 1e-9) : Math.floor((x0 - w.x0) / h + 1e-9)
      const stepTo = (t: number) => { const m = Math.max(1, Math.min(4000, Math.ceil(Math.abs(t - x) / Math.max(h / 2, 1e-9)))), s = (t - x) / m; for (let k = 0; k < m; k++) { const a = f(x, y), b = f(x + s / 2, y + (s / 2) * a), c = f(x + s / 2, y + (s / 2) * b), e = f(x + s, y + s * c); y += (s / 6) * (a + 2 * b + 2 * c + e); x += s } }
      if (i < 0 && d > 0) i = 0; if (i > N && d < 0) i = N
      for (; i >= 0 && i <= N; i += d) { stepTo(w.x0 + i * h); if (!isFinite(y) || Math.abs(y) > lim) break; ys[i] = y }
    }
    run(1); run(-1)
    return { dim: 2, breaks: [], at: (u) => { const q = Math.min(N, Math.max(0, u * N)), i = Math.min(N - 1, Math.floor(q)), k = q - i; return [w.x0 + u * (w.x1 - w.x0), k < 1e-9 ? ys[i] : ys[i] + (ys[i + 1] - ys[i]) * k, 0] }, label: (u) => `x = ${f2(w.x0 + u * (w.x1 - w.x0))}` }
  } }
}
/** A curve drawn by hand or pasted as data. */
export function data(points: [number, number][]): Graph {
  const p = [...points].sort((a, b) => a[0] - b[0])
  return { kind: 'data', src: '', tex: '\\text{Drawn by hand}', params: [], points: p, build(w) {
    const val = (x: number) => { if (p.length < 2 || x < p[0][0] || x > p[p.length - 1][0]) return NaN; let a = 0, b = p.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (p[m][0] <= x) a = m; else b = m } return p[a][1] + ((p[b][1] - p[a][1]) * (x - p[a][0])) / (p[b][0] - p[a][0] || 1) }
    return { dim: 2, breaks: [], at: (u) => { const x = w.x0 + u * (w.x1 - w.x0); return [x, val(x), 0] }, label: (u) => `x = ${f2(w.x0 + u * (w.x1 - w.x0))}` }
  } }
}

/* ---------------------------------------------------------------- framing */
export const HOME: View = { x0: -8, x1: 8, y0: -4.5, y1: 4.5, z0: -4.5, z1: 4.5 }
const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p }
/** A window that shows the whole graph. `keepX` keeps the current left and right edges. */
export function fit(g: Graph, P: Record<string, number>, from: View = HOME, keepX = false): View {
  const w = { ...from }
  if (!keepX && (g.kind === 'explicit' || g.kind === 'ode')) Object.assign(w, { x0: HOME.x0, x1: HOME.x1 })
  if (g.kind === 'seq' && !keepX) Object.assign(w, { x0: 0, x1: 32 })
  if (g.kind === 'seq' && w.x0 < 0) w.x0 = 0
  if (['implicit', 'inverse', 'surface', 'isurf'].includes(g.kind) && !keepX) Object.assign(w, HOME, g.kind === 'surface' || g.kind === 'isurf' ? { x0: -5, x1: 5, y0: -5, y1: 5, z0: -5, z1: 5 } : {})
  if (g.kind === 'inverse' || g.kind === 'isurf') return w
  const b = g.build(w, P), N = g.kind === 'seq' ? b.steps! : 1500, X: number[] = [], Y: number[] = [], Z: number[] = []
  for (let i = 0; i < N; i++) { const p = b.at((i + 0.5) / N); if (isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2])) { X.push(p[0]); Y.push(p[1]); Z.push(p[2]) } }
  if (!Y.length) return w
  // steep poles should not flatten everything else, so ignore the outer few percent if they run away
  const span = (a: number[]): [number, number] => { const s = [...a].sort((p, q) => p - q), q = (k: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(k * (s.length - 1))))], lo = q(0.06), hi = q(0.94), d = hi - lo || Math.abs(hi) || 1; return [s[0] < lo - 1.2 * d ? lo - 0.25 * d : s[0], s[s.length - 1] > hi + 1.2 * d ? hi + 0.25 * d : s[s.length - 1]] }
  if (b.dim === 3) {
    const [a, c] = span(Z), m = (a + c) / 2, h = Math.max((c - a) / 2, 1e-3)
    if (g.kind === 'surface') { const q = Math.max(h * 1.7, (w.x1 - w.x0) * 0.02); return { ...w, z0: m - q, z1: m + q } }
    const [xa, xb] = span(X), [ya, yb] = span(Y), R = Math.max(xb - xa, yb - ya) * 0.56 || 1
    return { x0: (xa + xb) / 2 - R, x1: (xa + xb) / 2 + R, y0: (ya + yb) / 2 - R, y1: (ya + yb) / 2 + R, ...(g.kind === 'psurf' || (h < R * 1.7 && h > R * 0.12) ? { z0: m - Math.max(R, h * 1.1), z1: m + Math.max(R, h * 1.1) } : { z0: m - h * 1.12, z1: m + h * 1.12 }) }
  }
  let [a, c] = span(Y)
  if (g.kind === 'polar' || g.kind === 'param' || g.kind === 'implicit') {
    const [xa, xb] = span(X), H = Math.max((c - a) * 0.57, ((xb - xa) * 0.57 * 9) / 16) || 1
    return { ...w, x0: (xa + xb) / 2 - (H * 16) / 9, x1: (xa + xb) / 2 + (H * 16) / 9, y0: (a + c) / 2 - H, y1: (a + c) / 2 + H }
  }
  if (a >= HOME.y0 && c <= HOME.y1 && c - a > 1.6 && !keepX && g.kind !== 'seq') return { ...w, y0: HOME.y0, y1: HOME.y1 }
  if (c - a < 1e-9) { a -= 1; c += 1 }
  const st = nice((c - a) / 6), pad = (c - a) * 0.09
  return { ...w, y0: Math.floor((a - pad) / (st / 2)) * (st / 2), y1: Math.ceil((c + pad) / (st / 2)) * (st / 2) }
}
/** The frame for a saved piece: its own edges where given, the rest worked out. */
export function framing(g: Graph, P: Record<string, number>, w?: Partial<View>): View {
  const a = fit(g, P); if (!w) return a
  const b = w.x0 !== undefined ? { ...a, x0: w.x0, x1: w.x1! } : a
  return { ...(w.x0 !== undefined && w.y0 === undefined && w.z0 === undefined ? fit(g, P, b, true) : b), ...w }
}
export function ticks(a: number, b: number, n = 8): number[] { const s = nice((b - a) / n), o: number[] = []; for (let i = Math.ceil(a / s - 1e-9); i * s <= b + s * 1e-9; i++) o.push(+(i * s).toPrecision(12)); return o }
export const knows = Object.keys(FN)
