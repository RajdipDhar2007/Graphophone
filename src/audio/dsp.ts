/** The whole synthesiser, sample by sample, with no Web Audio in it. The live worklet, the WAV export and the tests all run this same class. */
const TAU = Math.PI * 2
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

export type Sustained = 'theremin' | 'violin' | 'flute' | 'choir' | 'organ' | 'brass' | 'synth' | 'glass'
export type Struck = 'piano' | 'harp' | 'guitar' | 'sitar' | 'marimba' | 'musicbox' | 'bells'
export type Inst = Sustained | Struck
export type Note = { t: number; d: number; m: number; v: number; p: number }
export type Mark = { t: number; k: 'zero' | 'max' | 'min' | 'break' }
export type Wavetable = { n: number; frames: number; levels: Float32Array[]; levelsR?: Float32Array[] }
export type TrackData = {
  id: number; mode: 'melody' | 'tone' | 'wave' | 'string'; inst: Inst; gain: number; mute: boolean
  pitch?: Float32Array; amp?: Float32Array; pan?: Float32Array; notes?: Note[]; marks?: Mark[]
  wt?: Wavetable; root?: number; buf?: Float32Array; bufR?: Float32Array; modes?: { r: number; a: number; d: number }[]
}
export type Beat = 'off' | 'soft' | 'four' | 'swing' | 'broken' | 'teental'
export const SUSTAINED: Inst[] = ['theremin', 'violin', 'flute', 'choir', 'organ', 'brass', 'synth', 'glass']
export const isSustained = (i: Inst) => SUSTAINED.includes(i)

/* ---------------------------------------------------------------- parts */
class Biquad {
  a = 0; b = 0; b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0
  constructor(public sr: number) {}
  private put(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number) { this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this }
  lp(f: number, q = 0.7) { const w = TAU * Math.min(f, this.sr * 0.45) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q); return this.put((1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al) }
  hp(f: number, q = 0.7) { const w = TAU * f / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q); return this.put((1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al) }
  bp(f: number, q = 5) { const w = TAU * Math.min(f, this.sr * 0.45) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q); return this.put(al, 0, -al, 1 + al, -2 * c, 1 - al) }
  peak(f: number, q: number, db: number) { const w = TAU * f / this.sr, c = Math.cos(w), A = 10 ** (db / 40), al = Math.sin(w) / (2 * q); return this.put(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A) }
  run(x: number) { const y = this.b0 * x + this.a; this.a = this.b1 * x - this.a1 * y + this.b; this.b = this.b2 * x - this.a2 * y; return y }
}
let seed = 22222
const rnd = () => { seed = (seed * 196314165 + 907633515) | 0; return seed / 2147483648 }

/* ---- band-limited single-cycle tables, one per octave ---- */
const TN = 2048, SAW: Float32Array[] = []
function sawTables() {
  if (SAW.length) return SAW
  for (let l = 0; l < 11; l++) { const H = Math.max(1, 1024 >> l), t = new Float32Array(TN + 1); for (let h = 1; h <= Math.min(H, 512); h++) { const g = (1 / h) * Math.cos((h / (H + 1)) * Math.PI * 0.5) ** 2; const w = (TAU * h) / TN; for (let i = 0; i <= TN; i++) t[i] += g * Math.sin(w * i) } SAW.push(t) }
  return SAW
}
/** fewest harmonics that still reach the top of hearing at this frequency */
const level = (f: number, sr: number) => Math.min(10, Math.max(0, Math.ceil(Math.log2((f * 2048) / sr))))
const look = (t: Float32Array, off: number, n: number, ph: number) => { const x = ph * n, i = x | 0, f = x - i; return t[off + i] + (t[off + i + 1] - t[off + i]) * f }

