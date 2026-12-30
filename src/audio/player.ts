/** The bridge to the audio thread: starts it on the first tap, sends it work, and knows exactly where the playhead is. */
import url from './worklet.ts?worker&url'
import type { Inst, Live, TrackData } from './dsp'

export class Player {
  ctx?: AudioContext; node?: AudioWorkletNode; private starting?: Promise<void>; private wait: unknown[][] = []
  st = { pos: 0, at: 0, playing: false, scrub: false }; dur = 4; loop = true; hits: number[] = []; onEnd?: () => void; onLoop?: () => void
  L = new Float32Array(2048); R = new Float32Array(2048); F = new Uint8Array(1024); private aL?: AnalyserNode; private aR?: AnalyserNode; private aF?: AnalyserNode; out?: GainNode; level = 0
  get live() { return this.ctx?.state === 'running' && !!this.node }
  start(): Promise<void> {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return this.starting! }
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
    return (this.starting = (async () => {
      void c.resume(); await c.audioWorklet.addModule(url)
      const n = (this.node = new AudioWorkletNode(c, 'graphophone', { numberOfInputs: 0, outputChannelCount: [2] }))
      const s = c.createChannelSplitter(2), mk = (z: number) => { const a = c.createAnalyser(); a.fftSize = z; a.smoothingTimeConstant = 0.72; return a }
      this.aL = mk(2048); this.aR = mk(2048); this.aF = mk(2048); this.out = c.createGain(); n.connect(this.out); this.out.connect(c.destination); this.out.connect(this.aF); this.out.connect(s); s.connect(this.aL, 0); s.connect(this.aR, 1)
      n.port.onmessage = ({ data: d }) => { if (d.hit.length) this.hits.push(...d.hit); const was = this.st; if (d.playing && was.playing && d.pos < was.pos - 0.4) this.onLoop?.(); this.st = { pos: d.pos, at: d.at, playing: d.playing, scrub: d.scrub }; if (d.ended) this.onEnd?.() }
      for (const m of this.wait) n.port.postMessage(m); this.wait = []
    })())
  }
  send(...m: unknown[]) { if (this.node) this.node.port.postMessage(m); else { if (m[0] === 'tracks' || m[0] === 'set') this.wait = this.wait.filter((q) => q[0] !== m[0] || (m[0] === 'set' && Object.keys(q[1] as object).some((k) => !(k in (m[1] as object))))); if (m[0] !== 'live' && m[0] !== 'sfx') this.wait.push(m) } }
  tracks(t: TrackData[]) { this.send('tracks', t) }
  set(o: Record<string, unknown>) { if (typeof o.dur === 'number') this.dur = o.dur; if (typeof o.loop === 'boolean') this.loop = o.loop; this.send('set', o) }
  /** what is being heard right now, allowing for the delay between the audio thread and the speakers */
  pos(): number {
    const { st, ctx } = this; if (!ctx || !st.playing || st.scrub) return st.pos
    const late = Math.min(0.25, (ctx.outputLatency || ctx.baseLatency || 0)); let p = st.pos + (ctx.currentTime - st.at - late) / this.dur
    if (this.loop) p -= Math.floor(p); return Math.min(1, Math.max(0, p))
  }
  read() { if (!this.aL) { this.level = 0; return } this.aL.getFloatTimeDomainData(this.L); this.aR!.getFloatTimeDomainData(this.R); this.aF!.getByteFrequencyData(this.F); let e = 0; for (let i = 0; i < 2048; i += 2) e += this.L[i] ** 2 + this.R[i] ** 2; this.level = Math.sqrt(e / 2048) }
  play(from?: number) { void this.start(); this.send('play', from ?? null); this.st = { ...this.st, playing: true, pos: from ?? this.st.pos, at: this.ctx!.currentTime } }
  stop() { this.send('stop'); this.st = { ...this.st, pos: this.pos(), playing: false } }
  seek(p: number) { this.send('seek', p); this.st.pos = p; if (this.ctx) this.st.at = this.ctx.currentTime }
  scrub(p: number | null) { void this.start(); this.send('scrub', p); this.st.scrub = p != null; if (p != null) this.st.pos = p }
  voice(id: string, v: Live | null, inst?: Inst) { this.send('live', id, v, inst) }
  key(m: number, on: boolean, id?: number) { void this.start(); this.send('key', m, on, id) }
  sfx(l: { at: number; inst: Inst; m: number; v: number; p?: number }[]) { if (this.live) this.send('sfx', l) }
}
export const player = new Player()
