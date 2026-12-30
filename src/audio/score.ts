/** Turns a graph into something the synthesiser can play: height becomes pitch, or the shape becomes the wave itself. */
import type { Built, Graph, View } from '../math/graph'
import type { Report } from '../math/analyze'
import { Inst, isSustained, Mark, Note, TrackData, Wavetable } from './dsp'

export type Mode = TrackData['mode']
export const SCALES: Record<string, { name: string; s: number[] | null; say: string }> = {
  free: { name: 'Free glide', s: null, say: 'Every height has its own pitch' },
  major: { name: 'Major', s: [0, 2, 4, 5, 7, 9, 11], say: 'Bright and settled' }, minor: { name: 'Minor', s: [0, 2, 3, 5, 7, 8, 10], say: 'Darker, wistful' }, penta: { name: 'Pentatonic', s: [0, 2, 4, 7, 9], say: 'Five notes that never clash' },
  blues: { name: 'Blues', s: [0, 3, 5, 6, 7, 10], say: 'Minor with a blue note' }, dorian: { name: 'Dorian', s: [0, 2, 3, 5, 7, 9, 10], say: 'Cool and jazzy' }, harmonic: { name: 'Harmonic minor', s: [0, 2, 3, 5, 7, 8, 11], say: 'Minor with a sharp pull home' },
  bhairav: { name: 'Bhairav', s: [0, 1, 4, 5, 7, 8, 11], say: 'The notes of a morning raga' }, yaman: { name: 'Yaman', s: [0, 2, 4, 6, 7, 9, 11], say: 'The notes of an evening raga' }, hirajoshi: { name: 'Hirajoshi', s: [0, 2, 3, 7, 8], say: 'Five notes from Japan' },
  whole: { name: 'Whole tone', s: [0, 2, 4, 6, 8, 10], say: 'Floating, no home note' }, chromatic: { name: 'Chromatic', s: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], say: 'All twelve notes' },
}
export const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']
export const noteName = (m: number) => { const r = Math.round(m); return NOTE[((r % 12) + 12) % 12] + (Math.floor(r / 12) - 1) }
export type Map1 = { low: number; high: number; scale: string; key: number; steps: number; rate: number; root: number }

export function snap(m: number, scale: string, key: number): number {
  const s = SCALES[scale]?.s
  if (!s) return m
  const o = Math.floor((m - key) / 12); let best = m, d = 99
  for (let k = o - 1; k <= o + 1; k++) for (const q of s) { const c = key + 12 * k + q, e = Math.abs(c - m); if (e < d - 1e-9) { d = e; best = c } }
  return best
}
/** height in the window -> pitch. The bottom of the board is the low note, the top is the high note. */
export const pitchOf = (h: number, lo: number, hi: number, M: Map1) => M.low + ((h - lo) / (hi - lo)) * (M.high - M.low)

const N = 4096
export function melody(b: Built, w: View, M: Map1, inst: Inst, report?: Report | null): Pick<TrackData, 'pitch' | 'amp' | 'pan' | 'notes' | 'marks'> {
  const pitch = new Float32Array(N).fill(NaN), amp = new Float32Array(N), pan = new Float32Array(N), d3 = b.dim === 3, lo = d3 ? w.z0 : w.y0, hi = d3 ? w.z1 : w.y1
  const raw = (u: number): [number, number, number] => { // pitch, loudness, pan
    const p = b.at(u), h = d3 ? p[2] : p[1]
    if (!isFinite(h) || !isFinite(p[0])) return [NaN, 0, 0]
    const over = Math.max(0, (h - hi) / (hi - lo), (lo - h) / (hi - lo))
    if (over > 0.5) return [NaN, 0, 0]
    return [Math.min(M.high + 3, Math.max(M.low - 3, pitchOf(h, lo, hi, M))), 0.8 * (1 - over * 2), Math.max(-1, Math.min(1, ((p[0] - w.x0) / (w.x1 - w.x0)) * 1.7 - 0.85))]
  }
  for (let i = 0; i < N; i++) { const [m, a, p] = raw((i + 0.5) / N); pitch[i] = M.scale === 'free' ? m : snap(m, M.scale, M.key); amp[i] = a; pan[i] = p }
  // breathe between separate strokes
  for (const q of b.breaks) { const k = Math.round(q * N); for (let i = Math.max(0, k - 14); i < Math.min(N, k + 3); i++) amp[i] = 0 }
  let notes: Note[] | undefined
  if (!isSustained(inst) || b.steps) {
    notes = []; const S = b.steps ?? M.steps
    for (let i = 0; i < S; i++) { const [m0, a, p] = raw((i + 0.5) / S); if (m0 !== m0) continue; const m = M.scale === 'free' ? m0 : snap(m0, M.scale, M.key); notes.push({ t: i / S, d: 1 / S, m, v: a * (i % 4 === 0 ? 1 : 0.84), p }) }
  }
  if (b.steps && isSustained(inst)) { // a sequence on a sustained instrument is a row of held, separated notes
    pitch.fill(NaN); for (const n of notes!) { const a = Math.round(n.t * N), z = Math.round((n.t + n.d * 0.88) * N); for (let i = a; i < z; i++) { pitch[i] = n.m; amp[i] = 0.8 } }
  }
  const marks: Mark[] = (report?.spots ?? []).filter((s) => s.type !== 'bend').map((s) => ({ t: (s.x - w.x0) / (w.x1 - w.x0), k: s.type as Mark['k'] })).filter((m) => m.t >= 0 && m.t < 1)
  return { pitch, amp, pan, notes, marks: marks.length > 40 ? [] : marks }
}