/* ---------------------------------------------------------------- a voice that can hold and slide */
class Glide {
  ph = [0, 0.3, 0.7, 0.15, 0.5]; f = 0; env = 0; vib = 0; age = 0; lfo = Math.random()
  F: Biquad[] = []; N: Biquad; low = 0; inst: Inst
  constructor(public sr: number, inst: Inst) { this.inst = inst; this.N = new Biquad(sr); this.set(inst) }
  set(inst: Inst) {
    this.inst = inst; const b = () => new Biquad(this.sr)
    this.F = inst === 'violin' ? [b().peak(290, 3, 7), b().peak(470, 4, 5), b().peak(1100, 2, -4), b().peak(2700, 1.6, 8), b().lp(6200, 0.6), b().hp(150)]
      : inst === 'choir' ? [b().bp(720, 7), b().bp(1180, 9), b().bp(2750, 11), b().bp(3400, 12)]
      : inst === 'brass' ? [b().lp(900, 0.9), b().peak(1300, 1.4, 5)] : inst === 'synth' ? [b().lp(2400, 1.3)] : []
    this.N.bp(2200, 1)
  }
  /** target pitch (MIDI), gate 0..1, colour 0..1 */
  run(m: number, gate: number, color: number): number {
    const { sr, inst } = this
    if (gate <= 0 && this.env < 1e-5) { this.age = 0; return 0 }
    const f = hz(m)
    if (this.env < 1e-4 || !this.f) this.f = f; else this.f += (f - this.f) * (1 - Math.exp(-1 / (0.004 * sr)))
    const at = inst === 'glass' ? 0.09 : inst === 'organ' ? 0.006 : inst === 'choir' ? 0.05 : 0.022
    this.env += (gate - this.env) * (1 - Math.exp(-1 / ((gate > this.env ? at : inst === 'glass' ? 0.25 : 0.045) * sr)))
    this.age += 1 / sr; this.lfo += (inst === 'violin' ? 5.6 : inst === 'theremin' ? 6.1 : 5) / sr; if (this.lfo > 1) this.lfo--
    const v = Math.sin(TAU * this.lfo) * Math.min(1, Math.max(0, this.age - 0.12) * 3)
    const dep = inst === 'violin' ? 0.0065 : inst === 'theremin' ? 0.007 : inst === 'choir' ? 0.005 : inst === 'flute' ? 0.0025 : inst === 'brass' ? 0.0025 : 0
    const w = (this.f * (1 + dep * v)) / sr, p = this.ph, e = this.env
    const adv = (i: number, k = 1) => { p[i] += w * k; if (p[i] >= 1) p[i] -= p[i] | 0; return p[i] }
    let y = 0
    // quiet the very high notes, which the ear hears as louder
    const eq = Math.min(1.25, Math.max(0.35, (520 / Math.max(60, this.f)) ** 0.35))
    switch (inst) {
      case 'theremin': { const a = TAU * adv(0); y = 0.62 * Math.sin(a + 0.35 * Math.sin(a)) + 0.09 * Math.sin(2 * a) + 0.03 * Math.sin(3 * a); break }
      case 'flute': { const a = TAU * adv(0), br = this.N.run(rnd()); y = (0.6 + 0.06 * v) * Math.sin(a) + 0.17 * Math.sin(2 * a) + 0.07 * Math.sin(3 * a) + 0.02 * Math.sin(4 * a) + br * (0.05 + 0.14 * Math.exp(-this.age * 14)); break }
      case 'glass': { const a = TAU * adv(0), b = TAU * adv(1, 2.32), c = TAU * adv(2, 4.25); y = 0.6 * Math.sin(a) * (1 + 0.1 * Math.sin(TAU * this.lfo * 0.7)) + 0.07 * Math.sin(b) + 0.025 * Math.sin(c); break }
      case 'organ': { const a = TAU * adv(0, 0.5); y = 0.2 * Math.sin(a) + 0.3 * Math.sin(2 * a) + 0.2 * Math.sin(4 * a) + 0.12 * Math.sin(6 * a) + 0.12 * Math.sin(8 * a) + 0.05 * Math.sin(12 * a) + 0.04 * Math.sin(16 * a) + rnd() * 0.12 * Math.exp(-this.age * 60); break }
      default: {
        const S = sawTables(), t = S[level(this.f * 1.02, sr)]
        if (inst === 'violin') { y = look(t, 0, TN, adv(0)) * 0.34 + rnd() * 0.012; for (const q of this.F) y = q.run(y) }
        else if (inst === 'choir') { const s = (look(t, 0, TN, adv(0)) + look(t, 0, TN, adv(1, 1.004)) + look(t, 0, TN, adv(2, 0.9965))) * 0.4 + rnd() * 0.03; y = this.F[0].run(s) * 1.5 + this.F[1].run(s) * 0.9 + this.F[2].run(s) * 0.5 + this.F[3].run(s) * 0.3; this.low += (s - this.low) * 0.02; y = y * 0.9 + this.low * 0.4 }
        else if (inst === 'brass') { if (((this.age * sr) | 0) % 32 === 0) this.F[0].lp(Math.min(9000, this.f * (1.5 + 5 * e * (0.5 + color)) + 200), 0.8); y = this.F[1].run(this.F[0].run(look(t, 0, TN, adv(0)))) * 0.34 }
        else { if (((this.age * sr) | 0) % 32 === 0) this.F[0].lp(Math.min(11000, 500 + this.f * 3 + 5200 * color * (0.6 + 0.4 * Math.exp(-this.age * 3))), 1.1); y = this.F[0].run(look(t, 0, TN, adv(0)) + look(t, 0, TN, adv(1, 1.0065)) + look(t, 0, TN, adv(2, 0.9938)) + look(t, 0, TN, adv(3, 1.0021)) * 0.7 + look(t, 0, TN, adv(4, 0.501)) * 0.6) * 0.13 }
      }
    }
    return y * e * eq
  }
}

