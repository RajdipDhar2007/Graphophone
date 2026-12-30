import { useMemo, useState } from 'react'
import { load, play, restore, touch, Piece } from '../engine'
import { CATS, PIECES } from '../data/pieces'
import { defs, framing, read } from '../math/graph'
import { WIRES } from '../scene/materials'
import { get, set, useApp, useProg } from '../state'
import { Btn, Icon, thumb } from './bits'
import { fx, once } from './fx'
import { SoundChips, PlayButton, Seek, Sliders, surprise } from './Studio'
import { go } from './nav'
const memo = new Map<string, string[]>()
/** flat drawing of a piece; surfaces are shown at a slant */
export function drawing(p: Piece, key: string): string[] {
  const c = memo.get(key); if (c) return c; const f = Array.isArray(p.f) ? p.f : [p.f], D = defs(f), out: string[] = []; let w0: ReturnType<typeof framing> | null = null
  for (const s of f) try { const g = read(s, D); if (g.error || g.kind === 'slider') continue; const P = Object.fromEntries(g.params.map((k) => [k, p.p?.[k]?.[0] ?? 1])), w = (w0 ??= framing(g, P, p.w)), b = g.build(w, P)
    if (b.dim === 3) { const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2, sx = 2 / (w.x1 - w.x0), sy = 2 / (w.y1 - w.y0), sz = 2 / (w.z1 - w.z0), cz = (w.z0 + w.z1) / 2; out.push(thumb((u) => { const [x, y, z] = b.at(u), X = (x - cx) * sx, Y = (y - cy) * sy, Z = (z - cz) * sz; return Math.abs(Z) > 1.05 ? [NaN, NaN] : [X * 0.8 + Y * 0.45, Z * 0.62 + Y * 0.34 - X * 0.2] }, { x0: -1.4, x1: 1.4, y0: -1.15, y1: 1.15 }, 160, 90, 900)) }
    else out.push(thumb((u) => { const q = b.at(u); return [q[0], q[1]] }, w, 160, 90, b.steps ? b.steps : 360)) } catch { /* a card without a picture still works */ }
  memo.set(key, out); return out
}
export const Thumb = ({ d }: { d: string[] }) => <svg viewBox="0 0 160 90" className="th" aria-hidden="true">{d.map((q, i) => <path key={i} d={q} fill="none" stroke={WIRES[i % 6].css} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />)}</svg>
export function Library() {
  const [cat, setCat] = useState(CATS[0]), [q, setQ] = useState(''), heard = useProg((s) => s.heard), songs = useApp((s) => s.songs), title = useApp((s) => s.title), say = useApp((s) => s.say)
  const list = useMemo(() => (q ? PIECES.filter((p) => (p.t + ' ' + p.say + ' ' + p.cat + ' ' + p.f).toLowerCase().includes(q.toLowerCase())) : PIECES.filter((p) => p.cat === cat)), [q, cat])
  return <><aside className="side panel" data-in="l" aria-label="Library"><header><h1>Library</h1><p>{heard.length} of {PIECES.length} heard. Tap one and it plays.</p><input className="find" type="search" placeholder="Search" aria-label="Search the library" value={q} onChange={(e) => setQ(e.target.value)} /></header>
    {!q && <div className="tabs wrap" role="tablist">{[...CATS, 'Yours'].map((c) => <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'on' : ''} onClick={() => { fx.tap(); setCat(c) }}>{c}</button>)}</div>}
    <div className="cards">{!q && cat === 'Yours' ? (songs.length ? songs.map((s) => <div className="card" key={s.at}><button onClick={() => { restore(s.d); set({ title: s.t }); touch(); play(0) }}><b>{s.t}</b><small>{s.d.l.map((l) => (l.p ? 'drawing' : l.s)).join('   ')}</small></button><button className="mini" aria-label={`Delete ${s.t}`} onClick={() => set({ songs: get().songs.filter((x) => x.at !== s.at) })}><Icon n="x" s={16} /></button></div>) : <p className="empty">Nothing saved yet. In the Studio, open Share and choose Save to your library.</p>)
      : list.length ? list.map((p) => <button key={p.id} className={'card ' + (title === p.t ? 'on' : '')} onClick={() => { load(p, true); once('heard', p.id, 8) }}><Thumb d={drawing(p, p.id)} /><span><b>{p.t}{heard.includes(p.id) && <Icon n="check" s={15} />}</b><small>{p.say}</small></span></button>) : <p className="empty">No match. Try a word like wave, star or prime.</p>}</div></aside>
    <div className="dock slim" data-in="b"><Sliders /><div className="panel main"><div className="bar"><PlayButton /><div className="mid"><div className="now"><b>{title || 'Pick a piece'}</b><small>{say}</small></div><Seek /></div><div className="tools"><Btn kind="ic" label="Surprise me" onClick={surprise}><Icon n="dice" /></Btn><Btn kind="gold" onClick={() => go('studio')}>Change it</Btn></div></div><div className="chips"><SoundChips /></div></div></div></>
}
