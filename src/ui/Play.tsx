import { useEffect, useMemo, useRef, useState } from 'react'
import { edit, hold, lead, load, play, setParam, stage, stop, sync, touch, values } from '../engine'
import { player } from '../audio/player'

import { EARS, LEVELS, Level, MIXES, TUNES } from '../data/levels'
import { HOME, read } from '../math/graph'
import type { Orb } from '../scene/stage'
import { get, set, today, useApp, useProg } from '../state'
import { Btn, Icon, Slide, thumb } from './bits'
import { fx, once, progress, record } from './fx'
import { clean } from './nav'
import { Field, PlayButton, Seek, Sliders } from './Studio'
import { Thumb } from './Library'
const FREE = { scale: 'free', dur: 4 } as const
const pick = <T,>(a: T[], r = Math.random) => a[Math.floor(r() * a.length)]
const seeded = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296 } }
const mix = <T,>(a: T[], r = Math.random) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
const later = (f: () => void, ms: number) => window.setTimeout(f, ms)
export const Stars = ({ n, s = 16 }: { n: number; s?: number }) => <span className="stars" aria-label={`${n} of 3 stars`}>{[0, 1, 2].map((i) => <Icon key={i} n="star" s={s} fill={i < n} />)}</span>
const leave = () => { stop(); clean(); set({ game: null, bare: false }) }
const Head = ({ t, right }: { t: string; right?: React.ReactNode }) => <header><button className="back" onClick={leave}><Icon n="back" s={18} />Games</button><div className="hh"><h1>{t}</h1>{right}</div></header>

export function Play() {
  const g = useApp((s) => s.game), p = useProg()
  if (g?.startsWith('catch')) return <Catch key={g} n={+g.slice(6) || 1} />; if (g === 'ear') return <Ear />; if (g === 'daily') return <Ear daily />; if (g === 'tune') return <Tune />; if (g === 'follow') return <Follow />; if (g === 'mix') return <Mix />
  const next = LEVELS.find((l) => !p.stars[l.id])?.id ?? 1, daily = p.dailyDone.includes(today()), G: [string, string, string, string, string][] = [
    ['catch:' + next, 'Catch the notes', 'Write a formula that runs through every gold note.', 'M8 74C40 74 46 18 80 18s42 56 72 56', `${Object.keys(p.stars).length} of ${LEVELS.length} cleared`],
    ['ear', 'Name that graph', 'Hear a graph. Pick the one you heard.', 'M8 45q12-40 24 0t24 0 24 0 24 0 24 0 24 0', `Best run ${p.record.ear ?? 0}`],
    ['follow', 'Follow the line', 'Keep your voice on the moving needle.', 'M8 60C30 10 50 84 78 40S130 20 152 56', `Best ${p.record.follow ?? 0}%`],
    ['tune', 'Tune it', 'Set the sliders by ear until both graphs sound the same.', 'M8 70L40 30 70 60 100 22 152 48', `Best ${p.record.tune ?? 0}%`],
    ['mix', 'Mix it', 'Rebuild a tone from its harmonics.', 'M14 80V20M38 80V44M62 80V54M86 80V60M110 80V66M134 80V70', `Best ${p.record.mix ?? 0}%`]]
  return <aside className="side panel" data-in="l" aria-label="Games"><header><h1>Play</h1><p>Five games for your ears.</p></header><button className={'daily ' + (daily ? 'done' : '')} onClick={() => { fx.tap(); set({ game: 'daily' }) }}><Icon n={daily ? 'check' : 'flame'} s={26} fill={!daily} /><span><b>Today’s five</b><small>{daily ? 'Done for today. You can play it again.' : 'Five graphs to name. The same five for everyone.'}</small></span></button>
    <div className="cards">{G.map(([id, t, say, d, st]) => <button key={id} className="card" onClick={() => { fx.tap(); set({ game: id }) }}><Thumb d={[d]} /><span><b>{t}</b><small>{say}</small><em>{st}</em></span></button>)}</div></aside>
}

