import { create } from 'zustand'
import type { Beat, Inst } from './audio/dsp'
import type { Mode } from './audio/score'
import type { View } from './math/graph'
import { HOME } from './math/graph'
import type { Room } from './scene/stage'

export type Line = { id: number; src: string; color: number; inst: Inst; gain: number; mute: boolean; points?: [number, number][] }
export type Param = { v: number; lo: number; hi: number; run?: boolean }
export type Page = 'studio' | 'play' | 'learn' | 'library' | 'labs'
export type Sound = { mode: Mode; scale: string; key: number; low: number; high: number; steps: number; dur: number; loop: boolean; beat: Beat; pad: boolean; root: number; rate: number; marks: boolean }
export type Song = { t: string; at: number; d: Shared }
export type Shared = { l: { s: string; i: Inst; c: number; g?: number; m?: 1; p?: [number, number][] }[]; w?: Partial<View>; s: Partial<Sound>; p?: Record<string, [number, number, number]>; r?: Room }
export type State = {
  lines: Line[]; sel: number; P: Record<string, Param>; view: View; sound: Sound; page: Page; room: Room; quality: 'auto' | 'high' | 'low'; volume: number; reverb: number; ui: boolean; playing: boolean
  info: boolean; keypad: boolean; draw: boolean; title: string; say: string; songs: Song[]; calm: boolean; clicks: boolean; seen: string[]; toast: { t: string; k: number; kind?: string } | null; ready: boolean; started: boolean; game: string | null; lesson: string | null; lab: string | null; bare: boolean
}
export const SOUND: Sound = { mode: 'melody', scale: 'penta', key: 0, low: 48, high: 84, steps: 16, dur: 6, loop: true, beat: 'off', pad: false, root: 45, rate: 1, marks: false }
const load = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem('graphophone.' + k); return v ? { ...(d as object), ...JSON.parse(v) } as T : d } catch { return d } }
const kept = load<{ songs: Song[]; room: Room; volume: number; reverb: number; quality: State['quality']; calm: boolean; clicks: boolean; seen: string[]; info: boolean }>('prefs', { songs: [], room: 'theatre', volume: 0.8, reverb: 0.24, quality: 'auto', calm: false, clicks: true, seen: [], info: true })
export const useApp = create<State>(() => ({
  lines: [{ id: 1, src: '3sin(x)cos(x/3)', color: 0, inst: 'harp', gain: 0.9, mute: false }], sel: 1, P: {}, view: { ...HOME }, sound: { ...SOUND }, page: 'studio', ui: true, playing: false, keypad: false, draw: false, title: '', say: '', toast: null, ready: false, started: false, game: null, lesson: null, lab: null, bare: false, ...kept,
}))
export const get = useApp.getState, set = useApp.setState
let nextId = 10
export const newId = () => ++nextId
let tk = 0
export const toast = (t: string, kind?: string) => { const k = ++tk; set({ toast: { t, k, kind } }); setTimeout(() => { if (get().toast?.k === k) set({ toast: null }) }, kind ? 4200 : 2800) }
useApp.subscribe((s, o) => { if (s.songs !== o.songs || s.room !== o.room || s.volume !== o.volume || s.reverb !== o.reverb || s.quality !== o.quality || s.calm !== o.calm || s.clicks !== o.clicks || s.seen !== o.seen || s.info !== o.info) try { localStorage.setItem('graphophone.prefs', JSON.stringify({ songs: s.songs, room: s.room, volume: s.volume, reverb: s.reverb, quality: s.quality, calm: s.calm, clicks: s.clicks, seen: s.seen, info: s.info })) } catch { /* storage is off; the app still works */ } })

/* ---------------------------------------------------------------- progress: points, days in a row, badges */
export type Progress = { xp: number; day: string; days: number; best: number; heard: string[]; lessons: string[]; stars: Record<string, number>; badges: string[]; record: Record<string, number>; daily: string; dailyDone: string[]; kinds: string[]; insts: string[] }
export const useProg = create<Progress>(() => load<Progress>('progress', { xp: 0, day: '', days: 0, best: 0, heard: [], lessons: [], stars: {}, badges: [], record: {}, daily: '', dailyDone: [], kinds: [], insts: [] }))
useProg.subscribe((s) => { try { localStorage.setItem('graphophone.progress', JSON.stringify(s)) } catch { /* fine */ } })
export const RANKS = ['Listener', 'Hummer', 'Tuner', 'Plucker', 'Player', 'Arranger', 'Composer', 'Conductor', 'Virtuoso', 'Maestro']
export const need = (l: number) => 60 * l + 20 * l * l
export function level(xp: number) { let l = 0; while (xp >= need(l + 1)) l++; return { l: l + 1, at: xp - need(l), of: need(l + 1) - need(l), rank: RANKS[Math.min(RANKS.length - 1, Math.floor(l / 2))] } }
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
