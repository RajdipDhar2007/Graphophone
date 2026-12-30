import { useEffect, useState } from 'react'
import { load, play } from '../engine'
import { LESSONS } from '../data/lessons'
import { get, set, useApp, useProg } from '../state'
import { Btn, Icon } from './bits'
import { fx, once } from './fx'
import { clean } from './nav'
import { PlayButton, Seek, Sliders } from './Studio'
import { drawing, Thumb } from './Library'
export function Learn() {
  const id = useApp((s) => s.lesson), done = useProg((s) => s.lessons), l = LESSONS.find((q) => q.id === id)
  if (l) return <Lesson key={l.id} l={l} />
  return <aside className="side panel" data-in="l" aria-label="Lessons"><header><h1>Learn</h1><p>{done.length} of {LESSONS.length} finished. Each takes a few minutes, and you do most of it by ear.</p></header>
    <ol className="cards lessons">{LESSONS.map((q) => <li key={q.id}><button className="card" onClick={() => { fx.tap(); set({ lesson: q.id }) }}><Thumb d={drawing(q.steps[0].set!, 'l-' + q.id)} /><span><b>{q.t}{done.includes(q.id) && <Icon n="check" s={15} />}</b><small>{q.sub}. {q.mins} minutes.</small></span></button></li>)}</ol></aside>
}
function Lesson({ l }: { l: (typeof LESSONS)[number] }) {
  const [i, setI] = useState(0), [ok, setOk] = useState(false), [wrong, setWrong] = useState<number[]>([]), [task, setTask] = useState(false), [end, setEnd] = useState(false), s = l.steps[i]
  useEffect(() => { setWrong([]); setTask(!s.task); setOk(!s.ask); if (s.set) load(s.set, !!s.go) }, [i]) // eslint-disable-line
  useEffect(() => { if (!s.task || task) return; const t = setInterval(() => { if (s.task!.ok(get())) { setTask(true); fx.good() } }, 160); return () => clearInterval(t) }, [i, task]) // eslint-disable-line
  const can = ok && task, next = () => { if (i < l.steps.length - 1) setI(i + 1); else { setEnd(true); once('lessons', l.id, 40); fx.win() } }, n = LESSONS[LESSONS.indexOf(l) + 1]
  return <><aside className="side lesson panel" data-in="l" aria-live="polite"><header><button className="back" onClick={() => { clean(); set({ lesson: null }) }}><Icon n="back" s={18} />Lessons</button><div className="prog" role="progressbar" aria-valuemin={0} aria-valuemax={l.steps.length} aria-valuenow={end ? l.steps.length : i}><i style={{ width: `${((end ? l.steps.length : i) / l.steps.length) * 100}%` }} /></div></header>
    {end ? <div className="step"><h1>{l.t}: finished</h1><p>You can hear it now. The graph stays on the board if you want to change it.</p><div className="btns">{n && <Btn kind="gold" onClick={() => { set({ lesson: n.id }) }}>Next: {n.t}</Btn>}<Btn onClick={() => { clean(); set({ lesson: null }) }}>All lessons</Btn></div></div>
      : <div className="step" key={i}><h1>{s.h}</h1><p>{s.p}</p>{s.set && <Btn onClick={() => play(0)}><Icon n="ear" s={18} />Hear it again</Btn>}
        {s.task && <div className={'task ' + (task ? 'ok' : '')}><Icon n={task ? 'check' : 'next'} s={18} />{s.task.t}</div>}
        {s.ask && <fieldset className="ask"><legend>{s.ask.q}</legend>{s.ask.o.map((o, k) => <button key={o} disabled={ok || wrong.includes(k)} className={ok && k === s.ask!.a ? 'ok' : wrong.includes(k) ? 'no' : ''} onClick={() => { if (k === s.ask!.a) { setOk(true); fx.good() } else { setWrong([...wrong, k]); fx.bad() } }}>{o}</button>)}{ok ? <p className="why">{s.ask.why}</p> : wrong.length > 0 && <p className="why">Not that one. Listen again and have another go.</p>}</fieldset>}
        <div className="btns foot">{i > 0 && <Btn onClick={() => setI(i - 1)}>Back</Btn>}<Btn kind="gold" disabled={!can} onClick={next}>{i < l.steps.length - 1 ? 'Continue' : 'Finish'}</Btn></div></div>}</aside>
    <div className="dock slim" data-in="b"><Sliders /><div className="panel main thin"><div className="bar"><PlayButton /><Seek /></div></div></div></>
}