/* ---------------------------------------------------------------- Catch the notes */
const targets = (l: Level): [number, number][] => { if (l.pts) return l.pts; const f = read(l.sol).f!({}); return l.at.map((x) => [x, f(x)]) }
function Catch({ n }: { n: number }) {
  const l = LEVELS[n - 1], pts = useMemo(() => targets(l), [l]), [orbs, setOrbs] = useState<Orb[]>([]), [res, setRes] = useState<{ stars: number; miss: number; red: boolean; long: number } | null>(null), [tries, setTries] = useState(0), [map, setMap] = useState(false), [show, setShow] = useState(false), src = useApp((s) => s.lines[0]?.src ?? ''), stars = useProg((s) => s.stars), live = useRef<Orb[]>([])
  const fresh = (): Orb[] => [...pts.map(([x, y]) => ({ x, y, got: false })), ...(l.bad ?? []).map(([x, y]) => ({ x, y, got: false, bad: true }))]
  const put = (o: Orb[]) => { live.current = o; setOrbs(o); stage?.setOrbs(o) }
  useEffect(() => { clean(); load({ f: l.start, inst: 'violin', w: { ...HOME }, p: l.p, s: { scale: 'free', dur: 3.2, loop: false } }); put(fresh()); setRes(null); setShow(false); setTries(0); return () => { hold.frame = undefined } }, [n]) // eslint-disable-line
  const go = () => {
    sync(); const it = lead(); if (!it?.b || it.err) { fx.bad(); return } const b = it.b, N = 5000, S = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, p = b.at(u); return [u, p[0], p[1]] })
    const at = live.current.map((o) => { let u = -1, d = o.bad ? 0.4 : 0.22; for (const [w, x, y] of S) { const k = Math.hypot(x - o.x, y - o.y); if (k < d) { d = k; u = w } } return u }); put(fresh()); setRes(null); setTries((t) => t + 1); let got = 0, last = 0
    hold.frame = () => { const p = get().playing ? player.pos() : 1; let ch = false; if (p < last - 0.3) return; last = p; const o = live.current.map((q, i) => { if (!q.got && at[i] >= 0 && p >= at[i]) { ch = true; if (q.bad) fx.bad(); else fx.note(got++); return { ...q, got: true } } return q }); if (ch) put(o)
      if (!get().playing) { hold.frame = undefined; const good = live.current.filter((q) => !q.bad), miss = good.filter((q) => !q.got).length, red = live.current.some((q) => q.bad && q.got), s0 = get().lines[0].src, len = s0.replace(/\s/g, '').replace(/^y=/, '').replace(/\b[a-z]\b/g, (c) => (get().P[c] && c !== 'x' ? String(+get().P[c].v.toFixed(2)) : c)).length, st = miss ? 0 : 1 + (red ? 0 : 1) + (len <= l.par ? 1 : 0)
        setRes({ stars: st, miss, red, long: len }); if (st) { fx.win(); if (st === 3) stage?.celebrate(); const was = useProg.getState().stars[l.id] ?? 0; if (st > was) progress((p) => ({ stars: { ...p.stars, [l.id]: st } }), (st - was) * 12) } else fx.bad() } }
    play(0)
  }
  const left = orbs.filter((o) => !o.bad && !o.got).length
  return <><aside className="side game panel" data-in="l"><Head t="Catch the notes" right={<button className="lvl" onClick={() => setMap(!map)} aria-expanded={map}>Level {n}<Icon n="list" s={18} /></button>} />
    {map ? <div className="map">{LEVELS.map((q) => { const open = q.id === 1 || stars[q.id - 1] || stars[q.id]; return <button key={q.id} disabled={!open} className={q.id === n ? 'on' : ''} title={q.name} aria-label={`Level ${q.id}, ${q.name}${open ? '' : ', locked'}`} onClick={() => { fx.tap(); setMap(false); set({ game: 'catch:' + q.id }) }}><b>{q.id}</b><Stars n={stars[q.id] ?? 0} s={11} /></button> })}</div>
      : res?.stars ? <div className="step"><Stars n={res.stars} s={40} /><h2>{res.stars === 3 ? 'All three stars' : 'Level cleared'}</h2><p>{res.red ? 'You touched a red note. Miss them all for another star. ' : ''}{res.long > l.par ? `Your formula used ${res.long} characters. A star is waiting at ${l.par}.` : ''}{res.stars === 3 ? `“${src}” does it perfectly.` : ''}</p><div className="btns">{n < LEVELS.length ? <Btn kind="gold" onClick={() => set({ game: 'catch:' + (n + 1) })}>Next level</Btn> : <Btn kind="gold" onClick={leave}>That was the last one</Btn>}<Btn onClick={() => { put(fresh()); setRes(null) }}>Try again</Btn></div></div>
        : <div className="step"><h2>{l.name}</h2><p>{l.hint}</p>{res && <p className="why">{res.miss === 1 ? 'One note got away.' : `${res.miss} notes got away.`} Change the formula and go again.</p>}<ul className="aims"><li><Icon n="star" s={17} />Catch all {pts.length} gold notes</li><li><Icon n="star" s={17} />{l.bad ? 'Stay off the red ones' : 'No red ones on this level'}</li><li><Icon n="star" s={17} />Use {l.par === 1 ? 'one character' : `${l.par} characters or fewer`} after “y =”</li></ul>{tries >= 3 && !show && <Btn onClick={() => { setShow(true); edit(get().lines[0].id, l.sol, false) }}>Show me one answer</Btn>}</div>}</aside>
    <div className="dock" data-in="b"><Sliders /><div className="panel main"><div className="bar"><button className="play" aria-label="Send the needle" onClick={go}><Icon n="play" s={34} fill /></button><div className="mid"><Field id={useApp((s) => s.sel)} onEnter={go} frame={false} placeholder="y = " /></div><div className="count" aria-live="polite"><b>{left}</b><small>left</small></div></div></div></div></>
}

