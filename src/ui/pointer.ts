/** Hands on the instrument: play keys, bow the wire, turn the board, pan and zoom the graph, draw a curve. */
import { stage, items, lead, pan, patch, play, stop, zoom } from '../engine'
import { player } from '../audio/player'
import { get, set } from '../state'
export function hands(c: HTMLCanvasElement) {
  const P = new Map<number, { x: number; y: number }>(); let mode: '' | 'key' | 'bow' | 'turn' | 'pan' | 'draw' | 'pinch' = '', note: number | null = null, was = false, pinch = 0, id = 0, pts: [number, number][] = [], lastU = 0
  const locked = () => !!get().game || get().page !== 'studio' && get().page !== 'learn'
  const down = (e: PointerEvent) => {
    if (!stage) return; (document.activeElement as HTMLElement)?.blur?.(); c.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); void player.start()
    if (P.size === 2) { if (mode === 'bow') player.scrub(null); if (note !== null) { player.key(note, false); note = null } mode = 'pinch'; const [a, b] = [...P.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); return }
    if (get().draw) { mode = 'draw'; pts = []; const q = stage.toGraph(e.clientX, e.clientY); if (q) pts.push(q); return }
    if (!stage.act) { const k = stage.hitKey(e.clientX, e.clientY); if (k !== null) { mode = 'key'; note = k; player.key(k, true, lead()?.line.id); return } }
    if (e.button === 1 || e.button === 2 || e.shiftKey) { mode = 'pan'; return }
    const n = locked() ? null : stage.near(e.clientX, e.clientY, e.pointerType === 'touch' ? 38 : 26); if (n && !stage.act) { mode = 'bow'; was = get().playing; if (was) stop(); id = n.id; if (id !== get().sel) set({ sel: id }); lastU = n.u; player.scrub(n.u); return } mode = 'turn'
  }
  const move = (e: PointerEvent) => {
    if (!stage) return; const o = P.get(e.pointerId); if (!o) { if (!stage.act && e.pointerType === 'mouse') c.style.cursor = get().draw ? 'crosshair' : stage.hitKey(e.clientX, e.clientY) !== null ? 'pointer' : !locked() && stage.near(e.clientX, e.clientY) ? 'grab' : ''; return } const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY
    if (mode === 'pinch' && P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (d > 10 && pinch > 10) { if (locked() || stage.dim === 3 || stage.act) stage.want.zoom = Math.min(2.6, Math.max(0.6, (stage.want.zoom * d) / pinch)); else { zoom(pinch / d); pan(-dx / innerWidth / 1.4, dy / innerHeight / 1.4) } } pinch = d }
    else if (mode === 'key') { const k = stage.hitKey(e.clientX, e.clientY); if (k !== null && k !== note) { if (note !== null) player.key(note, false); note = k; player.key(k, true, lead()?.line.id) } }
    else if (mode === 'bow') { const n = stage.near(e.clientX, e.clientY, 900, id); if (n) { let u = n.u; if (Math.abs(u - lastU) > 0.3) { const it = lead(); if (it && ['explicit', 'ode', 'seq', 'data'].includes(it.g.kind) === false) u = lastU + Math.sign(u - lastU) * 0.02 } lastU = u; player.scrub(u) } }
    else if (mode === 'turn') stage.orbit(dx, dy); else if (mode === 'pan') { if (!locked()) pan((-dx / innerWidth) * 1.5, (dy / innerHeight) * 1.4) }
    else if (mode === 'draw') { const q = stage.toGraph(e.clientX, e.clientY); if (q) { const l = pts[pts.length - 1]; if (!l || Math.abs(q[0] - l[0]) > (get().view.x1 - get().view.x0) / 400) { pts = pts.filter((p) => (l && q[0] > l[0] ? p[0] <= l[0] || p[0] > q[0] : p[0] >= (l?.[0] ?? 1e9) || p[0] < q[0])); pts.push(q) } if (pts.length > 2) patch(get().sel, { points: smooth(pts), src: '' }) } }
  }
  const up = (e: PointerEvent) => { P.delete(e.pointerId); if (mode === 'key' && note !== null) { player.key(note, false); note = null } if (mode === 'bow') { player.scrub(null); if (was) play(player.st.pos) } if (mode === 'draw') { if (pts.length > 4) { set({ draw: false, title: 'Your drawing', say: '' }); play(0) } } mode = P.size ? mode : '' }
  c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', (e) => e.preventDefault())
  c.addEventListener('wheel', (e) => { e.preventDefault(); if (!stage) return; const f = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022); if (locked() || stage.dim === 3 || stage.act) { stage.want.zoom = Math.min(2.6, Math.max(0.6, stage.want.zoom / f)); return } const q = stage.toGraph(e.clientX, e.clientY), w = get().view; zoom(f, q ? Math.min(1, Math.max(0, (q[0] - w.x0) / (w.x1 - w.x0))) : 0.5, q ? Math.min(1, Math.max(0, (q[1] - w.y0) / (w.y1 - w.y0))) : 0.5) }, { passive: false })
  c.addEventListener('dblclick', () => stage?.home()); void items
}
const smooth = (p: [number, number][]) => { const s = [...p].sort((a, b) => a[0] - b[0]); return s.map(([x], i) => { let y = 0, k = 0; for (let j = Math.max(0, i - 2); j <= Math.min(s.length - 1, i + 2); j++) { y += s[j][1]; k++ } return [x, y / k] as [number, number] }) }
