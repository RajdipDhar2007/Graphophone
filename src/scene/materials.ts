/** Metals, woods and lacquers, and the small shader changes that make a wire ring and a board carry a brass grid. */
import * as THREE from 'three'
const url = (p: string) => import.meta.env.BASE_URL + p
const loader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()
export const pending: Promise<unknown>[] = []
export function tex(name: string, srgb: boolean, sx = 1, sy = 1, rot = 0): THREE.Texture {
  const k = `${name}|${sx}|${sy}|${rot}`; let t = cache.get(k)
  if (!t) { pending.push(new Promise((r) => { t = loader.load(url('tex/' + name + '.webp'), r, undefined, r) })); t!.wrapS = t!.wrapT = THREE.RepeatWrapping; t!.repeat.set(sx, sy); t!.rotation = rot; t!.anisotropy = 8; if (srgb) t!.colorSpace = THREE.SRGBColorSpace; cache.set(k, t!) }
  return t!
}
export type Opt = Partial<THREE.MeshPhysicalMaterialParameters>
export const wood = (n: string, sx = 1, sy = 1, o: Opt = {}, rot = 0) => new THREE.MeshPhysicalMaterial({ map: tex(n + '_diff', true, sx, sy, rot), roughnessMap: tex(n + '_rough', false, sx, sy, rot), normalMap: tex(n + '_nor', false, sx, sy, rot), clearcoat: 0.6, clearcoatRoughness: 0.22, ...o })
export const brass = (o: Opt = {}) => new THREE.MeshPhysicalMaterial({ color: '#d9a349', metalness: 1, roughness: 0.2, ...o })
export const steel = (o: Opt = {}) => new THREE.MeshPhysicalMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.22, ...o })
export const ivory = (o: Opt = {}) => new THREE.MeshPhysicalMaterial({ color: '#efe6d2', roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12, ...o })
export const ebony = (o: Opt = {}) => new THREE.MeshPhysicalMaterial({ color: '#0b0a0a', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, ...o })