/* ---------------------------------------------------------------- Fourier */
export function fft(re: Float64Array, im: Float64Array, inv = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t } }
  for (let L = 2; L <= n; L <<= 1) { const a = ((inv ? 2 : -2) * Math.PI) / L, h = L >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += L) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y } } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n }
}
const W = 1024
/** One cycle per octave, each with only the harmonics that octave can carry. */
export function wavetable(cycles: Float64Array[], right?: Float64Array): Wavetable {
  const F = cycles.length, make = (cs: Float64Array[]) => {
    const spec = cs.map((c) => { const re = Float64Array.from(c), im = new Float64Array(W); fft(re, im); re[0] = im[0] = 0; return [re, im] as const })
    const out: Float32Array[] = []; let pk = 1e-9
    for (let l = 0; l < 11; l++) {
      const H = Math.min(W / 2 - 1, Math.max(1, 1024 >> l)), t = new Float32Array(F * (W + 1))
      spec.forEach(([a, b], f) => { const re = new Float64Array(W), im = new Float64Array(W); for (let h = 1; h <= H; h++) { const g = h < H * 0.7 ? 1 : Math.cos(((h - H * 0.7) / (H * 0.3 + 1)) * Math.PI * 0.5) ** 2; re[h] = a[h] * g; im[h] = b[h] * g; re[W - h] = a[W - h] * g; im[W - h] = b[W - h] * g } fft(re, im, true); for (let i = 0; i < W; i++) t[f * (W + 1) + i] = re[i]; t[f * (W + 1) + W] = re[0] })
      if (l === 0) for (const v of t) pk = Math.max(pk, Math.abs(v)); out.push(t)
    }
    // equal loudness, more or less: level by RMS, capped by peak
    let s = 0; for (const v of out[0]) s += v * v; const rms = Math.sqrt(s / out[0].length) || 1; return { out, k: Math.min(0.42 / rms, 1.5 / pk) }
  }
  const a = make(cycles), b = right && make([right]), k = b ? Math.min(a.k, b.k) : a.k
  for (const t of a.out) for (let i = 0; i < t.length; i++) t[i] *= pkSafe(k); if (b) for (const t of b.out) for (let i = 0; i < t.length; i++) t[i] *= pkSafe(k)
  return { n: W, frames: F, levels: a.out, levelsR: b?.out }
}
const pkSafe = (k: number) => (isFinite(k) && k < 1e8 ? k : 0)
const fill = (c: Float64Array) => { let last = 0; for (let i = 0; i < c.length; i++) if (isFinite(c[i])) { last = c[i]; break } for (let i = 0; i < c.length; i++) { if (isFinite(c[i])) last = c[i]; else c[i] = last } return c }
/** the visible curve as one cycle of a wave */
export function cycle(b: Built, w: View, axis: 0 | 1 | 2, n = W, from = 0, to = 1): Float64Array {
  const c = new Float64Array(n), lo = axis === 0 ? w.x0 : axis === 1 ? w.y0 : w.z0, hi = axis === 0 ? w.x1 : axis === 1 ? w.y1 : w.z1, m = (lo + hi) / 2, h = (hi - lo) / 2, OS = 4
  for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = 0; j < OS; j++) { const v = b.at(from + ((i + j / OS) / n) * (to - from))[axis]; if (isFinite(v)) { s += Math.max(-1.6, Math.min(1.6, (v - m) / h)); k++ } } c[i] = k ? s / k : NaN }
  return fill(c)
}
export const isPath = (g: Graph) => ['polar', 'param', 'param3', 'implicit', 'isurf', 'psurf'].includes(g.kind)
export function tone(g: Graph, b: Built, w: View): Wavetable {
  if (g.kind === 'surface') { const F = 9; return wavetable(Array.from({ length: F }, (_, i) => { const c = cycle(b, w, 2, W, i / F + 1e-7, (i + 1) / F - 1e-7); return i % 2 ? c.reverse() : c })) }
  if (isPath(g)) return wavetable([cycle(b, w, 0)], cycle(b, w, 1))
  return wavetable([cycle(b, w, g.kind === 'inverse' ? 0 : 1)])
}
/** strengths and phases of the first harmonics of the visible curve */
export function harmonics(b: Built, w: View, n = 16, axis: 0 | 1 | 2 = 1): { a: number; p: number }[] { const re = cycle(b, w, axis), im = new Float64Array(W); fft(re, im); return Array.from({ length: n }, (_, i) => ({ a: (2 * Math.hypot(re[i + 1], im[i + 1])) / W, p: Math.atan2(im[i + 1], re[i + 1]) })) }