/* ---------------------------------------------------------------- Name that graph */
function Ear({ daily }: { daily?: boolean }) {
  const rnd = useRef(daily ? seeded(today()) : Math.random), [q, setQ] = useState<{ a: string; o: string[] } | null>(null), [ans, setAns] = useState<string | null>(null), [run, setRun] = useState(0), [no, setNo] = useState(0), [life, setLife] = useState(3), [end, setEnd] = useState(false), [good, setGood] = useState(0)
  const ask = (r: number, k: number) => { const lv = daily ? [1, 2, 2, 3, 4][k] : r < 4 ? 1 : r < 9 ? 2 : r < 16 ? 3 : 4, fam = pick(EARS.filter((e) => e.lv === lv), rnd.current).f, a = pick(fam, rnd.current), o = mix([a, ...mix(fam.filter((f) => f !== a), rnd.current).slice(0, 3)], rnd.current); setAns(null); setQ({ a, o }); hold.hide = true; load({ f: a, inst: 'theremin', w: { ...HOME }, s: { ...FREE, loop: false } }, true) }
  useEffect(() => { clean(); ask(0, 0); return () => { hold.hide = false; touch() } }, []) // eslint-disable-line
  const choose = (f: string) => { if (ans || !q) return; setAns(f); hold.hide = false; touch(); const id = get().lines[0].id; edit(id, q.a, false); play(0); const ok = f === q.a, r = ok ? run + 1 : 0, lf = life - (ok ? 0 : 1); setRun(r); setLife(lf); setNo(no + 1); if (ok) { setGood(good + 1); fx.great(); stage?.celebrate(); progress(() => ({}), daily ? 6 : 4 + Math.min(6, r)); if (!daily) record('ear', r) } else fx.bad() }
  const last = daily ? no >= 5 : life <= 0, cont = () => { if (last) { setEnd(true); stop(); if (daily) once('dailyDone', today(), 60); if (daily ? good >= 4 : true) fx.win() } else ask(run, no) }
  return <aside className="side game panel" data-in="l"><Head t={daily ? 'Today’s five' : 'Name that graph'} right={<span className="hud">{daily ? `${Math.min(5, no + (ans ? 0 : 1))} of 5` : <>{[0, 1, 2].map((i) => <i key={i} className={i < life ? 'on' : ''} />)}<b>{run} in a row</b></>}</span>} />
    {end ? <div className="step"><h2>{daily ? `${good} out of 5` : 'Good listening'}</h2><p>{daily ? (good === 5 ? 'Every one. Come back tomorrow for five new ones.' : 'Five new ones arrive tomorrow.') : `You named ${good} graphs. Your best run is ${useProg.getState().record.ear ?? 0}.`}</p><div className="btns"><Btn kind="gold" onClick={() => { setEnd(false); setLife(3); setRun(0); setNo(0); setGood(0); rnd.current = daily ? seeded(today()) : Math.random; ask(0, 0) }}>Play again</Btn><Btn onClick={leave}>Other games</Btn></div></div>
      : <div className="step"><h2>{ans ? (ans === q?.a ? 'Yes, that’s the one' : 'Not quite. This is what you heard:') : 'Which graph is this?'}</h2><div className="opts">{q?.o.map((f) => <button key={f} disabled={!!ans} className={ans ? (f === q.a ? 'ok' : f === ans ? 'no' : 'dim') : ''} aria-label={'Graph of ' + f} onClick={() => choose(f)}><Small f={f} />{ans && <small>{f}</small>}</button>)}</div><div className="btns foot"><Btn onClick={() => play(0)}><Icon n="ear" s={18} />Hear it again</Btn>{ans && <Btn kind="gold" onClick={cont}>{last ? 'See how you did' : 'Next'}</Btn>}</div></div>}</aside>
}
const Small = ({ f }: { f: string }) => { const d = useMemo(() => { const b = read(f).build(HOME, {}); return thumb((u) => { const p = b.at(u); return [p[0], p[1]] }, HOME, 160, 90, 600) }, [f]); return <Thumb d={[d]} /> }