/** wire colours; each is a metal or an enamel with its own glow */
export const WIRES = [
  { name: 'Brass', c: '#f0b04a', glow: '#ffb040', css: '#eeb04c' }, { name: 'Ruby', c: '#e2334f', glow: '#ff4060', css: '#f0506a' }, { name: 'Jade', c: '#2fc093', glow: '#40ffb8', css: '#3fd0a3' },
  { name: 'Sapphire', c: '#4a8df2', glow: '#58a4ff', css: '#6aa5ff' }, { name: 'Pearl', c: '#f2ebe0', glow: '#fff2d8', css: '#efe7da' }, { name: 'Amethyst', c: '#a873ea', glow: '#c08aff', css: '#b98af2' },
]
export type WireU = { uHead: { value: number }; uTime: { value: number }; uAmp: { value: number }; uGlow: { value: THREE.Color }; uShow: { value: number }; uHot: { value: number } }
/** metal that glows where the needle has just been and shivers with the sound */
export function wireMaterial(i: number): THREE.MeshPhysicalMaterial & { u: WireU } {
  const w = WIRES[i % WIRES.length]
  const m = new THREE.MeshPhysicalMaterial({ color: w.c, metalness: i % 6 === 4 ? 0.1 : 0.92, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.1, envMapIntensity: 1.5 }) as any
  const u: WireU = { uHead: { value: -1 }, uTime: { value: 0 }, uAmp: { value: 0 }, uGlow: { value: new THREE.Color(w.glow) }, uShow: { value: 1 }, uHot: { value: 0 } }
  m.u = u
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = 'attribute float aU; varying float vU; uniform float uHead,uTime,uAmp;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vU=aU; { float d=(aU-uHead); float e=exp(-d*d*260.0)*uAmp; transformed+=vec3(0.0,sin(uTime*71.0+aU*130.0)*e*0.022,cos(uTime*83.0+aU*110.0)*e*0.09); }`)
    s.fragmentShader = 'varying float vU; uniform float uHead,uShow,uHot; uniform vec3 uGlow;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(vU>uShow) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float d=uHead-vU; float tail=d>=0.0?exp(-d*11.0):exp(d*160.0); float core=exp(-d*d*9000.0); totalEmissiveRadiance+=uGlow*uGlow*(tail*1.5+core*4.0)*uHot + uGlow*0.05; }`)
  }
  return m
}
export type GridU = { uX: { value: THREE.Vector4 }; uY: { value: THREE.Vector4 }; uOn: { value: number }; uPulse: { value: THREE.Vector4 }; uInk: { value: THREE.Color }; uMetal: { value: number } }
/** inlays a brass grid into a flat surface. uX = (left, right, step, 0), uY = (bottom, top, step, 0) in graph units. */
export function inlay<T extends THREE.MeshPhysicalMaterial>(m: T, size: [number, number]): T & { u: GridU } {
  const u: GridU = { uX: { value: new THREE.Vector4(-8, 8, 1, 0) }, uY: { value: new THREE.Vector4(-4.5, 4.5, 1, 0) }, uOn: { value: 1 }, uPulse: { value: new THREE.Vector4(0, 0, -1, 0) }, uInk: { value: new THREE.Color('#dba14a') }, uMetal: { value: 1 } }
  ;(m as any).u = u
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, u, { uSize: { value: new THREE.Vector2(...size) } })
    s.vertexShader = 'varying vec2 vG;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vG=uv;')
    s.fragmentShader = `varying vec2 vG; uniform vec4 uX,uY,uPulse; uniform float uOn,uMetal; uniform vec3 uInk; uniform vec2 uSize; float gInk=0.0; float gRip=0.0;
      float gl(float v,float st,float w,float px){ float f=abs(fract(v/st-0.5)-0.5)*st; return 1.0-smoothstep(w-px,w+px,f); }\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 g=vec2(mix(uX.x,uX.y,vG.x),mix(uY.x,uY.y,vG.y)); vec2 k=vec2((uX.y-uX.x)/uSize.x,(uY.y-uY.x)/uSize.y); vec2 px=max(fwidth(g),1e-9)*0.75;
        float major=max(gl(g.x,uX.z,0.011*k.x,px.x),gl(g.y,uY.z,0.011*k.y,px.y));
        float minor=max(gl(g.x,uX.z/5.0,0.004*k.x,px.x),gl(g.y,uY.z/5.0,0.004*k.y,px.y))*0.17;
        float axis=max(1.0-smoothstep(0.028*k.x-px.x,0.028*k.x+px.x,abs(g.x)),1.0-smoothstep(0.028*k.y-px.y,0.028*k.y+px.y,abs(g.y)));
        gInk=clamp(max(axis,max(major*0.5,minor)),0.0,1.0)*uOn;
        vec2 d=(vG-uPulse.xy)*uSize; float r=length(d); gRip=uPulse.w*exp(-r*0.55)*(0.5+0.5*sin(r*7.0-uPulse.z*9.0));
        diffuseColor.rgb=mix(diffuseColor.rgb,uInk,gInk); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,0.3,gInk);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,uMetal,gInk);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.0,0.62,0.22)*(gInk*(0.035*uMetal+gRip*0.9)+gRip*0.012);')
  }
  return m as any
}
export type SheetU = { uHeadP: { value: THREE.Vector3 }; uTime: { value: number }; uAmp: { value: number }; uShow: { value: number }; uC: { value: THREE.Color[] }; uLines: { value: number }; uRange: { value: THREE.Vector2 } }
/** an enamelled metal sheet, coloured by height, that ripples away from the needle */
export function sheetMaterial(i: number): THREE.MeshPhysicalMaterial & { u: SheetU } {
  const RAMP = [['#123c46', '#1f8f86', '#e39a35', '#f8d28c'], ['#2a0d1c', '#a51f3f', '#f0784a', '#ffe0b0'], ['#0c2b2a', '#1f9a75', '#a8dd7a', '#fff6c8'], ['#101a4a', '#2f6be0', '#69c9f2', '#f2fbff'], ['#2b2623', '#8f8071', '#dccdb4', '#ffffff'], ['#1c0f3c', '#7238c8', '#e07ad0', '#ffe3f2']]
  const m = new THREE.MeshPhysicalMaterial({ color: '#fff', metalness: 0.25, roughness: 0.38, clearcoat: 0.55, clearcoatRoughness: 0.2, side: THREE.DoubleSide, envMapIntensity: 0.75 }) as any
  const u: SheetU = { uHeadP: { value: new THREE.Vector3(0, -99, 0) }, uTime: { value: 0 }, uAmp: { value: 0 }, uShow: { value: 1 }, uC: { value: RAMP[i % 6].map((c) => new THREE.Color(c)) }, uLines: { value: 20 }, uRange: { value: new THREE.Vector2(0, 9) } }
  m.u = u
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, u)
    s.vertexShader = 'varying vec3 vP; varying vec2 vS; varying float vH; uniform vec3 uHeadP; uniform float uTime,uAmp;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vS=uv;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vP=transformed; vH=transformed.y; { float d=distance(transformed,uHeadP); transformed+=objectNormal*sin(d*5.0-uTime*16.0)*exp(-d*0.7)*uAmp*0.12; }`)
    s.fragmentShader = `varying vec3 vP; varying vec2 vS; varying float vH; uniform vec3 uHeadP,uC[4]; uniform float uTime,uAmp,uShow,uLines; uniform vec2 uRange;\n` + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(vS.x>uShow) discard;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float h=clamp((vH-uRange.x)/(uRange.y-uRange.x),0.0,1.0)*3.0; vec3 c=h<1.0?mix(uC[0],uC[1],h):h<2.0?mix(uC[1],uC[2],h-1.0):mix(uC[2],uC[3],h-2.0); vec2 q=vS*uLines; vec2 px=fwidth(q); vec2 f=abs(fract(q-0.5)-0.5); float l=max(1.0-smoothstep(0.02,0.02+px.x*1.3,f.x),1.0-smoothstep(0.02,0.02+px.y*1.3,f.y))*(1.0-smoothstep(0.15,0.5,max(px.x,px.y))); diffuseColor.rgb*=mix(c,c*0.42,l*0.75); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float d=distance(vP,uHeadP); totalEmissiveRadiance+=(diffuseColor.rgb*0.05)+vec3(1.0,0.72,0.35)*(exp(-d*d*7.0)*0.9+pow(max(0.0,sin(d*5.0-uTime*16.0)),6.0)*exp(-d*0.8)*0.35)*uAmp; }`)
  }
  return m
}