/* ---------------------------------------------------------------- struck and plucked notes */
class Struckn {
  on = false; age = 0; pan = 0; id = -1
  // resonators
  n = 0; c = new Float64Array(64); y1 = new Float64Array(64); y2 = new Float64Array(64)
  // string
  d = new Float32Array(4096); len = 0; i = 0; lp = 0; fr = 0; ap = 0; fb = 0; damp = 0; buzz = 0; dc = 0; dx = 0
  nz = 0; nzd = 0; nzl = 0; nzf = 0; g = 1; life = 0; rel = 1; relK = 1; body: Biquad[] = []
  constructor(public sr: number) {}
  start(inst: Inst | 'modes', m: number, v: number, pan: number, modes?: { r: number; a: number; d: number }[], id = -1) {
    const { sr } = this, f0 = hz(m), ny = sr * 0.45
    this.on = true; this.age = 0; this.pan = pan; this.id = id; this.n = 0; this.len = 0; this.nz = 0; this.rel = 1; this.relK = 1; this.body = []
    const add = (f: number, a: number, dec: number, ph = 0) => { if (f > ny || f < 15 || this.n >= 64 || Math.abs(a) < 1e-5) return; const w = (TAU * f) / sr, r = Math.exp(-1 / (dec * sr)), k = this.n++; this.c[k] = 2 * r * Math.cos(w); this.rr[k] = -r * r; this.y1[k] = a * Math.sin(ph - w) / r; this.y2[k] = a * Math.sin(ph - 2 * w) / (r * r) }
    const noise = (a: number, d: number, f: number) => { this.nz = a; this.nzd = Math.exp(-1 / (d * sr)); this.nzf = 1 - Math.exp((-TAU * f) / sr); this.nzl = 0 }
    this.life = 6
    if (inst === 'modes') { let mx = 0; for (const q of modes!) { add(f0 * q.r, q.a * v, q.d, Math.PI / 2); mx = Math.max(mx, q.d) } this.life = mx * 7 }
    else if (inst === 'piano') {
      const B = 0.00018 * 2 ** ((m - 48) / 12 * 1.1), br = 0.55 + 0.9 * v, T = 7.5 * 2 ** (-(m - 48) / 17)
      for (let h = 1; h <= 26; h++) { const f = h * f0 * Math.sqrt(1 + B * h * h), a = (0.42 * v * Math.abs(Math.sin((h * Math.PI) / 7.6)) * Math.exp(-h * (f0 / 2600 + 0.13) / br)) / h ** 0.35, d = T / (1 + 0.11 * h * h * (f0 / 260) ** 0.5 + 0.25 * h); add(f * 0.99985, a * 0.72, d * 0.38); add(f * 1.0004, a * 0.42, d * 1.25, 0.4) }
      noise(0.5 * v, 0.018, 900 + f0); this.life = T * 1.6
    } else if (inst === 'marimba') { const T = 0.75 * 2 ** (-(m - 60) / 20); add(f0, 0.62 * v, T); add(f0 * 3.93, 0.24 * v * v, T * 0.22); add(f0 * 9.24, 0.1 * v * v, T * 0.09); noise(0.28 * v, 0.006, 2600); this.life = T * 7 }
    else if (inst === 'musicbox') { const T = 1.9 * 2 ** (-(m - 72) / 26); add(f0, 0.42 * v, T); add(f0 * 2.005, 0.06 * v, T * 0.6); add(f0 * 6.27, 0.17 * v, T * 0.22); add(f0 * 17.55, 0.05 * v, T * 0.06); noise(0.12 * v, 0.003, 7000); this.life = T * 6 }
    else if (inst === 'bells') { const T = 3.6 * 2 ** (-(m - 60) / 30); for (const [r, a, d] of [[0.5, 0.12, 1.3], [1, 0.3, 1], [1.183, 0.16, 0.8], [1.506, 0.14, 0.62], [2, 0.26, 0.5], [2.514, 0.12, 0.36], [2.662, 0.1, 0.33], [3.011, 0.1, 0.28], [4.166, 0.08, 0.17], [5.433, 0.05, 0.11]]) { add(f0 * r, a * v * 0.8, T * d); if (r < 2.1) add(f0 * r * 1.0013, a * v * 0.3, T * d, 1) } noise(0.12 * v, 0.004, 6000); this.life = T * 6 }
    else {
      // Karplus-Strong: a burst of noise runs round a loop one period long and wears smooth
      const per = sr / f0; this.damp = inst === 'harp' ? 0.42 : inst === 'guitar' ? 0.36 : 0.12; const dl = per - this.damp - 0.5
      this.len = Math.max(2, Math.floor(dl)); const fr = dl - this.len + 0.5; this.fr = (1 - fr) / (1 + fr); this.i = 0; this.lp = 0; this.ap = 0; this.buzz = inst === 'sitar' ? 1 : 0; this.dc = 0; this.dx = 0
      const T = (inst === 'harp' ? 4.4 : inst === 'guitar' ? 3.4 : 5.5) * 2 ** (-(m - 52) / 22); this.fb = Math.exp(-6.9 / (T * f0)); this.life = T * 1.3
      const pick = Math.max(1, Math.round(this.len * (inst === 'harp' ? 0.42 : 0.17))), L = this.len, b = new Float32Array(L); let s = 0; const soft = inst === 'harp' ? 0.35 : inst === 'guitar' ? 0.45 : 0.8
      for (let i = 0; i < L; i++) { s += (rnd() - s) * soft * (0.5 + 0.5 * v); b[i] = s } let mean = 0; for (const q of b) mean += q; mean /= L
      let pk = 1e-6; for (let i = 0; i < L; i++) { const q = b[i] - mean - 0.85 * (b[(i + L - pick) % L] - mean); this.d[i] = q; pk = Math.max(pk, Math.abs(q)) } for (let i = 0; i < L; i++) this.d[i] *= (0.62 * v) / pk
      this.body = inst === 'guitar' ? [new Biquad(sr).peak(105, 4, 5), new Biquad(sr).peak(215, 4, 5), new Biquad(sr).lp(5200)] : inst === 'harp' ? [new Biquad(sr).peak(240, 2, 3), new Biquad(sr).lp(6500)] : [new Biquad(sr).peak(420, 2, 4), new Biquad(sr).peak(2600, 1.2, 4)]
    }
    return this
  }
  rr = new Float64Array(64)
  stop() { this.relK = Math.exp(-1 / (0.09 * this.sr)) }
  run(): number {
    let y = 0; const n = this.n, c = this.c, a = this.y1, b = this.y2, r = this.rr
    for (let k = 0; k < n; k++) { const q = c[k] * a[k] + r[k] * b[k]; b[k] = a[k]; a[k] = q; y += q }
    if (this.len) {
      let x = this.d[this.i]
      this.lp = x * (1 - this.damp) + this.lp * this.damp; x = this.lp * this.fb
      if (this.buzz) x = x > 0.05 ? 0.05 + (x - 0.05) * 0.86 : x // the curved bridge of a sitar clips one side of the swing
      const o = this.fr * x + this.ap; this.ap = x - this.fr * o
      this.d[this.i] = o; if (++this.i >= this.len) this.i = 0
      const h = o - this.dx + 0.995 * this.dc; this.dx = o; this.dc = h; y += h; for (const q of this.body) y = q.run(y)
    }
    if (this.nz > 1e-5) { this.nz *= this.nzd; this.nzl += (rnd() - this.nzl) * this.nzf; y += this.nzl * this.nz }
    this.age += 1 / this.sr; this.rel *= this.relK
    if (this.age > this.life || this.rel < 1e-4) this.on = false
    const tail = this.life - this.age
    return y * this.rel * (tail < 0.15 ? Math.max(0, tail / 0.15) : 1)
  }
}

