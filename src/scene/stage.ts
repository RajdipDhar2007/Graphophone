/** The instrument: a walnut and brass graph board with a keyboard for its pitch axis, a needle, a scope, a level meter and a horn. */
import * as THREE from 'three'
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { brass, ebony, inlay, ivory, pending, sheetMaterial, steel, tex, wireMaterial, WIRES, wood } from './materials'
import { Mirror } from './mirror'
import { trace, tube } from './wire'
import { Built, HOME, Mesh, ticks, View } from '../math/graph'

export const BW = 16, BH = 9, BY = 1.15
const FZ = 0.42 // how far the wire stands in front of the board
export type Room = 'theatre' | 'music' | 'hall' | 'fire'
export const ROOMS: Record<Room, { name: string; hdr: string; rot: number; env: number; bg: number; key: string; kI: number; board: string; tint: string; exp: number; desk: string; ink: string }> = {
  theatre: { name: 'Theatre', hdr: 'theater_01', rot: 4.71, env: 0.62, bg: 0.3, key: '#ffe8cc', kI: 3.5, board: 'flamed_black_veneer', tint: '#66808a', exp: 1.0, desk: '#4a3c38', ink: '#d9b06a' },
  music: { name: 'Music room', hdr: 'music_hall_02', rot: 0.785, env: 0.6, bg: 0.62, key: '#fff0d6', kI: 2.3, board: 'white_maple_veneer', tint: '#c2a27a', exp: 0.9, desk: '#7a5c44', ink: '#5a2f12' },
  hall: { name: 'Concert hall', hdr: 'music_hall_01', rot: 5.5, env: 0.62, bg: 0.4, key: '#ffe2b8', kI: 3.2, board: 'rosewood_veneer1', tint: '#8a5c4c', exp: 0.95, desk: '#5a3a2e', ink: '#e6b05c' },
  fire: { name: 'Fireside', hdr: 'fireplace', rot: 5.5, env: 0.95, bg: 0.8, key: '#ffb878', kI: 2.8, board: 'lacquered_cherry_wood', tint: '#a89890', exp: 1.02, desk: '#5a463a', ink: '#e0a24a' },
}
type Layer = { id: number; color: number; mute?: boolean; b?: Built; wire: THREE.Mesh; mat: ReturnType<typeof wireMaterial>; sheet?: THREE.Mesh; smat?: ReturnType<typeof sheetMaterial>; bead: THREE.Mesh; dots?: THREE.InstancedMesh; dotU: number[]; dotP: THREE.Vector3[]; dotHit: number[]; show: number; samples: Float32Array; hidden: boolean; anim?: ((u: number, k: number) => number) | null; base?: Float32Array }
export type Frame = { pos: number; on: boolean; level: number; wave: Float32Array; waveR: Float32Array; freq: Uint8Array; hits: number[]; pitch: number; arm: boolean }
export type Orb = { x: number; y: number; got: boolean; bad?: boolean }
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export class Stage {
  r: THREE.WebGLRenderer; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(27, 1, 1, 200)
  view: View = { ...HOME }; dim: 2 | 3 = 2; cube = false; depth = 0
  private comp!: EffectComposer; private ao!: GTAOPass; private bloom!: UnrealBloomPass; private fin!: ShaderPass; private mirror!: Mirror
  main = new THREE.Group(); act?: { group: THREE.Group; frame(dt: number, t: number, s: Frame): void; cam: { az: number; el: number; y: number; wide: number; tall: number } }
  layers: Layer[] = []; private key!: THREE.DirectionalLight; private spot!: THREE.PointLight; private rim!: THREE.SpotLight
  private board = new THREE.Group(); private plate!: THREE.Mesh; private boardMat!: ReturnType<typeof inlay>; private plateMat!: ReturnType<typeof inlay>; private labels = new THREE.Group(); private keysG = new THREE.Group(); keyMesh = new Map<number, { m: THREE.Mesh; press: number; glow: number; black: boolean }>(); lowKey = 48; highKey = 84
  private arm = new THREE.Group(); private rod!: THREE.Mesh; private carriage!: THREE.Group; private tip!: THREE.Mesh; private needle!: THREE.Group; private scopeC = document.createElement('canvas'); private scopeT!: THREE.CanvasTexture; private vu!: THREE.Object3D; private vuV = 0; private horn!: THREE.Group; private tubes: THREE.MeshPhysicalMaterial[] = []; private comb!: THREE.InstancedMesh; private combV = new Float32Array(48); private rings: { m: THREE.Mesh; t: number }[] = []; private orbs: THREE.Group[] = []; private ghost?: THREE.Mesh; private sparks!: THREE.Points; private sp: { p: Float32Array; v: Float32Array; l: Float32Array; c: Float32Array; i: number }
  private dust!: THREE.Points; private walnut!: THREE.MeshPhysicalMaterial; private deskM!: THREE.MeshPhysicalMaterial
  // camera: angles round a target, eased
  az = 0; el = 0.1; want = { az: 0, el: 0.1, zoom: 1 }; zoom = 1; inset = { l: 0, r: 0, t: 0, b: 0 }; private ins = { l: 0, r: 0, t: 0, b: 0 }; narrow = false; sway = true; reduced = false
  private rimK?: number; time = 0; room: Room = 'theatre'; quality: 'high' | 'low' = 'high'; lead = 0; head = v3(0, -99, 0); headOn = 0; ready = false; W = 1; H = 1; onKey?: (m: number, on: boolean) => void
  private noAO: THREE.Object3D[] = []; private back!: THREE.Mesh; private backs = new Map<string, THREE.Texture>(); private envs = new Map<string, THREE.Texture>(); private envMaps = new Map<string, THREE.Texture>()

  constructor(public canvas: HTMLCanvasElement) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }))
    r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor('#0a0807')
    this.sp = { p: new Float32Array(900), v: new Float32Array(900), l: new Float32Array(300), c: new Float32Array(900), i: 0 }
    this.build(); this.post()
  }

  /* ------------------------------------------------------------ building the instrument */
  private add(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, p: THREE.Object3D = this.main, cast = true) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; p.add(o); return o }
  private build() {
    const W0 = this.scene, S = this.main, walnut = (this.walnut = wood('walnut_veneer_02', 0.16, 0.16, { color: '#7a4a30', clearcoat: 0.9, clearcoatRoughness: 0.14 })), walnutV = wood('walnut_veneer_02', 0.16, 0.16, { color: '#7a4a30', clearcoat: 0.9, clearcoatRoughness: 0.14 }, Math.PI / 2), B = brass(), BD = brass({ roughness: 0.32, color: '#c08a3a' })
    // the room behind, photographed through an open lens
    const sky = new THREE.SphereGeometry(90, 64, 40); sky.scale(-1, 1, 1); this.back = new THREE.Mesh(sky, new THREE.ShaderMaterial({ uniforms: { t: { value: null }, k: { value: 0 } }, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; gl_FragColor=vec4(c*c*6.0*k,1.0); }' })); this.back.renderOrder = -10; this.back.position.y = 5; W0.add(this.back); W0.add(S); this.noAO.push(this.back)
    // table
    const dm = (this.deskM = wood('lacquered_cherry_wood', 7, 7, { color: '#5a4a44', clearcoat: 0.5, clearcoatRoughness: 0.2, roughness: 0.6, transparent: true, envMapIntensity: 0.3 })), desk = this.add(new THREE.CircleGeometry(60, 64), dm, 0, 0, 0, W0, false); desk.rotation.x = -Math.PI / 2; this.mirror = new Mirror(desk, dm, 1024, 1)
    // plinth
    const box = (w: number, h: number, d: number, r: number) => { const g = new RoundedBoxGeometry(w, h, d, 4, r); const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const n = g.attributes.normal, ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u.setXY(i, ax > 0.6 ? p.getZ(i) : p.getX(i), ay > 0.6 ? p.getZ(i) : p.getY(i)) } return g }
    this.add(box(23.6, 0.42, 3.6, 0.1), walnut, 0.45, 0.29, 0.35); this.add(box(23.66, 0.06, 3.66, 0.025), B, 0.45, 0.52, 0.35); this.add(box(23.8, 0.19, 3.8, 0.07), walnut, 0.45, 0.635, 0.35); this.add(box(23.4, 0.12, 3.4, 0.05), BD, 0.45, 0.06, 0.35)
    // board
    const G = this.board; S.add(G)
    this.boardMat = inlay(wood('flamed_black_veneer', 1.6, 0.9, { color: '#6d7f86', clearcoat: 0.35, clearcoatRoughness: 0.35 }), [BW, BH]) as any
    this.add(new THREE.PlaneGeometry(BW, BH), this.boardMat, 0, BY + BH / 2, 0, G, false); this.add(box(BW + 0.4, BH + 0.4, 0.2, 0.04), walnut, 0, BY + BH / 2, -0.12, G)
    const fr = 0.42
    for (const s of [-1, 1]) { this.add(box(BW + fr * 2, fr, 0.62, 0.1), walnut, 0, BY + BH / 2 + s * (BH / 2 + fr / 2), 0.08, G); this.add(box(fr, BH, 0.62, 0.1), walnutV, s * (BW / 2 + fr / 2), BY + BH / 2, 0.08, G) }
    for (const s of [-1, 1]) { this.add(new THREE.BoxGeometry(BW, 0.035, 0.05), B, 0, BY + BH / 2 + s * (BH / 2 - 0.0175), 0.03, G); this.add(new THREE.BoxGeometry(0.035, BH, 0.05), B, s * (BW / 2 - 0.0175), BY + BH / 2, 0.03, G) }
    for (const x of [-1, 1]) for (const y of [-1, 1]) { const k = this.add(new THREE.CylinderGeometry(0.13, 0.15, 0.1, 32), B, x * (BW / 2 + fr / 2), BY + BH / 2 + y * (BH / 2 + fr / 2), 0.42, G); k.rotation.x = Math.PI / 2 }
    G.add(this.labels)
    // plate for 3D graphs
    this.plateMat = inlay(wood('flamed_black_veneer', 1, 1, { color: '#6d7f86', clearcoat: 0.25, clearcoatRoughness: 0.55, roughness: 1.3 }), [10, 10]) as any
    const pl = (this.plate = this.add(box(1, 1, 1, 0.01), brass({ roughness: 0.3 }), 0, -5, 0)); const top = this.add(new THREE.PlaneGeometry(1, 1), this.plateMat, 0, 0.501, 0, pl, false); top.rotation.x = -Math.PI / 2; top.name = 'top'
    // instrument tower on the right
    const T = new THREE.Group(); T.position.set(BW / 2 + 2.28, 0.72, 0.1); S.add(T)
    this.add(box(2.9, 6.5, 1.5, 0.16), walnutV, 0, 3.27, -0.1, T); this.add(box(2.6, 6.2, 0.06, 0.03), wood('flamed_black_veneer', 0.4, 0.4, { color: '#50565a', clearcoat: 0.3 }), 0, 3.27, 0.66, T)
    // round scope
    const bez = this.add(new THREE.LatheGeometry([[1.0, 0], [1.16, 0.02], [1.2, 0.1], [1.16, 0.2], [1.04, 0.24], [0.98, 0.16], [0.97, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 96), B, 0, 4.95, 0.66, T); bez.rotation.x = Math.PI / 2
    this.scopeC.width = this.scopeC.height = 384; const c2 = this.scopeC.getContext('2d')!; c2.fillStyle = '#000'; c2.fillRect(0, 0, 384, 384); this.scopeT = new THREE.CanvasTexture(this.scopeC); this.scopeT.colorSpace = THREE.SRGBColorSpace
    const dome = new THREE.SphereGeometry(2.6, 48, 24, 0, Math.PI * 2, 0, 0.385); { const p = dome.attributes.position, u = dome.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 1.96 + 0.5, -p.getZ(i) / 1.96 + 0.5) }
    const scr = this.add(dome, new THREE.MeshPhysicalMaterial({ color: '#04110c', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, emissive: '#ffffff', emissiveMap: this.scopeT, emissiveIntensity: 2.4, envMapIntensity: 0.7 }), 0, 4.95, 0.66 - 2.41 + 0.13, T, false); scr.rotation.x = Math.PI / 2
    // level meter
    const face = document.createElement('canvas'); face.width = 512; face.height = 300; { const g = face.getContext('2d')!; const gr = g.createRadialGradient(256, 330, 40, 256, 200, 360); gr.addColorStop(0, '#fff0c4'); gr.addColorStop(1, '#e2c184'); g.fillStyle = gr; g.fillRect(0, 0, 512, 300); g.translate(256, 330); g.lineCap = 'butt'; for (let i = 0; i <= 20; i++) { const a = -0.86 + (i / 20) * 1.72, l = i % 5 ? 14 : 28; g.strokeStyle = i > 14 ? '#b3202e' : '#2a1c12'; g.lineWidth = i % 5 ? 3 : 5; g.beginPath(); g.moveTo(Math.sin(a) * 236, -Math.cos(a) * 236); g.lineTo(Math.sin(a) * (236 + l), -Math.cos(a) * (236 + l)); g.stroke() } g.lineWidth = 8; g.strokeStyle = '#b3202e'; g.beginPath(); g.arc(0, 0, 232, -Math.PI / 2 + 0.35, -Math.PI / 2 + 0.86); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#2a1c12'; g.beginPath(); g.arc(0, 0, 232, -Math.PI / 2 - 0.86, -Math.PI / 2 + 0.35); g.stroke(); g.fillStyle = '#2a1c12'; g.font = '600 40px "Josefin Sans Variable", sans-serif'; g.textAlign = 'center'; g.fillText('LEVEL', 0, -130) }
    const ft = new THREE.CanvasTexture(face); ft.colorSpace = THREE.SRGBColorSpace
    this.add(box(2.24, 1.42, 0.2, 0.08), B, 0, 2.72, 0.7, T); this.add(new THREE.PlaneGeometry(2.0, 1.18), new THREE.MeshStandardMaterial({ map: ft, emissive: '#fff', emissiveMap: ft, emissiveIntensity: 0.42, roughness: 0.6 }), 0, 2.72, 0.806, T, false)
    const nd = new THREE.Group(); nd.position.set(0, 2.0, 0.84); const nb = this.add(new THREE.BoxGeometry(0.018, 1.12, 0.012), new THREE.MeshStandardMaterial({ color: '#8c1220', roughness: 0.4 }), 0, 0.56, 0, nd); void nb; T.add(nd); this.vu = nd; this.add(box(2.0, 0.26, 0.09, 0.03), B, 0, 2.2, 0.86, T)
    this.add(new THREE.PlaneGeometry(2.0, 1.18), new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: 0.1, roughness: 0.03, clearcoat: 1, metalness: 0 }), 0, 2.72, 0.92, T, false); this.noAO.push(T.children[T.children.length - 1])
    // valves
    for (let i = 0; i < 4; i++) {
      const x = -0.93 + i * 0.62, g = new THREE.Group(); g.position.set(x, 0.5, 0.95); T.add(g); this.add(new THREE.CylinderGeometry(0.23, 0.25, 0.2, 40), ebony(), 0, 0, 0, g); this.add(new THREE.TorusGeometry(0.235, 0.018, 12, 48), B, 0, 0.1, 0, g).rotation.x = Math.PI / 2
      const f = new THREE.MeshPhysicalMaterial({ color: '#331a0a', emissive: '#ff7a1c', emissiveIntensity: 0.6, roughness: 0.5 }); this.tubes.push(f); this.add(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12), f, 0, 0.42, 0, g, false)
      const pm = new THREE.MeshStandardMaterial({ color: '#5a5550', metalness: 0.9, roughness: 0.45, side: THREE.DoubleSide }); for (const a of [0.5, Math.PI + 0.5]) this.add(new THREE.CylinderGeometry(0.11, 0.11, 0.46, 20, 1, true, a, 1.7), pm, 0, 0.42, 0, g); for (const y of [0.2, 0.66]) this.add(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 24), steel({ roughness: 0.4 }), 0, y, 0, g)
      const gl = new THREE.LatheGeometry([[0.2, 0.1], [0.215, 0.3], [0.215, 0.72], [0.19, 0.86], [0.1, 0.96], [0.035, 1.0], [0.0, 1.04]].map(([a, b]) => new THREE.Vector2(a, b)), 48); this.add(gl, new THREE.MeshPhysicalMaterial({ color: '#ffe9d0', transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.01, envMapIntensity: 2.2, side: THREE.DoubleSide, depthWrite: false }), 0, 0, 0, g, false); this.noAO.push(g.children[g.children.length - 1])
    }
    // horn
    const H = (this.horn = new THREE.Group()), prof: THREE.Vector2[] = []; for (let i = 0; i <= 56; i++) { const t = i / 56; prof.push(new THREE.Vector2(0.17 + 0.26 * t + 1.95 * t ** 5.2, t * 4.1)) }
    const hg = new THREE.LatheGeometry(prof, 144); { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / 4.1, c = Math.abs(Math.cos(a * 4.5)), k = 1 + (0.085 * (c ** 0.6) - 0.03) * t ** 3; p.setXYZ(i, x * k, y + t ** 8 * (c ** 0.7) * 0.2, z * k) } hg.computeVertexNormals() }
    const hb = brass({ roughness: 0.17, side: THREE.DoubleSide, color: '#dca650', envMapIntensity: 1.3 }); this.add(hg, hb, 0, 0, 0, H)
    this.add(new THREE.TorusGeometry(0.2, 0.05, 16, 48), B, 0, 0.02, 0, H).rotation.x = Math.PI / 2
    H.position.set(BW / 2 + 2.6, 8.35, -2.3); H.scale.setScalar(0.9); H.rotation.set(1.2, 0, -0.16); S.add(H)
    const neck = new THREE.CatmullRomCurve3([v3(BW / 2 + 2.3, 6.9, -0.5), v3(BW / 2 + 2.3, 7.7, -0.7), v3(BW / 2 + 2.45, 8.3, -1.4), v3(BW / 2 + 2.6, 8.35, -2.25)]); this.add(new THREE.TubeGeometry(neck, 40, 0.17, 24), B); this.add(new THREE.CylinderGeometry(0.34, 0.42, 0.22, 48), B, BW / 2 + 2.3, 7.3, -0.5)
    // reeds along the front: the sound split into frequencies
    const cg = new RoundedBoxGeometry(0.2, 1, 0.12, 3, 0.03); cg.translate(0, 0.5, 0); this.comb = new THREE.InstancedMesh(cg, brass({ roughness: 0.24, emissive: '#ff8a20', emissiveIntensity: 0.0 }), 48); this.comb.castShadow = this.comb.receiveShadow = true; S.add(this.comb); this.comb.setColorAt(0, new THREE.Color('#fff'))
    // pitch keyboard
    S.add(this.keysG); this.keyboard(48, 84)
    // needle
    this.arm.visible = true; S.add(this.arm); this.add(new THREE.CylinderGeometry(0.06, 0.06, BW + 0.7, 24), steel(), 0, 0, 0, this.arm).rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const p = this.add(new THREE.CylinderGeometry(0.1, 0.13, 0.62, 24), B, s * (BW / 2 + 0.22), -0.24, 0, this.arm); p.castShadow = true; this.add(new THREE.SphereGeometry(0.14, 32, 16), B, s * (BW / 2 + 0.22), 0.08, 0, this.arm) }
    this.carriage = new THREE.Group(); this.arm.add(this.carriage); this.add(box(0.5, 0.3, 0.3, 0.07), B, 0, 0, 0, this.carriage); this.add(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 24), steel(), 0, 0.2, 0, this.carriage)
    this.rod = this.add(new THREE.CylinderGeometry(0.026, 0.026, 1, 12), steel({ roughness: 0.15 }), 0, 0, 0, this.arm)
    this.needle = new THREE.Group(); S.add(this.needle); const cone = this.add(new THREE.CylinderGeometry(0.085, 0.03, 0.26, 24), B, 0, 0.3, 0, this.needle); void cone; this.add(new THREE.CylinderGeometry(0.1, 0.1, 0.09, 24), B, 0, 0.46, 0, this.needle)
    this.tip = this.add(new THREE.SphereGeometry(0.105, 32, 24), new THREE.MeshPhysicalMaterial({ color: '#ff2a3c', emissive: '#ff1830', emissiveIntensity: 2.2, roughness: 0.05, clearcoat: 1 }), 0, 0.02, 0, this.needle, false); this.spot = new THREE.PointLight('#ff9a50', 0, 7, 1.6); this.needle.add(this.spot); this.spot.position.z = 0.5
    // light
    const k = (this.key = new THREE.DirectionalLight('#ffd9a8', 3.2)); k.position.set(-9, 17, 15); k.target.position.set(0, 4.5, 0); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.03; k.shadow.radius = 5; Object.assign(k.shadow.camera, { left: -15, right: 15, top: 12, bottom: -9, near: 5, far: 50 }); W0.add(k, k.target)
    this.rim = new THREE.SpotLight('#bcd8ff', 900, 60, 0.6, 0.8, 2); this.rim.position.set(14, 15, -12); this.rim.target.position.set(4, 5, 0); W0.add(this.rim, this.rim.target)
    // rings, sparks, dust
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: '#ffb050', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; S.add(m); this.rings.push({ m, t: 9 }) }
    const dot = document.createElement('canvas'); dot.width = dot.height = 64; { const g = dot.getContext('2d')!, q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.35, 'rgba(255,255,255,.6)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64) } const dt = new THREE.CanvasTexture(dot)
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sp.p.fill(-99), 3)); sg.setAttribute('color', new THREE.BufferAttribute(this.sp.c, 3)); this.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.13, map: dt, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.sparks.frustumCulled = false; W0.add(this.sparks)
    const dp = new Float32Array(360); for (let i = 0; i < 120; i++) dp.set([(Math.random() - 0.5) * 26, Math.random() * 13, Math.random() * 7 - 1], i * 3); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.05, map: dt, color: '#ffdcae', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); W0.add(this.dust)
    this.setView(this.view, 2)
  }
  /** a real keyboard turned on its side: every key sits at the height of its own pitch */
  keyboard(low: number, high: number) {
    this.lowKey = low; this.highKey = high; this.keysG.clear(); this.keyMesh.clear()
    const row = BH / (high - low), W: Record<number, [number, number]> = { 0: [-0.5, 1], 2: [1, 3], 4: [3, 4.5], 5: [4.5, 6], 7: [6, 8], 9: [8, 10], 11: [10, 11.5] }, I = ivory(), E = ebony(), y = (s: number) => BY + (s - low) * row, x0 = -BW / 2 - 0.5
    const geo = new Map<string, THREE.BufferGeometry>(), g = (w: number, h: number, d: number) => { const k = `${w.toFixed(3)}|${h.toFixed(3)}`; if (!geo.has(k)) { const b = new RoundedBoxGeometry(w, h, d, 3, Math.min(0.045, h * 0.22)); b.translate(-w / 2, 0, 0); geo.set(k, b) } return geo.get(k)! }
    for (let m = low; m <= high; m++) {
      const pc = ((m % 12) + 12) % 12, blk = !(pc in W); let a: number, b: number
      if (blk) { a = m - 0.33; b = m + 0.33 } else { const o = m - pc; a = Math.max(low - 0.5, o + W[pc][0]); b = Math.min(high + 0.5, o + W[pc][1]) }
      const h = (b - a) * row - (blk ? 0 : 0.022), mt = (blk ? E : I).clone(); mt.emissive = new THREE.Color('#ff9a30'); mt.emissiveIntensity = 0
      const k = new THREE.Mesh(g(blk ? 1.2 : 1.95, h, blk ? 0.34 : 0.3), mt); k.position.set(x0 - (blk ? 0.02 : 0), y((a + b) / 2), blk ? 0.38 : 0.2); k.castShadow = k.receiveShadow = true; k.userData.midi = m; this.keysG.add(k); this.keyMesh.set(m, { m: k, press: 0, glow: 0, black: blk })
    }
    const B = brass(), h = BH + row + 0.3, cy = BY + BH / 2; const bk = new THREE.Mesh(new RoundedBoxGeometry(2.3, h, 0.3, 3, 0.06), this.walnut); bk.position.set(x0 - 0.98, cy, -0.14); bk.castShadow = bk.receiveShadow = true; this.keysG.add(bk)
    const st = new THREE.Mesh(new RoundedBoxGeometry(0.12, h, 0.6, 3, 0.04), B); st.position.set(x0 - 2.06, cy, 0.05); st.castShadow = true; this.keysG.add(st)
  }
  private post() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(this.r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam))
    this.ao = new GTAOPass(this.scene, this.cam, 4, 4); this.ao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 10 }); this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.4, rings: 2, samples: 10 }); { const a = this.ao as any, run = a.render.bind(a); a._normalMaterial && (a._normalMaterial.side = THREE.DoubleSide); a.normalMaterial && (a.normalMaterial.side = THREE.DoubleSide); a.render = (...q: unknown[]) => { this.noAO.forEach((o) => (o.visible = false)); run(...q); this.noAO.forEach((o) => (o.visible = true)) } } this.comp.addPass(this.ao)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.65, 1.0); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass())
    this.fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv; void main(){ vec4 c=texture2D(tDiffuse,vUv); vec2 d=vUv-0.5; c.rgb*=1.0-dot(d,d)*0.85; float l=dot(c.rgb,vec3(0.2126,0.7152,0.0722)); c.rgb=mix(vec3(l),c.rgb,0.82)*vec3(0.985,1.0,1.03); float n=fract(sin(dot(vUv*vec2(1917.1,977.7)+uT,vec2(12.9898,78.233)))*43758.5453)-0.5; c.rgb+=n*0.018; gl_FragColor=vec4(c.rgb,1.0); }' }); this.comp.addPass(this.fin)
  }
  setQuality(q: 'high' | 'low') { this.quality = q; this.ao.enabled = q === 'high'; this.key.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024); this.key.shadow.map?.dispose(); (this.key.shadow as any).map = null; this.resize(this.W, this.H) }
  resize(w: number, h: number) { this.W = w; this.H = h; const d = Math.min(devicePixelRatio || 1, this.quality === 'high' ? 1.75 : 1); this.r.setPixelRatio(d); this.r.setSize(w, h, false); this.comp.setPixelRatio(d); this.comp.setSize(w, h); this.mirror.rt.setSize(this.quality === 'high' ? 1024 : 512, Math.round((this.quality === 'high' ? 1024 : 512) * h / w)) }
  async setRoom(id: Room) {
    this.room = id; const R = ROOMS[id]
    if (!this.envs.has(id)) { const t = await new RGBELoader().loadAsync(import.meta.env.BASE_URL + 'hdr/' + R.hdr + '.hdr'); t.mapping = THREE.EquirectangularReflectionMapping; const p = new THREE.PMREMGenerator(this.r); const bk = await new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + 'hdr/' + R.hdr + '.webp'); bk.colorSpace = THREE.NoColorSpace; bk.wrapS = THREE.RepeatWrapping; this.backs.set(id, bk); this.envs.set(id, t); this.envMaps.set(id, p.fromEquirectangular(t).texture); p.dispose() }
    if (this.room !== id) return
    const S = this.scene; S.environment = this.envMaps.get(id)!; S.environmentIntensity = R.env; S.environmentRotation.y = R.rot; { const u = (this.back.material as THREE.ShaderMaterial).uniforms; u.t.value = this.backs.get(id); u.k.value = R.bg; this.back.rotation.y = R.rot } this.key.color.set(R.key); this.key.intensity = R.kI; this.r.toneMappingExposure = R.exp
    for (const m of [this.boardMat, this.plateMat]) { m.map = tex(R.board + '_diff', true, m.map!.repeat.x, m.map!.repeat.y); m.roughnessMap = tex(R.board + '_rough', false, m.map!.repeat.x, m.map!.repeat.y); m.normalMap = tex(R.board + '_nor', false, m.map!.repeat.x, m.map!.repeat.y); m.color.set(R.tint); m.u.uInk.value.set(R.ink); m.u.uMetal.value = id === 'music' ? 0 : 1; m.needsUpdate = true }
    this.numCache.clear(); this.setView(this.view, this.dim, this.cube)
    this.deskM.color.set(R.desk); await Promise.all(pending); this.ready = true
  }

  /* ------------------------------------------------------------ graph units <-> scene */
  map = (p: [number, number, number]): [number, number, number] => {
    const w = this.view
    if (this.dim === 2) return [((p[0] - w.x0) / (w.x1 - w.x0) - 0.5) * BW, BY + ((p[1] - w.y0) / (w.y1 - w.y0)) * BH, FZ]
    const h = this.half; return [((p[0] - w.x0) / (w.x1 - w.x0) - 0.5) * 2 * h, BY + ((p[2] - w.z0) / (w.z1 - w.z0)) * BH, (0.5 - (p[1] - w.y0) / (w.y1 - w.y0)) * 2 * h]
  }
  inside = (p: [number, number, number]) => { const e = 1e-4, x = this.dim === 2 ? BW / 2 : this.half; return p[0] >= -x - e && p[0] <= x + e && p[1] >= BY - e && p[1] <= BY + BH + e && (this.dim === 2 || (p[2] >= -x - e && p[2] <= x + e)) }
  get half() { return this.cube ? BH / 2 : 5.6 }
  setView(w: View, dim: 2 | 3, cube = false) {
    this.view = { ...w }; this.dim = dim; this.cube = cube; const st = (a: number, b: number, n: number) => { const t = ticks(a, b, n); return t.length > 1 ? t[1] - t[0] : b - a }
    const sx = st(w.x0, w.x1, dim === 2 ? 16 : 10), sy = st(w.y0, w.y1, dim === 2 ? 9 : 10)
    this.boardMat.u.uX.value.set(w.x0, w.x1, sx, 0); this.boardMat.u.uY.value.set(dim === 2 ? w.y0 : w.z0, dim === 2 ? w.y1 : w.z1, dim === 2 ? sy : st(w.z0, w.z1, 9), 0); this.plateMat.u.uX.value.set(w.x0, w.x1, sx, 0); this.plateMat.u.uY.value.set(w.y0, w.y1, sy, 0)
    const h = this.half * 2; this.plate.scale.set(h + 0.12, 0.16, h + 0.12); this.numbers(sx, dim === 2 ? sy : 0)
  }
  private numCache = new Map<string, THREE.MeshPhysicalMaterial>()
  private numbers(sx: number, sy: number) {
    this.labels.children.forEach((c) => ((c as THREE.Mesh).geometry as THREE.BufferGeometry).dispose()); this.labels.clear(); if (this.dim === 3) return
    const w = this.view, mk = (v: number, x: number, y: number, right = false) => {
      const s = v === 0 ? '0' : Math.abs(v) >= 1e5 || Math.abs(v) < 1e-3 ? v.toExponential(0).replace('e', '·10^').replace('+', '') : String(+v.toPrecision(6)).replace('-', '−'); let m = this.numCache.get(s)
      if (!m) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.font = '500 46px "Figtree Variable", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, 35); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; m = brass({ alphaMap: t, map: null, transparent: true, roughness: 0.35, color: ROOMS[this.room].ink, metalness: this.room === 'music' ? 0 : 1, emissive: ROOMS[this.room].ink, emissiveIntensity: this.room === 'music' ? 0 : 0.34, depthWrite: false }); if (this.numCache.size > 400) this.numCache.clear(); this.numCache.set(s, m) }
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.34), m); o.position.set(x + (right ? -0.36 : 0), y, 0.012); o.receiveShadow = true; this.labels.add(o)
    }
    const Y = (v: number) => BY + ((v - w.y0) / (w.y1 - w.y0)) * BH, X = (v: number) => ((v - w.x0) / (w.x1 - w.x0) - 0.5) * BW, ay = clamp(Y(0), BY + 0.42, BY + BH - 0.1) - 0.21, ax = clamp(X(0), -BW / 2 + 0.75, BW / 2 - 0.2)
    const nx = Math.round((w.x1 - w.x0) / sx) > 12 ? 2 : 1
    for (const v of ticks(w.x0, w.x1, (w.x1 - w.x0) / sx)) { const k = Math.round(v / sx); if (k % nx === 0 && Math.abs(v) > sx * 0.1 && Math.abs(X(v)) < BW / 2 - 0.3) mk(v, X(v) + 0.3, ay) }
    for (const v of ticks(w.y0, w.y1, (w.y1 - w.y0) / sy)) if (Y(v) > BY + 0.2 && Y(v) < BY + BH - 0.15 && (Math.abs(v) > sy * 0.1)) mk(v, ax, Y(v) + 0.17, true)
  }

  /* ------------------------------------------------------------ graphs */
  setLayers(list: { id: number; color: number; b: Built; notes?: number[]; hidden?: boolean; mute?: boolean }[], grow: number[] = []) {
    const keep = new Set(list.map((l) => l.id)); this.layers = this.layers.filter((l) => { if (keep.has(l.id)) return true; this.main.remove(l.wire, l.bead); l.wire.geometry.dispose(); if (l.sheet) { this.main.remove(l.sheet); l.sheet.geometry.dispose() } if (l.dots) this.main.remove(l.dots); return false })
    for (const d of list) {
      let l = this.layers.find((q) => q.id === d.id)
      if (!l || l.color !== d.color) { if (l) { this.main.remove(l.wire, l.bead); if (l.sheet) this.main.remove(l.sheet); if (l.dots) this.main.remove(l.dots); this.layers = this.layers.filter((q) => q !== l) } const mat = wireMaterial(d.color), wire = new THREE.Mesh(new THREE.BufferGeometry(), mat); wire.castShadow = wire.receiveShadow = true; wire.frustumCulled = false; const bead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 32, 20), new THREE.MeshPhysicalMaterial({ color: WIRES[d.color % 6].c, emissive: WIRES[d.color % 6].glow, emissiveIntensity: 1.6, roughness: 0.1, clearcoat: 1 })); bead.visible = false; this.main.add(wire, bead); l = { id: d.id, color: d.color, wire, mat, bead, dotU: [], dotP: [], dotHit: [], show: 0, samples: new Float32Array(0), hidden: false }; this.layers.push(l) }
      l.b = d.b; l.hidden = !!d.hidden; l.mute = !!d.mute; l.mat.color.set(WIRES[d.color % 6].c).multiplyScalar(l.mute ? 0.22 : 1); l.mat.envMapIntensity = l.mute ? 0.5 : 1.5; l.anim = null; if (grow.includes(d.id)) l.show = 0
      const surf = !!d.b.mesh, st = trace(d.b, this.map, this.inside, surf ? 900 : 1300); tube(st, surf ? 0.03 : 0.075, l.wire.geometry); l.base = undefined; l.wire.visible = !l.hidden
      // coarse copy for hit tests
      const N = 700, s = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const u = (i + 0.5) / N, p = this.map(d.b.at(u)), ok = this.inside(p); s.set(ok ? [p[0], p[1], p[2], u] : [NaN, NaN, NaN, u], i * 4) } l.samples = s
      if (l.sheet) { this.main.remove(l.sheet); l.sheet.geometry.dispose(); l.sheet = undefined }
      if (surf) { const m = d.b.mesh!(), g = this.sheetGeo(m); l.smat ??= sheetMaterial(d.color); l.smat.color.setScalar(l.mute ? 0.25 : 1); l.sheet = new THREE.Mesh(g, l.smat); l.sheet.castShadow = l.sheet.receiveShadow = true; l.sheet.frustumCulled = false; l.sheet.visible = !l.hidden; l.smat.u.uRange.value.set(BY + (g.userData.lo ?? 0), BY + (g.userData.hi ?? 9)); this.main.add(l.sheet) }
      if (l.dots) { this.main.remove(l.dots); l.dots.dispose(); l.dots = undefined } l.dotU = []; l.dotP = []; l.dotHit = []
      const us = d.b.steps ? Array.from({ length: d.b.steps }, (_, i) => (i + 0.5) / d.b.steps!) : d.notes
      if (us?.length) {
        us.forEach((u) => { const p = this.map(d.b.at(u)); if (this.inside(p)) { l!.dotU.push(d.b.steps ? u - 0.5 / d.b.steps : u); l!.dotP.push(v3(...p)); l!.dotHit.push(9) } }); const R = d.b.steps ? clamp(4.2 / d.b.steps, 0.05, 0.17) : 0.15
        l.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.9, roughness: 0.16, clearcoat: 1 }), Math.max(1, l.dotP.length)); l.dots.count = l.dotP.length; l.dots.castShadow = true; l.dots.frustumCulled = false; l.dots.visible = !l.hidden; this.main.add(l.dots)
        if (d.b.steps) { const g = new THREE.BufferGeometry(); const stems = l.dotP.map((p, i) => { const y0 = this.map([this.view.x0, clamp(0, this.view.y0, this.view.y1), 0])[1]; return { p: [p.x, y0, p.z, p.x, p.y, p.z], u: [l!.dotU[i], l!.dotU[i]] } }).filter((s) => Math.abs(s.p[1] - s.p[4]) > 0.02); tube(stems, 0.024, g); l.wire.geometry.dispose(); l.wire.geometry = g }
      }
    }
  }
  private sheetGeo(m: Mesh) {
    const g = new THREE.BufferGeometry(), n = m.pos.length / 3, p = new Float32Array(n * 3); let lo = 99, hi = -99
    for (let i = 0; i < n; i++) { const q = this.map([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]); q[1] = clamp(q[1], BY - 0.02, BY + BH); p.set(q, i * 3); if (isFinite(q[1])) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]) } else p.set([0, BY, 0], i * 3) }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeVertexNormals(); g.userData = { lo: lo - BY, hi: Math.max(hi, lo + 0.01) - BY }; return g
  }
  /** let a wire swing like a real string: f(u, time) gives its height in graph units */
  swing(id: number, f: ((u: number, t: number) => number) | null) { const l = this.layers.find((q) => q.id === id); if (l) { if (!f && l.base) { (l.wire.geometry.attributes.position as THREE.BufferAttribute).copyArray(l.base).needsUpdate = true } l.anim = f } }
  private swingNow(l: Layer) {
    const g = l.wire.geometry, p = g.attributes.position as THREE.BufferAttribute, a = p.array as Float32Array, u = g.attributes.aU.array as Float32Array; l.base ??= a.slice(); let lu = NaN, dy = 0; const w = this.view, k = BH / (this.dim === 2 ? w.y1 - w.y0 : w.z1 - w.z0)
    for (let i = 0; i < u.length; i++) { if (u[i] !== lu) { lu = u[i]; const y = l.b!.at(Math.min(lu, 1 - 1e-9))[this.dim === 2 ? 1 : 2]; dy = (l.anim!(lu, this.time) - y) * k; if (!isFinite(dy)) dy = 0 } a[i * 3 + 1] = l.base[i * 3 + 1] + dy } p.needsUpdate = true
  }
  setGhost(b: Built | null, color = '#ffffff') { if (this.ghost) { this.main.remove(this.ghost); this.ghost.geometry.dispose(); this.ghost = undefined } if (!b) return; const g = tube(trace(b, this.map, this.inside), 0.11); this.ghost = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 0.34, roughness: 0.1, metalness: 0, emissive: color, emissiveIntensity: 0.25, depthWrite: false })); this.ghost.frustumCulled = false; this.ghost.position.z = -0.12; this.main.add(this.ghost) }
  private orbG = new THREE.SphereGeometry(0.27, 40, 28); private orbM = new THREE.MeshPhysicalMaterial({ color: '#ffd37a', metalness: 0.2, roughness: 0.05, clearcoat: 1, emissive: '#ff9c20', emissiveIntensity: 0.9 }); private badM = new THREE.MeshPhysicalMaterial({ color: '#2a0a10', metalness: 0.6, roughness: 0.25, clearcoat: 1, emissive: '#c0102a', emissiveIntensity: 0.55 })
  setOrbs(list: Orb[]) {
    while (this.orbs.length > list.length) this.main.remove(this.orbs.pop()!)
    list.forEach((o, i) => { let g = this.orbs[i]; if (!g) { g = new THREE.Group(); const s = new THREE.Mesh(this.orbG, this.orbM); s.castShadow = true; const t = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.022, 12, 64), brass()); t.castShadow = true; g.add(s, t); this.main.add(g); this.orbs[i] = g; g.userData.k = 1 } const p = this.map([o.x, o.y, 0]); g.position.set(...p); (g.children[0] as THREE.Mesh).material = o.bad ? this.badM : this.orbM; if (o.got && !g.userData.got) { this.burst(g.position, o.bad ? '#ff3040' : '#ffc050', 26); this.ring(g.position, o.bad ? '#ff3040' : '#ffd080') } g.userData.got = o.got })
  }

  /* ------------------------------------------------------------ little events */
  burst(p: THREE.Vector3, c = '#ffb050', n = 8, sp = 3.2) { if (this.reduced) return; const s = this.sp, C = new THREE.Color(c); for (let k = 0; k < n; k++) { const i = (s.i = (s.i + 1) % 300), a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); s.p.set([p.x, p.y, p.z + 0.1], i * 3); s.v.set([Math.cos(a) * v, Math.sin(a) * v + 1.4, (Math.random() - 0.2) * v * 0.7], i * 3); s.l[i] = 0.5 + Math.random() * 0.6; s.c.set([C.r * 3, C.g * 3, C.b * 3], i * 3) } }
  ring(p: THREE.Vector3, c = '#ffb050') { const r = this.rings.reduce((a, b) => (b.t > a.t ? b : a)); r.t = 0; r.m.visible = true; r.m.position.set(p.x, p.y, this.dim === 2 ? 0.06 : p.z); (r.m.material as THREE.MeshBasicMaterial).color.set(c) }
  celebrate() { for (let i = 0; i < 9; i++) setTimeout(() => this.burst(v3((Math.random() - 0.5) * 14, BY + 2 + Math.random() * 6, 1), WIRES[i % 6].glow, 30, 5), i * 90) }
  pressKey(m: number, v = 1) { const k = this.keyMesh.get(Math.round(m)); if (k) { k.press = Math.max(k.press, v); k.glow = 1 } }

  /* ------------------------------------------------------------ pointer */
  private ray = new THREE.Raycaster(); private ndc(x: number, y: number) { return new THREE.Vector2((x / this.W) * 2 - 1, 1 - (y / this.H) * 2) }
  hitKey(x: number, y: number): number | null { this.ray.setFromCamera(this.ndc(x, y), this.cam); const h = this.ray.intersectObjects(this.keysG.children, false)[0]; return h?.object.userData.midi ?? null }
  /** nearest point of a graph on screen */
  near(x: number, y: number, max = 26, id?: number): { id: number; u: number; d: number; sx: number; sy: number } | null { let best: any = null; const p = v3(); for (const l of this.layers) { if (l.hidden || (id !== undefined && l.id !== id)) continue; const s = l.samples; for (let i = 0; i < s.length; i += 4) { if (s[i] !== s[i]) continue; p.set(s[i], s[i + 1], s[i + 2]).project(this.cam); const sx = (p.x * 0.5 + 0.5) * this.W, sy = (0.5 - p.y * 0.5) * this.H, d = Math.hypot(sx - x, sy - y); if (d < max && (!best || d < best.d)) best = { id: l.id, u: s[i + 3], d, sx, sy } } } return best }
  /** where the pointer touches the board, in graph units */
  toGraph(x: number, y: number): [number, number] | null { this.ray.setFromCamera(this.ndc(x, y), this.cam); const q = this.ray.ray.intersectPlane(new THREE.Plane(v3(0, 0, 1), -FZ), v3()); if (!q) return null; const w = this.view; return [w.x0 + (q.x / BW + 0.5) * (w.x1 - w.x0), w.y0 + ((q.y - BY) / BH) * (w.y1 - w.y0)] }
  toScreen(p: [number, number, number]): [number, number] { const q = v3(...this.map(p)).project(this.cam); return [(q.x * 0.5 + 0.5) * this.W, (0.5 - q.y * 0.5) * this.H] }
  setAct(a?: Stage['act']) { if (this.act) this.scene.remove(this.act.group); this.act = a; if (a) this.scene.add(a.group); this.home() }
  orbit(dx: number, dy: number) { const L = this.dim === 2 && !this.act ? 0.95 : 9; this.want.az = clamp(this.want.az - dx * 0.005, -L, L); this.want.el = clamp(this.want.el + dy * 0.004, 0.02, this.dim === 2 && !this.act ? 0.95 : 1.42) }
  home() { this.want = this.act ? { az: this.act.cam.az, el: this.act.cam.el, zoom: 1 } : this.dim === 2 ? { az: 0, el: 0.085, zoom: 1 } : { az: -0.55, el: 0.42, zoom: 1 } }

  /* ------------------------------------------------------------ every frame */
  frame(dt: number, s: Frame) {
    this.time += dt; const t = this.time, e = (k: number) => 1 - Math.exp(-dt * k), d3 = this.dim === 3
    this.main.visible = !this.act; this.dust.visible = !this.act; this.rimK ??= this.rim.intensity; this.rim.intensity = this.rimK * (this.act ? 0.12 : 1); if (this.act) this.act.frame(dt, t, s)
    this.depth += ((d3 ? 1 : 0) - this.depth) * e(4)
    this.board.position.z = -6.4 * this.depth; this.plate.position.y = BY - 0.09 - (1 - this.depth) * 3; this.plate.visible = this.depth > 0.03; this.boardMat.u.uOn.value = 1 - this.depth * 0.45
    const lead = this.layers.find((l) => l.id === this.lead) ?? this.layers[0]
    this.headOn += ((s.on ? 1 : 0) - this.headOn) * e(s.on ? 14 : 5)
    for (const l of this.layers) {
      l.show = Math.min(1.001, l.show + dt * 1.15); const q = l.show * l.show * (3 - 2 * Math.min(1, l.show)); l.mat.u.uShow.value = l.show >= 1 ? 2 : q; { const g = l.wire.geometry; if (g.index) { if (l.show >= 1) g.setDrawRange(0, Infinity); else { const a = g.attributes.aU.array; let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < q) lo = m + 1; else hi = m } g.setDrawRange(0, Math.max(0, Math.floor((lo / a.length) * g.index.count / 3) * 3)) } } } if (l.smat) l.smat.u.uShow.value = l.show >= 1 ? 2 : q
      l.mat.u.uTime.value = t; l.mat.u.uHead.value = s.pos; l.mat.u.uHot.value = l.mute ? 0 : this.headOn; l.mat.u.uAmp.value = this.reduced || l.mute ? 0 : this.headOn * (0.25 + Math.min(1, s.level * 2.4))
      if (l.anim) this.swingNow(l)
      const p = l.b && !l.hidden ? this.map(l.anim ? (([x, y, z]) => (d3 ? [x, y, l.anim!(s.pos, t)] : [x, l.anim!(s.pos, t), z]) as [number, number, number])(l.b.at(Math.min(s.pos, 1 - 1e-9))) : l.b.at(Math.min(s.pos, 1 - 1e-9))) : ([NaN, NaN, NaN] as [number, number, number]), ok = isFinite(p[0]) && this.inside(p)
      l.bead.visible = ok && !l.mute && this.headOn > 0.02 && (l !== lead || !s.arm); if (ok) l.bead.position.set(...p); l.bead.scale.setScalar(this.headOn)
      if (l === lead) { if (ok) this.head.lerp(v3(...p), this.head.y < -50 ? 1 : 1 - Math.exp(-dt * 60)); (l as any).ok = ok; if (l.smat) { l.smat.u.uHeadP.value.copy(this.head); l.smat.u.uTime.value = t; l.smat.u.uAmp.value = this.reduced || l.mute ? 0 : this.headOn * (0.2 + s.level * 1.6) } } else if (l.smat) { l.smat.u.uAmp.value = 0 }
      if (l.dots) { const M = new THREE.Matrix4(), C = new THREE.Color(), W = new THREE.Color(WIRES[l.color % 6].c).multiplyScalar(l.mute ? 0.22 : 1); l.dotP.forEach((q, i) => { l.dotHit[i] += dt; const h = l.dotHit[i], k = h < 1.2 ? 1 + 0.75 * Math.exp(-h * 6) * Math.cos(h * 26) : 1, vis = l.show >= 1 || l.dotU[i] < l.mat.u.uShow.value ? 1 : 0; M.makeScale(k * vis, k * vis, k * vis).setPosition(q); l.dots!.setMatrixAt(i, M); C.copy(W).multiplyScalar(1 + 5 * Math.exp(-h * 4)); l.dots!.setColorAt(i, C) }); l.dots.instanceMatrix.needsUpdate = true; if (l.dots.instanceColor) l.dots.instanceColor.needsUpdate = true
        if (s.on && !l.mute) { const lp = (l as any).lp ?? 0; l.dotU.forEach((u, i) => { if ((u >= lp && u < s.pos) || (s.pos < lp && (u >= lp || u < s.pos))) { l.dotHit[i] = 0; this.ring(l.dotP[i], WIRES[l.color % 6].glow); this.burst(l.dotP[i], WIRES[l.color % 6].glow, 5, 1.8) } }) } (l as any).lp = s.pos }
    }
    // needle
    const ok = lead && (lead as any).ok, H = this.head; this.arm.position.set(0, BY + BH + 0.62, FZ + 0.42); this.arm.position.y += this.depth * 1.2; const show2 = s.arm && this.head.y > -50
    this.arm.visible = s.arm && !d3; this.needle.visible = show2; if (show2) { const lift = ok ? 0 : 0.35; this.needle.position.set(H.x, H.y, H.z); this.needle.rotation.set(d3 ? 0.25 : 0.95, 0, 0); this.needle.children.forEach((c, i) => { if (i < 3) c.position.y = [0.3, 0.46, 0.02][i] + lift }); this.carriage.position.x = clamp(H.x, -BW / 2 + 0.2, BW / 2 - 0.2); const y0 = this.arm.position.y, y1 = H.y + 0.24, z0 = this.arm.position.z, z1 = H.z + 0.36; this.rod.position.set(H.x, (y1 - y0) / 2, (z1 - z0) / 2); this.rod.scale.y = Math.max(0.01, Math.hypot(y0 - y1, z0 - z1)); this.rod.rotation.x = Math.atan2(z0 - z1, y0 - y1)
      ;(this.tip.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 1.2 + this.headOn * (2.2 + s.level * 8); this.spot.intensity = this.headOn * (6 + s.level * 46); if (lead) this.spot.color.set(WIRES[lead.color % 6].glow); if (s.on && ok && Math.random() < dt * 26 * (0.3 + s.level * 2)) this.burst(H, WIRES[lead!.color % 6].glow, 1, 1.4) }
    const P = this.boardMat.u.uPulse.value; P.set(H.x / BW + 0.5, (H.y - BY) / BH, t, d3 ? 0 : this.headOn * Math.min(1, s.level * 3)); this.mirror.u.uAt.value.set(H.x, 1.5); this.mirror.u.uTime.value = t; this.mirror.u.uRip.value += ((this.reduced ? 0 : Math.min(1, s.level * 2.2)) - this.mirror.u.uRip.value) * e(6)
    // keys
    for (const h of s.hits) this.pressKey(h); if (s.on && isFinite(s.pitch)) this.pressKey(s.pitch, 0.9)
    for (const [m, k] of this.keyMesh) { const hold = s.on && Math.round(s.pitch) === m; k.press += ((hold ? 1 : 0) - k.press) * e(hold ? 30 : 9); k.glow += ((hold ? 1 : 0) - k.glow) * e(hold ? 30 : 5); k.m.rotation.y = -k.press * (k.black ? 0.05 : 0.055); k.m.position.z = (k.black ? 0.38 : 0.2) - k.press * 0.05; (k.m.material as THREE.MeshPhysicalMaterial).emissiveIntensity = k.glow * (k.black ? 0.8 : 0.55) }
    // scope
    { const g = this.scopeC.getContext('2d')!, n = 384; g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(0,6,3,.3)'; g.fillRect(0, 0, n, n); g.strokeStyle = 'rgba(60,150,100,.10)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 8; i++) { g.moveTo((i * n) / 8, 0); g.lineTo((i * n) / 8, n); g.moveTo(0, (i * n) / 8); g.lineTo(n, (i * n) / 8) } g.stroke(); g.globalCompositeOperation = 'lighter'; const L = s.wave, R = s.waveR; let df = 0, sm = 0; for (let i = 0; i < L.length; i += 4) { df += Math.abs(L[i] - R[i]); sm += Math.abs(L[i]) + Math.abs(R[i]) } const xy = sm > 0.5 && df > sm * 0.42; let pk = 0.05; for (let i = 0; i < L.length; i += 2) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); const k = (n * 0.36) / Math.max(pk, 0.12)
      g.beginPath(); if (xy) { for (let i = 0; i < 1400; i++) { const x = n / 2 + L[i] * k, y = n / 2 - R[i] * k; i ? g.lineTo(x, y) : g.moveTo(x, y) } } else { let o = 0; for (let i = 1; i < 900; i++) if (L[i - 1] < 0 && L[i] >= 0) { o = i; break } for (let i = 0; i < 1000; i++) { const x = (i / 1000) * n, y = n / 2 - (L[o + i] ?? 0) * k * 0.85; i ? g.lineTo(x, y) : g.moveTo(x, y) } }
      g.strokeStyle = 'rgba(40,255,150,.22)'; g.lineWidth = 8; g.stroke(); g.strokeStyle = 'rgba(150,255,205,.95)'; g.lineWidth = 2.4; g.stroke(); this.scopeT.needsUpdate = true }
    this.vuV += (clamp(s.level * 3.1, 0, 1.08) - this.vuV) * e(s.level * 3.1 > this.vuV ? 13 : 5); this.vu.rotation.z = 0.86 - this.vuV * 1.6
    this.tubes.forEach((m, i) => { const b = s.freq[[3, 12, 40, 120][i]] / 255; m.emissiveIntensity += (0.9 + b * 7 + Math.sin(t * 9 + i) * 0.05 - m.emissiveIntensity) * e(9) })
    { const M = new THREE.Matrix4(), C = new THREE.Color(); for (let i = 0; i < 48; i++) { const f = 40 * 2 ** (i / 5.6), b = Math.round((f / 24000) * s.freq.length), v = Math.max(0, ((s.freq[Math.min(s.freq.length - 1, b)] / 255) - 0.18) * 1.3); this.combV[i] += (v - this.combV[i]) * e(v > this.combV[i] ? 24 : 7); const h = (0.1 + this.combV[i] * 1.15) * (1 - this.depth * 0.93); M.makeScale(1, h, 1).setPosition(-11 + i * 0.452 + 0.82, 0.73, 1.92); this.comb.setMatrixAt(i, M); C.setRGB(1 + this.combV[i] * 1.6, 1 + this.combV[i] * 0.7, 1); this.comb.setColorAt(i, C) } this.comb.instanceMatrix.needsUpdate = true; this.comb.instanceColor!.needsUpdate = true }
    this.horn.scale.setScalar(0.9 + (this.reduced ? 0 : (s.freq[4] / 255) * 0.022))
    for (const r of this.rings) if (r.m.visible) { r.t += dt; r.m.scale.setScalar(0.15 + r.t * 2.6); (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 - r.t * 1.2); if (r.t > 0.65) r.m.visible = false }
    this.orbs.forEach((g, i) => { g.userData.k += ((g.userData.got ? 0 : 1) - g.userData.k) * e(10); g.visible = g.userData.k > 0.02; g.scale.setScalar(g.userData.k); g.children[1].rotation.set(t * 1.3 + i, t * 0.9 + i * 2, 0); g.position.z = FZ + Math.sin(t * 2 + i) * 0.03 })
    { const q = this.sp; for (let i = 0; i < 300; i++) if (q.l[i] > 0) { q.l[i] -= dt; q.v[i * 3 + 1] -= 7 * dt; for (let k = 0; k < 3; k++) q.p[i * 3 + k] += q.v[i * 3 + k] * dt; const f = Math.max(0, 1 - dt * 2.2); q.c[i * 3] *= f; q.c[i * 3 + 1] *= f * 0.99; q.c[i * 3 + 2] *= f * 0.97; if (q.l[i] <= 0) q.p[i * 3 + 1] = -99 } this.sparks.geometry.attributes.position.needsUpdate = true; this.sparks.geometry.attributes.color.needsUpdate = true }
    { const a = this.dust.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < 120; i++) { let y = a.getY(i) + dt * 0.05 * (1 + (i % 5) * 0.3); if (y > 13) y = 0; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.06) } a.needsUpdate = true }
    this.camera(dt); if (this.quality === 'high' || Math.round(t * 60) % 2 === 0) this.mirror.update(this.r, this.scene, this.cam); this.fin.uniforms.uT.value = (t * 7.13) % 10; this.comp.render(dt)
  }
  private camera(dt: number) {
    const e = 1 - Math.exp(-dt * 5), w = this.want, c = this.cam; this.az += (w.az - this.az) * e; this.el += (w.el - this.el) * e; this.zoom += (w.zoom - this.zoom) * e; for (const k of ['l', 'r', 't', 'b'] as const) this.ins[k] += (this.inset[k] - this.ins[k]) * (1 - Math.exp(-dt * 7))
    const I = this.ins, fw = Math.max(120, this.W - I.l - I.r), fh = Math.max(120, this.H - I.t - I.b), asp = this.W / this.H; c.aspect = asp
    // fit the instrument into the part of the screen that no panel covers
    this.narrow = fw / fh < 1.5; const nw = this.narrow, A = this.act?.cam, d3 = this.depth > 0.5 && !A, wide = A ? A.wide : nw ? (d3 ? 15.5 : 20.4) : 23.9, tall = A ? A.tall : nw ? (d3 ? 12.5 : 10.8) : 12.7, tx = A ? 0 : nw ? (d3 ? 0 : -1.35) : 0.35, ty = A ? A.y : nw ? (d3 ? 5.2 : BY + BH / 2 + 0.1) : 5.75
    const tn = Math.tan(((c.fov / 2) * Math.PI) / 180), need = Math.max((tall / 2) / (tn * (fh / this.H)), (wide / 2) / (tn * asp * (fw / this.W))) / this.zoom, sw = this.sway && !this.reduced ? 1 : 0, az = this.az + Math.sin(this.time * 0.17) * 0.018 * sw, el = this.el + Math.sin(this.time * 0.23) * 0.008 * sw, D = need + (d3 ? 2.5 : 0.8)
    c.position.set(tx + Math.sin(az) * Math.cos(el) * D, ty + Math.sin(el) * D, Math.cos(az) * Math.cos(el) * D); c.position.y = Math.max(0.6, c.position.y); c.near = Math.max(1, D - 30); c.far = D + 160; c.lookAt(tx, ty, 0); c.setViewOffset(this.W, this.H, (I.r - I.l) / 2, (I.b - I.t) / 2, this.W, this.H); c.updateProjectionMatrix(); c.updateMatrixWorld()
  }
  shot(): Promise<Blob | null> { this.comp.render(0); return new Promise((r) => this.canvas.toBlob(r, 'image/png')) }
}
