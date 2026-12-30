/** Rewards: sounds, points, levels, days in a row and badges. */
import { player } from '../audio/player'
import type { Inst } from '../audio/dsp'
import { stage } from '../engine'
import { get, level, Progress, today, toast, useProg } from '../state'
import { LEVELS } from '../data/levels'
import { LESSONS } from '../data/lessons'
const seq = (inst: Inst, m: number[], gap = 0.09, v = 0.5) => player.sfx(m.map((n, i) => ({ at: i * gap, inst, m: n, v, p: (i / m.length - 0.5) * 0.6 })))
export const fx = { tap: () => { if (get().clicks) player.sfx([{ at: 0, inst: 'marimba', m: 84, v: 0.11 }]) }, good: () => seq('musicbox', [79, 84, 88], 0.07), great: () => seq('musicbox', [72, 76, 79, 84, 88], 0.06), bad: () => seq('marimba', [50, 45], 0.13, 0.55), win: () => seq('bells', [60, 67, 72, 76, 79], 0.1, 0.35), up: () => { seq('harp', [60, 64, 67, 72, 76, 79, 84, 88], 0.055, 0.6); stage?.celebrate() }, note: (i: number) => player.sfx([{ at: 0, inst: 'musicbox', m: 72 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, i)], v: 0.45 }]) }
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0)
export const BADGES: { id: string; t: string; d: string; ok: (p: Progress) => boolean }[] = [
  { id: 'first', t: 'First sound', d: 'Play a graph', ok: (p) => p.kinds.length > 0 }, { id: 'ten', t: 'Crate digger', d: 'Hear 10 library pieces', ok: (p) => p.heard.length >= 10 }, { id: 'forty', t: 'Collector', d: 'Hear 40 library pieces', ok: (p) => p.heard.length >= 40 },
  { id: 'kinds', t: 'Shape shifter', d: 'Play 6 kinds of graph', ok: (p) => p.kinds.length >= 6 }, { id: 'allkinds', t: 'Every shape', d: 'Play 11 kinds of graph', ok: (p) => p.kinds.length >= 11 }, { id: 'band', t: 'One-person band', d: 'Try 8 instruments', ok: (p) => p.insts.length >= 8 }, { id: 'orch', t: 'Full orchestra', d: 'Try all 15 instruments', ok: (p) => p.insts.length >= 15 },
  { id: 'less1', t: 'Good ear', d: 'Finish a lesson', ok: (p) => p.lessons.length >= 1 }, { id: 'less6', t: 'Scholar', d: 'Finish 6 lessons', ok: (p) => p.lessons.length >= 6 }, { id: 'lessall', t: 'Doctor of sound', d: 'Finish every lesson', ok: (p) => p.lessons.length >= LESSONS.length },
  { id: 'catch5', t: 'Note catcher', d: 'Clear 5 Catch levels', ok: (p) => Object.keys(p.stars).length >= 5 }, { id: 'catchall', t: 'Clean sweep', d: 'Clear every Catch level', ok: (p) => Object.keys(p.stars).length >= LEVELS.length }, { id: 'stars40', t: 'Constellation', d: 'Earn 40 stars', ok: (p) => sum(p.stars) >= 40 },
  { id: 'ear10', t: 'Sharp ears', d: 'Name 10 graphs in a row', ok: (p) => (p.record.ear ?? 0) >= 10 }, { id: 'ear25', t: 'Bat ears', d: 'Name 25 graphs in a row', ok: (p) => (p.record.ear ?? 0) >= 25 }, { id: 'follow', t: 'Glued to the line', d: 'Score 90% in Follow', ok: (p) => (p.record.follow ?? 0) >= 90 }, { id: 'tune', t: 'Perfect pitch', d: 'Get 100% in Tune it', ok: (p) => (p.record.tune ?? 0) >= 100 }, { id: 'mix', t: 'Organ builder', d: 'Score 95% in Mix it', ok: (p) => (p.record.mix ?? 0) >= 95 },
  { id: 'days3', t: 'Three days running', d: 'Come back 3 days in a row', ok: (p) => p.best >= 3 }, { id: 'days7', t: 'A whole week', d: 'Come back 7 days in a row', ok: (p) => p.best >= 7 },
]
/** change progress, then see what that unlocked */
export function progress(f: (p: Progress) => Partial<Progress>, xp = 0) {
  const p = useProg.getState(), was = level(p.xp), t = today(), n: Progress = { ...p, ...f(p) }; n.xp = p.xp + xp
  if (xp && p.day !== t) { const y = new Date(); y.setDate(y.getDate() - 1); const ys = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; n.days = p.day === ys ? p.days + 1 : 1; n.day = t; n.best = Math.max(n.best, n.days) }
  const fresh = BADGES.filter((b) => !n.badges.includes(b.id) && b.ok(n)); n.badges = [...n.badges, ...fresh.map((b) => b.id)]; n.xp += fresh.length * 25
  useProg.setState(n); const now = level(n.xp); if (now.l > was.l) { toast(`Level ${now.l}. You are a ${now.rank}.`, 'level'); fx.up() } else if (fresh.length) { toast(`Badge earned: ${fresh[0].t}`, 'badge'); fx.great() }
}
export const once = (k: 'heard' | 'lessons' | 'kinds' | 'insts' | 'dailyDone', id: string, xp: number) => { if (!useProg.getState()[k].includes(id)) progress((p) => ({ [k]: [...p[k], id] }), xp) }
export const record = (k: string, v: number) => { const o = useProg.getState().record[k] ?? 0; if (v > o) progress((p) => ({ record: { ...p.record, [k]: v } })); return v > o }
