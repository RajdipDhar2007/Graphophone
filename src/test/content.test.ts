import { describe, expect, it } from 'vitest'
import { PIECES } from '../data/pieces'
import { LESSONS } from '../data/lessons'
import { EARS, LEVELS, MIXES, TUNES } from '../data/levels'
import { defs, framing, HOME, read } from '../math/graph'
import type { Piece } from '../engine'
import { tone, wave, melody, pluck } from '../audio/score'
import { SOUND } from '../state'
const check = (p: Piece, name: string) => {
  const f = Array.isArray(p.f) ? p.f : [p.f], D = defs(f)
  f.forEach((src, i) => {
    const g = read(src, D); expect(g.error, name + ' ' + src).toBeUndefined()
    const P: Record<string, number> = Object.fromEntries(g.params.map((k) => [k, p.p?.[k]?.[0] ?? NaN])); for (const k of g.params) expect(p.p?.[k], `${name}: slider ${k}`).toBeDefined()
    const w = framing(g, P, p.w), b = g.build(w, P), s = { ...SOUND, ...p.s }; let n = 0, inn = 0
    for (let k = 0; k < 400; k++) { const q = b.at((k + 0.5) / 400); if (q.every(isFinite)) { n++; if (b.dim === 3 ? q[2] >= w.z0 && q[2] <= w.z1 : q[1] >= w.y0 - 1e-9 && q[1] <= w.y1 + 1e-9) inn++ } }
    expect(n, name + ' has points').toBeGreaterThan(100); expect(inn / n, `${name} (${src}) is inside its frame`).toBeGreaterThan(i ? 0.5 : 0.6)
    if (s.mode === 'melody') { const m = melody(b, w, { ...s, rate: 1 }, 'theremin'); expect(new Set([...m.pitch!].filter((v) => v === v).map((v) => v.toFixed(1))).size, name).toBeGreaterThan(name.includes('level') || /r = 3$|^2$/.test(src) ? 0 : 1) }
    if (s.mode === 'tone') { const t = tone(g, b, w); expect(Math.max(...t.levels[0].slice(0, 1000)), name).toBeGreaterThan(0.2) }
    if (s.mode === 'wave') { const x = wave(g, b, w, P, s.rate, 0.4, 8000).buf; expect(Math.max(...x), name).toBeGreaterThan(0.3) }
    if (s.mode === 'string' && b.dim === 2) expect(Math.max(...pluck(b, w).b.map(Math.abs))).toBeGreaterThan(0.05)
  })
}
describe('every library piece', () => { for (const p of PIECES) it(p.t, () => check(p, p.t)); it('has unique ids', () => expect(new Set(PIECES.map((p) => p.id)).size).toBe(PIECES.length)) })
describe('every lesson step', () => { for (const l of LESSONS) l.steps.forEach((s, i) => it(`${l.t} ${i + 1}`, () => { if (s.set) check(s.set, l.t); if (s.ask) expect(s.ask.a).toBeLessThan(s.ask.o.length); if (i === 0) expect(s.set).toBeDefined() })) })
describe('every catch level can be won', () => { for (const l of LEVELS) it(`${l.id} ${l.name}`, () => {
  const g = read(l.sol); expect(g.error).toBeUndefined(); expect(l.sol.replace(/\s/g, '').length, 'par').toBeLessThanOrEqual(l.par); const b = g.build(HOME, {}), P: [number, number][] = Array.from({ length: 4000 }, (_, i) => b.at((i + 0.5) / 4000)).map((p) => [p[0], p[1]] as [number, number]).filter((p) => p.every(isFinite))
  const pts = l.pts ?? l.at.map((x) => [x, g.f!({})(x)] as [number, number]); expect(pts.length).toBeGreaterThan(3); for (const [x, y] of pts) { expect(Math.abs(x)).toBeLessThanOrEqual(8); expect(Math.abs(y), `${x},${y}`).toBeLessThanOrEqual(4.5); expect(Math.min(...P.map((p) => Math.hypot(p[0] - x, p[1] - y)))).toBeLessThan(0.1) }
  for (const [x, y] of l.bad ?? []) expect(Math.min(...P.map((p) => Math.hypot(p[0] - x, p[1] - y))), 'red').toBeGreaterThan(0.45) }) })
it('ear and tuning games use valid formulas', () => { for (const e of EARS) for (const f of e.f) { const g = read(f), b = g.build(HOME, {}); expect(g.error, f).toBeUndefined(); let n = 0; for (let i = 0; i < 100; i++) { const y = b.at(i / 100)[1]; if (y >= -4.6 && y <= 4.6) n++ } expect(n, f).toBeGreaterThan(24) } for (const t of TUNES) expect(read(t.f).params.sort()).toEqual(Object.keys(t.r).sort()); for (const m of MIXES) expect(m.h.length).toBeLessThanOrEqual(8) })