/* ---------------------------------------------------------------- the room */
class Hall {
  L = [1427, 1637, 1811, 1987, 2207, 2473, 2719, 3001]; b: Float32Array[]; i = new Int32Array(8); lp = new Float64Array(8); v = new Float64Array(8); g: number[]; pre: Float32Array; pi = 0; ph = 0
  constructor(public sr: number) { this.L = this.L.map((n) => Math.round((n * sr) / 44100)); this.b = this.L.map((n) => new Float32Array(n)); this.g = this.L.map((n) => 10 ** ((-3 * n) / (2.3 * sr))); this.pre = new Float32Array(Math.round(sr * 0.018)) }
  out = [0, 0]
  run(x: number) {
    const p = this.pre[this.pi]; this.pre[this.pi] = x; if (++this.pi >= this.pre.length) this.pi = 0
    const v = this.v; let s = 0
    for (let k = 0; k < 8; k++) { const o = this.b[k][this.i[k]]; this.lp[k] += (o - this.lp[k]) * 0.62; v[k] = this.lp[k] * this.g[k]; s += v[k] }
    s *= 0.25
    for (let k = 0; k < 8; k++) { this.b[k][this.i[k]] = v[k] - s + p * (k & 1 ? 0.35 : -0.35); if (++this.i[k] >= this.L[k]) this.i[k] = 0 }
    this.out[0] = v[0] - v[2] + v[4] - v[6]; this.out[1] = v[1] - v[3] + v[5] - v[7]
  }
}