/* ---------------------------------------------------------------- Follow the line */
const TRAILS = [['2sin(x)', '3sin(x/2)', 'x/3+sin(x)'], ['2sin(x)+sin(2.3x)', '3sin(x)cos(x/3)', '3tri(x)'], ['2sin(1.3x)+1.5sin(2.1x)', '3sin(x^2/6)', '2.4sin(x)+1.3cos(3x)']]
function Follow() {
  const [lv, setLv] = useState(0), [on, setOn] = useState(false), [score, setScore] = useState<number | null>(null), bar = useRef<HTMLElement>(null), num = useRef<HTMLElement>(null), y = useRef(0), prev = useRef('')
  const ready = (k: number) => { const f = pick(TRAILS[k].filter((q) => q !== prev.current)); prev.current = f; clean(); load({ f, inst: 'harp', gain: [0.3], w: { ...HOME }, s: { scale: 'free', dur: [12, 13, 14][k], steps: 32, loop: false } }); setScore(null); setOn(false) }
  useEffect(() => { ready(0); const c = document.querySelector('canvas.stage') as HTMLElement, mv = (e: PointerEvent) => { const q = stage?.toGraph(e.clientX, e.clientY); if (q) y.current = Math.max(-4.4, Math.min(4.4, q[1])) }, kd = (e: KeyboardEvent) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); y.current = Math.max(-4.4, Math.min(4.4, y.current + (e.key === 'ArrowUp' ? 0.22 : -0.22))) } }; addEventListener('pointermove', mv); addEventListener('pointerdown', mv); addEventListener('keydown', kd); void c; return () => { removeEventListener('pointermove', mv); removeEventListener('pointerdown', mv); removeEventListener('keydown', kd); hold.frame = undefined; player.voice('you', null) } }, []) // eslint-disable-line
  const go = () => {
    void player.start(); setOn(true); setScore(null); let t = -1.6, sum = 0, n = 0, sp = 0; stop(); player.seek(0); hold.pos = 0; let started = false
    hold.frame = (dt) => {
      t += dt; const b = lead()?.b; if (!b) return; if (t > 0 && !started) { started = true; hold.pos = undefined; play(0) } const u = started ? player.pos() : 0, p = b.at(Math.min(u, 0.9999)), d = Math.abs(p[1] - y.current); stage?.setOrbs([{ x: p[0], y: y.current, got: false }])
      player.voice('you', { m: 48 + ((y.current + 4.5) / 9) * 36, a: started ? 0.55 : 0.2, p: 0.15 }, 'violin')
      if (started) { const k = Math.max(0, 1 - Math.max(0, d - 0.18) / 1.5); sum += k * dt; n += dt; sp -= dt; if (d < 0.35 && sp < 0) { sp = 0.09; stage?.burst(stage.head, '#ffd070', 3, 2) } if (bar.current) bar.current.style.width = k * 100 + '%'; if (num.current) num.current.textContent = Math.round((sum / n) * 100) + '%' }
      if (started && !get().playing) { hold.frame = undefined; player.voice('you', null); stage?.setOrbs([]); const s = Math.round((sum / Math.max(n, 0.1)) * 100); setScore(s); setOn(false); progress(() => ({}), Math.round(s / 5)); record('follow', s); if (s >= 80) { fx.win(); stage?.celebrate() } else fx.good() }
    }
  }
  return <aside className="side game panel" data-in="l"><Head t="Follow the line" right={<span className="hud"><b ref={num}>{on ? '0%' : ''}</b></span>} /><div className="step">{score !== null ? <><h2>{score}%</h2><p>{score >= 90 ? 'You were glued to it.' : score >= 70 ? 'Close most of the way.' : 'Listen for the two notes to meet. When they do, you are on the line.'}</p></> : <><h2>{on ? 'Stay on the needle' : 'Your hand is the pitch'}</h2><p>Move the mouse, or your finger, up and down on the board. The gold ball is you. Keep it on the needle and the two voices will agree. The up and down arrow keys work too.</p></>}<div className="meter"><i ref={bar} /></div>
    <div className="btns" role="group" aria-label="Difficulty">{['Calm', 'Lively', 'Wild'].map((t, i) => <Btn key={t} on={lv === i} disabled={on} onClick={() => { setLv(i); ready(i) }}>{t}</Btn>)}</div><div className="btns foot"><Btn kind="gold" disabled={on} onClick={() => { if (score !== null) { ready(lv); later(go, 60) } else go() }}>{score !== null ? 'Again' : 'Start'}</Btn></div></div></aside>
}

