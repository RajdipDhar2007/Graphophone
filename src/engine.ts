/** Joins the parts: formulas in, sound and picture out. */
import { analyze, Report } from './math/analyze'
import { data, defs, fit, framing, Graph, read, View, Built } from './math/graph'
import { compile } from './math/expr'
import { isSustained, Inst, TrackData } from './audio/dsp'
import { Synth } from './audio/dsp'
import { autoRate, isPath, melody, Mode, noteName, pitchOf, pluck, pluckSound, skin, snap, StringModes, tone, wave, waveOK } from './audio/score'
import { player } from './audio/player'
import { Stage } from './scene/stage'
import { get, Line, Param, set, Shared, Sound, SOUND, toast, useApp, newId } from './state'

export let stage: Stage | null = null
export type Item = { line: Line; g: Graph; err?: string; b?: Built; rep?: Report | null; sm?: StringModes; skinB?: number[][] }
export let items: Item[] = []
export let tracksNow: TrackData[] = []
let ver = 0
export const version = () => ver
export const onSync = (f: () => void) => { bus.addEventListener('sync', f); return () => bus.removeEventListener('sync', f) }
export const lead = (): Item | undefined => items.find((i) => i.line.id === get().sel && i.b) ?? items.find((i) => i.b)
export const values = (P = get().P) => Object.fromEntries(Object.entries(P).map(([k, p]) => [k, p.v]))
let grow = new Set<number>(), refit = false, keepX = false
/** what a game may take over: the per-frame hook, the playhead and the needle */
export const hold: { frame?: (dt: number) => void; pos?: number; arm?: boolean; hide?: boolean } = {}
export const touch = () => { dirty = true }
export const bus = new EventTarget()

const cache = new Map<string, Graph>()
function graphs(lines: Line[]): Graph[] {
  const D = defs(lines.map((l) => l.src)), sig = JSON.stringify(Object.keys(D).map((k) => [k, lines.find((l) => l.src.trim().startsWith(k))?.src]))
  if (cache.size > 300) cache.clear()
  return lines.map((l) => { if (l.points) return data(l.points); const k = l.src + '\u0001' + sig; let g = cache.get(k); if (!g) cache.set(k, (g = read(l.src, D))); return g })
}
/** sliders for every free letter, keeping the values already chosen */
function params(gs: Graph[], old: Record<string, Param>): Record<string, Param> {
  const P: Record<string, Param> = {}
  for (const g of gs) { if (g.kind === 'slider' && g.name) { const o = old[g.name], v = o?.run ? o.v : g.value!; P[g.name] = { v, lo: Math.min(o?.lo ?? -5, v), hi: Math.max(o?.hi ?? 5, v), run: o?.run } } }
  for (const g of gs) for (const p of g.params) P[p] ??= old[p] ?? { v: 1, lo: -5, hi: 5 }
  return P
}
const same = (a: Record<string, Param>, b: Record<string, Param>) => { const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => b[x] && a[x].v === b[x].v && a[x].lo === b[x].lo && a[x].hi === b[x].hi && a[x].run === b[x].run) }

