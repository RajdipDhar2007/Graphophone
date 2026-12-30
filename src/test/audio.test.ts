import { describe, expect, it } from 'vitest'
import { hz, Inst, Synth, TrackData } from '../audio/dsp'
import { fft, harmonics, melody, midi, pluck, pluckSound, skin, snap, tone, wav, wave } from '../audio/score'
import { fit, HOME, read } from '../math/graph'
const SR = 48000, M = { low: 48, high: 84, scale: 'free', key: 0, steps: 16, rate: 1, root: 45 }
function run(tr: Partial<TrackData>, secs = 1, dur = 1, prep?: (s: Synth) => void) { const s = new Synth(SR); s.dur = dur; s.loop = false; s.rev = 0; s.marksOn = false; s.setTracks([{ id: 1, mode: 'melody', inst: 'theremin', gain: 1, mute: false, ...tr } as TrackData]); prep?.(s); s.play(0); const L = new Float32Array(secs * SR), R = new Float32Array(secs * SR); s.render(L, R); return { L, R, s } }
/** strongest frequency in a stretch of sound */
function peak(x: Float32Array, a: number, n = 16384) { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = x[a + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); fft(re, im); let b = 1, m = 0; const g = (k: number) => Math.hypot(re[k], im[k]); for (let k = 2; k < n / 2; k++) if (g(k) > m) { m = g(k); b = k } const [p, q, r] = [g(b - 1), g(b), g(b + 1)].map((v) => Math.log(v + 1e-12)); return ((b + (0.5 * (p - r)) / (p - 2 * q + r)) * SR) / n }
const flat = (m: number) => ({ pitch: new Float32Array(4096).fill(m), amp: new Float32Array(4096).fill(0.8), pan: new Float32Array(4096) })
const sane = (x: Float32Array) => { let p = 0, e = 0; for (const v of x) { if (!isFinite(v)) return [NaN, NaN]; p = Math.max(p, Math.abs(v)); e += v * v } return [p, Math.sqrt(e / x.length)] }
const cents = (a: number, b: number) => 1200 * Math.log2(a / b)
describe('instruments play in tune', () => {
  for (const inst of ['theremin', 'flute', 'violin', 'choir', 'brass', 'synth', 'glass', 'organ'] as Inst[]) it(inst, () => { const { L } = run({ inst, ...flat(69) }), [p, e] = sane(L); expect(p).toBeLessThan(1); expect(e).toBeGreaterThan(0.02); const f = peak(L, 20000), h = Math.max(1, Math.round((f / 440) * 2) / 2); expect(Math.abs(cents(f / h, 440)), `${f}`).toBeLessThan(18) })
  for (const inst of ['piano', 'harp', 'guitar', 'sitar', 'marimba', 'musicbox', 'bells'] as Inst[]) for (const m of [45, 60, 81]) it(`${inst} ${m}`, () => { const { L } = run({ inst, notes: [{ t: 0, d: 1, m, v: 0.9, p: 0 }], ...flat(m) }), [p, e] = sane(L); expect(p).toBeLessThan(1); expect(p).toBeGreaterThan(0.1); expect(e).toBeGreaterThan(0.004); const f = peak(L, 2000), k = f / hz(m), h = inst === 'bells' ? [0.5, 1, 1.183, 1.506, 2, 2.514].reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a)) : Math.max(1, Math.round(k)); expect(Math.abs(cents(k, h)), `${f} ${k}`).toBeLessThan(inst === 'sitar' ? 25 : 14) })
})
describe('height becomes pitch', () => {
  it('a straight line glides from the low note to the high note', () => { const g = read('x'), w = { ...HOME, x0: -4, x1: 4, y0: -4, y1: 4 }, m = melody(g.build(w, {}), w, M, 'theremin'); expect(m.pitch![0]).toBeCloseTo(48, 1); expect(m.pitch![4095]).toBeCloseTo(84, 1); expect(m.pitch![2048]).toBeCloseTo(66, 1); const { L } = run({ ...m }, 4, 4); expect(cents(peak(L, 2 * SR - 4096, 8192), hz(66))).toBeLessThan(40) })
  it('gaps are silent', () => { const g = read('sqrt(x)'), m = melody(g.build(HOME, {}), HOME, M, 'theremin'), { L } = run({ ...m }, 1, 1); let e = 0; for (let i = 6000; i < 20000; i++) e = Math.max(e, Math.abs(L[i])); expect(e).toBe(0) })
  it('snaps to scales', () => { expect(snap(61.2, 'major', 0)).toBe(62 - (61.2 < 61 ? 2 : 0)); expect(snap(60.4, 'penta', 0)).toBe(60); expect(snap(66, 'major', 7)).toBe(66); for (let m = 40; m < 90; m += 0.37) expect([0, 2, 4, 7, 9]).toContain((snap(m, 'penta', 0) + 120) % 12) })
})
describe('shape becomes tone', () => {
  const T = (s: string, w = { ...HOME, x0: 0, x1: 2 * Math.PI, y0: -1.2, y1: 1.2 }) => { const g = read(s), b = g.build(w, {}); return { h: harmonics(b, w), wt: tone(g, b, w) } }
  it('sine has one harmonic', () => { const { h } = T('sin x'); expect(h[0].a).toBeGreaterThan(0.8); expect(h[1].a).toBeLessThan(0.002) })
  it('square has only odd ones, falling as 1/n', () => { const { h } = T('square(x)'); expect(h[1].a / h[0].a).toBeLessThan(0.01); expect(h[2].a / h[0].a).toBeCloseTo(1 / 3, 1); expect(h[4].a / h[0].a).toBeCloseTo(1 / 5, 1) })
  it('plays at the chosen note', () => { const { L } = run({ mode: 'tone', wt: T('sin x').wt, root: 57 }); expect(Math.abs(cents(peak(L, 20000), 220))).toBeLessThan(3) })
  it('high notes do not alias', () => { const { L } = run({ mode: 'tone', wt: T('saw(x)').wt, root: 105 }), n = 16384, re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = L[20000 + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)) ** 2; fft(re, im); let bad = 0, good = 0; const f = hz(105); for (let k = 4; k < n / 2; k++) { const q = (k * SR) / n / f, v = re[k] ** 2 + im[k] ** 2; if (Math.abs(q - Math.round(q)) * f < 25 && q > 0.5) good += v; else bad += v } expect(10 * Math.log10(bad / good)).toBeLessThan(-55) })
  it('a circle puts x left and y right', () => { const g = read('(cos t, sin t)'), w = fit(g, {}), { L, R } = run({ mode: 'tone', wt: tone(g, g.build(w, {}), w), root: 45 }); let c = 0, l = 0; for (let i = 20000; i < 40000; i++) { c += L[i] * R[i]; l += L[i] ** 2 } expect(Math.abs(c / l)).toBeLessThan(0.05) })
  it('surfaces and loops make tables', () => { for (const s of ['z=sin(x)cos(y)', 'x^2+y^2=9', 'r=cos(3theta)', 'x^2+y^2+z^2=9', '(cos u, sin u, v)']) { const g = read(s), w = fit(g, {}), t = tone(g, g.build(w, {}), w); expect(sane(t.levels[0])[1], s).toBeGreaterThan(0.05) } })
})
describe('the graph as the wave', () => {
  it('sin(2pi 440 x) is concert A', () => { const g = read('sin(2pi*440x)'), b = g.build(HOME, {}), { buf } = wave(g, b, HOME, {}, 1, 1, SR), { L } = run({ mode: 'wave', buf }); expect(peak(L, 10000)).toBeCloseTo(440, 1) })
  it('folds nothing back', () => { const g = read('sin(2pi*40000x)'), { buf } = wave(g, g.build(HOME, {}), HOME, {}, 1, 1, SR); expect(sane(buf)[1]).toBeLessThan(0.03) })
})
describe('strings and skins', () => {
  it('sin(x) over half a turn is one pure mode', () => { const g = read('sin x'), w = { ...HOME, x0: 0, x1: Math.PI, y0: -1, y1: 1 }, p = pluck(g.build(w, {}), w); expect(p.b[0]).toBeCloseTo(1, 1); expect(Math.abs(p.b[1])).toBeLessThan(0.01) })
  it('a string plays its note', () => { const g = read('1-|x|'), w = { ...HOME, x0: -1, x1: 1, y0: -1, y1: 1 }, { L } = run({ mode: 'string', modes: pluckSound(pluck(g.build(w, {}), w)), root: 57 }); expect(sane(L)[0]).toBeLessThan(1); expect(Math.abs(cents(peak(L, 3000), 220))).toBeLessThan(5) })
  it('a skin rings', () => { const { modes } = skin((x, y) => Math.exp(-((x - 0.4) ** 2 + (y - 0.4) ** 2) * 20)), { L } = run({ mode: 'string', modes, root: 45 }); expect(sane(L)[0]).toBeGreaterThan(0.1) })
})
it('stays inside the limits when everything plays', () => { const s = new Synth(SR); s.volume = 1; s.rev = 0.5; s.beat = 'broken'; s.dur = 2; s.setTracks((['piano', 'synth', 'violin', 'bells', 'brass', 'sitar'] as Inst[]).map((inst, id) => ({ id, mode: 'melody', inst, gain: 1, mute: false, ...flat(60 + id * 3), notes: Array.from({ length: 32 }, (_, i) => ({ t: i / 32, d: 1 / 32, m: 40 + i, v: 1, p: 0 })) }))); s.play(0); const L = new Float32Array(SR * 4), R = new Float32Array(SR * 4), t = performance.now(); s.render(L, R); const x = (performance.now() - t) / 4000; expect(sane(L)[0]).toBeLessThan(1); expect(sane(R)[0]).toBeLessThan(1); console.log('CPU share with six tracks:', (x * 100).toFixed(1) + '%'); expect(x).toBeLessThan(0.6) })
it('dies away after stop', () => { const { s } = run({ inst: 'violin', ...flat(60) }, 1, 10); s.stop(); const L = new Float32Array(SR), R = new Float32Array(SR); s.render(L, R); expect(sane(L.slice(SR / 2))[0]).toBeLessThan(1e-3) })
it('writes real files', () => { const w = wav(new Float32Array(10), new Float32Array(10), SR); expect(w.byteLength).toBe(84); const m = midi([{ inst: 'piano', notes: [{ t: 0, d: 0.5, m: 60, v: 1, p: 0 }] }], 2); expect(String.fromCharCode(...m.slice(0, 4))).toBe('MThd') })