/* ---------------------------------------------------------------- Tune it */
function Tune() {
  const [n, setN] = useState(0), [t, setT] = useState<{ f: string; r: Record<string, [number, number, number]>; goal: Record<string, number> } | null>(null), [res, setRes] = useState<number | null>(null), [who, setWho] = useState<'goal' | 'you'>('you'), mine = useRef<Record<string, number>>({})
  const vals = (v: Record<string, number>) => { for (const k in v) setParam(k, { v: v[k], run: false }) }
  const ask = (k: number) => { const lv = k < 3 ? 1 : k < 7 ? 2 : 3, q = pick(TUNES.filter((x) => x.lv === lv)), rv = ([a, b, s]: [number, number, number]) => +(a + Math.round((Math.random() * (b - a)) / s) * s).toFixed(4), goal: Record<string, number> = {}, st: Record<string, number> = {}; for (const m in q.r) { goal[m] = rv(q.r[m]); do st[m] = rv(q.r[m]); while (Math.abs(st[m] - goal[m]) < (q.r[m][1] - q.r[m][0]) * 0.2) } mine.current = st; setT({ ...q, goal }); setRes(null); setWho('you'); stage?.setGhost(null); hold.hide = false; load({ f: q.f, inst: 'violin', w: { ...HOME }, p: Object.fromEntries(Object.entries(q.r).map(([m, [a, b]]) => [m, [st[m], a, b]])), s: { ...FREE, dur: 3 } }) }
  useEffect(() => { clean(); ask(0); return () => { hold.hide = false; touch() } }, []) // eslint-disable-line
  const save = () => { if (who === 'you') mine.current = values() }
  const hear = (w: 'goal' | 'you') => { if (!t) return; save(); setWho(w); hold.hide = w === 'goal'; vals(w === 'goal' ? t.goal : mine.current); touch(); play(0) }
  const check = () => { if (!t) return; save(); hold.hide = false; setWho('you'); vals(mine.current); touch(); const g = read(t.f), A = g.f!(t.goal), B = g.f!(mine.current); let e = 0, m = 0; for (let x = -8; x <= 8; x += 0.05) { e += (A(x) - B(x)) ** 2; m += A(x) ** 2 + B(x) ** 2 } const s = Math.round(100 * Math.max(0, 1 - Math.sqrt(e / Math.max(m, 1e-9)))), all = Object.keys(t.goal).every((k) => Math.abs(t.goal[k] - mine.current[k]) <= t.r[k][2] * 0.35), sc = all ? 100 : Math.min(99, s); setRes(sc); stage?.setGhost(g.build(HOME, t.goal), '#ffffff'); play(0); record('tune', sc); progress(() => ({}), Math.round(sc / 8)); if (sc >= 90) { fx.win(); stage?.celebrate() } else sc >= 60 ? fx.good() : fx.bad() }
  return <><aside className="side game panel" data-in="l"><Head t="Tune it" right={<span className="hud"><b>Round {n + 1}</b></span>} /><div className="step">{res === null ? <><h2>Make them match</h2><p>A hidden graph has the same formula as yours, with other numbers. Switch between the two and move the sliders until you cannot hear a difference.</p><div className="btns two"><Btn on={who === 'goal'} onClick={() => hear('goal')}><Icon n="ear" s={18} />The hidden one</Btn><Btn on={who === 'you'} onClick={() => hear('you')}><Icon n="ear" s={18} />Yours</Btn></div><div className="btns foot"><Btn kind="gold" onClick={check}>I think it matches</Btn></div></> : <><h2>{res}% match</h2><p>{res === 100 ? 'Exactly right.' : 'The clear glass wire is the hidden one.'} It was {Object.entries(t!.goal).map(([k, v]) => `${k} = ${v}`).join(', ')}.</p><div className="btns foot"><Btn kind="gold" onClick={() => { setN(n + 1); ask(n + 1) }}>Next round</Btn></div></>}</div></aside>
    <div className="dock slim" data-in="b">{who === 'you' && res === null && <Sliders />}<div className="panel main thin"><div className="bar"><PlayButton /><div className="mid"><div className="now"><b>y = {t?.f}</b><small>{who === 'goal' ? 'You are hearing the hidden one' : 'You are hearing yours'}</small></div><Seek /></div></div></div></div></>
}

