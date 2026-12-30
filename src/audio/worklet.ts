/** Runs the synthesiser on the audio thread and reports where the playhead is. */
import { Synth } from './dsp'
declare const sampleRate: number, currentTime: number
declare class AudioWorkletProcessor { port: MessagePort }
declare function registerProcessor(n: string, c: unknown): void
class P extends AudioWorkletProcessor {
  s = new Synth(sampleRate); k = 0
  constructor() {
    super()
    this.port.onmessage = ({ data: [op, ...a] }: MessageEvent) => {
      const s = this.s
      switch (op) {
        case 'tracks': s.setTracks(a[0]); break
        case 'play': s.play(a[0] ?? undefined); break
        case 'stop': s.stop(); break
        case 'seek': s.pos = a[0]; s.tr.forEach((t: any) => (s as any).seek1(t, a[0])); break
        case 'set': Object.assign(s, a[0]); break
        case 'scrub': if (a[0] == null) { s.scrub = false; s.tr.forEach((t: any) => { (s as any).seek1(t, s.pos); t.last = NaN }) } else { if (!s.scrub) s.pos = a[0]; s.scrub = true; s.target = a[0] } break
        case 'live': s.setLive(a[0], a[1], a[2]); break
        case 'key': s.key(a[0], a[1], a[2]); break
        case 'sfx': s.sfx(a[0]); break
        case 'quiet': s.pool.forEach((p) => p.stop()); s.live.forEach((v) => (v.a = 0)); s.keys.forEach((k) => (k.on = false)); s.queue = []
      }
      if (op !== 'live' && op !== 'set') this.tell()
    }
  }
  tell() { const s = this.s; this.port.postMessage({ pos: s.pos, at: currentTime, playing: s.playing, scrub: s.scrub, ended: s.ended, hit: s.hit }); s.ended = false; s.hit = [] }
  process(_: unknown, out: Float32Array[][]) { const [l, r] = out[0]; this.s.render(l, r ?? l, l.length); if (++this.k % 6 === 0) this.tell(); return true }
}
registerProcessor('graphophone', P)