/** while a formula is half typed, the last one that worked stays on the board */
const good = new Map<number, Graph>()
let last: { lines?: Line[]; P?: Record<string, Param>; view?: View; sound?: Sound; sel?: number } = {}, dirty = true, waveT = 0
/** Recompute whatever changed since the last frame. */
export function sync() {
  const s = get(); if (!dirty && last.lines === s.lines && last.P === s.P && last.view === s.view && last.sound === s.sound && last.sel === s.sel) return
  dirty = false
  const raw = graphs(s.lines), gs = raw.map((g, i) => { const l = s.lines[i], was = good.get(l.id); if (!g.error) { good.set(l.id, g); return g } return l.src.trim() && was && was.kind !== 'empty' && was.kind !== 'slider' ? was : g }), P = params(gs, s.P); if (!same(P, s.P)) set({ P }); const V = values(P), cur = s.lines.findIndex((l) => l.id === s.sel), first = [cur, ...gs.keys()].find((i) => i >= 0 && gs[i] && !gs[i].error && !['slider', 'empty'].includes(gs[i].kind))
  let view = s.view
  if (refit && first !== undefined) { try { view = fit(gs[first], V, s.view, keepX) } catch { /* keep the old frame */ } refit = false; set({ view }) }
  const dim = first === undefined ? 2 : ['surface', 'psurf', 'isurf', 'param3'].includes(gs[first].kind) ? 3 : 2
  items = s.lines.map((line, i) => { const g = gs[i]; if (g.error || g.kind === 'slider' || g.kind === 'empty') return { line, g }; try { const b = g.build(view, V); if (b.dim !== dim) return { line, g: { ...g, note: dim === 3 ? 'Hidden while a 3D graph is selected' : 'Select this line to see it in 3D' } }; return { line, g, b, rep: g.kind === 'explicit' ? analyze(g.f!(V), view) : null } } catch { return { line, g: { ...g, error: 'This formula has no value here' } } } })
  items.forEach((it, i) => { if (raw[i].error) it.err = raw[i].error })
  const M = { ...s.sound }, TR: TrackData[] = [], L: Parameters<Stage['setLayers']>[0] = []
  for (const it of items) {
    if (!it.b) continue; const { line, g, b } = it, mode: Mode = s.sound.mode === 'wave' && !waveOK(g) ? 'tone' : s.sound.mode
    const t: TrackData = { id: line.id, mode, inst: line.inst, gain: line.gain, mute: line.mute, root: s.sound.root }
    if (mode === 'melody') Object.assign(t, melody(b, view, M, line.inst, it.rep)); else if (mode === 'tone') t.wt = tone(g, b, view)
    else if (mode === 'string') { if (g.kind === 'surface') { const k = skin((x, y) => surfaceAt(g, V, view, x, y)); t.modes = k.modes; it.skinB = k.b } else { it.sm = pluck(b, view); t.modes = pluckSound(it.sm) } }
    else { const o = tracksNow.find((q) => q.id === line.id && q.buf); if (o) { t.buf = o.buf; t.bufR = o.bufR } }
    TR.push(t); L.push({ id: line.id, color: line.color, b, hidden: !!hold.hide, mute: line.mute, notes: mode === 'melody' && !isSustained(line.inst) && !b.steps && !b.mesh ? t.notes?.map((n) => n.t + 0.5 / M.steps) : undefined })
  }
  tracksNow = TR; stage && ((stage.lead = lead()?.line.id ?? 0), stage.setView(view, dim as 2 | 3, first !== undefined && ['psurf', 'isurf', 'param3'].includes(gs[first].kind)), stage.setLayers(L, [...grow]))
  if (stage && s.sound.low !== stage.lowKey || stage && s.sound.high !== stage.highKey) stage!.keyboard(s.sound.low, s.sound.high)
  if (last.view && dim !== lastDim) stage?.home(); lastDim = dim as 2 | 3; grow.clear(); player.tracks(TR); player.set({ dur: s.sound.dur, loop: s.sound.loop, beat: s.sound.beat, marksOn: s.sound.marks, beats: Math.max(4, Math.round(s.sound.dur * 2 / 4) * 4) })
  if (s.sound.mode === 'wave') { clearTimeout(waveT); waveT = window.setTimeout(waves, 140) }
  setStrings(); last = { lines: s.lines, P: get().P, view, sound: s.sound, sel: s.sel }; ver++; bus.dispatchEvent(new Event('sync'))
}
let lastDim: 2 | 3 = 2
const surfCache = { g: null as Graph | null, f: null as null | ((x: number, y: number) => number), k: '' }
export function surfaceAt(g: Graph, V: Record<string, number>, w: View, x: number, y: number) { const k = JSON.stringify(V); if (surfCache.g !== g || surfCache.k !== k) { const vs = surfaceVars(g); surfCache.g = g; surfCache.k = k; surfCache.f = compile(g.body!, vs, V) as any } return surfCache.f!(w.x0 + x * (w.x1 - w.x0), w.y0 + y * (w.y1 - w.y0)) }
const surfaceVars = (g: Graph): [string, string] => { const m = /^\s*[a-zA-Z]\s*\(\s*([a-z]+)\s*,\s*([a-z]+)\s*\)/.exec(g.src); return m ? [m[1], m[2]] : ['x', 'y'] }
function waves() {
  const s = get(); if (s.sound.mode !== 'wave') return; const V = values(), sr = player.ctx?.sampleRate ?? 48000
  tracksNow = tracksNow.map((t) => { const it = items.find((i) => i.line.id === t.id); return t.mode === 'wave' && it?.b ? { ...t, ...wave(it.g, it.b, s.view, V, s.sound.rate, s.sound.dur, sr) } : t }); player.tracks(tracksNow)
}
/** in String mode the wire really swings, in slow motion, with the same overtones you hear */
let pluckAt = -99
function setStrings() {
  if (!stage) return; const on = get().sound.mode === 'string'
  for (const it of items) { if (!it.b) continue; const m = it.sm; stage.swing(it.line.id, on && m && !it.b.steps ? (u, t) => { const k = t - pluckAt; if (!get().playing || k < 0) return m.line[0] + (m.line[1] - m.line[0]) * u + m.b.reduce((a, b, i) => a + b * Math.sin((i + 1) * Math.PI * u), 0); let y = m.line[0] + (m.line[1] - m.line[0]) * u; for (let i = 0; i < 24; i++) y += m.b[i] * Math.sin((i + 1) * Math.PI * u) * Math.cos(m.r[i] * k * 5) * Math.exp(-k / (m.d[i] * 1.6)); return y } : null) }
}

