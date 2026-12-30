/** Three table-top experiments that share the room, the light and the sound engine with the main instrument. */
import * as THREE from 'three'
import { brass, ebony, ivory, steel, wood, WIRES } from './materials'
import type { Frame, Stage } from './stage'
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Object3D, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o }
type Act = NonNullable<Stage['act']>
export const free = (g: THREE.Object3D) => g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const k = m.material; if (k) (Array.isArray(k) ? k : [k]).forEach((q) => q.dispose()) })

/* ---------------------------------------------------------------- sand on a singing plate */
/** pairs (n, m) of the square plate, from slow to fast */
export const PLATE = (() => { const o: { n: number; m: number; k: number }[] = []; for (let n = 1; n <= 9; n++) for (let m = 0; m < n; m++) if (n + m > 1) o.push({ n, m, k: n * n + m * m }); return o.sort((a, b) => a.k - b.k) })()
export const plateHz = (k: number) => 21 * k
export type SandCtl = { hz: number; drive: number; mode: { n: number; m: number }; near: number }
export function sand(ctl: SandCtl, low = false): Act {
  const G = new THREE.Group(), S = 9, TOP = 2.6, N = low ? 14000 : 30000, H = S / 2
  mesh(new THREE.CylinderGeometry(0.34, 0.5, 2.3, 48), brass(), G, 0, 1.25, 0); mesh(new THREE.CylinderGeometry(1.7, 1.95, 0.3, 72), wood('walnut_veneer_02', 1, 1), G, 0, 0.15, 0); mesh(new THREE.TorusGeometry(1.72, 0.05, 14, 90).rotateX(Math.PI / 2), brass(), G, 0, 0.31, 0)
  const sh = new THREE.Shape(); { const r = 0.18; sh.moveTo(-H + r, -H); sh.lineTo(H - r, -H); sh.quadraticCurveTo(H, -H, H, -H + r); sh.lineTo(H, H - r); sh.quadraticCurveTo(H, H, H - r, H); sh.lineTo(-H + r, H); sh.quadraticCurveTo(-H, H, -H, H - r); sh.lineTo(-H, -H + r); sh.quadraticCurveTo(-H, -H, -H + r, -H) }
  const plate = mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3 }).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#2a2521', metalness: 0.85, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 0.7 }), G, 0, TOP - 0.115, 0)
  mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 32), brass(), G, 0, TOP + 0.06, 0)
  const grain = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0145, 0), new THREE.MeshStandardMaterial({ color: '#f3e2bd', roughness: 0.85 }), N); grain.castShadow = false; grain.receiveShadow = true; grain.frustumCulled = false; G.add(grain)
  const X = new Float32Array(N), Z = new Float32Array(N), Y = new Float32Array(N), V = new Float32Array(N), C = new THREE.Color(); for (let i = 0; i < N; i++) { X[i] = Math.random() * 2 - 1; Z[i] = Math.random() * 2 - 1; C.setHSL(0.1 + Math.random() * 0.03, 0.5, 0.62 + Math.random() * 0.25); grain.setColorAt(i, C) }
  const M = grain.instanceMatrix.array as Float32Array; for (let i = 0; i < N; i++) { const s = 0.7 + Math.random() * 0.7; M[i * 16] = M[i * 16 + 5] = M[i * 16 + 10] = s; M[i * 16 + 15] = 1 }
  // table of cosines, so that thirty thousand grains stay cheap
  const T = 2048, cs = Array.from({ length: 10 }, (_, n) => Float32Array.from({ length: T + 2 }, (_, i) => Math.cos(n * Math.PI * (i / T))))
  return {
    group: G, cam: { az: -0.35, el: 0.72, y: 2.3, wide: 13.5, tall: 10 },
    frame(dt, t) {
      let best = PLATE[0], bd = 1e9; for (const q of PLATE) { const d = Math.abs(plateHz(q.k) / ctl.hz - 1); if (d < bd) { bd = d; best = q } } ctl.mode = best; ctl.near = Math.exp(-((bd / 0.022) ** 2))
      const { n, m } = best, a = cs[n], b = cs[m], sg = (n + m) % 2 ? 1 : -1, w = ctl.drive * (0.12 + 0.88 * ctl.near), st = Math.min(1, dt * 60) * 0.15 * w
      for (let i = 0; i < N; i++) {
        if (w > 0.01) { const px = (X[i] * 0.5 + 0.5) * T, pz = (Z[i] * 0.5 + 0.5) * T, ix = px | 0, iz = pz | 0, A = Math.abs(a[ix] * b[iz] + sg * b[ix] * a[iz]), q = st * A; if (Y[i] <= 0) { X[i] += (Math.random() - 0.5) * q; Z[i] += (Math.random() - 0.5) * q; if (A * w > 0.25 && Math.random() < 0.2) V[i] = (0.4 + Math.random()) * A * w * 1.5 } else { X[i] += (Math.random() - 0.5) * q * 0.4; Z[i] += (Math.random() - 0.5) * q * 0.4 } if (X[i] > 0.99) X[i] = 1.98 - X[i]; if (X[i] < -0.99) X[i] = -1.98 - X[i]; if (Z[i] > 0.99) Z[i] = 1.98 - Z[i]; if (Z[i] < -0.99) Z[i] = -1.98 - Z[i] }
        if (V[i] || Y[i] > 0) { V[i] -= 9 * dt; Y[i] += V[i] * dt; if (Y[i] <= 0) { Y[i] = 0; V[i] = 0 } } const o = i * 16; M[o + 12] = X[i] * H; M[o + 13] = TOP + 0.02 + Y[i]; M[o + 14] = Z[i] * H
      }
      grain.instanceMatrix.needsUpdate = true; plate.position.y = TOP - 0.115 + Math.sin(t * 120) * 0.006 * w
    },
  }
}
/* ---------------------------------------------------------------- wheels on wheels */
export interface WheelCtl { terms: { f: number; r: number; p: number }[]; speed: number; shape: [number, number][]; u: number }
/** Fourier terms of a closed shape, biggest first */
export function terms(pts: [number, number][], n = 201): WheelCtl['terms'] {
  const N = pts.length, o: WheelCtl['terms'] = []; for (let k = -(n >> 1); k <= n >> 1; k++) { let a = 0, b = 0; pts.forEach(([x, y], i) => { const w = (-2 * Math.PI * k * i) / N, c = Math.cos(w), s = Math.sin(w); a += x * c - y * s; b += x * s + y * c }); if (k) o.push({ f: k, r: Math.hypot(a, b) / N, p: Math.atan2(b, a) }) }
  return o.sort((a, b) => b.r - a.r)
}
export function wheels(ctl: WheelCtl): Act {
  const G = new THREE.Group(), CY = 5.6, board = mesh(new THREE.BoxGeometry(15.4, 9.6, 0.3), wood('flamed_black_veneer', 1, 1, { color: '#6d7f86' }), G, 0, CY, -0.5); void board
  for (const [w, h, x, y] of [[15.9, 0.28, 0, 4.9], [15.9, 0.28, 0, -4.9], [0.28, 10.08, 7.8, 0], [0.28, 10.08, -7.8, 0]]) mesh(new THREE.BoxGeometry(w, h, 0.5), wood('walnut_veneer_02', w > h ? 2 : 0.2, 0.2, { color: '#8d5a3e' }), G, x, CY + y, -0.42)
  const RING = 60, rings: THREE.Mesh[] = [], spokes: THREE.Mesh[] = [], tg = new THREE.TorusGeometry(1, 0.022, 10, 96), sg = new THREE.CylinderGeometry(1, 1, 1, 12).rotateZ(Math.PI / 2).translate(0.5, 0, 0), mats = [brass(), brass({ color: '#b9793c' }), steel()]
  for (let i = 0; i < RING; i++) { rings.push(mesh(tg, mats[i % 3], G)); spokes.push(mesh(sg, mats[i % 3], G)) } const pin = mesh(new THREE.SphereGeometry(0.13, 28, 18), new THREE.MeshPhysicalMaterial({ color: '#e2334f', emissive: '#ff2545', emissiveIntensity: 1.8, roughness: 0.1, clearcoat: 1 }), G)
  // the line it leaves behind: a ribbon tube that is redrawn whole
  const K = 700, RS = 6, pos = new Float32Array((K + 1) * RS * 3), nor = new Float32Array((K + 1) * RS * 3), idx: number[] = []; for (let i = 0; i < K; i++) for (let j = 0; j < RS; j++) { const a = i * RS + j, b = i * RS + ((j + 1) % RS); idx.push(a, b, a + RS, b, b + RS, a + RS) } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(idx)
  const line = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: WIRES[0].c, metalness: 0.8, roughness: 0.2, clearcoat: 1, emissive: '#ff9a20', emissiveIntensity: 0.55, side: THREE.DoubleSide })); line.frustumCulled = false; line.castShadow = true; G.add(line)
  const at = (u: number, n: number) => { let x = 0, y = 0; for (let i = 0; i < n; i++) { const q = ctl.terms[i], w = 2 * Math.PI * q.f * u + q.p; x += q.r * Math.cos(w); y += q.r * Math.sin(w) } return [x, y] as const }; let key = '', path: Float32Array = new Float32Array(0)
  return {
    group: G, cam: { az: -0.16, el: 0.06, y: CY, wide: 17.5, tall: 11.4 },
    frame(dt, _t, s: Frame) {
      const n = Math.min(ctl.terms.length, ctl.shown ?? 10); ctl.u = (ctl.u + dt * ctl.speed) % 1; void s
      const k = n + '|' + ctl.terms.length + '|' + (ctl.terms[0]?.r ?? 0) + '|' + (ctl.terms[1]?.p ?? 0)
      if (k !== key) { key = k; path = new Float32Array((K + 1) * 2); for (let i = 0; i <= K; i++) { const [x, y] = at(i / K, n); path[i * 2] = x; path[i * 2 + 1] = y } for (let i = 0; i <= K; i++) { const a = ((i - 1 + K) % K) * 2, b = ((i + 1) % K) * 2, dx = path[b] - path[a], dy = path[b + 1] - path[a + 1], l = Math.hypot(dx, dy) || 1; for (let j = 0; j < RS; j++) { const w = (j / RS) * 2 * Math.PI, c = Math.cos(w), z = Math.sin(w), o = (i * RS + j) * 3, nx = (-dy / l) * c, ny = (dx / l) * c; nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = z; pos[o] = path[i * 2] + nx * 0.055; pos[o + 1] = CY + path[i * 2 + 1] + ny * 0.055; pos[o + 2] = -0.18 + z * 0.055 } } geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true }
      geo.setDrawRange(0, Math.floor(ctl.u * K) * RS * 6); let x = 0, y = 0
      for (let i = 0; i < RING; i++) { const on = i < n && ctl.terms[i].r > 0.012; rings[i].visible = spokes[i].visible = on; if (i >= n) continue; const q = ctl.terms[i], w = 2 * Math.PI * q.f * ctl.u + q.p, z = 0.12 + Math.min(1, i * 0.05); if (on) { rings[i].position.set(x, CY + y, z); rings[i].scale.set(q.r, q.r, Math.min(1.6, 0.6 + q.r)); spokes[i].position.set(x, CY + y, z); spokes[i].rotation.z = w; const th = 0.02 + Math.min(0.035, q.r * 0.02); spokes[i].scale.set(q.r, th, th) } x += q.r * Math.cos(w); y += q.r * Math.sin(w) } for (let i = RING; i < n; i++) { const q = ctl.terms[i], w = 2 * Math.PI * q.f * ctl.u + q.p; x += q.r * Math.cos(w); y += q.r * Math.sin(w) } pin.position.set(x, CY + y, 0.05)
    },
  }
}
export interface WheelCtl { shown?: number }
/* ---------------------------------------------------------------- two pendulums and a pen */
export type PenCtl = { a: number; b: number; detune: number; phase: number; t: number; run: boolean; turn: boolean }
export const DECAY = 26
export function penAt(c: PenCtl, t: number, R = 3.3): [number, number] { const w = 1.15, e = Math.exp(-t / DECAY), s = Math.max(1, Math.min(c.a, c.b)), x = Math.sin((w * c.a * t) / s) * e, y = Math.sin((w * (c.b + c.detune) * t) / s + c.phase) * e, r = c.turn ? t * 0.02 : 0; return [R * (x * Math.cos(r) - y * Math.sin(r)), R * (x * Math.sin(r) + y * Math.cos(r))] }
export function pendulums(ctl: PenCtl): Act {
  const G = new THREE.Group(), TOP = 4.6; const top = wood('walnut_veneer_02', 2, 1.4, { color: '#94624a' }); mesh(new THREE.BoxGeometry(13.6, 0.34, 9.4), top, G, 0, TOP - 0.42, 0); for (const [x, z] of [[-6.3, -4.2], [6.3, -4.2], [-6.3, 4.2], [6.3, 4.2]]) mesh(new THREE.CylinderGeometry(0.2, 0.13, 4.1, 32), brass(), G, x, 2.05, z)
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const g = cv.getContext('2d')!, blank = document.createElement('canvas'); blank.width = blank.height = 2048; { const q = blank.getContext('2d')!, im = q.createImageData(2048, 2048), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 9; d[i] = 239 + n; d[i + 1] = 228 + n; d[i + 2] = 204 + n; d[i + 3] = 255 } q.putImageData(im, 0, 0) } const paper = () => g.drawImage(blank, 0, 0); paper(); const T = new THREE.CanvasTexture(cv); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 8
  mesh(new THREE.CylinderGeometry(4.15, 4.2, 0.14, 128), ebony(), G, 0, TOP - 0.18, 0); const sheet = mesh(new THREE.CircleGeometry(4, 128).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T, roughness: 0.92 }), G, 0, TOP - 0.1, 0); sheet.castShadow = false; mesh(new THREE.TorusGeometry(4.08, 0.06, 14, 160).rotateX(Math.PI / 2), brass(), G, 0, TOP - 0.1, 0)
  const pend = (x: number, z: number, ax: 'x' | 'z') => { const p = new THREE.Group(); p.position.set(x, TOP, z); mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 20), steel(), p, 0, -0.9, 0); mesh(new THREE.SphereGeometry(0.17, 24, 16), brass(), p, 0, 1.7, 0); const w = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 56), brass(), p, 0, -2.9, 0); mesh(new THREE.TorusGeometry(0.62, 0.05, 12, 60).rotateX(Math.PI / 2), brass({ color: '#b9793c' }), p, 0, -2.7, 0); void w; mesh(new THREE.BoxGeometry(ax === 'x' ? 0.3 : 1.1, 0.2, ax === 'x' ? 1.1 : 0.3), ebony(), G, x, TOP - 0.16, z); G.add(p); return p }
  const P1 = pend(-5.6, 0, 'x'), P2 = pend(0, -4.4, 'z'); P2.position.z = -4.45
  const armM = brass(), arm1 = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 16).rotateZ(Math.PI / 2), armM, G), arm2 = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 16).rotateZ(Math.PI / 2), armM, G), pen = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.9, 28), ivory(), pen, 0, 0.75, 0); mesh(new THREE.ConeGeometry(0.1, 0.32, 28).rotateX(Math.PI), brass(), pen, 0, 0.15, 0); mesh(new THREE.TorusGeometry(0.11, 0.03, 10, 30).rotateX(Math.PI / 2), brass(), pen, 0, 0.6, 0); G.add(pen)
  const link = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => { m.position.copy(a).lerp(b, 0.5); m.scale.x = a.distanceTo(b); m.rotation.set(0, -Math.atan2(b.z - a.z, b.x - a.x), 0) }, px = (v: number) => 1024 + (v / 4) * 1024; let last = -1
  return {
    group: G, cam: { az: -0.42, el: 0.82, y: 3.7, wide: 18.5, tall: 13 },
    frame(dt) {
      if (ctl.t < last || last < 0) { paper(); T.needsUpdate = true; last = 0 } const was = ctl.t; if (ctl.run && ctl.t < DECAY * 3.2) ctl.t += dt * 2.6; const e = ctl.t
      if (e > was) { g.strokeStyle = 'rgba(16,28,70,.85)'; g.lineWidth = 5.5; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); const n = Math.max(2, Math.ceil((e - was) * 60)); for (let i = 0; i <= n; i++) { const [x, z] = penAt(ctl, was + ((e - was) * i) / n); i ? g.lineTo(px(x), px(z)) : g.moveTo(px(x), px(z)) } g.stroke(); T.needsUpdate = true } last = e
      const [x, z] = penAt(ctl, e); pen.position.set(x, TOP - 0.1, z); P1.rotation.z = -Math.asin(x / 14); P2.rotation.x = Math.asin(z / 14); const h = TOP + 0.52; link(arm1, v3(-5.6 + x * 0.12, h, 0), v3(x, h, z)); link(arm2, v3(0, h, -4.45 + z * 0.12), v3(x, h, z))
    },
  }
}