/* ---------------------------------------------------------------- drums */
const PAT: Record<Exclude<Beat, 'off'>, { k: string; s: string; h: string; len: number }> = {
  soft: { k: 'x.......x.x.....', s: '....-.......-...', h: '..-...-...-...-.', len: 16 }, four: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x-', len: 16 },
  swing: { k: 'x.....x.....', s: '...-.....-..', h: 'x..x-.x..x-.', len: 12 }, broken: { k: 'x..x..x...x..x..', s: '....x..-.-..x...', h: 'x-x-x-x-x-x-x-xx', len: 16 },
  teental: { k: 'x..xx..xx......x', s: '.--..--.....-...', h: '........-..--..-', len: 16 },
}
class Drum { on = false; k = 'k'; t = 0; ph = 0; v = 1; lp = 0; hp = 0; constructor(public sr: number) {} hit(k: string, v: number) { this.on = true; this.k = k; this.t = 0; this.ph = 0; this.v = v }
  run() { const t = (this.t += 1 / this.sr); let y = 0
    if (this.k === 'k') { this.ph += (46 + 110 * Math.exp(-t * 34)) / this.sr; y = Math.sin(TAU * this.ph) * Math.exp(-t * 8.5) * 0.85 + rnd() * 0.1 * Math.exp(-t * 300); if (t > 0.6) this.on = false }
    else if (this.k === 's') { const n = rnd(); this.lp += (n - this.lp) * 0.5; this.hp += (this.lp - this.hp) * 0.09; this.ph += 188 / this.sr; y = (this.lp - this.hp) * Math.exp(-t * 19) * 0.42 + Math.sin(TAU * this.ph) * 0.25 * Math.exp(-t * 26); if (t > 0.35) this.on = false }
    else { const n = rnd(); this.hp += (n - this.hp) * 0.62; y = (n - this.hp) * Math.exp(-t * 48) * 0.2; if (t > 0.12) this.on = false }
    return y * this.v } }

