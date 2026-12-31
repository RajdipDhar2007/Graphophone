import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { addLine, addSlider, edit, isSlider, frameUp, lead, onSync, items, load, patch, play, reading, removeLine, removeSlider, setParam, stop, toggle, tune, version, noteName, zoom, stage } from '../engine'
import { player } from '../audio/player'
import { hz, Inst, isSustained, SUSTAINED } from '../audio/dsp'
import { harmonics, NOTE, SCALES } from '../audio/score'
import { KIND_NAME } from '../math/graph'
import { deriv, simplify, tex } from '../math/expr'
import { GROUPS, KINDS } from '../data/functions'
import { PIECES } from '../data/pieces'
import { WIRES } from '../scene/materials'
import { get, set, toast, useApp, useProg } from '../state'
import { Btn, Icon, Pick, Pop, Slide, Tex, useFrame } from './bits'
import { fx, once } from './fx'
import { canUndo, undo } from './nav'
export const INST: Record<Inst, string> = { theremin: 'Theremin', violin: 'Violin', flute: 'Flute', choir: 'Choir', organ: 'Organ', brass: 'Brass', synth: 'Synth', glass: 'Glass', piano: 'Piano', harp: 'Harp', guitar: 'Guitar', sitar: 'Sitar', marimba: 'Marimba', musicbox: 'Music box', bells: 'Bells' }
const MODES = [['melody', 'Melody', 'Height is pitch. The needle plays the graph like a tune.'], ['tone', 'Tone', 'The shape of the graph is one turn of a sound wave.'], ['wave', 'Wave', 'x is time. The graph is the sound itself.'], ['string', 'String', 'The graph is a plucked string. A surface is a drum skin.']] as const
const BEATS = [['off', 'None', 'Only the graph'], ['soft', 'Soft pulse', 'A quiet heartbeat'], ['four', 'Four on the floor', 'Steady dance beat'], ['swing', 'Swing', 'A lazy jazz ride'], ['broken', 'Breakbeat', 'Off-beat and busy'], ['teental', 'Teental', 'Sixteen beats, tabla style']] as const
export const useSync = () => useSyncExternalStore(onSync, version)
const f3 = (v: number) => (Math.abs(v) < 1e-9 ? '0' : Math.abs(v) >= 1e5 || (v && Math.abs(v) < 1e-3) ? v.toExponential(2) : String(+v.toFixed(3))).replace('-', '−')
const sample = (i: Inst) => { const go = () => { if (isSustained(i)) { player.voice('try', { m: 64, a: 0.5, p: 0 }, i); setTimeout(() => player.voice('try', null, i), 420) } else player.sfx([{ at: 0, inst: i, m: 60, v: 0.7 }, { at: 0.12, inst: i, m: 67, v: 0.7 }]) }; if (!get().playing) player.live ? go() : void player.start().then(go) }

export function PlayButton({ big }: { big?: boolean }) {
  const on = useApp((s) => s.playing), r = useRef<SVGCircleElement>(null), st = useApp((s) => s.started)
  useFrame(() => { r.current?.style.setProperty('stroke-dashoffset', String(100 - player.pos() * 100)) })
  return <button className={`play ${on ? 'on' : ''} ${big ? 'big' : ''} ${st ? '' : 'call'}`} aria-label={on ? 'Stop' : 'Play'} title={on ? 'Stop (space)' : 'Play (space)'} onClick={toggle}><svg className="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="16.5" /><circle ref={r} className="go" cx="18" cy="18" r="16.5" pathLength={100} strokeDasharray="100" strokeDashoffset="100" /></svg><Icon n={on ? 'stop' : 'play'} s={big ? 40 : 34} fill /></button>
}
export function Seek() { const r = useRef<HTMLInputElement>(null); useFrame(() => { if (r.current && document.activeElement !== r.current) { r.current.value = String(player.pos()); r.current.style.setProperty('--p', player.pos() * 100 + '%') } }); return <input ref={r} className="seek" type="range" min={0} max={1} step={0.001} defaultValue={0} aria-label="Position along the graph" onChange={(e) => { player.seek(+e.target.value); e.target.style.setProperty('--p', +e.target.value * 100 + '%') }} onPointerUp={(e) => (e.target as HTMLElement).blur()} /> }

