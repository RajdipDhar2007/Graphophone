import { useEffect, useRef, useState } from 'react'
import { boot, items, lead, openLink, bus, stage, toggle, stop } from '../engine'
import { player } from '../audio/player'
import { get, set, useApp } from '../state'
import { Btn, Icon } from './bits'
import { once } from './fx'
import { undo } from './nav'
import { hands } from './pointer'
import { Dock, Info } from './Studio'
import { Labs } from './Labs'
import { Learn } from './Learn'
import { Library } from './Library'
import { Play } from './Play'
import { Top, Welcome } from './Top'
/** keep the instrument in the part of the screen that no panel covers */
function room() { if (!stage) return; const I = { l: 0, r: 0, t: 0, b: 0 }, W = innerWidth, H = innerHeight; document.querySelectorAll<HTMLElement>('[data-in]').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return; let k = e.dataset.in as keyof typeof I; if ((k === 'l' || k === 'r') && r.width > W * 0.7) k = 'b'; if (k === 'l') I.l = Math.max(I.l, r.right); if (k === 'r') I.r = Math.max(I.r, W - r.left); if (k === 't') I.t = Math.max(I.t, r.bottom); if (k === 'b') I.b = Math.max(I.b, H - r.top) }); if (I.t + I.b > H - 130) I.b = Math.max(0, H - 130 - I.t); if (I.l + I.r > W - 200) { I.l = Math.min(I.l, W / 2 - 100); I.r = Math.min(I.r, W / 2 - 100) } stage.inset = I; const d = document.querySelector('.dock'); if (d) document.documentElement.style.setProperty('--dk', d.getBoundingClientRect().height + 'px') }
const KEY: Record<string, number> = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12 }
export function App() {
  const c = useRef<HTMLCanvasElement>(null), page = useApp((s) => s.page), ready = useApp((s) => s.ready), infoWide = useApp((s) => s.info), [infoSmall, setSmall] = useState(false), small = matchMedia('(max-width:820px)').matches, info = small ? infoSmall : infoWide, toastV = useApp((s) => s.toast), started = useApp((s) => s.started)
  useEffect(() => {
    let off = () => {}; try { off = boot(c.current!) } catch (e) { console.error(e); document.body.classList.add('nogl'); return } hands(c.current!); if (location.hash.startsWith('#g=')) { openLink(location.hash); history.replaceState(null, '', location.pathname) }
    const hash = () => { if (location.hash.startsWith('#g=')) { openLink(location.hash); set({ page: 'studio', game: null, lesson: null, lab: null }); history.replaceState(null, '', location.pathname) } }, t = setInterval(room, 160)
    const typing = (e: KeyboardEvent) => { const a = e.target as HTMLElement; return a.matches?.('input:not([type=range]), textarea, select') }, held = new Set<number>()
    const kd = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !typing(e)) { e.preventDefault(); undo(); return } if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; const g = get(), busy = g.game || g.lab
      if (e.code === 'Space' && !(e.target as HTMLElement).matches?.('button, a') && !busy) { e.preventDefault(); if (!e.repeat) toggle() } if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !(e.target as HTMLElement).matches?.('input') && !busy) { e.preventDefault(); if (g.playing) stop(); void player.start(); player.scrub(Math.min(0.9999, Math.max(0, player.st.pos + (e.code === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 0.02 : 0.005)))) }
      const k = KEY[e.code]; if (k !== undefined && !e.repeat && !g.lab) { const m = 60 + k; held.add(m); player.key(m, true, lead()?.line.id); stage?.pressKey(m) } }
    const ku = (e: KeyboardEvent) => { if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && player.st.scrub) player.scrub(null); const k = KEY[e.code]; if (k !== undefined && held.delete(60 + k)) player.key(60 + k, false) }, blur = () => { held.forEach((m) => player.key(m, false)); held.clear(); if (player.st.scrub) player.scrub(null) }
    const vis = () => { if (document.hidden && get().playing) stop() }, played = () => { const p = get().page; if (p === 'studio' || p === 'library') items.forEach((i) => i.b && !i.line.mute && (once('kinds', i.g.kind, 10), once('insts', i.line.inst, 5))) }
    addEventListener('hashchange', hash); addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur); document.addEventListener('visibilitychange', vis); bus.addEventListener('play', played);
    return () => { off(); clearInterval(t); removeEventListener('hashchange', hash); removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); document.removeEventListener('visibilitychange', vis); bus.removeEventListener('play', played) }
  }, [])
  return <><canvas ref={c} className="stage" aria-label="The instrument. Drag along the wire to play it." /><div className={'app pg-' + page + (ready ? ' ready' : '') + (started ? ' started' : '')}><Top />
    <main>{page === 'studio' && <><Welcome />{info && started && <Info />}<div className="corner"><Btn kind="ic" label={info ? 'Hide the details' : 'What am I hearing?'} on={info} onClick={() => (small ? setSmall(!info) : set({ info: !info }))}><Icon n="ear" /></Btn></div><Dock /></>}{page === 'library' && <Library />}{page === 'learn' && <Learn />}{page === 'play' && <Play />}{page === 'labs' && <Labs />}</main>
    <div className="toasts" role="status" aria-live="polite">{toastV && <div key={toastV.k} className={'toast ' + (toastV.kind ?? '')}>{toastV.kind && <Icon n="star" s={20} fill />}{toastV.t}</div>}</div></div>
    <div className={'load ' + (ready ? 'gone' : '')} aria-hidden={ready}><svg viewBox="0 0 200 60"><path d="M0 30c12-40 25-40 37 0s25 40 37 0 25-40 37 0 25 40 37 0 25-40 52-0" pathLength="100" /></svg><p>Setting up the instrument</p></div><div className="nogl-msg"><h1>This browser cannot draw in 3D</h1><p>Turn on hardware acceleration or try a recent version of Chrome, Edge, Firefox or Safari.</p></div></>
}
