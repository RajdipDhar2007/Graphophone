/** Moving between pages without losing the graph on the board. */
import { frameUp, hold, load, Piece, restore, snapshot, stage, stop, touch } from '../engine'
import { player } from '../audio/player'
import { get, Page, set, Shared, useApp } from '../state'
let stash: string | null = null
export function clean() { hold.frame = undefined; hold.pos = undefined; hold.arm = undefined; hold.hide = false; for (const v of ['lab', 'lab2', 'you']) player.voice(v, null); player.scrub(null); stage?.setOrbs([]); stage?.setGhost(null); if (stage?.act) stage.setAct(undefined); touch() }
const guest = (p: Page) => p === 'play' || p === 'learn' || p === 'labs'
export function go(p: Page) {
  const s = get(); if (s.page === p && !s.game && !s.lesson && !s.lab) return; stop(); clean()
  if (!guest(s.page) && guest(p)) stash = JSON.stringify(snapshot())
  if (guest(s.page) && !guest(p) && stash) { try { restore(JSON.parse(stash)) } catch { /* keep what is there */ } stash = null }
  set({ page: p, game: null, lesson: null, lab: null, keypad: false, draw: false, bare: false, started: true })
}
/** take what is on the board to the studio */
export function keep() { const d = snapshot(); stop(); clean(); stash = null; set({ page: 'studio', game: null, lesson: null, lab: null, bare: false }); restore(d) }
export const openPiece = (p: Piece) => load(p, true)
/* undo */
const past: string[] = []; let t = 0, quiet = false
const now = () => { const d = snapshot(); delete (d as Partial<Shared>).w; delete d.r; return JSON.stringify(d) }
useApp.subscribe((s, o) => { if (quiet || guest(s.page) || (s.lines === o.lines && s.sound === o.sound && s.P === o.P)) return; if (Object.values(s.P).some((p) => p.run)) return; clearTimeout(t); t = window.setTimeout(() => { const n = now(); if (past[past.length - 1] !== n) past.push(n); if (past.length > 60) past.shift(); set({}) }, 500) })
export const canUndo = () => past.length > 1
export function undo() { if (guest(get().page) || past.length < 2) return; past.pop(); quiet = true; restore({ ...JSON.parse(past[past.length - 1]), w: undefined }); quiet = false; frameUp() }