/* ---------------------------------------------------------------- Mix it */
const W1 = { x0: 0, x1: 2 * Math.PI, y0: -2.2, y1: 2.2 }
const wave8 = (h: number[]) => h.map((a, i) => (a ? `${a}sin(${i + 1}x)` : '')).filter(Boolean).join('+') || '0'
const unit = (h: number[]) => { const m = Math.max(...h, 1e-6); return Array.from({ length: 8 }, (_, i) => (h[i] ?? 0) / m) }
function Mix() {
  const [n, setN] = useState(0), q = MIXES[n % MIXES.length], [h, setH] = useState([1, 0, 0, 0, 0, 0, 0, 0]), [who, setWho] = useState<'goal' | 'you'>('you'), [res, setRes] = useState<number | null>(null)
  const put = (v: number[]) => { const id = get().lines[0].id; edit(id, 'y = ' + wave8(v), false) }
  useEffect(() => { clean(); load({ f: 'y = sin(x)', w: W1, s: { mode: 'tone', root: 48 } }); setH([1, 0, 0, 0, 0, 0, 0, 0]); setRes(null); setWho('you') }, [n]) // eslint-disable-line
  const hear = (w: 'goal' | 'you') => { setWho(w); hold.hide = w === 'goal'; put(w === 'goal' ? unit(q.h) : h); touch(); if (!get().playing) play(0) }
  const move = (i: number, v: number) => { const k = [...h]; k[i] = v; setH(k); if (who === 'you') put(k); else { setWho('you'); hold.hide = false; put(k); touch() } }
  const check = () => { hold.hide = false; setWho('you'); put(h); touch(); const a = unit(q.h), b = unit(h), d = Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0)), l = Math.sqrt(a.reduce((s, v) => s + v * v, 0)), s = Math.round(100 * Math.max(0, 1 - d / l)); setRes(s); try { stage?.setGhost(read('y=' + wave8(a)).build({ ...HOME, ...W1 }, {}), '#ffffff') } catch { /* no ghost */ } if (!get().playing) play(0); record('mix', s); progress(() => ({}), Math.round(s / 8)); s >= 85 ? (fx.win(), stage?.celebrate()) : fx.good() }
  return <aside className="side game panel" data-in="l"><Head t="Mix it" right={<span className="hud"><b>{(n % MIXES.length) + 1} of {MIXES.length}</b></span>} /><div className="step"><h2>{res === null ? q.t : `${res}% match`}</h2><p>{res === null ? 'Every steady tone is a stack of sine waves. Raise and lower them until yours has the same colour as the hidden one.' : q.say}</p>
    <div className="btns two"><Btn on={who === 'goal'} onClick={() => hear('goal')}><Icon n="ear" s={18} />The hidden one</Btn><Btn on={who === 'you'} onClick={() => hear('you')}><Icon n="ear" s={18} />Yours</Btn></div>
    <div className="mixer">{h.map((v, i) => <Slide key={i} label={`${i + 1}×`} v={v} lo={0} hi={1} step={0.05} show={res !== null ? `${Math.round(v * 100)} / ${Math.round(unit(q.h)[i] * 100)}` : String(Math.round(v * 100))} onChange={(x) => move(i, x)} />)}</div>
    <div className="btns foot">{res === null ? <Btn kind="gold" onClick={check}>I think it matches</Btn> : <Btn kind="gold" onClick={() => setN(n + 1)}>Next tone</Btn>}</div></div></aside>
}
