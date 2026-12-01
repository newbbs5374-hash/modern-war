// 최후 방어선 — 3D 화면(지형·길·기지·부대·적·효과)
import * as THREE from 'three';
import { FX } from './fx';
import { model, scatter, has } from './models';
import { play } from './audio';
import { HQ, PADS, PATH, distToPath, type Enemy, type Game, type GameEvent, type Tower, type TowerId, TOWERS } from './logic';

const ENEMY_TINT = { tag: 'foe', hull: 0x8e5b3d, dark: 0x4e3122, light: 0xc09068 };
const OUR_TINT = { tag: 'our', hull: 0x5d6e42, dark: 0x37412a, light: 0x93a070 };

function srand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
// 부드러운 값 잡음(지형용)
function vnoise(x: number, z: number): number {
  const h = (i: number, j: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const xi = Math.floor(x),
    zi = Math.floor(z),
    xf = x - xi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = zf * zf * (3 - 2 * zf);
  return h(xi, zi) * (1 - u) * (1 - v) + h(xi + 1, zi) * u * (1 - v) + h(xi, zi + 1) * (1 - u) * v + h(xi + 1, zi + 1) * u * v;
}
function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;
}

interface EView {
  g: THREE.Group;
  body: THREE.Group;
  bar: THREE.Group;
  fill: THREE.Mesh;
  rotor?: THREE.Mesh;
  prevHp: number;
  t: number;
  e: Enemy;
}
interface TView {
  g: THREE.Group;
  body: THREE.Group;
  stars: THREE.Group;
  recoil: number;
  t: Tower;
  lv: number;
}
interface Wreck {
  g: THREE.Object3D;
  life: number;
  air: boolean;
  vy: number;
  spin: number;
  smokeT: number;
}

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  fx: FX;
  game: Game | null = null;
  ev = new Map<number, EView>();
  tv = new Map<number, TView>();
  pv = new Map<number, THREE.Object3D>();
  wrecks: Wreck[] = [];
  pads: { g: THREE.Group; ring: THREE.Mesh; base: THREE.Mesh }[] = [];
  rangeRing: THREE.Group;
  hq!: THREE.Group;
  hqShield!: THREE.Mesh;
  hqHit = 0;
  flag: THREE.Mesh | null = null;
  sun: THREE.DirectionalLight;
  camGoal = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  camCur = { pos: new THREE.Vector3(0, 60, 40), look: new THREE.Vector3() };
  mode: 'title' | 'play' = 'title';
  time = 0;
  selPad = -1;
  margins = { top: 70, bottom: 150 };
  quality: number;
  barMat: Record<string, THREE.MeshBasicMaterial>;
  onFloat: (x: number, y: number, z: number, text: string, cls: string) => void = () => {};
  jets: { g: THREE.Object3D; t: number; from: THREE.Vector3; to: THREE.Vector3 }[] = [];
  cruises: { g: THREE.Object3D; t: number; dur: number; from: THREE.Vector3; tgt: number; to: THREE.Vector3 }[] = [];

  constructor(canvas: HTMLCanvasElement) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.quality = mobile ? 0.7 : 1;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 2 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 220);
    const sky = new THREE.Color(0xc9b9a0);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 85, 170);
    // 빛: 해 질 녘 낮은 해
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x5a4a32, 1.25);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffe2b8, 3.1);
    this.sun.position.set(-18, 30, 10);
    this.sun.target.position.set(0, 0, -6);
    this.sun.castShadow = true;
    const S = this.sun.shadow;
    S.mapSize.set(2048, 2048);
    S.camera.left = -26;
    S.camera.right = 26;
    S.camera.top = 34;
    S.camera.bottom = -34;
    S.camera.near = 5;
    S.camera.far = 90;
    S.bias = -0.0006;
    S.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    const fill = new THREE.DirectionalLight(0x9fb8ff, 0.5);
    fill.position.set(20, 12, 30);
    this.scene.add(fill);
    this.fx = new FX(this.scene, 300, this.quality);
    this.barMat = {
      bg: new THREE.MeshBasicMaterial({ color: 0x0b0f14, transparent: true, opacity: 0.75, depthTest: false }),
      g: new THREE.MeshBasicMaterial({ color: 0x6ee07a, depthTest: false }),
      y: new THREE.MeshBasicMaterial({ color: 0xf2c94c, depthTest: false }),
      r: new THREE.MeshBasicMaterial({ color: 0xff5a4a, depthTest: false }),
    };
    this.rangeRing = this.makeRangeRing();
    this.scene.add(this.rangeRing);
    this.buildTerrain();
    this.buildRoad();
    this.buildPads();
  }
  /** 모형을 다 불러온 뒤 한 번: 나무·바위·마을·기지 */
  buildWorld(): void {
    this.buildDecor();
    this.hq = this.buildHQ();
    this.hqShield = this.hq.userData.shield as THREE.Mesh;
  }

  /* ───────── 땅 ───────── */
  private heightAt(x: number, z: number): number {
    const dp = distToPath(x, z);
    let flat = Math.min(1, Math.max(0, (dp - 2.2) / 3));
    for (const p of PADS) flat = Math.min(flat, Math.max(0, (Math.hypot(p.x - x, p.z - z) - 1.4) / 1.5));
    flat = Math.min(flat, Math.max(0, (Math.hypot(HQ.x - x, HQ.z + 1.5 - z) - 5.5) / 3));
    const edge = Math.max(0, Math.abs(x) - 11) * 0.22 + Math.max(0, -z - 40) * 0.1;
    return (fbm(x * 0.09, z * 0.09) * 2.2 - 0.6 + edge) * flat;
  }
  private buildTerrain(): void {
    const W = 90,
      D = 120,
      geo = new THREE.PlaneGeometry(W, D, 150, 200);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const grassA = new THREE.Color(0x6f7f3e),
      grassB = new THREE.Color(0x8b8a4a),
      dirt = new THREE.Color(0x8f7552),
      dry = new THREE.Color(0xa89466),
      c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);
      const n = fbm(x * 0.15 + 9, z * 0.15 - 3),
        n2 = vnoise(x * 0.8, z * 0.8);
      c.copy(grassA).lerp(grassB, n);
      c.lerp(dry, Math.max(0, fbm(x * 0.05 - 4, z * 0.05) - 0.45) * 1.6);
      const dp = distToPath(x, z);
      if (dp < 2.6) c.lerp(dirt, Math.min(1, (2.6 - dp) / 1.2) * 0.7);
      for (const p of PADS) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < 1.9) c.lerp(dirt, (1.9 - d) / 1.9 * 0.6);
      }
      const dh = Math.hypot(HQ.x - x, HQ.z + 1 - z);
      if (dh < 5.5) c.lerp(dirt, Math.min(1, (5.5 - dh) / 2.5) * 0.55);
      c.multiplyScalar(0.88 + n2 * 0.22 + h * 0.05);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // 잔디 결 무늬(작은 점) 텍스처
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const x2 = cv.getContext('2d')!;
    x2.fillStyle = '#ffffff';
    x2.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 200 + Math.random() * 55;
      x2.fillStyle = `rgb(${v},${v},${v})`;
      x2.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 3);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(30, 40);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 1, metalness: 0 }));
    m.receiveShadow = true;
    this.scene.add(m);
  }
  private buildRoad(): void {
    // 흙길 + 바퀴 자국 텍스처
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 512;
    const c = cv.getContext('2d')!;
    const gr = c.createLinearGradient(0, 0, 128, 0);
    gr.addColorStop(0, 'rgba(96,80,60,0)');
    gr.addColorStop(0.1, 'rgba(96,80,60,0.9)');
    gr.addColorStop(0.16, 'rgba(84,72,58,1)');
    gr.addColorStop(0.5, 'rgba(92,80,66,1)');
    gr.addColorStop(0.84, 'rgba(84,72,58,1)');
    gr.addColorStop(0.9, 'rgba(96,80,60,0.9)');
    gr.addColorStop(1, 'rgba(96,80,60,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 1800; i++) {
      const v = Math.random();
      c.fillStyle = v < 0.5 ? `rgba(70,56,40,${Math.random() * 0.35})` : `rgba(170,150,115,${Math.random() * 0.3})`;
      const x = 14 + Math.random() * 100;
      c.fillRect(x, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3);
    }
    // 바퀴 자국 두 줄
    for (const tx of [40, 88]) {
      c.fillStyle = 'rgba(60,46,32,0.42)';
      c.fillRect(tx - 7, 0, 14, 512);
      for (let y = 0; y < 512; y += 6) {
        c.fillStyle = `rgba(45,35,25,${0.2 + Math.random() * 0.25})`;
        c.fillRect(tx - 7, y, 14, 2);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const W = 1.55,
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const ext = [{ x: PATH[0].x, z: PATH[0].z - 30 }, ...PATH];
    let s = 0;
    for (let i = 0; i < ext.length; i++) {
      const a = ext[Math.max(0, i - 1)],
        b = ext[Math.min(ext.length - 1, i + 1)];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l = Math.hypot(dx, dz) || 1;
      const nx = -dz / l,
        nz = dx / l;
      if (i > 0) s += Math.hypot(ext[i].x - ext[i - 1].x, ext[i].z - ext[i - 1].z);
      pos.push(ext[i].x + nx * W, 0.04, ext[i].z + nz * W, ext[i].x - nx * W, 0.04, ext[i].z - nz * W);
      uv.push(0, s / 4, 1, s / 4);
      if (i > 0) {
        const k = i * 2;
        idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    m.renderOrder = 1;
    this.scene.add(m);
  }
  private buildDecor(): void {
    const r = srand(42);
    const bag: Record<string, THREE.Matrix4[]> = {};
    const put = (k: string, x: number, z: number, s = 1, ry = r() * 6.28) => {
      (bag[k] ||= []).push(new THREE.Matrix4().compose(new THREE.Vector3(x, this.heightAt(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)));
    };
    const free = (x: number, z: number, road: number, pad: number) => {
      if (distToPath(x, z) < road) return false;
      for (const p of PADS) if (Math.hypot(p.x - x, p.z - z) < pad) return false;
      if (Math.hypot(HQ.x - x, HQ.z + 1 - z) < 6.5) return false;
      return true;
    };
    const trees = ['tree1', 'tree2', 'tree3', 'tree5', 'pine1', 'pine2', 'pine3', 'birch'];
    // 바깥 숲(빽빽)
    for (let i = 0; i < 900; i++) {
      const x = (r() - 0.5) * 80,
        z = -62 + r() * 100;
      const inside = Math.abs(x) < 11.5 && z > -33 && z < 22;
      if (inside) continue;
      const dense = fbm(x * 0.12, z * 0.12);
      if (dense < 0.42 && r() < 0.7) continue;
      if (!free(x, z, 3.2, 2.4)) continue;
      put(trees[Math.floor(r() * trees.length)], x, z, 0.75 + r() * 0.6);
    }
    // 안쪽: 드문드문 나무·바위·덤불
    for (let i = 0; i < 260; i++) {
      const x = (r() - 0.5) * 23,
        z = -33 + r() * 55;
      if (!free(x, z, 2.6, 2.3)) continue;
      const k = r();
      if (k < 0.18) put(trees[Math.floor(r() * trees.length)], x, z, 0.7 + r() * 0.4);
      else if (k < 0.34) put(['rock1', 'rock2', 'rock5', 'mrock'][Math.floor(r() * 4)], x, z, 0.7 + r() * 0.8);
      else if (k < 0.55) put(r() < 0.5 ? 'bush' : 'bush2', x, z, 0.8 + r() * 0.6);
      else if (k < 0.62) put(r() < 0.5 ? 'stump' : 'log', x, z, 0.9 + r() * 0.4);
      else if (k < 0.66) put('dead', x, z, 0.8 + r() * 0.3);
      else put('grass', x, z, 0.9 + r() * 0.8);
    }
    for (const [k, mats] of Object.entries(bag)) this.scene.add(scatter(k, mats, k !== 'grass'));
    // 무너진 마을(적이 오는 위쪽)
    const ruins: [string, number, number, number][] = [
      ['ruinB', -9.8, -30, 0.3],
      ['ruinH', 9.5, -28, -0.6],
      ['house', -12.5, -19, 1.2],
      ['ruinP', 12.4, -10, 2.2],
      ['house2', 14, -24, -1.4],
      ['ruinH', -13, -36, 0.5],
      ['ruinB', 8, -40, 2.8],
    ];
    for (const [k, x, z, ry] of ruins) {
      if (!has(k)) continue;
      const o = model(k);
      o.position.set(x, this.heightAt(x, z) - 0.05, z);
      o.rotation.y = ry;
      this.scene.add(o);
    }
    // 길가 방어물(대전차 장애물·바리케이드)
    const hedge: [number, number][] = [
      [-1.2, -30],
      [-6, -27],
      [8.2, -19],
      [2.6, -14.5],
      [-8.2, -9],
      [-2.8, 0.4],
      [7.7, 1.6],
      [2.7, 9.8],
    ];
    for (const [x, z] of hedge) {
      for (let i = 0; i < 3; i++) {
        const o = model('hedge');
        o.position.set(x + (i - 1) * 0.55, 0, z + (r() - 0.5) * 0.3);
        o.rotation.y = r() * 3;
        this.scene.add(o);
      }
    }
    for (const [x, z, ry] of [
      [-2, -9.6, 0.1],
      [3.4, 4.6, -0.2],
      [-7.6, -15, 1.5],
    ] as [number, number, number][]) {
      const o = model('barrier');
      o.position.set(x, 0, z);
      o.rotation.y = ry;
      this.scene.add(o);
    }
  }
  private buildHQ(): THREE.Group {
    const g = new THREE.Group();
    g.position.set(HQ.x, 0, HQ.z + 1.2);
    // 콘크리트 바닥
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x8d8a80, roughness: 0.95 }));
    pad.position.y = 0.05;
    pad.receiveShadow = true;
    g.add(pad);
    const deck = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.75, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0.6 }));
    deck.position.y = 0.15;
    deck.rotation.y = Math.PI / 8;
    g.add(deck);
    const add = (k: string, x: number, z: number, ry: number, s = 1) => {
      const o = model(k, k === 'radar' || k === 'bunker' ? OUR_TINT : undefined);
      o.position.set(x, 0.14, z);
      o.rotation.y = ry;
      o.scale.multiplyScalar(s);
      o.traverse((m) => ((m as THREE.Mesh).isMesh ? (m.castShadow = true) : 0));
      g.add(o);
      return o;
    };
    add('bunker', 0, 0.4, Math.PI);
    add('radar', 2.6, 1.6, -0.6);
    add('tent', -2.6, 1.8, 0.4);
    add('antenna', -1.4, 2.8, 0);
    add('container', 3.3, -1.0, 1.3);
    add('crate', -3.2, -0.6, 0.3);
    add('crate', -3.5, -0.1, 1.1);
    add('barrel', -2.9, -1.3, 0);
    add('barrel', -2.6, -1.0, 0);
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.85 + i * 0.32;
      if (Math.abs(a + Math.PI / 2) < 0.2) continue;
      add('sand', Math.cos(a) * 4.1, Math.sin(a) * 4.1, -a + Math.PI / 2);
    }
    // 깃발
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.4), new THREE.MeshStandardMaterial({ color: 0xcfd6dd, metalness: 0.6, roughness: 0.3 }));
    pole.position.set(-0.9, 1.75, -1.6);
    pole.castShadow = true;
    g.add(pole);
    const fg = new THREE.PlaneGeometry(1.2, 0.75, 12, 4);
    fg.translate(0.6, 0, 0);
    const fcv = document.createElement('canvas');
    fcv.width = 128;
    fcv.height = 80;
    const fc = fcv.getContext('2d')!;
    fc.fillStyle = '#1e3b5a';
    fc.fillRect(0, 0, 128, 80);
    fc.fillStyle = '#f2c94c';
    fc.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? 10 : 24,
        a = -Math.PI / 2 + (i * Math.PI) / 5;
      fc.lineTo(64 + Math.cos(a) * rr, 42 + Math.sin(a) * rr);
    }
    fc.fill();
    fc.fillStyle = '#c9d4de';
    fc.fillRect(0, 0, 128, 6);
    fc.fillRect(0, 74, 128, 6);
    const ft = new THREE.CanvasTexture(fcv);
    ft.colorSpace = THREE.SRGBColorSpace;
    this.flag = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: ft, side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.position.set(-0.9, 3.05, -1.6);
    this.flag.castShadow = true;
    this.flag.userData.base = Float32Array.from(fg.attributes.position.array);
    g.add(this.flag);
    // 맞으면 번쩍이는 방어막
    const shield = new THREE.Mesh(new THREE.SphereGeometry(4.8, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff4433, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    shield.scale.y = 0.55;
    g.add(shield);
    g.userData.shield = shield;
    this.scene.add(g);
    return g;
  }
  private buildPads(): void {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x9a978e, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x5d5c57, roughness: 0.9 });
    PADS.forEach((p) => {
      const g = new THREE.Group();
      g.position.set(p.x, 0, p.z);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.16, 6), rimMat);
      rim.position.y = 0.06;
      rim.receiveShadow = true;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.18, 0.2, 6), baseMat);
      base.position.y = 0.09;
      base.receiveShadow = true;
      g.add(rim, base);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.02, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.y = 0.21;
      ring.rotation.y = Math.PI / 6;
      g.add(ring);
      // 가운데 + 표시
      const plus = new THREE.Group();
      for (const [w, d] of [
        [0.42, 0.09],
        [0.09, 0.42],
      ]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), (ring.material as THREE.Material).clone());
        b.position.y = 0.205;
        plus.add(b);
      }
      g.add(plus);
      ring.userData.plus = plus;
      this.scene.add(g);
      this.pads.push({ g, ring, base });
    });
  }
  private makeRangeRing(): THREE.Group {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.1, depthWrite: false }));
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fe9ff, transparent: true, opacity: 0.75, depthWrite: false }));
    disc.position.y = edge.position.y = 0.22;
    disc.renderOrder = edge.renderOrder = 3;
    g.add(disc, edge);
    g.visible = false;
    return g;
  }
  showRange(x: number, z: number, r: number, ok = true): void {
    this.rangeRing.visible = true;
    this.rangeRing.position.set(x, 0, z);
    this.rangeRing.scale.set(r, 1, r);
    const c = ok ? 0x7fe3ff : 0xff7a6a;
    this.rangeRing.children.forEach((m) => ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(c));
  }
  hideRange(): void {
    this.rangeRing.visible = false;
  }

  /* ───────── 부대·적 ───────── */
  attach(game: Game): void {
    this.game = game;
    for (const v of this.ev.values()) this.scene.remove(v.g);
    for (const v of this.tv.values()) this.scene.remove(v.g);
    for (const v of this.pv.values()) this.scene.remove(v);
    for (const w of this.wrecks) this.scene.remove(w.g);
    this.ev.clear();
    this.tv.clear();
    this.pv.clear();
    this.wrecks = [];
  }
  private makeTower(t: Tower): TView {
    const g = new THREE.Group();
    g.position.set(t.x, 0.19, t.z);
    const body = new THREE.Group();
    const id = t.def.id;
    if (id === 'mg') {
      const s = model('t_sand');
      s.position.z = 0.55;
      const m = model('t_mg', OUR_TINT);
      m.position.z = -0.1;
      body.add(s, m);
    } else {
      body.add(model('t_' + id, OUR_TINT));
    }
    body.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    g.add(body);
    const stars = new THREE.Group();
    g.add(stars);
    this.scene.add(g);
    return { g, body, stars, recoil: 0, t, lv: -1 };
  }
  private setStars(v: TView): void {
    v.stars.clear();
    const n = v.t.lv + 1;
    if (n <= 1) return;
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xf2c94c }));
      s.position.set((i - (n - 1) / 2) * 0.28, 0.06, 1.05);
      s.scale.y = 0.4;
      v.stars.add(s);
    }
    v.body.scale.setScalar(1 + v.t.lv * 0.08);
  }
  private makeEnemy(e: Enemy): EView {
    const g = new THREE.Group();
    const body = new THREE.Group();
    if (e.def.id === 'inf') {
      for (const [x, z] of [
        [0, 0.25],
        [-0.32, -0.2],
        [0.32, -0.25],
      ]) {
        const s = model('e_inf', ENEMY_TINT);
        s.position.set(x, 0, z);
        body.add(s);
      }
    } else body.add(model('e_' + e.def.id, ENEMY_TINT));
    let rotor: THREE.Mesh | undefined;
    if (e.def.id === 'heli') {
      rotor = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.28, depthWrite: false }));
      const box = new THREE.Box3().setFromObject(body);
      rotor.position.y = box.max.y + 0.03;
      body.add(rotor);
    }
    body.traverse((m) => {
      if ((m as THREE.Mesh).isMesh) m.castShadow = true;
    });
    g.add(body);
    // 적 표시: 발밑 붉은 고리(하늘 적은 땅에 그림자 고리)
    const mk = new THREE.Mesh(this.markGeo, e.def.air ? this.markAir : this.markGround);
    mk.scale.setScalar(e.def.boss ? 2.2 : e.def.id === 'swarm' || e.def.id === 'shahed' ? 0.8 : 1.1);
    mk.renderOrder = 3;
    g.add(mk);
    g.userData.mark = mk;
    const bar = new THREE.Group();
    const w = e.def.boss ? 2.2 : 1.0;
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.08, 0.17), this.barMat.bg);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.11).translate(w / 2, 0, 0), this.barMat.g);
    fill.position.x = -w / 2;
    fill.position.z = 0.001;
    bg.renderOrder = 20;
    fill.renderOrder = 21;
    bar.add(bg, fill);
    const box = new THREE.Box3().setFromObject(body);
    bar.position.y = box.max.y + 0.45;
    bar.visible = false;
    g.add(bar);
    this.scene.add(g);
    return { g, body, bar, fill, rotor, prevHp: e.hp, t: Math.random() * 10, e };
  }

  /* ───────── 사건 → 효과 ───────── */
  handle(ev: GameEvent): void {
    const fx = this.fx;
    switch (ev.t) {
      case 'fire': {
        const t = ev.tower,
          v = this.tv.get(t.uid);
        const yaw = t.yaw;
        const mx = t.x + Math.sin(yaw) * (t.def.id === 'mg' ? 0.5 : 1.05),
          mz = t.z + Math.cos(yaw) * (t.def.id === 'mg' ? 0.5 : 1.05);
        const my = t.def.id === 'mg' ? 0.75 : t.def.id === 'aa' ? 1.05 : 0.95;
        const e = ev.target;
        const tp = new THREE.Vector3(e.x + (Math.random() - 0.5) * 0.3, e.y + (e.def.air ? 0 : 0.35), e.z + (Math.random() - 0.5) * 0.3);
        if (ev.kind === 'bullet') {
          fx.muzzle(mx, my, mz, 0.7);
          fx.tracer(new THREE.Vector3(mx, my, mz), tp, 0xffd27a, 0.06);
          fx.spark(tp.x, tp.y, tp.z, 2, [1, 0.8, 0.4], 1.5, 0.18);
          play('mg', 0.8);
        } else if (ev.kind === 'flak') {
          for (const side of [-0.18, 0.18]) {
            const ox = Math.cos(yaw) * side,
              oz = -Math.sin(yaw) * side;
            fx.muzzle(mx + ox, my, mz + oz, 0.6);
            fx.tracer(new THREE.Vector3(mx + ox, my, mz + oz), tp.clone().add(new THREE.Vector3(ox * 2, 0, oz * 2)), 0xffb35a, 0.08);
          }
          if (Math.random() < 0.6) {
            fx.spark(tp.x, tp.y, tp.z, 3, [1, 0.7, 0.3], 1.2, 0.3);
            fx.puff(tp.x + (Math.random() - 0.5) * 0.6, tp.y + 0.2, tp.z + (Math.random() - 0.5) * 0.6, 1, 0.5, 0.22, 0.1, 1.2);
          }
          play('flak', 0.8);
        } else if (ev.kind === 'shell') {
          fx.muzzle(mx, my, mz, 2.2);
          fx.puff(mx, my, mz, 3, 0.7, 0.62, 0.3, 1.2);
          play('cannon', 0.8);
          if (v) v.recoil = 1;
        } else if (ev.kind === 'arty') {
          fx.muzzle(mx, my + 0.3, mz, 2.8);
          fx.puff(mx, my + 0.3, mz, 5, 1.0, 0.6, 0.6, 2);
          play('arty', 0.8);
          if (v) v.recoil = 1.2;
        } else if (ev.kind === 'missile') {
          fx.puff(t.x, 0.6, t.z, 6, 0.9, 0.75, 0.4, 1.6);
          play('missile', 0.7);
        } else if (ev.kind === 'aura') {
          fx.ring(t.x, t.z, t.def.lv[t.lv].range, 0x6fd6ff);
          play('ew', 0.5);
        }
        break;
      }
      case 'hit': {
        if (ev.kind === 'shell') {
          fx.boom(ev.x, ev.y, ev.z, 0.55, ev.y < 0.6);
          play('boom', 0.5);
        } else if (ev.kind === 'arty') {
          fx.boom(ev.x, 0.1, ev.z, 1.25, true);
          play('boom', 0.9);
        } else if (ev.kind === 'missile') {
          fx.boom(ev.x, ev.y, ev.z, 0.95, ev.y < 0.6);
          play('boom', 0.8);
        } else if (ev.kind === 'strike' || ev.kind === 'cruise') {
          fx.boom(ev.x, ev.kind === 'strike' ? 0.1 : ev.y, ev.z, ev.big, ev.y < 0.6 || ev.kind === 'strike');
          play('bigboom', 1);
        }
        break;
      }
      case 'kill': {
        const v = this.ev.get(ev.e.uid);
        const e = ev.e;
        const big = e.def.boss ? 2.2 : e.def.id === 'inf' || e.def.id === 'swarm' ? 0.5 : e.def.id === 'shahed' ? 0.8 : e.def.id === 'tank' || e.def.id === 'heli' ? 1.3 : 1;
        if (v) {
          this.ev.delete(e.uid);
          v.bar.visible = false;
          (v.g.userData.mark as THREE.Mesh).visible = false;
          if (e.def.id === 'inf') {
            fx.puff(e.x, 0.3, e.z, 3, 0.5, 0.4, 0.3, 1);
            this.scene.remove(v.g);
          } else {
            this.char(v.body);
            this.wrecks.push({ g: v.g, life: e.def.air ? 6 : 5, air: e.def.air && e.y > 0.5, vy: 0, spin: (Math.random() - 0.5) * 6, smokeT: 0 });
            if (e.def.air && e.def.id !== 'heli' && !e.def.boss) {
              // 작은 드론은 공중에서 터짐
              fx.boom(e.x, e.y, e.z, big, false);
              this.scene.remove(v.g);
              this.wrecks.pop();
            } else if (!e.def.air) fx.boom(e.x, 0.3, e.z, big, true);
            else fx.boom(e.x, e.y, e.z, big * 0.7, false);
          }
        }
        play(e.def.boss ? 'bigboom' : 'boom', e.def.id === 'inf' ? 0.25 : 0.7);
        this.onFloat(e.x, e.y + 1, e.z, `+${e.def.bounty}`, 'gold');
        break;
      }
      case 'leak': {
        const v = this.ev.get(ev.e.uid);
        if (v) {
          this.scene.remove(v.g);
          this.ev.delete(ev.e.uid);
        }
        fx.boom(ev.e.x, Math.max(0.3, ev.e.y), ev.e.z, 1.2, true);
        this.hqHit = 1;
        fx.shake = Math.min(0.8, fx.shake + 0.35);
        play('hurt');
        play('boom');
        this.onFloat(HQ.x, 3, HQ.z, `-${ev.e.def.leak}`, 'hurt');
        break;
      }
      case 'build':
      case 'upgrade': {
        const t = ev.tower;
        fx.puff(t.x, 0.3, t.z, 8, 0.9, 0.62, 0.5, 1.4);
        fx.spark(t.x, 0.5, t.z, 10, [0.6, 0.9, 1], 2.5, 0.25);
        fx.ring(t.x, t.z, 2.2, 0xf2c94c);
        play('build');
        break;
      }
      case 'sell': {
        const v = this.tv.get(ev.tower.uid);
        if (v) {
          this.scene.remove(v.g);
          this.tv.delete(ev.tower.uid);
        }
        fx.puff(ev.tower.x, 0.3, ev.tower.z, 8, 0.9, 0.62, 0.5, 1.4);
        this.onFloat(ev.tower.x, 1.5, ev.tower.z, `+${ev.refund}`, 'gold');
        play('coin');
        break;
      }
      case 'strike': {
        // F-35 두 대가 길을 따라 낮게 지나가며 폭탄
        const dir = ev.dir;
        const dx = Math.sin(dir),
          dz = Math.cos(dir);
        for (const side of [-1.2, 1.2]) {
          const g = model('f35', OUR_TINT);
          const ox = dz * side,
            oz = -dx * side;
          const from = new THREE.Vector3(ev.x - dx * 26 + ox, 7, ev.z - dz * 26 + oz);
          const to = new THREE.Vector3(ev.x + dx * 30 + ox, 9, ev.z + dz * 30 + oz);
          g.lookAt(to.clone().sub(from).add(g.position));
          g.rotation.set(0, Math.atan2(to.x - from.x, to.z - from.z), 0);
          g.position.copy(from);
          this.scene.add(g);
          this.jets.push({ g, t: 0, from, to });
        }
        play('jet');
        break;
      }
      case 'cruise': {
        const g = model('tomahawk');
        const from = new THREE.Vector3(HQ.x - 2, 1, HQ.z + 3);
        g.position.copy(from);
        this.scene.add(g);
        this.cruises.push({ g, t: 0, dur: 1.5, from, tgt: ev.target, to: new THREE.Vector3(ev.x, 0.5, ev.z) });
        fx.puff(from.x, 0.6, from.z, 8, 1.2, 0.8, 0.6, 2);
        play('missile', 1);
        break;
      }
      case 'wave':
        play('alarm');
        break;
      case 'clear':
        play('coin');
        break;
      case 'end':
        if (ev.win) {
          play('win');
          for (let i = 0; i < 10; i++) setTimeout(() => { this.fx.boom(HQ.x + (Math.random() - 0.5) * 12, 6 + Math.random() * 4, HQ.z - 6 - Math.random() * 10, 0.7, false); this.fx.spark(HQ.x + (Math.random() - 0.5) * 10, 8, HQ.z - 8, 30, [Math.random(), 0.8, 1], 5, 0.4); }, i * 350);
        } else {
          play('lose');
          this.fx.boom(HQ.x, 0.5, HQ.z + 1, 2.6, true);
          this.fx.boom(HQ.x + 2, 0.5, HQ.z + 2, 1.8, true);
        }
        break;
      case 'spawn':
        break;
    }
  }
  private markGeo = new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2);
  private markGround = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  private markAir = new THREE.MeshBasicMaterial({ color: 0xff6a3a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
  private charMat = new THREE.MeshStandardMaterial({ color: 0x1d1a17, roughness: 1 });
  private char(o: THREE.Object3D): void {
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (mesh.isMesh) mesh.material = this.charMat;
    });
  }

  /* ───────── 카메라 ───────── */
  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fitCamera();
  }
  /** 싸움터 전체가 위·아래 화면 띠(HUD)를 빼고 꼭 맞게 보이도록 */
  fitCamera(): void {
    const cam = this.camera;
    const W = this.renderer.domElement.clientWidth || 412,
      H = this.renderer.domElement.clientHeight || 891;
    const pitch = (58 * Math.PI) / 180;
    const corners = [
      [-10.3, -30.5],
      [10.3, -30.5],
      [-10.3, 21.5],
      [10.3, 21.5],
      [-10.3, -4],
      [10.3, -4],
    ].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const topN = 1 - (2 * this.margins.top) / H,
      botN = -1 + (2 * this.margins.bottom) / H;
    let look = new THREE.Vector3(0, 0, -4),
      dist = 60;
    const tmp = new THREE.Vector3();
    for (let it = 0; it < 60; it++) {
      cam.position.set(look.x, look.y + Math.sin(pitch) * dist, look.z + Math.cos(pitch) * dist);
      cam.lookAt(look);
      cam.updateMatrixWorld(true);
      let minX = 1e9,
        maxX = -1e9,
        minY = 1e9,
        maxY = -1e9;
      for (const c of corners) {
        tmp.copy(c).project(cam);
        minX = Math.min(minX, tmp.x);
        maxX = Math.max(maxX, tmp.x);
        minY = Math.min(minY, tmp.y);
        maxY = Math.max(maxY, tmp.y);
      }
      const needX = (maxX - minX) / 2 / 0.97,
        needY = (maxY - minY) / (topN - botN);
      const k = Math.max(needX, needY);
      dist *= 1 + (k - 1) * 0.6;
      const cy = (maxY + minY) / 2,
        want = (topN + botN) / 2;
      look = look.clone().add(new THREE.Vector3(0, 0, -(cy - want) * dist * 0.25));
    }
    this.baseLook.copy(look);
    this.baseOff.copy(cam.position).sub(look);
    this.setView(this.zoom, this.pan.clone());
    void W;
  }
  zoom = 1;
  pan = new THREE.Vector3();
  private baseLook = new THREE.Vector3();
  private baseOff = new THREE.Vector3();
  /** 손가락으로 당기기·벌리기 */
  setView(zoom: number, pan: THREE.Vector3): void {
    this.zoom = Math.max(1, Math.min(2.4, zoom));
    const k = 1 - 1 / this.zoom;
    pan.x = Math.max(-10 * k, Math.min(10 * k, pan.x));
    pan.z = Math.max(-25 * k, Math.min(25 * k, pan.z));
    pan.y = 0;
    this.pan.copy(pan);
    this.camGoal.look.copy(this.baseLook).add(this.pan);
    this.camGoal.pos.copy(this.camGoal.look).add(this.baseOff.clone().multiplyScalar(1 / this.zoom));
  }
  snapCamera(): void {
    this.camCur.pos.copy(this.camGoal.pos);
    this.camCur.look.copy(this.camGoal.look);
  }

  /** 화면 좌표 → 땅 위 점 */
  groundAt(px: number, py: number): THREE.Vector3 | null {
    const el = this.renderer.domElement;
    const r = el.getBoundingClientRect();
    const ndc = new THREE.Vector2(((px - r.left) / r.width) * 2 - 1, -((py - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2), p) ? p : null;
  }
  toScreen(x: number, y: number, z: number): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const el = this.renderer.domElement;
    return { x: ((v.x + 1) / 2) * el.clientWidth, y: ((1 - v.y) / 2) * el.clientHeight };
  }

  /* ───────── 매 프레임 ───────── */
  frame(dt: number, gameDt: number): void {
    this.time += dt;
    const g = this.game;
    const T = this.time;
    // 카메라
    if (this.mode === 'title') {
      const a = T * 0.06;
      this.camCur.pos.lerp(new THREE.Vector3(Math.sin(a) * 34, 26, -6 + Math.cos(a) * 34), 0.02);
      this.camCur.look.lerp(new THREE.Vector3(0, 0, -6), 0.05);
    } else {
      this.camCur.pos.lerp(this.camGoal.pos, 1 - Math.exp(-dt * 3));
      this.camCur.look.lerp(this.camGoal.look, 1 - Math.exp(-dt * 3));
    }
    const sh = this.fx.shake;
    this.camera.position.copy(this.camCur.pos).add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
    this.camera.lookAt(this.camCur.look);

    // 빈 자리 빛
    const cheap = g ? g.gold >= 50 : false;
    this.pads.forEach((p, i) => {
      const occ = !!g?.towers[i];
      p.ring.visible = !occ && this.mode === 'play';
      (p.ring.userData.plus as THREE.Group).visible = p.ring.visible;
      const m = p.ring.material as THREE.MeshBasicMaterial;
      const sel = this.selPad === i;
      m.color.set(sel ? 0xf2c94c : cheap ? 0x7fe3ff : 0x7a8a99);
      m.opacity = sel ? 1 : cheap ? 0.45 + 0.35 * Math.sin(T * 3 + i) : 0.3;
      (p.ring.userData.plus as THREE.Group).children.forEach((c) => (((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = m.opacity, ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).color.copy(m.color)));
    });

    // 깃발 펄럭
    if (this.flag) {
      const pa = this.flag.geometry.attributes.position as THREE.BufferAttribute,
        b = this.flag.userData.base as Float32Array;
      for (let i = 0; i < pa.count; i++) {
        const x = b[i * 3];
        pa.setZ(i, Math.sin(x * 5 - T * 6) * 0.08 * x);
      }
      pa.needsUpdate = true;
      this.flag.geometry.computeVertexNormals();
    }
    // 기지 방어막
    this.hqHit = Math.max(0, this.hqHit - dt * 1.8);
    if (this.hqShield) (this.hqShield.material as THREE.MeshBasicMaterial).opacity = this.hqHit * 0.45;

    if (g) {
      // 부대
      for (const t of g.towers) {
        if (!t) continue;
        let v = this.tv.get(t.uid);
        if (!v) {
          v = this.makeTower(t);
          this.tv.set(t.uid, v);
        }
        if (v.lv !== t.lv) {
          v.lv = t.lv;
          this.setStars(v);
        }
        v.body.rotation.y = t.yaw;
        v.recoil = Math.max(0, v.recoil - dt * 4);
        const rk = Math.sin(Math.min(1, v.recoil) * Math.PI) * 0.12;
        v.body.position.set(-Math.sin(t.yaw) * rk, 0, -Math.cos(t.yaw) * rk);
        v.stars.rotation.y = T;
      }
      for (const [uid, v] of this.tv) if (!g.towers.some((t) => t && t.uid === uid)) {
        this.scene.remove(v.g);
        this.tv.delete(uid);
      }
      // 적
      const camQ = this.camera.quaternion;
      for (const e of g.enemies) {
        let v = this.ev.get(e.uid);
        if (!v) {
          v = this.makeEnemy(e);
          this.ev.set(e.uid, v);
        }
        v.t += gameDt;
        v.g.position.set(e.x, e.y, e.z);
        (v.g.userData.mark as THREE.Mesh).position.y = -e.y + 0.08;
        let yd = e.dir - v.body.rotation.y;
        while (yd > Math.PI) yd -= Math.PI * 2;
        while (yd < -Math.PI) yd += Math.PI * 2;
        v.body.rotation.y += yd * Math.min(1, dt * 8);
        if (e.def.air) {
          v.body.rotation.z = -yd * 0.6;
          v.body.position.y = Math.sin(v.t * 2) * 0.12;
          if (v.rotor) v.rotor.rotation.y += dt * 30;
        } else if (e.def.id === 'inf') {
          v.body.children.forEach((c, i) => (c.position.y = Math.abs(Math.sin(v!.t * 7 + i)) * 0.06));
        } else {
          v.body.position.y = Math.abs(Math.sin(v.t * 9)) * 0.02;
          if (Math.random() < gameDt * 3) this.fx.puff(e.x - Math.sin(e.dir) * 0.8, 0.15, e.z - Math.cos(e.dir) * 0.8, 1, 0.5, 0.55, 0.2, 1.1);
        }
        const r = e.hp / e.maxHp;
        v.bar.visible = r < 0.999 || !!e.def.boss;
        v.bar.quaternion.copy(camQ);
        v.fill.scale.x = Math.max(0.001, r);
        v.fill.material = r > 0.6 ? this.barMat.g : r > 0.3 ? this.barMat.y : this.barMat.r;
        const hs = 1 + e.hitFlash * 0.4;
        v.body.scale.setScalar(hs);
        if (e.slow > 0 && Math.random() < dt * 4) this.fx.spark(e.x, e.y + 0.6, e.z, 1, [0.4, 0.8, 1], 0.6, 0.25);
      }
      // 날아가는 탄
      const live = new Set<number>();
      for (const p of g.projs) {
        live.add(p.uid);
        let m = this.pv.get(p.uid);
        if (!m) {
          m = this.makeProj(p.kind);
          this.pv.set(p.uid, m);
          this.scene.add(m);
        }
        const px = m.position.clone();
        m.position.set(p.x, p.y, p.z);
        if (px.lengthSq() > 0) m.lookAt(px.multiplyScalar(-1).add(m.position.clone().multiplyScalar(2)));
        if (p.kind === 'missile' || p.kind === 'arty' || p.kind === 'shell') this.fx.trail(p.x, p.y, p.z, p.kind);
      }
      for (const [uid, m] of this.pv) if (!live.has(uid)) {
        this.scene.remove(m);
        this.pv.delete(uid);
      }
    }
    // 잔해
    this.wrecks = this.wrecks.filter((w) => {
      w.life -= gameDt;
      if (w.air) {
        w.vy -= 9 * gameDt;
        w.g.position.y += w.vy * gameDt;
        w.g.rotation.y += w.spin * gameDt;
        w.g.rotation.z += w.spin * 0.3 * gameDt;
        this.fx.puff(w.g.position.x, w.g.position.y, w.g.position.z, 1, 0.5, 0.2, 0.1, 1.2);
        if (w.g.position.y <= 0.1) {
          w.air = false;
          w.g.position.y = 0.05;
          this.fx.boom(w.g.position.x, 0.2, w.g.position.z, 1.4, true);
          play('boom');
        }
      } else {
        w.smokeT -= gameDt;
        if (w.smokeT <= 0 && w.life > 2) {
          w.smokeT = 0.25;
          this.fx.puff(w.g.position.x, 0.6, w.g.position.z, 1, 0.7, 0.24, 0.9, 2.2);
          if (Math.random() < 0.5) this.fx.spark(w.g.position.x, 0.5, w.g.position.z, 1, [1, 0.5, 0.15], 0.5, 0.4);
        }
        if (w.life < 1.5) w.g.position.y -= gameDt * 0.5;
      }
      if (w.life <= 0) {
        this.scene.remove(w.g);
        return false;
      }
      return true;
    });
    // 공습 제트기
    this.jets = this.jets.filter((j) => {
      j.t += gameDt / 2.4;
      j.g.position.lerpVectors(j.from, j.to, j.t);
      this.fx.trail(j.g.position.x - Math.sin(j.g.rotation.y) * 1.2, j.g.position.y, j.g.position.z - Math.cos(j.g.rotation.y) * 1.2, 'shell');
      if (j.t >= 1) {
        this.scene.remove(j.g);
        return false;
      }
      return true;
    });
    this.cruises = this.cruises.filter((c) => {
      c.t += gameDt;
      const e = g?.enemies.find((q) => q.uid === c.tgt);
      if (e) c.to.set(e.x, e.y + 0.3, e.z);
      const k = Math.min(1, c.t / c.dur);
      const p = new THREE.Vector3().lerpVectors(c.from, c.to, k);
      p.y += Math.sin(k * Math.PI) * 9;
      c.g.lookAt(p.clone().add(p.clone().sub(c.g.position)));
      c.g.position.copy(p);
      this.fx.trail(p.x, p.y, p.z, 'cruise');
      if (k >= 1) {
        this.scene.remove(c.g);
        return false;
      }
      return true;
    });
    this.fx.update(gameDt > 0 ? gameDt : this.game?.over ? dt : dt * 0.3);
    this.renderer.render(this.scene, this.camera);
  }
  private makeProj(kind: string): THREE.Object3D {
    if (kind === 'missile') {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 6).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 }));
      g.add(b);
      return g;
    }
    const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'arty' ? 0.11 : 0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd08a }));
    return m;
  }
}

