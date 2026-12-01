// 최후 방어선 — 불꽃·연기·예광탄·그을음 효과(한 번에 그리는 묶음으로 가볍게)
import * as THREE from 'three';

const VS = `
attribute float size; attribute float alpha; attribute vec3 color; attribute float seed;
varying float vA; varying vec3 vC; varying float vS;
uniform float uScale;
void main(){ vA=alpha; vC=color; vS=seed;
  vec4 mv=modelViewMatrix*vec4(position,1.0);
  gl_PointSize=size*uScale/max(0.1,-mv.z);
  gl_Position=projectionMatrix*mv; }`;
const FS_ADD = `
varying float vA; varying vec3 vC; varying float vS;
void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; if(d>1.0) discard;
  float core=pow(1.0-d,1.6); gl_FragColor=vec4(vC*core*vA*1.4, 1.0); }`;
const FS_SMOKE = `
varying float vA; varying vec3 vC; varying float vS;
void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p)*2.0; if(d>1.0) discard;
  float a=atan(p.y,p.x); float n=0.82+0.18*sin(a*5.0+vS*20.0)*sin(a*3.0-vS*9.0);
  float m=smoothstep(n,n*0.35,d); gl_FragColor=vec4(vC, m*vA); }`;

interface P {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  s0: number;
  s1: number;
  a0: number;
  r: number;
  g: number;
  b: number;
  r1: number;
  g1: number;
  b1: number;
  grav: number;
  drag: number;
  seed: number;
}