/* ---------------------------------------------------------------- what the app does */
export const edit = (id: number, src: string, frame = true) => { set((s) => ({ lines: s.lines.map((l) => (l.id === id ? { ...l, src, points: undefined } : l)), title: '', say: '' })); if (frame) { refit = true; keepX = false } grow.add(id) }
export const patch = (id: number, p: Partial<Line>) => { set((s) => ({ lines: s.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) })); if (p.color !== undefined) grow.add(id) }
export const tune = (p: Partial<Sound>) => { if (p.mode === 'wave') { const it = lead(); if (it?.b && waveOK(it.g)) p = { ...p, rate: autoRate(it.g, values()), dur: 4 } } set((s) => ({ sound: { ...s.sound, ...p } })) }
export const frameUp = () => { refit = true; keepX = false; dirty = true; stage?.home() }
/** a line such as a = 2: it makes a slider and takes no place on the board */
const constants = (L: Line[]) => { const g = graphs(L); return new Set(L.filter((_, i) => g[i].kind === 'slider').map((l) => l.id)) }
export const isSlider = (l: Line) => items.find((i) => i.line.id === l.id)?.g.kind === 'slider'
/** a new constant with its own slider, named with the next free letter */
export function addSlider(): string | undefined {
  const s = get(), used = new Set([...Object.keys(s.P), ...s.lines.map((l) => /^\s*([a-zA-Z])\s*[=(]/.exec(l.src)?.[1] ?? '')]), n = [...'abcdkmpqhgfswjlABCDFGHKLMPQSW'].find((c) => !used.has(c))
  if (!n) { toast('Every letter is in use'); return }
  set({ lines: [...s.lines, { id: newId(), src: `${n} = 1`, color: 0, inst: 'violin', gain: 0.7, mute: false }] }); return n
}
export function removeSlider(n: string) { const l = get().lines.find((q) => new RegExp(`^\\s*${n}\\s*=(?!=)`).test(q.src)); if (l) removeLine(l.id) }
export function addLine(src = '', inst: Inst = 'violin') { const s = get(), C = constants(s.lines); if (s.lines.length - C.size >= 6) { toast('Six graphs is the most the board can hold'); return } const used = s.lines.filter((l) => !C.has(l.id)).map((l) => l.color), color = [0, 1, 2, 3, 4, 5].find((c) => !used.includes(c)) ?? 0, id = newId(); set({ lines: [...s.lines, { id, src, color, inst, gain: 0.7, mute: false }], sel: id }); grow.add(id); return id }
export function removeLine(id: number) { const s = get(), L = s.lines.filter((l) => l.id !== id); const C = constants(L), G = L.filter((l) => !C.has(l.id)); if (!G.length && !constants(s.lines).has(id)) { edit(id, ''); return } if (!L.length) { edit(id, ''); return } set({ lines: L, sel: s.sel === id ? (G[G.length - 1] ?? L[L.length - 1]).id : s.sel }); refit = true; keepX = true }
export const setParam = (n: string, p: Partial<Param>) => { const s = get(), own = s.lines.find((l) => new RegExp(`^\\s*${n}\\s*=(?!=)`).test(l.src)); const P = { ...s.P, [n]: { ...s.P[n], ...p } }; set(own && p.v !== undefined ? { P, lines: s.lines.map((l) => (l === own ? { ...l, src: `${n} = ${+p.v!.toFixed(3)}` } : l)) } : { P }); if (get().page === 'studio' && !p.run && lost()) { refit = true; keepX = false; dirty = true } }
/** true when a slider has pushed the whole graph off the board */
function lost() { sync(); const b = lead()?.b, w = get().view; if (!b) return false; for (let i = 0; i < 120; i++) { const [x, y, z] = b.at((i + 0.5) / 120); if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1 && (b.dim === 2 || (z >= w.z0 && z <= w.z1))) return false } return true }
export function zoom(f: number, cx = 0.5, cy = 0.5) { set((s) => { const w = s.view, k = (a: number, b: number, c: number) => { const m = a + (b - a) * c; return [m + (a - m) * f, m + (b - m) * f] }, [x0, x1] = k(w.x0, w.x1, cx), [y0, y1] = k(w.y0, w.y1, cy); if (x1 - x0 < 1e-4 || x1 - x0 > 1e6) return {}; const n = { ...w, x0, x1, y0, y1 }; if (stage?.dim === 3) { const [z0, z1] = k(w.z0, w.z1, 0.5); if (items.find((i) => i.b)?.g.kind !== 'surface') Object.assign(n, { z0, z1 }) } return { view: n } }) }
export const pan = (dx: number, dy: number) => set((s) => { const w = s.view, a = dx * (w.x1 - w.x0), b = dy * (w.y1 - w.y0); return { view: { ...w, x0: w.x0 + a, x1: w.x1 + a, y0: w.y0 + b, y1: w.y1 + b } } })