/** 모형 사진(카드에 넣을 작은 그림) — 따로 작은 화면에 한 장씩 찍음 */
export function snapshots(keys: string[], size = 160): Record<string, string> {
  const out: Record<string, string> = {};
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  let r: THREE.WebGLRenderer;
  try {
    r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return out;
  }
  r.setPixelRatio(1);
  r.setSize(size, size, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.outputColorSpace = THREE.SRGBColorSpace;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xdde8ff, 0x50442f, 1.6));
  const d = new THREE.DirectionalLight(0xffe7c4, 3);
  d.position.set(-3, 5, 4);
  sc.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
  for (const k of keys) {
    const tint = k.startsWith('e_') ? ENEMY_TINT : k.startsWith('t_') ? OUR_TINT : undefined;
    const o = model(k, tint);
    if (k === 't_mg') {
      const s = model('t_sand');
      s.position.z = 0.45;
      o.add(s);
    }
    o.rotation.y = k.startsWith('e_') ? -0.6 : 0.6 + Math.PI;
    if (k === 'e_inf') {
      const s2 = model('e_inf', ENEMY_TINT);
      s2.position.set(-0.35, 0, -0.3);
      o.add(s2);
    }
    sc.add(o);
    const b = new THREE.Box3().setFromObject(o);
    const c = b.getCenter(new THREE.Vector3()),
      s = b.getSize(new THREE.Vector3());
    const R = Math.max(s.x, s.y, s.z) * 0.62;
    cam.position.set(c.x + R * 1.6, c.y + R * 1.25, c.z + R * 2.3);
    cam.lookAt(c);
    r.render(sc, cam);
    out[k] = cv.toDataURL('image/png');
    sc.remove(o);
  }
  r.dispose();
  r.forceContextLoss();
  return out;
}

export const TOWER_MODEL: Record<TowerId, string> = { mg: 't_mg', tank: 't_tank', arty: 't_arty', aa: 't_aa', sam: 't_sam', ew: 't_ew' };
void TOWERS;