class Pool {
  pts: THREE.Points;
  list: P[] = [];
  cap: number;
  pos: Float32Array;
  col: Float32Array;
  siz: Float32Array;
  alp: Float32Array;
  sed: Float32Array;
  geo: THREE.BufferGeometry;
  constructor(cap: number, additive: boolean, scale: number) {
    this.cap = cap;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.siz = new Float32Array(cap);
    this.alp = new Float32Array(cap);
    this.sed = new Float32Array(cap);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alp, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('seed', new THREE.BufferAttribute(this.sed, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: additive ? FS_ADD : FS_SMOKE,
      uniforms: { uScale: { value: scale } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.pts = new THREE.Points(this.geo, mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = additive ? 6 : 5;
  }
  add(p: P): void {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push(p);
  }
  update(dt: number): void {
    const L = this.list;
    let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vz *= k;
      p.vy = p.vy * k - p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02 && p.grav > 0) {
        p.y = 0.02;
        p.vy *= -0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      L[w++] = p;
    }
    L.length = w;
    for (let i = 0; i < w; i++) {
      const p = L[i],
        t = 1 - p.life / p.max;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = p.r + (p.r1 - p.r) * t;
      this.col[i * 3 + 1] = p.g + (p.g1 - p.g) * t;
      this.col[i * 3 + 2] = p.b + (p.b1 - p.b) * t;
      this.siz[i] = p.s0 + (p.s1 - p.s0) * t;
      const fadeIn = Math.min(1, t * 8);
      this.alp[i] = p.a0 * fadeIn * (1 - t) * (1 - t * 0.3);
      this.sed[i] = p.seed;
    }
    this.geo.setDrawRange(0, w);
    for (const n of ['position', 'color', 'size', 'alpha', 'seed']) (this.geo.attributes[n] as THREE.BufferAttribute).needsUpdate = true;
  }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class FX {
  scene: THREE.Scene;
  fire: Pool;
  smoke: Pool;
  lines: THREE.LineSegments;
  lineList: { a: THREE.Vector3; b: THREE.Vector3; life: number; max: number; c: THREE.Color }[] = [];
  lpos: Float32Array;
  lcol: Float32Array;
  decals: THREE.Mesh[] = [];
  decalI = 0;
  rings: { m: THREE.Mesh; life: number; max: number; r: number }[] = [];
  flash: THREE.PointLight;
  flashE = 0;
  shake = 0;
  quality: number;
  constructor(scene: THREE.Scene, scale: number, quality: number) {
    this.scene = scene;
    this.quality = quality;
    this.fire = new Pool(quality > 0.7 ? 1400 : 800, true, scale);
    this.smoke = new Pool(quality > 0.7 ? 1100 : 600, false, scale);
    scene.add(this.fire.pts, this.smoke.pts);
    const N = 260;
    this.lpos = new Float32Array(N * 6);
    this.lcol = new Float32Array(N * 6);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.lpos, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('color', new THREE.BufferAttribute(this.lcol, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.lines.frustumCulled = false;
    scene.add(this.lines);
    // 그을음 자국
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const c = cv.getContext('2d')!;
    const gr = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(10,8,6,0.85)');
    gr.addColorStop(0.5, 'rgba(25,20,15,0.55)');
    gr.addColorStop(1, 'rgba(30,25,20,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(15,12,8,${Math.random() * 0.35})`;
      const a = Math.random() * 6.28,
        r = 20 + Math.random() * 38;
      c.beginPath();
      c.ellipse(64 + Math.cos(a) * r * 0.6, 64 + Math.sin(a) * r * 0.6, 3 + Math.random() * 9, 2 + Math.random() * 4, a, 0, 6.28);
      c.fill();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const dg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 36; i++) {
      const m = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.visible = false;
      m.renderOrder = 2;
      m.userData.life = 0;
      scene.add(m);
      this.decals.push(m);
    }
    this.flash = new THREE.PointLight(0xffa050, 0, 14, 1.6);
    this.flash.position.set(0, 2, 0);
    scene.add(this.flash);
  }

  spark(x: number, y: number, z: number, n: number, color = [1, 0.75, 0.35], spd = 3, size = 0.35): void {
    for (let i = 0; i < n; i++)
      this.fire.add({ x, y, z, vx: rnd(-spd, spd), vy: rnd(0.5, spd * 1.3), vz: rnd(-spd, spd), life: rnd(0.15, 0.4), max: 0.4, s0: size, s1: size * 0.3, a0: 1, r: color[0], g: color[1], b: color[2], r1: color[0] * 0.8, g1: color[1] * 0.4, b1: 0.05, grav: 9, drag: 2, seed: Math.random() });
  }
  muzzle(x: number, y: number, z: number, size: number): void {
    this.fire.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.07, max: 0.07, s0: size, s1: size * 1.3, a0: 1.2, r: 1, g: 0.85, b: 0.5, r1: 1, g1: 0.5, b1: 0.1, grav: 0, drag: 0, seed: 0 });
  }
  puff(x: number, y: number, z: number, n: number, size: number, dark = 0.55, rise = 0.6, life = 1.6): void {
    for (let i = 0; i < n; i++) {
      const c = dark + rnd(-0.06, 0.06);
      this.smoke.add({ x: x + rnd(-0.2, 0.2), y: y + rnd(0, 0.2), z: z + rnd(-0.2, 0.2), vx: rnd(-0.6, 0.6), vy: rnd(0.2, rise), vz: rnd(-0.6, 0.6), life: rnd(life * 0.6, life), max: life, s0: size * 0.5, s1: size * rnd(1.4, 2), a0: 0.6, r: c, g: c * 0.97, b: c * 0.93, r1: c + 0.1, g1: c + 0.1, b1: c + 0.1, grav: -0.1, drag: 1.2, seed: Math.random() });
    }
  }
  trail(x: number, y: number, z: number, kind: 'missile' | 'shell' | 'arty' | 'cruise'): void {
    if (kind === 'missile' || kind === 'cruise') {
      this.fire.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.12, max: 0.12, s0: kind === 'cruise' ? 0.9 : 0.6, s1: 0.2, a0: 1.2, r: 1, g: 0.85, b: 0.5, r1: 1, g1: 0.4, b1: 0.1, grav: 0, drag: 0, seed: 0 });
      this.smoke.add({ x, y, z, vx: rnd(-0.1, 0.1), vy: 0.15, vz: rnd(-0.1, 0.1), life: 1.4, max: 1.4, s0: 0.3, s1: kind === 'cruise' ? 1.4 : 1.0, a0: 0.55, r: 0.85, g: 0.85, b: 0.85, r1: 0.7, g1: 0.7, b1: 0.72, grav: 0, drag: 1, seed: Math.random() });
    } else if (kind === 'arty') {
      this.fire.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.18, max: 0.18, s0: 0.5, s1: 0.15, a0: 1, r: 1, g: 0.7, b: 0.35, r1: 1, g1: 0.3, b1: 0.05, grav: 0, drag: 0, seed: 0 });
      if (Math.random() < 0.4) this.smoke.add({ x, y, z, vx: 0, vy: 0.1, vz: 0, life: 0.6, max: 0.6, s0: 0.15, s1: 0.5, a0: 0.35, r: 0.6, g: 0.6, b: 0.6, r1: 0.6, g1: 0.6, b1: 0.6, grav: 0, drag: 1, seed: Math.random() });
    } else {
      this.fire.add({ x, y, z, vx: 0, vy: 0, vz: 0, life: 0.06, max: 0.06, s0: 0.45, s1: 0.2, a0: 1.3, r: 1, g: 0.9, b: 0.55, r1: 1, g1: 0.6, b1: 0.2, grav: 0, drag: 0, seed: 0 });
    }
  }
  /** 폭발 — big 0.5(작음)~2.5(큼) */
  boom(x: number, y: number, z: number, big: number, ground = true): void {
    const q = this.quality;
    const n = Math.round((10 + big * 14) * q);
    for (let i = 0; i < n; i++) {
      const sp = rnd(0.5, 2.5) * big;
      this.fire.add({ x: x + rnd(-0.2, 0.2) * big, y: y + rnd(0, 0.3) * big, z: z + rnd(-0.2, 0.2) * big, vx: rnd(-sp, sp), vy: rnd(0.4, 2.2) * big, vz: rnd(-sp, sp), life: rnd(0.25, 0.6), max: 0.6, s0: rnd(0.8, 1.5) * big, s1: rnd(1.6, 2.4) * big, a0: 1.1, r: 1, g: 0.85, b: 0.55, r1: 0.9, g1: 0.25, b1: 0.04, grav: -0.5, drag: 3, seed: Math.random() });
    }
    // 큰 불꽃 한 덩이
    this.fire.add({ x, y: y + 0.3 * big, z, vx: 0, vy: 0.4, vz: 0, life: 0.22, max: 0.22, s0: 2.4 * big, s1: 3.6 * big, a0: 1.3, r: 1, g: 0.95, b: 0.75, r1: 1, g1: 0.5, b1: 0.1, grav: 0, drag: 0, seed: 0 });
    this.spark(x, y + 0.2, z, Math.round(8 * big * q), [1, 0.8, 0.4], 3.5 * Math.sqrt(big), 0.22);
    this.puff(x, y + 0.2 * big, z, Math.round((4 + big * 5) * q), 0.95 * big, ground ? 0.36 : 0.42, 0.9 * big, 2.2);
    if (ground) {
      // 흙 튀김
      for (let i = 0; i < Math.round(5 * big * q); i++)
        this.smoke.add({ x, y: 0.1, z, vx: rnd(-2, 2) * big, vy: rnd(2, 5) * Math.sqrt(big), vz: rnd(-2, 2) * big, life: 0.8, max: 0.8, s0: 0.25 * big, s1: 0.5 * big, a0: 0.9, r: 0.32, g: 0.26, b: 0.18, r1: 0.4, g1: 0.34, b1: 0.26, grav: 10, drag: 0.5, seed: Math.random() });
      if (big >= 0.9) this.decal(x, z, 1.05 * big);
    }
    if (big >= 0.9) {
      this.flash.position.set(x, y + 1.5, z);
      this.flashE = Math.max(this.flashE, 30 * big);
    }
    this.shake = Math.min(0.6, this.shake + 0.05 * big * big);
  }
  decal(x: number, z: number, s: number): void {
    const m = this.decals[this.decalI++ % this.decals.length];
    m.position.set(x, 0.035 + Math.random() * 0.01, z);
    m.scale.set(s * 1.9, 1, s * 1.9);
    m.rotation.y = Math.random() * 6.28;
    m.visible = true;
    m.userData.life = 9;
    (m.material as THREE.MeshBasicMaterial).opacity = 0.6;
  }
  tracer(a: THREE.Vector3, b: THREE.Vector3, c = 0xffd27a, life = 0.07): void {
    if (this.lineList.length >= 260) this.lineList.shift();
    this.lineList.push({ a: a.clone(), b: b.clone(), life, max: life, c: new THREE.Color(c) });
  }
  ring(x: number, z: number, r: number, color: number): void {
    let slot = this.rings.find((q) => q.life <= 0);
    if (!slot) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.renderOrder = 4;
      this.scene.add(m);
      slot = { m, life: 0, max: 1, r };
      this.rings.push(slot);
    }
    (slot.m.material as THREE.MeshBasicMaterial).color.set(color);
    slot.m.position.set(x, 0.15, z);
    slot.life = slot.max = 0.9;
    slot.r = r;
    slot.m.visible = true;
  }
  update(dt: number): void {
    this.fire.update(dt);
    this.smoke.update(dt);
    // 예광탄
    let w = 0;
    const L = this.lineList;
    for (const l of L) {
      l.life -= dt;
      if (l.life <= 0) continue;
      const k = l.life / l.max;
      this.lpos.set([l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z], w * 6);
      this.lcol.set([l.c.r * k * 0.25, l.c.g * k * 0.25, l.c.b * k * 0.25, l.c.r * k, l.c.g * k, l.c.b * k], w * 6);
      L[w++] = l;
    }
    L.length = w;
    this.lines.geometry.setDrawRange(0, w * 2);
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.lines.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    for (const m of this.decals) {
      if (!m.visible) continue;
      m.userData.life -= dt;
      const mt = m.material as THREE.MeshBasicMaterial;
      mt.opacity = Math.min(0.6, m.userData.life / 4);
      if (m.userData.life <= 0) m.visible = false;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const t = 1 - r.life / r.max;
      r.m.scale.setScalar(0.2 + t * r.r);
      (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.8;
      if (r.life <= 0) r.m.visible = false;
    }
    this.flashE *= Math.exp(-dt * 12);
    this.flash.intensity = this.flashE;
    this.shake *= Math.exp(-dt * 6);
  }
}
