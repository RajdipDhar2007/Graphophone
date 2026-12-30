/** A polished tabletop: renders the scene upside down once per frame and mixes it into the wood by viewing angle. */
import * as THREE from 'three'
export class Mirror {
  rt: THREE.WebGLRenderTarget; cam = new THREE.PerspectiveCamera(); mat4 = new THREE.Matrix4(); u: any
  private plane = new THREE.Plane(); private clip = new THREE.Vector4(); private q = new THREE.Vector4()
  constructor(public mesh: THREE.Mesh, m: THREE.MeshPhysicalMaterial, size = 1024, strength = 1) {
    this.rt = new THREE.WebGLRenderTarget(size, size / 2, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 })
    this.u = { tMir: { value: this.rt.texture }, uMir: { value: this.mat4 }, uStr: { value: strength }, uRip: { value: 0 }, uTime: { value: 0 }, uAt: { value: new THREE.Vector2() } }
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, this.u)
      s.vertexShader = 'uniform mat4 uMir; varying vec4 vMir; varying vec3 vWP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vec4 wp0=modelMatrix*vec4(position,1.0); vWP=wp0.xyz; vMir=uMir*wp0;')
      s.fragmentShader = 'uniform sampler2D tMir; uniform float uStr,uRip,uTime; uniform vec2 uAt; varying vec4 vMir; varying vec3 vWP;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `
        { vec3 V=normalize(cameraPosition-vWP); float fr=0.04+0.5*pow(1.0-clamp(V.y,0.0,1.0),5.0); vec2 uv=vMir.xy/vMir.w; vec2 d=vWP.xz-uAt; float r=length(d); float w=sin(r*3.2-uTime*11.0)*exp(-r*0.16)*uRip; uv+=normalize(d+1e-4)*w*0.012;
          vec3 c=texture2D(tMir,uv,1.4).rgb*0.55+texture2D(tMir,uv,3.0).rgb*0.3+texture2D(tMir,uv,4.5).rgb*0.15; outgoingLight+=c*fr*uStr*1.15; }
        #include <opaque_fragment>
 gl_FragColor.a*=1.0-smoothstep(16.0,46.0,length(vWP.xz));`)
    }
  }
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const y = this.mesh.getWorldPosition(new THREE.Vector3()).y, m = this.cam
    if (cam.position.y < y + 0.05) return
    const p = cam.position.clone(), t = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).add(p), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
    m.position.set(p.x, 2 * y - p.y, p.z); m.up.set(-up.x, up.y, -up.z); m.lookAt(t.x, 2 * y - t.y, t.z); m.near = cam.near; m.far = cam.far; m.updateMatrixWorld(); m.projectionMatrix.copy(cam.projectionMatrix)
    this.mat4.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse)
    // cut away everything under the table
    this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, y, 0)).applyMatrix4(m.matrixWorldInverse)
    const c = this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), P = m.projectionMatrix, e = P.elements, q = this.q
    q.x = (Math.sign(c.x) + e[8]) / e[0]; q.y = (Math.sign(c.y) + e[9]) / e[5]; q.z = -1; q.w = (1 + e[10]) / e[14]; c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w
    const tm = r.toneMapping, ot = r.getRenderTarget(), sa = r.shadowMap.autoUpdate; this.mesh.visible = false; r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, m); r.setRenderTarget(ot); r.toneMapping = tm; r.shadowMap.autoUpdate = sa; this.mesh.visible = true
  }
}