const padOn = () => { const s = get(); if (!s.sound.pad || s.sound.mode !== 'melody') return; const r = 36 + s.sound.key, m = ['minor', 'blues', 'dorian', 'harmonic', 'hirajoshi'].includes(s.sound.scale); [r, r + 7, r + 12, r + (m ? 15 : 16)].forEach((n, i) => player.voice('pad' + i, { m: n, a: 0.16, p: [-0.5, 0.5, -0.2, 0.3][i] }, 'choir')) }
export const padOff = () => { for (let i = 0; i < 4; i++) player.voice('pad' + i, null, 'choir') }
export function play(from?: number) { sync(); if (get().sound.mode === 'wave') waves(); set({ playing: true, started: true }); pluckAt = (stage?.time ?? 0) + 0.03; player.play(from ?? (player.pos() > 0.995 ? 0 : undefined)); padOn(); bus.dispatchEvent(new Event('play')) }
export function stop() { player.stop(); padOff(); set({ playing: false }) }
export const toggle = () => (get().playing ? stop() : play())
player.onEnd = () => { set({ playing: false }); padOff(); bus.dispatchEvent(new Event('ended')) }
player.onLoop = () => { pluckAt = stage?.time ?? 0; bus.dispatchEvent(new Event('loop')) }

/* ---------------------------------------------------------------- saved and shared pieces */
export type Piece = { f: string | string[]; inst?: Inst | Inst[]; w?: Partial<View>; s?: Partial<Sound>; p?: Record<string, [number, number, number]>; t?: string; say?: string; gain?: number[] }
export function load(p: Piece, go = false) {
  const f = Array.isArray(p.f) ? p.f : [p.f], ins = Array.isArray(p.inst) ? p.inst : [p.inst ?? 'harp'], lines: Line[] = f.map((src, i) => ({ id: newId(), src, color: i % 6, inst: ins[i] ?? ins[ins.length - 1], gain: p.gain?.[i] ?? (f.length > 1 ? 0.75 : 0.9), mute: false }))
  set({ lines, sel: lines[0].id, P: Object.fromEntries(Object.entries(p.p ?? {}).map(([k, [v, lo, hi]]) => [k, { v, lo, hi }])), sound: { ...SOUND, ...p.s }, title: p.t ?? '', say: p.say ?? '', draw: false }); lines.forEach((l) => grow.add(l.id)); refit = true; keepX = false; padOff()
  if (p.w) { const gs = graphs(lines), P = params(gs, get().P); let v = get().view; try { v = framing(gs[0], values(P), p.w) } catch { /* default frame */ } set({ view: v }); refit = false }
  dirty = true; sync(); player.seek(0); if (go) play(0); else if (get().playing) play(0)
}
export function snapshot(): Shared { const s = get(), r = (v: number) => +v.toPrecision(6), d: Partial<Sound> = {}; for (const k of Object.keys(SOUND) as (keyof Sound)[]) if (s.sound[k] !== SOUND[k]) (d as any)[k] = s.sound[k]; return { l: s.lines.map((l) => ({ s: l.src, i: l.inst, c: l.color, g: r(l.gain), ...(l.mute ? { m: 1 as const } : {}), ...(l.points ? { p: l.points.filter((_, i, a) => i % Math.ceil(a.length / 120) === 0 || i === a.length - 1).map(([x, y]) => [r(x), r(y)] as [number, number]) } : {}) })), w: Object.fromEntries(Object.entries(s.view).map(([k, v]) => [k, r(v)])), s: d, p: Object.fromEntries(Object.entries(s.P).map(([k, p]) => [k, [r(p.v), p.lo, p.hi]])), r: s.room } }
export function restore(d: Shared) {
  const okI = (i: unknown): Inst => (['theremin', 'violin', 'flute', 'choir', 'organ', 'brass', 'synth', 'glass', 'piano', 'harp', 'guitar', 'sitar', 'marimba', 'musicbox', 'bells'].includes(i as string) ? (i as Inst) : 'harp'), n = (v: unknown, a: number, b: number, z: number) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : z)
  const lines = (Array.isArray(d.l) ? d.l : []).slice(0, 40).map((l, i) => ({ id: newId(), src: String(l.s ?? '').slice(0, 400), color: n(l.c, 0, 5, i) | 0, inst: okI(l.i), gain: n(l.g, 0, 1, 0.8), mute: l.m === 1, points: Array.isArray(l.p) && l.p.length > 1 ? l.p.slice(0, 400).map((q) => [n(q?.[0], -1e6, 1e6, 0), n(q?.[1], -1e6, 1e6, 0)] as [number, number]) : undefined })); if (!lines.length) throw new Error('empty'); { const C = constants(lines); let k = 0; lines.splice(0, lines.length, ...lines.filter((l) => C.has(l.id) || k++ < 6)) }
  const q = (d.s ?? {}) as any, so: Sound = { ...SOUND }; if (['melody', 'tone', 'wave', 'string'].includes(q.mode)) so.mode = q.mode; if (typeof q.scale === 'string' && /^[a-z]+$/.test(q.scale)) so.scale = q.scale; if (['off', 'soft', 'four', 'swing', 'broken', 'teental'].includes(q.beat)) so.beat = q.beat; so.key = n(q.key, 0, 11, 0) | 0; so.low = n(q.low, 24, 72, 48) | 0; so.high = Math.max(so.low + 12, n(q.high, 36, 108, 84) | 0); so.steps = n(q.steps, 4, 64, 16) | 0; so.dur = n(q.dur, 1, 30, 6); so.root = n(q.root, 24, 84, 45) | 0; so.rate = n(q.rate, 0.01, 20000, 1); so.loop = q.loop !== false; so.pad = !!q.pad; so.marks = !!q.marks
  const w = { ...get().view }; for (const k of ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'] as const) w[k] = n((d.w as any)?.[k], -1e9, 1e9, w[k]); const P: Record<string, Param> = {}; for (const [k, v] of Object.entries(d.p ?? {})) if (/^[a-zA-Z]\w{0,8}$/.test(k) && Array.isArray(v)) P[k] = { v: n(v[0], -1e6, 1e6, 1), lo: n(v[1], -1e6, 1e6, -5), hi: n(v[2], -1e6, 1e6, 5) }
  if (!(w.x1 > w.x0 && w.y1 > w.y0 && w.z1 > w.z0)) Object.assign(w, { x0: -8, x1: 8, y0: -4.5, y1: 4.5, z0: -4.5, z1: 4.5 })
  set({ lines, sel: lines[0].id, sound: so, view: w, P, title: '', say: '' }); lines.forEach((l) => grow.add(l.id)); refit = false; dirty = true; sync()
}
export const link = () => { const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(snapshot())))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return location.origin + location.pathname + '#g=' + b }
export function openLink(h: string): boolean { const m = /^#g=([\w-]+)$/.exec(h); if (!m) return false; try { restore(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))); return true } catch { toast('That link is damaged, so I opened a fresh board'); return false } }

/** Render the piece without playing it, `loops` times through plus the ring at the end. */
export function render(loops = 2): { L: Float32Array; R: Float32Array; sr: number } { sync(); if (get().sound.mode === 'wave') waves(); const s = get(), sr = 44100, y = new Synth(sr); y.dur = s.sound.dur; y.loop = true; y.volume = 0.85; y.rev = s.reverb; y.beat = s.sound.beat; y.marksOn = s.sound.marks; y.beats = Math.max(4, Math.round((s.sound.dur * 2) / 4) * 4); y.setTracks(tracksNow); if (s.sound.pad && s.sound.mode === 'melody') { const r = 36 + s.sound.key; [r, r + 7, r + 12].forEach((n, i) => y.setLive('p' + i, { m: n, a: 0.16, p: 0 }, 'choir')) } y.play(0); const a = Math.round(s.sound.dur * loops * sr), t = Math.round(2.6 * sr), L = new Float32Array(a + t), R = new Float32Array(a + t); y.render(L.subarray(0, a), R.subarray(0, a), a); y.stop(); for (const v of y.live.values()) v.a = 0; y.render(L.subarray(a), R.subarray(a), t); return { L, R, sr } }

/* ---------------------------------------------------------------- live numbers for the reading panel */
export function reading(u = player.pos()): { x: number; y: number; z: number; h: number; midi: number; label: string; ok: boolean } | null {
  const it = lead(); if (!it?.b) return null; const s = get(), p = it.b.at(Math.min(u, 1 - 1e-9)), d3 = it.b.dim === 3, h = d3 ? p[2] : p[1], w = s.view, m = pitchOf(h, d3 ? w.z0 : w.y0, d3 ? w.z1 : w.y1, s.sound)
  return { x: p[0], y: p[1], z: p[2], h, midi: snap(m, s.sound.scale, s.sound.key), label: it.b.label(u), ok: isFinite(h) && isFinite(p[0]) && m > s.sound.low - 4 && m < s.sound.high + 4 }
}
export { noteName, isPath }

/* ---------------------------------------------------------------- the loop */
export function boot(canvas: HTMLCanvasElement) {
  const st = (stage = new Stage(canvas)); (window as any).gp = { stage: st, player, get, set, load, play, stop, items: () => items, reading, link, render }
  let then = performance.now(), acc = 0, cnt = 0, bad = 0, alive = true, runT = 0
  const size = () => st.resize(innerWidth, innerHeight); size(); addEventListener('resize', size); st.setQuality(get().quality === 'low' ? 'low' : 'high')
  const mq = matchMedia('(prefers-reduced-motion: reduce)'); st.reduced = mq.matches || get().calm; mq.addEventListener('change', () => (st.reduced = mq.matches || get().calm))
  useApp.subscribe((s, o) => { if (s.room !== o.room) void st.setRoom(s.room); if (s.quality !== o.quality) st.setQuality(s.quality === 'low' ? 'low' : 'high'); if (s.volume !== o.volume || s.reverb !== o.reverb) player.set({ volume: s.volume, rev: s.reverb }); if (s.calm !== o.calm) st.reduced = mq.matches || s.calm; if (s.sound.pad !== o.sound.pad && s.playing) s.sound.pad ? padOn() : padOff() })
  player.set({ volume: get().volume, rev: get().reverb }); refit = !location.hash.startsWith('#g='); dirty = true
  const tick = (now: number) => {
    if (!alive) return; requestAnimationFrame(tick); const raw = (now - then) / 1000; then = now; if (document.hidden) return; const dt = Math.min(0.05, raw), s = get()
    // sliders that move by themselves
    runT += dt; if (Object.values(s.P).some((p) => p.run)) { const P = { ...s.P }; for (const k in P) if (P[k].run) { const { lo, hi } = P[k], q = P[k] as Param & { ph?: number }, ph = q.ph ?? Math.acos(1 - 2 * Math.min(1, Math.max(0, (q.v - lo) / (hi - lo || 1)))) / Math.PI, n = (ph + dt / 6) % 2; P[k] = { ...q, v: lo + (hi - lo) * (0.5 - 0.5 * Math.cos(n * Math.PI)), ph: n } as Param } set({ P }) }
    hold.frame?.(dt); sync(); player.read(); const pos = hold.pos ?? player.pos(), r = reading(pos), on = (s.playing || player.st.scrub || hold.pos !== undefined) && !s.bare && !hold.hide
    st.frame(dt, { pos, on: !!on, level: player.level, wave: player.L, waveR: player.R, freq: player.F, hits: player.hits, pitch: on && r?.ok && !lead()!.line.mute && s.sound.mode === 'melody' && (isSustained(lead()!.line.inst) || player.st.scrub) ? r.midi : NaN, arm: hold.arm ?? (!!r && !s.bare && !hold.hide) }); player.hits = []
    // step down quietly if the machine cannot keep up
    if (s.quality === 'auto' && raw < 0.5) { acc += raw; cnt++; if (acc > 2.5) { const fps = cnt / acc; bad = fps < 34 ? bad + 1 : 0; if (bad >= 2 && st.quality === 'high') st.setQuality('low'); acc = cnt = 0 } }
  }
  void st.setRoom(get().room).then(() => { sync(); requestAnimationFrame((t) => { then = t; tick(t); setTimeout(() => set({ ready: true }), 350) }) }).catch(() => set({ ready: true }))
  return () => { alive = false }
}