/* ---------------------------------------------------------------- the graph as the sound wave itself: x is time */
export const waveOK = (g: Graph) => ['explicit', 'param', 'param3', 'polar', 'seq'].includes(g.kind)
/** A sensible number of x-units per second: 1 if the formula already wiggles at audible speed, else 1000. */
export function autoRate(g: Graph, P: Record<string, number>): number {
  if (g.kind === 'seq') return 8000
  if (g.kind !== 'explicit') return 1000
  const f = g.f!(P); let c = 0, p = f(0.00001) - f(0.00013)
  for (let i = 1; i < 4000; i++) { const x = i / 8000 + 0.00001, d = f(x) - f(x + 0.00012); if (d > 0 !== p > 0) c++; p = d }
  return c > 24 ? 1 : 1000
}
export function wave(g: Graph, b: Built, w: View, P: Record<string, number>, rate: number, secs: number, sr: number): { buf: Float32Array; bufR?: Float32Array } {
  const n = Math.round(secs * sr), get = (axis: 0 | 1): Float32Array => {
    let f: (t: number) => number
    if (g.kind === 'seq') { const q = g.build({ ...w, x0: 0, x1: Math.min(40000, rate * secs) }, P); const v = q.at; const cnt = q.steps!; const total = rate * secs; const h = g.f?.(P); f = h ? (t) => h(Math.floor(t * rate)) : (t) => { const k = Math.floor(t * rate); return k < Math.min(cnt, total) ? v((k + 0.5) / cnt)[1] : 0 } }
    else if (g.kind === 'explicit') { const h = g.f!(P); f = (t) => h(t * rate) }
    else { const [a, z] = g.range!(P), at = b.at; f = (t) => at((((t * rate) / (z - a)) % 1 + 1) % 1)[axis] }
    // read four times too fast, then filter, so that steep graphs do not fold back as false tones
    const OS = g.kind === 'seq' ? 1 : 4, x = new Float64Array(n * OS + 64); let last = 0
    for (let i = 0; i < x.length; i++) { const v = f(i / (sr * OS)); last = x[i] = isFinite(v) ? v : last }
    const s = Array.from({ length: 2000 }, (_, i) => x[Math.floor((i / 2000) * x.length)]).sort((p, q) => p - q), lo = s[4], hi = s[1995], m = (lo + hi) / 2, h = (hi - lo) / 2 || 1
    const out = new Float32Array(n), T = 32, ker = new Float64Array(T); let ks = 0
    if (OS > 1) { for (let k = 0; k < T; k++) { const q = k - (T - 1) / 2, c = 0.46 / (OS / 2) ; ker[k] = (Math.sin(Math.PI * c * q) / (Math.PI * q)) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (k + 0.5)) / T)); ks += ker[k] } }
    for (let i = 0; i < n; i++) { let v = 0; if (OS > 1) { for (let k = 0; k < T; k++) v += ker[k] * x[i * OS + k]; v /= ks } else v = x[i]; v = (v - m) / h; out[i] = v > 1.2 ? 1.2 : v < -1.2 ? -1.2 : v }
    return out
  }
  return isPath(g) ? { buf: get(0), bufR: get(1) } : { buf: get(1) }
}