/** ---------------------------------------------------------- the formula being edited */
export const caret: { el: HTMLInputElement | null } = { el: null }
export function insert(t: string) {
  const el = caret.el, id = get().sel, src = get().lines.find((l) => l.id === id)?.src ?? '', a = el && document.activeElement === el ? el.selectionStart ?? src.length : (el?.selectionStart ?? src.length), b = el?.selectionEnd ?? a
  edit(id, src.slice(0, a) + t + src.slice(b)); requestAnimationFrame(() => { if (!el) return; if (matchMedia('(hover: hover)').matches) el.focus(); el.setSelectionRange(a + t.length, a + t.length) })
}
export function Field({ id, placeholder = 'Type a formula: sin(x), x^2, r = 3cos(2theta)…', onEnter, frame = true }: { id: number; frame?: boolean; placeholder?: string; onEnter?: () => void }) {
  useSync(); const l = useApp((s) => s.lines.find((q) => q.id === id)), r = useRef<HTMLInputElement>(null), it = items.find((i) => i.line.id === id); useEffect(() => { caret.el = r.current }, [id]); if (!l) return null
  const arc = !l.points && /(?<![a-z])a(sin|cos|tan)(?=h?\s*\()/i.exec(l.src)
  const err = l.src.trim() && it?.line.src === l.src && (it.err ?? it.g.error)
  return <div className={'field ' + (err ? 'err' : '')} style={{ '--c': WIRES[l.color].css } as React.CSSProperties}>
    {l.points ? <button className="drawn" onClick={() => set({ draw: true })}>Your drawing. Tap to draw it again.</button> : <input ref={r} value={l.src} placeholder={placeholder} aria-label="Formula" aria-invalid={!!err} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" onFocus={() => (caret.el = r.current)} onChange={(e) => edit(id, e.target.value, frame)} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLElement).blur(); onEnter ? onEnter() : play(0) } if (e.key === 'Escape') (e.target as HTMLElement).blur() }} />}
    <div className="shown" aria-live="polite">{err ? <span className="msg">{err}</span> : it?.g.tex && !l.points ? <Tex t={it.g.tex} /> : null}{!err && it?.g.note ? <span className="note">{it.g.note}</span> : null}{frame && !err && arc ? <button className="fix" title={`${arc[0]} means the inverse of ${arc[1]}. Tap to make a a slider instead.`} onClick={() => { fx.tap(); edit(id, l.src.slice(0, arc.index) + 'a*' + l.src.slice(arc.index + 1), frame) }}>Use a × {arc[1]}</button> : null}</div>
  </div>
}
function Lines() {
  useSync(); const all = useApp((s) => s.lines), sel = useApp((s) => s.sel), lines = all.filter((l) => l.id === sel || !isSlider(l)), boards = all.filter((l) => !isSlider(l)).length, row = useRef<HTMLDivElement>(null)
  useEffect(() => { const r = row.current, d = r?.querySelector<HTMLElement>('.dot.on'); if (r && d && r.scrollWidth > r.clientWidth) r.scrollTo({ left: d.offsetLeft - r.offsetLeft - (r.clientWidth - d.offsetWidth) / 2, behavior: 'instant' }) }, [sel, lines.length, lines.find((l) => l.id === sel)?.src])
  return <div ref={row} className="lines" role="group" aria-label="Graphs on the board">{lines.map((l, i) => {
    const name = l.points ? 'your drawing' : l.src || 'empty', one = lines.length === 1, slider = isSlider(l)
    return <div key={l.id} className={`dot ${l.id === sel ? 'on' : ''} ${l.mute ? 'off' : ''}`} style={{ '--c': WIRES[l.color].css } as React.CSSProperties}>
      <button className="gname" aria-pressed={l.id === sel} aria-label={`Graph ${i + 1}: ${name}`} title={name} onClick={() => { fx.tap(); set({ sel: l.id }) }}><i />{!one && <span>{l.points ? 'drawing' : name}</span>}</button>
      {!slider && <button className="gbtn" aria-pressed={l.mute} aria-label={`${l.mute ? 'Unmute' : 'Mute'} graph ${i + 1}: ${name}`} title={l.mute ? 'Unmute this graph' : 'Mute this graph'} onClick={() => { fx.tap(); patch(l.id, { mute: !l.mute }) }}><Icon n={l.mute ? 'mute' : 'vol'} s={18} /></button>}
      {(!one || l.src || l.points) && <button className="gbtn del" aria-label={`Delete graph ${i + 1}: ${name}`} title="Delete this graph" onClick={() => { fx.tap(); removeLine(l.id); toast('Graph deleted. Undo brings it back.') }}><Icon n="x" s={17} /></button>}
    </div> })}
    <button className="dot add" aria-label="Add another graph" title="Add another graph" disabled={boards >= 6} onClick={() => { fx.tap(); if (addLine('') !== undefined) requestAnimationFrame(() => caret.el?.focus()) }}><Icon n="plus" s={18} />{lines.length === 1 && <span>Add a graph</span>}</button>
    <button className="dot sld" aria-label="Add a slider" title="Add a constant with a slider" onClick={() => { fx.tap(); const n = addSlider(); if (n) setTimeout(() => document.querySelector(`.num[aria-label="Value of ${n}"]`)?.scrollIntoView({ block: 'nearest' }), 60); if (n) toast(`Slider ${n} added. Use ${n} in a formula, like ${n}*sin(x).`) }}><Icon n="sliders" s={18} /><span>Slider</span></button></div>
}
/** a number you can type into; it is taken when you press Enter or leave the box */
function Num({ v, label, cls, set: put }: { v: number; label: string; cls: string; set: (v: number) => void }) {
  const [t, setT] = useState<string | null>(null), done = () => { if (t !== null) { const n = Number(t.replace(/[−–]/g, '-').replace(',', '.')); if (t.trim() && isFinite(n) && Math.abs(n) <= 1e6) put(n); setT(null) } }
  return <input className={'num ' + cls} inputMode="text" value={t ?? String(+v.toFixed(3))} aria-label={label} title={label} spellCheck={false} autoComplete="off" onFocus={(e) => { setT(String(+v.toFixed(3))); const el = e.target; requestAnimationFrame(() => el.select()) }} onChange={(e) => setT(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); if (e.key === 'Escape') setT(null) }} />
}
/** `full` adds the parts for the studio: typed values, the range, and removing a constant */
export function Sliders({ only, full }: { only?: string[]; full?: boolean }) {
  useSync(); const P = useApp((s) => s.P), k = Object.keys(P).filter((n) => !only || only.includes(n)); if (!k.length) return null
  const used = new Set(items.flatMap((i) => i.g.params))
  return <div className={'sliders panel' + (full ? ' full' : '')} role="group" aria-label="Sliders">{k.map((n) => { const p = P[n], int = Number.isInteger(p.lo) && Number.isInteger(p.hi) && p.hi - p.lo >= 5 && /^[nkm]$/.test(n) && n !== 'm', step = int ? 1 : (p.hi - p.lo) / 400, move = (v: number) => setParam(n, { v: +v.toFixed(4), run: false })
    return <div className="row" key={n}>
      {full ? <><b className="let">{n}<i>=</i></b><Num cls="val" v={p.v} label={`Value of ${n}`} set={(v) => setParam(n, { v, lo: Math.min(p.lo, v), hi: Math.max(p.hi, v), run: false })} />
        <Num cls="end" v={p.lo} label={`Smallest ${n}`} set={(lo) => { if (lo < p.hi) setParam(n, { lo, v: Math.max(lo, p.v), run: false }) }} /><input type="range" min={p.lo} max={p.hi} step={step} value={p.v} aria-label={n} style={{ '--p': `${((p.v - p.lo) / (p.hi - p.lo || 1)) * 100}%` } as React.CSSProperties} onChange={(e) => move(+e.target.value)} /><Num cls="end" v={p.hi} label={`Largest ${n}`} set={(hi) => { if (hi > p.lo) setParam(n, { hi, v: Math.min(hi, p.v), run: false }) }} /></>
        : <Slide label={n} v={p.v} lo={p.lo} hi={p.hi} step={step} onChange={move} />}
      <button className={'mini ' + (p.run ? 'on' : '')} aria-pressed={!!p.run} aria-label={p.run ? `Stop moving ${n}` : `Move ${n} by itself`} title={p.run ? 'Stop' : 'Let it move by itself'} onClick={() => setParam(n, p.run ? { run: false, v: +p.v.toFixed(3) } : { run: true })}><Icon n={p.run ? 'stop' : 'play'} s={16} fill /></button>
      {full && !used.has(n) && <button className="mini" aria-label={`Remove slider ${n}`} title={`Remove ${n}. No graph uses it yet.`} onClick={() => { fx.tap(); removeSlider(n) }}><Icon n="x" s={16} /></button>}
    </div> })}</div>
}
function Keypad() {
  const [g, setG] = useState(0)
  return <div className="keypad"><div className="tabs" role="tablist">{[...GROUPS.map((q) => q.t), 'Kinds of graph'].map((t, i) => <button key={t} role="tab" aria-selected={g === i} className={g === i ? 'on' : ''} onClick={() => { fx.tap(); setG(i) }}>{t}</button>)}</div>
    {g < GROUPS.length ? <div className="caps">{GROUPS[g].f.map(([ins, lab, say]) => <button key={ins} title={say || lab} aria-label={say ? `${lab}: ${say}` : lab} onClick={() => { fx.tap(); insert(ins) }}><b>{lab}</b>{g > 0 && say && <small>{say}</small>}</button>)}<button className="wide" aria-label="Delete the last character" onClick={() => { const el = caret.el, s = get().lines.find((l) => l.id === get().sel)?.src ?? '', a = el?.selectionStart ?? s.length, b = el?.selectionEnd ?? a; fx.tap(); edit(get().sel, a === b ? s.slice(0, Math.max(0, a - 1)) + s.slice(a) : s.slice(0, a) + s.slice(b)); const q = a === b ? Math.max(0, a - 1) : a; requestAnimationFrame(() => el?.setSelectionRange(q, q)) }}><b>Delete</b></button></div>
      : <div className="caps kinds">{KINDS.map(([t, f]) => <button key={t} onClick={() => { fx.tap(); edit(get().sel, f); if (get().playing) play(0) }}><b>{t}</b><small>{f}</small></button>)}</div>}
  </div>
}
function InstMenu() {
  const l = useApp((s) => s.lines.find((q) => q.id === s.sel)), mode = useApp((s) => s.sound.mode); if (!l) return null
  const choose = (i: Inst) => { patch(l.id, { inst: i }); sample(i); once('insts', i, 5) }
  return <Pop label={mode === 'melody' ? 'Instrument' : 'Colour'} wide value={<><i className="sw" style={{ background: WIRES[l.color].css }} />{mode === 'melody' ? INST[l.inst] : WIRES[l.color].name}</>}>{() => <>
    {mode === 'melody' && <><h4>Held notes, for smooth lines</h4><div className="grid3">{SUSTAINED.map((i) => <Pick key={i} on={l.inst === i} onClick={() => choose(i)}>{INST[i]}</Pick>)}</div><h4>Struck and plucked</h4><div className="grid3">{(Object.keys(INST) as Inst[]).filter((i) => !isSustained(i)).map((i) => <Pick key={i} on={l.inst === i} onClick={() => choose(i)}>{INST[i]}</Pick>)}</div></>}
    <h4>Wire</h4><div className="sws">{WIRES.map((w, i) => <button key={w.name} aria-label={w.name} title={w.name} aria-pressed={l.color === i} className={l.color === i ? 'on' : ''} style={{ background: w.css }} onClick={() => patch(l.id, { color: i })} />)}</div>
    <Slide label="Volume" v={l.gain} lo={0} hi={1} onChange={(v) => patch(l.id, { gain: v })} show={Math.round(l.gain * 100) + '%'} />
    <div className="btns"><Btn on={l.mute} onClick={() => patch(l.id, { mute: !l.mute })}><Icon n="mute" s={18} />{l.mute ? 'Muted' : 'Mute'}</Btn><Btn onClick={() => removeLine(l.id)}><Icon n="x" s={18} />Delete graph</Btn></div></>}</Pop>
}
export function SoundChips() {
  const S = useApp((s) => s.sound), m = S.mode
  return <>
    <Pop label="How it plays" value={MODES.find((q) => q[0] === m)![1]} id="mode">{(close) => MODES.map(([k, t, say]) => <Pick key={k} on={m === k} sub={say} onClick={() => { tune({ mode: k }); close(); if (get().playing) play(0); else play(0) }}>{t}</Pick>)}</Pop>
    <InstMenu />
    {m === 'melody' ? <Pop label="Scale" wide value={S.scale === 'free' ? 'Free glide' : `${NOTE[S.key]} ${SCALES[S.scale]?.name ?? ''}`}>{() => <><div className="grid2">{Object.entries(SCALES).map(([k, v]) => <Pick key={k} on={S.scale === k} sub={v.say} onClick={() => tune({ scale: k })}>{v.name}</Pick>)}</div>{S.scale !== 'free' && <><h4>Home note</h4><div className="notes">{NOTE.map((n, i) => <button key={n} aria-pressed={S.key === i} className={(S.key === i ? 'on ' : '') + ([1, 3, 6, 8, 10].includes(i) ? 'blk' : '')} onClick={() => { fx.tap(); tune({ key: i }) }}>{n}</button>)}</div></>}<Slide label="Lowest" v={S.low} lo={24} hi={72} step={1} show={noteName(S.low)} onChange={(v) => tune({ low: v, high: Math.max(v + 12, S.high) })} /><Slide label="Highest" v={S.high} lo={36} hi={108} step={1} show={noteName(S.high)} onChange={(v) => tune({ high: v, low: Math.min(v - 12, S.low) })} /></>}</Pop>
      : m === 'wave' ? <Pop label="x per second" value={f3(S.rate)}>{() => <><p>How far the needle travels along x in one real second. Bigger numbers raise the pitch.</p><div className="grid3">{[0.1, 1, 10, 100, 1000, 8000].map((r) => <Pick key={r} on={S.rate === r} onClick={() => tune({ rate: r })}>{r}</Pick>)}</div></>}</Pop>
        : <Pop label="Pitch" value={`${noteName(S.root)}`}>{() => <><Slide label="Note" v={S.root} lo={24} hi={84} step={1} show={`${noteName(S.root)}, ${Math.round(hz(S.root))} Hz`} onChange={(v) => tune({ root: v })} /><p>You can also play the piano keys on the instrument.</p></>}</Pop>}
    <Pop label="Time" value={`${+S.dur.toFixed(1)} s`}>{() => <><Slide label="One pass" v={S.dur} lo={1} hi={20} step={0.5} show={S.dur + ' s'} onChange={(v) => tune({ dur: v })} />{m === 'melody' && <Slide label="Notes in a pass" v={S.steps} lo={4} hi={64} step={4} show={String(S.steps)} onChange={(v) => tune({ steps: v })} />}<div className="btns"><Btn on={S.loop} onClick={() => tune({ loop: !S.loop })}><Icon n="loop" s={18} />Repeat</Btn></div></>}</Pop>
    <Pop label="Backing" value={BEATS.find((b) => b[0] === S.beat)![1] + (S.pad ? ' + chord' : '')}>{() => <>{BEATS.map(([k, t, say]) => <Pick key={k} on={S.beat === k} sub={say} onClick={() => tune({ beat: k })}>{t}</Pick>)}{m === 'melody' && <div className="btns"><Btn on={S.pad} onClick={() => tune({ pad: !S.pad })}>Choir chord</Btn><Btn on={S.marks} onClick={() => tune({ marks: !S.marks })} title="A knock at the lowest points, a chime at the highest, a tick at zero">Sound the turns</Btn></div>}</>}</Pop>
  </>
}
export function surprise() { const h = useProg.getState().heard, L = PIECES.filter((p) => !h.includes(p.id)), A = L.length ? L : PIECES, p = A[Math.floor(Math.random() * A.length)]; load(p, true); once('heard', p.id, 8) }
export function Dock() {
  const { sel, keypad, draw } = useApp(); useSync()
  return <div className="dock" data-in="b">
    <Sliders full />
    {keypad && <div className="panel pad"><Keypad /></div>}
    <div className="panel main">
      <div className="deck"><div className="chips"><SoundChips /></div><Lines /></div>
      <div className="bar"><PlayButton /><div className="mid"><Field key={sel} id={sel} /><Seek /></div>
        <div className="tools"><Btn kind="ic" label="Symbols and functions" on={keypad} onClick={() => set({ keypad: !keypad })}><Icon n="keys" /></Btn><Btn kind="ic" label={draw ? 'Cancel drawing' : 'Draw a curve by hand'} on={draw} onClick={() => { stop(); if (stage?.dim === 3) { edit(sel, '') } set({ draw: !draw }) }}><Icon n="pen" /></Btn><Btn kind="ic" label="Surprise me" onClick={surprise}><Icon n="dice" /></Btn><Btn kind="ic" label="Undo" disabled={!canUndo()} onClick={undo}><Icon n="undo" /></Btn><Btn kind="ic" label="Fit the graph to the board" onClick={frameUp}><Icon n="home" /></Btn></div></div>
    </div>
    {draw && <div className="hint panel">Draw on the board with your finger or mouse. Let go to hear it.</div>}
  </div>
}
/** ---------------------------------------------------------- what you are hearing */
function Live() {
  const n = useRef<HTMLElement>(null), h = useRef<HTMLElement>(null), a = useRef<HTMLElement>(null), mode = useApp((s) => s.sound.mode)
  useFrame(() => { const r = reading(), s = get(); if (!n.current || !h.current || !a.current) return; if (!r) { n.current.textContent = '–'; h.current.textContent = ''; a.current.textContent = ''; return } const mel = s.sound.mode === 'melody'; n.current.textContent = mel ? (r.ok ? noteName(r.midi) : 'silent') : s.sound.mode === 'wave' ? '∿' : noteName(s.sound.root); h.current.textContent = mel ? (r.ok ? hz(r.midi).toFixed(1) + ' Hz' : isFinite(r.h) ? 'off the board' : 'no value here') : s.sound.mode === 'wave' ? '' : hz(s.sound.root).toFixed(1) + ' Hz'; a.current.textContent = lead()?.b?.dim === 3 ? `(${f3(r.x)}, ${f3(r.y)}, ${f3(r.z)})` : r.label.includes('=') && !/^x/.test(r.label) ? `${r.label}   (${f3(r.x)}, ${f3(r.y)})` : `x = ${f3(r.x)}   y = ${f3(r.y)}` })
  return <div className="live"><div><b ref={n}>–</b><span ref={h} /></div><small ref={a} />{mode === 'wave' && <small>x is time</small>}</div>
}
function Bars() { const it = lead(), w = useApp((s) => s.view), mode = useApp((s) => s.sound.mode); if (!it?.b || it.b.mesh || mode === 'wave' || mode === 'melody') return null; const H = mode === 'string' && it.sm ? it.sm.b.slice(0, 16).map((v) => Math.abs(v)) : harmonics(it.b, w, 16).map((q) => q.a), m = Math.max(...H, 1e-9)
  return <section><h3>Harmonics inside it</h3><div className="bars" role="img" aria-label={'Strength of the first 16 harmonics: ' + H.map((v) => Math.round((v / m) * 100)).join(', ')}>{H.map((v, i) => <i key={i} style={{ height: `${Math.max(2, (v / m) * 100)}%` }}><span>{i + 1}</span></i>)}</div><p className="sm">Each bar is a sine wave, 1, 2, 3… times as fast as the note. Together they make this tone.</p></section> }
const NAME = { zero: 'Crosses zero', max: 'High point', min: 'Low point', bend: 'Changes bend', break: 'Break' } as const
/** name the selected formula so that other lines can use it */
function named(): string | null { const s = get(), it = lead(); if (!it || it.g.kind !== 'explicit') return null; if (it.g.name) return it.g.name; const used = items.map((i) => i.g.name), n = ['f', 'g', 'h', 'p', 'q'].find((k) => !used.includes(k)); if (!n) return null; const rhs = it.line.src.replace(/^\s*y\s*=(?!=)/, ''); set({ lines: s.lines.map((l) => (l.id === it.line.id ? { ...l, src: `${n}(x) = ${rhs.trim()}` } : l)) }); return n }
export function Info() {
  useSync(); const { title, say } = useApp(), it = lead(); if (!it?.b) return <aside className="info panel" data-in="r"><h2>Nothing on the board yet</h2><p>Type a formula below, draw a curve, or pick something from the Library.</p></aside>
  const { g, rep } = it, goTo = (x: number) => { const w = get().view, u = Math.min(0.9999, Math.max(0, (x - w.x0) / (w.x1 - w.x0))); if (get().playing) stop(); player.scrub(u); setTimeout(() => player.scrub(null), 650) }
  let slope = ''; try { if (g.kind === 'explicit') slope = g.slope ? tex(g.slope) : g.body ? tex(simplify(deriv(g.body, 'x'))) : '' } catch { slope = '' } if (slope.length > 220) slope = ''
  const spots = rep?.spots.filter((s) => s.type !== 'bend') ?? [], add = (f: (n: string) => string, inst: Inst) => { const n = named(); if (n && addLine(f(n), inst) !== undefined) { set({ sel: it.line.id }); play(0) } else if (!n) toast('Too many named graphs') }
  return <aside className="info panel" data-in="r" aria-label="About this graph"><h2>{title || KIND_NAME[g.kind]}</h2>{say && <p>{say}</p>}<Live />
    {g.kind === 'explicit' && <section><h3>Slope</h3>{slope && <div className="tx"><Tex t={"y' = " + slope} /></div>}<div className="btns"><Btn onClick={() => add((n) => `y = ${n}'(x)`, 'flute')}><Icon n="ear" s={18} />Hear the slope</Btn><Btn onClick={() => add((n) => `y = int(${n}(t), t, 0, x)`, 'choir')}><Icon n="ear" s={18} />Hear the area</Btn></div></section>}
    {spots.length > 0 && <section><h3>Places to listen</h3><div className="spots">{spots.slice(0, 14).map((s, i) => <button key={i} onClick={() => goTo(s.x)}><i className={s.type} />{NAME[s.type]}<span>{s.type === 'zero' || s.type === 'break' ? `x = ${f3(s.x)}` : `(${f3(s.x)}, ${f3(s.y)})`}</span></button>)}</div>{spots.length > 14 && <p className="sm">and {spots.length - 14} more</p>}</section>}
    {rep && rep.lo <= rep.hi && <section><h3>On this board</h3><dl><dt>Lowest</dt><dd>{isFinite(rep.lo) ? f3(rep.lo) : 'no limit'}</dd><dt>Highest</dt><dd>{isFinite(rep.hi) ? f3(rep.hi) : 'no limit'}</dd>{isFinite(rep.area) && <><dt>Area</dt><dd>{f3(rep.area)}</dd><dt>Average</dt><dd>{f3(rep.mean)}</dd></>}{rep.period > 0 && <><dt>Repeats every</dt><dd>{f3(rep.period)}</dd></>}{rep.even && <><dt>Symmetry</dt><dd>{rep.even === 'even' ? 'mirror (even)' : 'half turn (odd)'}</dd></>}</dl></section>}
    <Bars />
  </aside>
}
export function Zoomers() { return <div className="zoomers"><Btn kind="ic" label="Zoom in" onClick={() => zoom(0.7)}><Icon n="plus" /></Btn><Btn kind="ic" label="Zoom out" onClick={() => zoom(1.4)}><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M5 12h14" /></svg></Btn></div> }