/* ---------------------------------------------------------------- everything together */
type Track = TrackData & { gl: Glide; ni: number; mi: number; g: number; ph: number; f: number; hpL: Biquad; hpR: Biquad; last: number; te: number }
export type Live = { m: number; a: number; p: number }
export class Synth {
  tr: Track[] = []; playing = false; pos = 0; dur = 4; loop = true; volume = 0.8; rev = 0.24; beat: Beat = 'off'; beats = 8; marksOn = true
  scrub = false; target = 0; pool: Struckn[]; hall: Hall; live = new Map<string, { gl: Glide; m: number; a: number; p: number; ca: number }>(); dr: Drum[]; bs = -1; ended = false; queue: { at: number; inst: Inst; m: number; v: number; p: number }[] = []; now = 0; keys = new Map<number, { gl?: Glide; on: boolean; wt?: Track; ph: number; e: number; f: number }>(); duck = 1; lim = 1; hit: number[] = []; lastM = NaN
  constructor(public sr: number) { this.pool = Array.from({ length: 28 }, () => new Struckn(sr)); this.hall = new Hall(sr); this.dr = Array.from({ length: 6 }, () => new Drum(sr)) }
  setTracks(list: TrackData[]) {
    this.tr = list.map((d) => { const o = this.tr.find((t) => t.id === d.id); const gl = o?.gl ?? new Glide(this.sr, d.inst); if (gl.inst !== d.inst) gl.set(d.inst)
      const t: Track = { ...d, gl, ni: 0, mi: 0, g: o?.g ?? (d.mute ? 0 : d.gain), ph: o?.ph ?? 0, f: o?.f ?? 0, hpL: o?.hpL ?? new Biquad(this.sr).hp(18), hpR: o?.hpR ?? new Biquad(this.sr).hp(18), last: o?.last ?? NaN, te: o && o.mode === d.mode ? o.te : 0 }; this.seek1(t, this.pos); return t })
  }
  private seek1(t: Track, p: number) { const after = <T extends { t: number }>(a?: T[]) => { let i = 0; if (a) while (i < a.length && a[i].t < p - 1e-9) i++; return i }; t.ni = after(t.notes); t.mi = after(t.marks) }
  play(from = this.pos) { this.pos = from >= 1 ? 0 : from; this.playing = true; this.ended = false; this.bs = -1; this.tr.forEach((t) => { this.seek1(t, this.pos); if (t.mode === 'string') t.last = NaN }) }
  stop() { this.playing = false }
  strike(inst: Inst | 'modes', m: number, v: number, p: number, modes?: TrackData['modes'], id = -1) { let s = this.pool.find((q) => !q.on); if (!s) s = this.pool.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a)); s.start(inst, m, v, p, modes, id); if (inst !== 'modes') this.hit.push(m); return s }
  /** a sustained voice moved by hand; the games use these */
  setLive(id: string, v: Live | null, inst: Inst = 'theremin') { const o = this.live.get(id); if (!v) { if (o) o.a = 0; return } if (o) { if (o.gl.inst !== inst) o.gl.set(inst); o.m = v.m; o.a = v.a; o.p = v.p } else this.live.set(id, { gl: new Glide(this.sr, inst), ca: 0, ...v }) }
  key(m: number, on: boolean, id?: number) {
    const t = this.tr.find((q) => q.id === id) ?? this.tr[0]
    if (!on) { const k = this.keys.get(m); if (k) k.on = false; return }
    if (t?.mode === 'tone' && t.wt) { this.keys.set(m, { on: true, wt: t, ph: 0, e: 0, f: hz(m) }); this.hit.push(m); return }
    if (t?.mode === 'string' && t.modes) { this.strike('modes', m, 0.8, 0, t.modes); this.hit.push(m); return }
    const inst = t?.inst ?? 'piano'
    if (isSustained(inst)) { this.keys.set(m, { gl: new Glide(this.sr, inst), on: true, ph: 0, e: 0, f: hz(m) }); this.hit.push(m) } else this.strike(inst, m, 0.8, 0)
  }
  sfx(list: { at: number; inst: Inst; m: number; v: number; p?: number }[]) { list.forEach((n) => this.queue.push({ ...n, p: n.p ?? 0, at: this.now + n.at })); this.queue.sort((a, b) => a.at - b.at) }
  private table(t: Track, ph: number, f: number, R: boolean): number {
    const w = t.wt!, lv = (R && w.levelsR) || w.levels, tb = lv[Math.min(lv.length - 1, level(f, this.sr))], n = w.n
    if (w.frames < 2) return look(tb, 0, n, ph)
    const q = Math.min(w.frames - 1.0001, Math.max(0, this.pos * (w.frames - 1))), i = q | 0, k = q - i
    return look(tb, i * (n + 1), n, ph) * (1 - k) + look(tb, (i + 1) * (n + 1), n, ph) * k
  }
  render(L: Float32Array, R: Float32Array, n = L.length) {
    const { sr } = this, dp = 1 / (this.dur * sr), sm = 1 - Math.exp(-1 / (0.012 * sr)), active = this.playing || this.scrub
    const anyMel = this.tr.some((t) => !t.mute && t.mode === 'melody'); void anyMel
    for (let i = 0; i < n; i++) {
      let l = 0, r = 0, wet = 0
      const put = (y: number, p: number, w = 1) => { const a = (p + 1) * 0.7854; l += y * Math.cos(a) * 1.3; r += y * Math.sin(a) * 1.3; wet += y * w }
      let wrapped = false
      if (this.playing && !this.scrub) { this.pos += dp; if (this.pos >= 1) { if (this.loop) { this.pos -= 1; wrapped = true } else { this.pos = 1; this.playing = false; this.ended = true } } }
      if (this.scrub) this.pos += (this.target - this.pos) * sm * 0.5
      const pos = this.pos
      if (wrapped) for (const t of this.tr) { t.ni = 0; t.mi = 0; t.last = NaN }
      const on = this.playing || this.scrub
      for (let ti = 0; ti < this.tr.length; ti++) {
        const t = this.tr[ti]; t.g += ((t.mute ? 0 : t.gain) - t.g) * 0.002
        if (t.g < 1e-4 && t.mute) { if (t.notes) while (t.ni < t.notes.length && t.notes[t.ni].t <= pos) t.ni++; continue }
        const g = t.g
        if (t.mode === 'melody') {
          if (t.pitch && isSustained(t.inst)) {
            const N = t.pitch.length, x = Math.min(N - 1.0001, pos * (N - 1)), k = x | 0, fr = x - k, a = t.pitch[k], b = t.pitch[k + 1], ok = on && a === a
            const m = ok ? (b === b && Math.abs(b - a) < 7 ? a + (b - a) * fr : a) : t.last === t.last ? t.last : 60; if (ok) t.last = m
            const am = ok ? t.amp![k] : 0
            put(t.gl.run(m, am, am) * g * 0.62, t.pan![k])
          } else if (t.notes) {
            if (this.scrub) { const N = t.pitch!.length, k = Math.min(N - 1, Math.round(pos * (N - 1))), m = t.pitch![k]; if (m === m && !(Math.abs(m - t.last) < 0.6)) { t.last = m; this.strike(t.inst, m, 0.6 * g, t.pan![k]) } }
            else if (this.playing) while (t.ni < t.notes.length && t.notes[t.ni].t <= pos) { const q = t.notes[t.ni++]; this.strike(t.inst, q.m, q.v * g, q.p) }
          }
        } else if (t.mode === 'tone' && t.wt) {
          t.te += ((on ? 1 : 0) - t.te) * (on ? 0.0012 : 0.0004)
          if (t.te > 1e-4) { const f = hz(t.root ?? 45); t.f = t.f ? t.f + (f - t.f) * 0.002 : f; t.ph += t.f / sr; if (t.ph >= 1) t.ph -= 1; const a = this.table(t, t.ph, t.f, false) * g * t.te * 0.42, b = t.wt.levelsR ? this.table(t, t.ph, t.f, true) * g * t.te * 0.42 : a; l += a; r += b; wet += (a + b) * 0.35 }
        } else if (t.mode === 'wave' && t.buf) {
          t.te += ((on ? 1 : 0) - t.te) * 0.003
          if (t.te > 1e-4 && on) { const N = t.buf.length, x = Math.min(N - 1.001, pos * (N - 1)), k = x | 0, fr = x - k, a = (t.buf[k] + (t.buf[k + 1] - t.buf[k]) * fr) * g * t.te * 0.5, e = Math.min(1, pos * this.dur * 200, (1 - pos) * this.dur * 200), b = t.bufR ? (t.bufR[k] + (t.bufR[k + 1] - t.bufR[k]) * fr) * g * t.te * 0.5 : a; l += t.hpL.run(a * e); r += t.hpR.run(b * e); wet += (a + b) * 0.25 * e }
        } else if (t.mode === 'string' && t.modes && this.playing) { if (!(t.last === 1)) { t.last = 1; this.strike('modes', t.root ?? 45, 0.75 * g, 0, t.modes) } }
        if (this.marksOn && t.marks && this.playing && t.mode === 'melody') while (t.mi < t.marks.length && t.marks[t.mi].t <= pos) { const k = t.marks[t.mi++].k; if (k === 'zero') { const d = this.dr.find((q) => !q.on); d?.hit('h', 1.1 * g) } else if (k === 'max') this.strike('musicbox', 96, 0.32 * g, 0.2); else if (k === 'min') this.strike('marimba', 43, 0.6 * g, -0.2); else { const d = this.dr.find((q) => !q.on); d?.hit('s', 0.7 * g) } }
      }
      while (this.queue.length && this.queue[0].at <= this.now) { const q = this.queue.shift()!; this.strike(q.inst, q.m, q.v, q.p) }
      if (this.beat !== 'off' && this.playing) { const P = PAT[this.beat], per = P.len / 4, s = Math.floor(pos * this.beats * per); if (s !== this.bs) { this.bs = s; const k = s % P.len; for (const [a, d] of [['k', P.k], ['s', P.s], ['h', P.h]] as const) if (d[k] !== '.') this.dr.find((q) => !q.on)?.hit(a, d[k] === '-' ? 0.42 : 0.9) } }
      for (const d of this.dr) if (d.on) put(d.run() * 0.6, d.k === 'h' ? 0.3 : 0, 0.25)
      for (const s of this.pool) if (s.on) put(s.run(), s.pan)
      for (const [id, v] of this.live) { v.ca += (v.a - v.ca) * 0.004; const y = v.gl.run(v.m, v.ca, 0.6); if (v.a === 0 && v.ca < 1e-4) this.live.delete(id); put(y * 0.5, v.p, 0.6) }
      for (const [m, k] of this.keys) { if (k.gl) { const y = k.gl.run(m, k.on ? 0.8 : 0, 0.6); put(y * 0.5, 0); if (!k.on && k.gl.env < 1e-4) this.keys.delete(m) } else if (k.wt) { k.e += ((k.on ? 1 : 0) - k.e) * (k.on ? 0.002 : 0.0005); k.ph += k.f / sr; if (k.ph >= 1) k.ph -= 1; if (k.wt.wt) { const a = this.table(k.wt, k.ph, k.f, false) * k.e * 0.3; l += a; r += k.wt.wt.levelsR ? this.table(k.wt, k.ph, k.f, true) * k.e * 0.3 : a; wet += a * 0.5 } if (!k.on && k.e < 1e-4) this.keys.delete(m) } }
      this.hall.run(wet * this.rev); l += this.hall.out[0]; r += this.hall.out[1]
      // a gentle limiter, then a soft ceiling so nothing can ever hurt an ear
      l *= this.volume; r *= this.volume; const pk = Math.max(Math.abs(l), Math.abs(r)), want = pk > 0.8 ? 0.8 / pk : 1; this.lim += (want - this.lim) * (want < this.lim ? 0.05 : 0.00006); l *= this.lim; r *= this.lim
      L[i] = l > 0.8 ? 0.8 + 0.19 * Math.tanh((l - 0.8) / 0.19) : l < -0.8 ? -0.8 + 0.19 * Math.tanh((l + 0.8) / 0.19) : l; R[i] = r > 0.8 ? 0.8 + 0.19 * Math.tanh((r - 0.8) / 0.19) : r < -0.8 ? -0.8 + 0.19 * Math.tanh((r + 0.8) / 0.19) : r
      this.now += 1 / sr
    }
    void active
  }
}