/* ---------------------------------------------------------------- the graph as the shape of a plucked string or a pushed drum skin */
export type StringModes = { b: number[]; r: number[]; d: number[]; line: [number, number] }
export function pluck(b: Built, w: View, n = 40): StringModes {
  const K = 1024, h = cycle(b, w, b.dim === 3 ? 2 : 1, K), a = h[0], z = h[K - 1], out: number[] = []
  for (let i = 0; i < K; i++) h[i] -= a + ((z - a) * i) / (K - 1)
  for (let m = 1; m <= n; m++) { let s = 0; for (let i = 0; i < K; i++) s += h[i] * Math.sin((m * Math.PI * i) / (K - 1)); out.push((2 * s) / (K - 1)) }
  const R = out.map((_, i) => (i + 1) * Math.sqrt(1 + 0.00012 * (i + 1) ** 2)), D = out.map((_, i) => 2.6 / (1 + 0.1 * (i + 1) + 0.012 * (i + 1) ** 2))
  return { b: out, r: R, d: D, line: [a, z] }
}
/** what the ear gets: the push on the bridge, which favours the higher modes */
export function pluckSound(s: StringModes) { const a = s.b.map((v, i) => v * (i + 1) ** 0.7), t = Math.sqrt(a.reduce((p, q) => p + q * q, 0)) || 1; return a.map((v, i) => ({ r: s.r[i], a: (0.85 * v) / t, d: s.d[i] })) }
/** a square drum skin pushed into the shape of the surface; its overtones are not whole-number multiples, which is why drums thud and strings sing */
export function skin(at: (x: number, y: number) => number, n = 9): { modes: { r: number; a: number; d: number }[]; b: number[][] } {
  const K = 48, h = Array.from({ length: K + 1 }, (_, j) => Array.from({ length: K + 1 }, (_, i) => { const v = at(i / K, j / K); return isFinite(v) ? v : 0 })); const m = h.flat().reduce((a, c) => a + c, 0) / (K + 1) ** 2
  const S = Array.from({ length: n }, (_, k) => Array.from({ length: K + 1 }, (_, i) => Math.sin(((k + 1) * Math.PI * i) / K))), B: number[][] = [], modes: { r: number; a: number; d: number }[] = []
  for (let p = 0; p < n; p++) { B.push([]); for (let q = 0; q < n; q++) { let s = 0; for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) s += (h[j][i] - m) * S[p][i] * S[q][j]; const c = (4 * s) / (K * K); B[p].push(c); const r = Math.hypot(p + 1, q + 1) / Math.SQRT2; modes.push({ r, a: c * r ** 0.5, d: 0.9 / (0.6 + 0.4 * r) }) } }
  const t = Math.sqrt(modes.reduce((a, c) => a + c.a * c.a, 0)) || 1; modes.sort((a, c) => Math.abs(c.a) - Math.abs(a.a)); return { modes: modes.slice(0, 48).map((x) => ({ ...x, a: (0.8 * x.a) / t })), b: B }
}

/* ---------------------------------------------------------------- files */
export function wav(L: Float32Array, R: Float32Array, sr: number): ArrayBuffer {
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)) }
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true)
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true) }
  return b
}
const PROG: Record<Inst, number> = { piano: 0, musicbox: 10, marimba: 12, bells: 14, organ: 19, guitar: 24, violin: 40, harp: 46, choir: 52, brass: 61, flute: 73, synth: 81, theremin: 80, glass: 92, sitar: 104 }
export function midi(tracks: { notes: Note[]; inst: Inst }[], secs: number): Uint8Array<ArrayBuffer> {
  const T = 480, vl = (n: number) => { const o = [n & 127]; while ((n >>= 7)) o.unshift((n & 127) | 128); return o }, u32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255], str = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const chunk = (id: string, d: number[]) => [...str(id), ...u32(d.length), ...d], total = secs * 2 * T
  const trk = tracks.map((t, i) => { const c = i >= 9 ? i + 1 : i, ev: [number, number[]][] = [[0, [0xc0 | c, PROG[t.inst]]]]; for (const n of t.notes) { const m = Math.max(0, Math.min(127, Math.round(n.m))); ev.push([Math.round(n.t * total), [0x90 | c, m, Math.max(1, Math.min(127, Math.round(n.v * 110)))]]); ev.push([Math.round((n.t + n.d * 0.95) * total), [0x80 | c, m, 0]]) } ev.sort((a, b) => a[0] - b[0] || a[1][0] - b[1][0]); let p = 0; const d: number[] = i ? [] : [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20]; for (const [t0, b] of ev) { d.push(...vl(t0 - p), ...b); p = t0 } d.push(0, 0xff, 0x2f, 0); return chunk('MTrk', d) })
  return new Uint8Array([...chunk('MThd', [0, 1, 0, trk.length, T >> 8, T & 255]), ...trk.flat()])
}
