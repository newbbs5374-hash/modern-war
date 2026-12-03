// @ts-nocheck — three.js 화면(연출 위주라 타입 검사는 끔). 규칙은 logic.ts
// 천년 전선 — 3D 육각 지도·도시·유닛·전투 연출
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { NATION, TERRAIN, UNIT } from './data';
import { cityById, unitById, visibleSet, type Ev, type Game } from './logic';

export const R = 2.2;
const SQ3 = Math.sqrt(3);
const BASE = import.meta.env.BASE_URL + 'civ/m/';
const FILES = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b1', 'c1', 'c2', 'c4', 'c5', 'c6', 'c7', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8', 'e1', 'e2', 'e3', 'e4', 'e5', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'c3', 'c4t',
  'anim-thrust', 'anim-sit', 'anim-dying_back', 'anim-hit2', 'anim-horse_idle', 'anim-horse_walk', 'anim-horse_canter'];

const TY = { grass: 0, plains: 0, desert: 0, tundra: 0, hill: 0.35, forest: 0.05, mountain: 0.45, coast: -0.3, ocean: -0.34 };
const SLOTS3 = [[-0.6, 0.3], [0.6, 0.3], [0, -0.55]];
const SLOTS2 = [[-0.55, 0], [0.55, 0]];

function rnd(i, k = 0) { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }

class ViewImpl {
  constructor(canvas) {
    this.canvas = canvas;
    this.mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 700;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.mobile, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio, this.mobile ? 1.5 : 2));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = (this.scene = new THREE.Scene()); s.background = new THREE.Color(0x8fb8d8); s.fog = new THREE.Fog(0x8fb8d8, 45, 95);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
    s.add(new THREE.HemisphereLight(0xdfefff, 0x4a5a35, 1.2));
    const sun = (this.sun = new THREE.DirectionalLight(0xfff1d6, 2.3)); sun.castShadow = true;
    sun.shadow.mapSize.set(this.mobile ? 1024 : 2048, this.mobile ? 1024 : 2048);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 }); sun.shadow.bias = -0.0008;
    s.add(sun, sun.target);
    this.G = {}; this.CLIPS = {}; this.HCLIPS = {};
    this.tweens = []; this.parts = []; this.lights = []; this.debris = []; this.shakeAmt = 0; this.speed = 1; this.fast = false;
    this.units = new Map(); this.cities = new Map(); this.impr = new Map(); this.huts = new Map();
    this.cam = { target: new THREE.Vector3(), dist: 38, pitch: 0.88, yaw: 0 }; this.camFocus = null;
    this.matCache = new Map();
    this.overlay = []; this.busy = false; this.onTap = null;
    this.clock = new THREE.Clock();
    this.initInput();
    addEventListener('resize', () => this.resize()); this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  // ---------- 불러오기 ----------
  async load(onProgress) {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); let n = 0;
    await Promise.all(FILES.map(async (f) => { this.G[f] = await loader.loadAsync(BASE + f + '.glb'); onProgress && onProgress(++n, FILES.length); }));
    const strip = (c, re) => { const cc = c.clone(); for (const tr of cc.tracks) if (re.test(tr.name)) { const v = tr.values; const x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } } return cc; };
    // 모델에 없는 뼈를 가리키는 트랙은 빼서 경고를 없앰
    const names = (k) => { const n = new Set(); this.G[k].scene.traverse(o => n.add(o.name)); return n; };
    const keep = (c, set) => { c.tracks = c.tracks.filter(t => set.has(t.name.slice(0, t.name.lastIndexOf('.')))); return c; };
    const hn = names('a1'), bn = names('b1');
    for (const k of ['a4', 'a3', 'a6', 'a1', 'anim-thrust', 'anim-sit', 'anim-dying_back', 'anim-hit2']) for (const c of this.G[k].animations) if (!this.CLIPS[c.name]) this.CLIPS[c.name] = keep(strip(c, /Hips\.position$/), hn);
    // 따로 받은 동작 파일(anim-*)은 위치 단위가 모델과 달라 엉덩이 위치값을 뺌
    for (const n of ['thrust', 'sit', 'dying_back', 'hit2']) if (this.CLIPS[n]) this.CLIPS[n].tracks = this.CLIPS[n].tracks.filter(t => !/\.position$/.test(t.name));
    for (const k of ['anim-horse_idle', 'anim-horse_walk', 'anim-horse_canter']) for (const c of this.G[k].animations) { const cc = keep(c.clone(), bn); cc.tracks = cc.tracks.filter(t => !/\.position$/.test(t.name)); this.HCLIPS[c.name] = cc; } // 말 동작의 위치값은 단위가 달라 빼고 회전만 씀
    // 투석기 몸통·미사일 차량 크기 정보
    this.tex = { fire: radialTex('rgba(255,240,200,1)', 'rgba(255,120,20,0)'), smoke: radialTex('rgba(120,115,110,.9)', 'rgba(90,90,90,0)'), dust: radialTex('rgba(190,170,130,.8)', 'rgba(160,140,100,0)'), flash: radialTex('rgba(255,255,255,1)', 'rgba(255,220,150,0)') };
  }

  // ---------- 지도 ----------
  hexPos(i) { const t = this.g.tiles[i]; return new THREE.Vector3(R * SQ3 * (t.q + t.r / 2), TY[t.t] > 0 ? TY[t.t] : 0, R * 1.5 * t.r); }
  groundY(i) { const t = this.g.tiles[i]; return t.t === 'hill' ? TY.hill : t.t === 'mountain' ? TY.mountain : t.t === 'coast' || t.t === 'ocean' ? -0.05 : 0; }
  build(g, human) {
    this.g = g; this.human = human;
    if (this.mapRoot) { this.scene.remove(this.mapRoot); }
    const root = (this.mapRoot = new THREE.Group()); this.scene.add(root);
    const shape = new THREE.Shape();
    for (let i = 0; i < 6; i++) { const a = (Math.PI / 180) * (60 * i + 30); const x = R * 0.985 * Math.cos(a), y = R * 0.985 * Math.sin(a); i ? shape.lineTo(x, y) : shape.moveTo(x, y); }
    this.hexShape = shape;
    const landGeo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 1 });
    landGeo.rotateX(-Math.PI / 2); landGeo.translate(0, -1, 0);
    const n = g.tiles.length;
    const land = (this.landMesh = new THREE.InstancedMesh(landGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), n));
    land.receiveShadow = true; root.add(land);
    const waterGeo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const water = (this.waterMesh = new THREE.InstancedMesh(waterGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }), n));
    root.add(water);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.tileColor = [];
    for (const t of g.tiles) {
      const p = this.hexPos(t.i); const T = TERRAIN[t.t];
      const c = new THREE.Color(T.color).offsetHSL(0, 0, (rnd(t.i) - 0.5) * 0.05); this.tileColor[t.i] = c;
      if (T.land) { const h = t.t === 'hill' ? 1 + TY.hill : t.t === 'mountain' ? 1 + TY.mountain : 1; sc.set(1, h, 1); m.compose(new THREE.Vector3(p.x, 0, p.z), q, sc); land.setMatrixAt(t.i, m); water.setMatrixAt(t.i, new THREE.Matrix4().makeScale(0, 0, 0)); }
      else { land.setMatrixAt(t.i, new THREE.Matrix4().makeScale(0, 0, 0)); m.makeTranslation(p.x, TY[t.t], p.z); water.setMatrixAt(t.i, m); }
    }
    // 바닥(바다 밑)
    const w = g.W * R * SQ3 + 40, h = g.H * R * 1.5 + 40;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d4f78, roughness: 1 }));
    floor.position.set(w / 2 - 20, -0.6, h / 2 - 20); root.add(floor);
    // 장식(숲·산·언덕 바위): 덩어리별 인스턴스(화면 밖은 안 그림)
    this.decor = [];
    const groups = new Map();
    for (const t of g.tiles) {
      let k = null, size = 0, off = [0, 0], rot = rnd(t.i, 2) * 6.28;
      if (t.t === 'forest') { k = rnd(t.i, 1) < 0.6 ? 'e2' : 'e1'; size = R * 1.35; }
      else if (t.t === 'mountain') { k = 'e3'; size = R * 1.7; }
      else if (t.t === 'hill' && rnd(t.i, 3) < 0.55) { k = 'e4'; size = R * 0.85; off = [(rnd(t.i, 4) - 0.5) * 1.6, (rnd(t.i, 5) - 0.5) * 1.6]; }
      if (!k) continue;
      const chunk = Math.floor(t.col / 7) + ':' + Math.floor(t.row / 6); const key = k + '|' + chunk;
      if (!groups.has(key)) groups.set(key, { k, size, list: [] });
      groups.get(key).list.push({ i: t.i, off, rot });
    }
    for (const { k, size, list } of groups.values()) {
      const { geo, mat } = this.bakeModel(k, size);
      const im = new THREE.InstancedMesh(geo, mat, list.length); im.castShadow = true; im.receiveShadow = true;
      list.forEach((d, j) => { const p = this.hexPos(d.i); p.y = this.groundY(d.i); const mm = new THREE.Matrix4().compose(p.add(new THREE.Vector3(d.off[0], 0, d.off[1])), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.rot), new THREE.Vector3(1, 1, 1)); d.m = mm; im.setMatrixAt(j, mm); im.setColorAt(j, new THREE.Color(1, 1, 1)); });
      im.computeBoundingSphere(); root.add(im); this.decor.push({ im, list });
    }
    // 국경선
    this.borderMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }));
    this.borderMesh.renderOrder = 2; root.add(this.borderMesh);
    // 선택 표시
    this.selRing = new THREE.Mesh(new THREE.RingGeometry(R * 0.78, R * 0.95, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.95, depthWrite: false }));
    this.selRing.visible = false; this.selRing.renderOrder = 3; root.add(this.selRing);
    this.fogKey = '';
    const c0 = g.cities.find(c => c.owner === human) || g.units.find(u => u.owner === human);
    if (c0) this.lookAt(c0.tile, true);
  }
  bakeModel(k, size, axis = 'max') {
    if (!this._baked) this._baked = {};
    const key = k + size + axis; if (this._baked[key]) return this._baked[key];
    const s = this.G[k].scene.clone(true); normalize(s, size, axis); s.updateMatrixWorld(true);
    let geo = null, mat = null;
    // 양자화된 좌표(정수)는 applyMatrix4에서 잘리므로 먼저 float로 바꾼 뒤 옮김
    s.traverse(o => { if (o.isMesh && !geo) { geo = toFloat(o.geometry); geo.applyMatrix4(o.matrixWorld); mat = o.material; } });
    return (this._baked[key] = { geo, mat });
  }
  modelClone(k, size, axis = 'max') { const s = this.G[k].scene.clone(true); normalize(s, size, axis); s.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return s; }

  // ---------- 상태 맞추기 ----------
  sync(g) {
    this.g = g; const H = this.human; const p = g.players[H];
    this.vis = visibleSet(g, H); this.seen = new Set([...p.seen, ...this.vis]);
    const key = this.vis.size + ':' + this.seen.size + ':' + [...this.vis].slice(0, 50).join(',');
    if (key !== this.fogKey) { this.fogKey = key; this.updateFog(); }
    this.updateBorders();
    // 도시
    for (const c of g.cities) {
      let v = this.cities.get(c.id);
      const stage = c.pop >= 8 || (c.buildings.includes('walls') && c.pop >= 5) ? 'd3' : c.pop >= 4 ? 'd2' : 'd1';
      if (v && (v.stage !== stage || v.owner !== c.owner)) { this.mapRoot.remove(v.root); v = null; }
      if (!v) {
        const root = new THREE.Group(); const pos = this.hexPos(c.tile); pos.y = this.groundY(c.tile); root.position.copy(pos);
        const m = this.modelClone(stage, R * (stage === 'd1' ? 1.55 : 1.75)); m.rotation.y = rnd(c.tile, 7) * 6.28; root.add(m);
        const ring = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R * 0.97, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: NATION[g.players[c.owner].nation].color, side: THREE.DoubleSide }));
        ring.position.y = 0.04; root.add(ring);
        const banner = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')), depthTest: false, transparent: true })); banner.renderOrder = 6; banner.position.y = 3.3; banner.scale.set(4.2, 1.05, 1); root.add(banner);
        v = { id: c.id, root, stage, owner: c.owner, banner, model: m, hp: -1 };
        this.cities.set(c.id, v); this.mapRoot.add(root);
        if (stage !== 'd1') this.cityGrowFx(c.tile);
      }
      v.root.visible = this.seen.has(c.tile);
      this.drawCityBanner(v, c, c.hp);
    }
    for (const [id, v] of this.cities) if (!g.cities.some(c => c.id === id)) { this.mapRoot.remove(v.root); this.cities.delete(id); }
    // 구역·농장·광산
    const want = new Map();
    for (const c of g.cities) {
      const own = g.players[c.owner];
      for (const i of c.worked) { const t = g.tiles[i]; if (t.dist) continue; if (t.t === 'grass' || t.t === 'plains') want.set(i, 'd7'); else if (t.t === 'hill' && own.techs.includes('mining')) want.set(i, 'd8'); }
    }
    for (const t of g.tiles) if (t.dist) want.set(t.i, { barracks: 'd5', campus: 'd4', market: 'd6' }[t.dist]);
    for (const t of g.tiles) if (t.hut) want.set(t.i, 'e5');
    for (const [i, v] of this.impr) if (want.get(i) !== v.k) { this.mapRoot.remove(v.obj); this.impr.delete(i); }
    for (const [i, k] of want) {
      if (!this.impr.has(i)) {
        const size = k === 'd7' ? R * 1.45 : k === 'd8' ? R * 1.25 : k === 'e5' ? R * 1.0 : R * 1.5;
        const o = this.modelClone(k, size); const pos = this.hexPos(i); pos.y = this.groundY(i); o.position.add(pos); o.rotation.y = Math.floor(rnd(i, 9) * 6) * Math.PI / 3;
        // 숲·바위 장식과 겹치면 장식을 숨김
        this.mapRoot.add(o); this.impr.set(i, { k, obj: o });
        if (k.startsWith('d4') || k === 'd5' || k === 'd6') this.cityGrowFx(i, 0.6);
      }
      this.impr.get(i).obj.visible = this.seen.has(i);
    }
    this.updateDecorHide(want);
    // 유닛
    const alive = new Set();
    for (const u of g.units) {
      alive.add(u.id);
      let v = this.units.get(u.id);
      if (v && (v.type !== u.type || v.owner !== u.owner)) { this.removeUnitVisual(v); v = null; }
      if (!v) v = this.makeUnit(u.id, u.type, u.owner, u.tile, u.hp);
      if (v.tile !== u.tile && !v.moving) { v.tile = u.tile; this.place(v); }
      if (v.hp !== u.hp) this.setHp(v, u.hp, false);
      v.root.visible = u.owner === H || this.vis.has(u.tile);
      v.lv = u.promos.length + 1; v.fort = u.fort; this.drawBanner(v);
    }
    for (const [id, v] of this.units) if (!alive.has(id) && !v.dying) this.removeUnitVisual(v);
  }
  updateDecorHide(want) {
    for (const { im, list } of this.decor) {
      list.forEach((d, j) => {
        const hide = !this.seen.has(d.i) || this.g.tiles[d.i].city >= 0 && this.cities.has(this.g.tiles[d.i].city) && this.g.cities.some(c => c.tile === d.i) || (want.has(d.i) && this.g.tiles[d.i].t !== 'mountain');
        im.setMatrixAt(j, hide ? ZERO : d.m);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  }
  updateFog() {
    const c = new THREE.Color(); const dark = new THREE.Color(0x1c2530);
    for (const t of this.g.tiles) {
      const seen = this.seen.has(t.i), vis = this.vis.has(t.i);
      if (!seen) c.copy(dark); else { c.copy(this.tileColor[t.i]); if (!vis) c.multiplyScalar(0.55).lerp(new THREE.Color(0x6a7684), 0.15); }
      if (TERRAIN[t.t].land) this.landMesh.setColorAt(t.i, c); else this.waterMesh.setColorAt(t.i, c);
      if (TERRAIN[t.t].land) this.waterMesh.setColorAt(t.i, c); else this.landMesh.setColorAt(t.i, c);
    }
    this.landMesh.instanceColor.needsUpdate = true; this.waterMesh.instanceColor.needsUpdate = true;
    for (const { im, list } of this.decor) { list.forEach((d, j) => im.setColorAt(j, this.vis.has(d.i) ? WHITE : FOGC)); im.instanceColor.needsUpdate = true; }
  }
  updateBorders() {
    const g = this.g; const pos = [], col = []; const c = new THREE.Color();
    const corner = (k) => { const a = (Math.PI / 180) * (60 * k + 30); return [Math.cos(a) * R, Math.sin(a) * R]; };
    // 방향 DIRS 순서 [1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1] 에 맞는 모서리(꼭짓점 번호)
    const edge = [[5, 0], [4, 5], [3, 4], [2, 3], [1, 2], [0, 1]];
    const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    for (const t of g.tiles) {
      if (t.owner < 0 || !this.seen.has(t.i)) continue;
      c.set(NATION[g.players[t.owner].nation].color);
      const p = this.hexPos(t.i); const y = (TERRAIN[t.t].land ? this.groundY(t.i) : -0.25) + 0.06;
      DIRS.forEach(([dq, dr], k) => {
        const nb = tileAtQR(g, t.q + dq, t.r + dr); if (nb && nb.owner === t.owner) return;
        const [a, b] = edge[k]; const A = corner(a), B = corner(b);
        // 꼭짓점: 모양 좌표(x, y)는 rotateX(-90) 후 (x, -y)
        const ax = p.x + A[0] * 0.97, az = p.z - A[1] * 0.97, bx = p.x + B[0] * 0.97, bz = p.z - B[1] * 0.97;
        const ix = p.x + A[0] * 0.8, iz = p.z - A[1] * 0.8, jx = p.x + B[0] * 0.8, jz = p.z - B[1] * 0.8;
        pos.push(ax, y, az, bx, y, bz, ix, y, iz, bx, y, bz, jx, y, jz, ix, y, iz);
        for (let n = 0; n < 6; n++) col.push(c.r, c.g, c.b);
      });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.borderMesh.geometry.dispose(); this.borderMesh.geometry = geo;
  }
  drawCityBanner(v, c, hp) {
    const g = this.g; const nat = NATION[g.players[c.owner].nation];
    const key = [c.name, c.pop, hp, c.owner, c.capital, c.build].join('|'); if (v.key === key) return; v.key = key;
    const cv = v.banner.material.map.image; cv.width = 512; cv.height = 128; const x = cv.getContext('2d'); x.clearRect(0, 0, 512, 128);
    x.fillStyle = 'rgba(10,16,24,.82)'; roundRect(x, 6, 10, 500, 76, 20); x.fill();
    x.fillStyle = nat.css; roundRect(x, 6, 10, 78, 76, 20); x.fill();
    x.fillStyle = '#fff'; x.font = 'bold 46px system-ui'; x.textAlign = 'center'; x.fillText(String(c.pop), 45, 64);
    x.textAlign = 'left'; x.font = 'bold 40px system-ui'; x.fillText((c.capital ? '★ ' : '') + c.name, 100, 62);
    const max = 200 + (c.buildings.includes('walls') ? 100 : 0);
    x.fillStyle = '#000b'; x.fillRect(16, 96, 480, 18); x.fillStyle = hp > max * 0.5 ? '#4cd964' : hp > max * 0.25 ? '#ffb020' : '#ff4a3a'; x.fillRect(18, 98, 476 * Math.max(0, hp) / max, 14);
    v.banner.material.map.needsUpdate = true;
  }

  // ---------- 유닛 만들기 ----------
  teamMat(mat, color) {
    const id = mat.uuid + ':' + color; if (this.matCache.has(id)) return this.matCache.get(id);
    const m = mat.clone(); const tc = new THREE.Color(color);
    m.onBeforeCompile = (sh) => {
      sh.uniforms.teamColor = { value: tc };
      sh.fragmentShader = 'uniform vec3 teamColor;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float mx = max(c.r,max(c.g,c.b)), mn = min(c.r,min(c.g,c.b));
          float sat = mx - mn; float lum = dot(c, vec3(.299,.587,.114));
          float k = smoothstep(.10,.03,sat) * smoothstep(.18,.32,lum);
          diffuseColor.rgb = mix(c, teamColor * (lum*1.55), k*.9); }`);
    };
    m.customProgramCacheKey = () => 'team' + color; this.matCache.set(id, m); return m;
  }
  tint(obj, color) { obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.material = this.teamMat(o.material, color); } }); }
  makeSoldier(model, color, weapon, i, slots, type) {
    const m = SkeletonUtils.clone(this.G[model].scene); normalize(m, 1.25, 'y'); this.tint(m, color);
    m.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    if (weapon) attachWeapon(m, weapon, this.G); if (type === 'swordsman' || type === 'knight') attachShield(m, this.G);
    const holder = new THREE.Group(); holder.add(m);
    const sl = slots[i] || [0, 0]; holder.position.set(sl[0], 0, sl[1]);
    const s = { holder, model: m, mixer: new THREE.AnimationMixer(m), alive: true, slot: sl, action: null };
    this.play(s, 'Idle_9', { loop: true, t: Math.random() * 2 });
    return s;
  }
  makeRider(color, weapon, i, slots, shield = false) {
    const holder = new THREE.Group(); const sl = slots[i]; holder.position.set(sl[0], 0, sl[1]);
    const horse = SkeletonUtils.clone(this.G.b1.scene); normalize(horse, 2.1); horse.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } }); holder.add(horse);
    const rider = SkeletonUtils.clone(this.G.a5.scene); normalize(rider, 1.3, 'y'); this.tint(rider, color); rider.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
    if (weapon) attachWeapon(rider, weapon, this.G); if (shield) attachShield(rider, this.G);
    holder.add(rider);
    const s = { holder, model: rider, horse, mixer: new THREE.AnimationMixer(rider), hmixer: new THREE.AnimationMixer(horse), alive: true, slot: sl, action: null, haction: null, mounted: true };
    this.play(s, 'sit', { loop: true, fade: 0 }); this.playHorse(s, 'horse_idle');
    if (!this._rideFit) {
      // 서 있는 말의 실제 뼈 위치로 크기·안장 높이를 잼(한 번만)
      s.hmixer.update(0.01); s.mixer.update(0.5); holder.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(holder.matrixWorld).invert(); const p = new THREE.Vector3();
      let top = 0, spine = null, hipsY = 0;
      horse.traverse(o => { if (o.isBone) { o.getWorldPosition(p); p.applyMatrix4(inv); top = Math.max(top, p.y); if (/spine_0?[23]$/i.test(o.name) && (!spine || p.y > spine.y)) spine = p.clone(); } });
      rider.traverse(o => { if (o.isBone && /Hips$/.test(o.name)) { o.getWorldPosition(p); p.applyMatrix4(inv); hipsY = p.y; } });
      const f = top > 0 ? 1.75 / top : 1; if (!spine) spine = new THREE.Vector3(0, top * 0.6, 0);
      this._rideFit = { f, saddle: spine.multiplyScalar(f), hipsY };
    }
    const fit = this._rideFit; horse.scale.multiplyScalar(fit.f); horse.position.multiplyScalar(fit.f);
    rider.position.set(fit.saddle.x, fit.saddle.y - fit.hipsY + 0.08, fit.saddle.z);
    return s;
  }
  makeUnit(id, type, owner, tile, hp) {
    const d = UNIT[type]; const color = NATION[this.g.players[owner].nation].color;
    const root = new THREE.Group(); this.scene.add(root);
    const v = { id, type, owner, tile, hp, d, root, soldiers: [], color, face: owner === this.human ? 0 : Math.PI };
    const inf = { settler: ['a5', null, 2], warrior: ['a1', 'club', 3], archer: ['a3', 'bow', 3], spearman: ['a2', 'spear', 3], swordsman: ['a4', 'sword', 3], crossbow: ['a3', 'bow', 3], musket: ['a6', 'rifle', 3], infantry: ['a6', 'rifle', 3], mg: ['a6', 'rifle', 3], future: ['a6', 'rifle', 3] }[type];
    if (inf) { const slots = inf[2] === 3 ? SLOTS3 : SLOTS2; for (let k = 0; k < inf[2]; k++) v.soldiers.push(this.makeSoldier(inf[0], color, inf[1], k, slots, type)); v.soldiers.forEach(s => root.add(s.holder)); if (type === 'future') v.soldiers.forEach(s => s.holder.scale.setScalar(1.1)); }
    else if (d.anim === 'mounted') { for (let k = 0; k < 2; k++) { const s = this.makeRider(color, type === 'knight' ? 'sword' : 'spear', k, [[-0.6, 0], [0.6, -0.2]], type === 'knight'); v.soldiers.push(s); root.add(s.holder); } }
    else if (d.anim === 'tank') { const t = type === 'railtank' ? this.railTank() : this.splitTank(); this.tint(t, color); v.tank = t; root.add(t); }
    else if (d.anim === 'missile') { const t = this.modelClone('c5', 2.9); t.rotation.y = Math.PI / 2; this.tint(t, color); v.truck = t; root.add(t); }
    else if (d.anim === 'siege') { v.cat = this.makeCatapult(color); root.add(v.cat); }
    else if (d.anim === 'naval') { const s = this.modelClone('c7', 3.2); s.rotation.y = Math.PI / 2; this.tint(s, color); v.ship = s; root.add(s); }
    const banner = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')), depthTest: false, transparent: true }));
    banner.scale.set(1.35, 1.35, 1); banner.renderOrder = 5; v.banner = banner; this.scene.add(banner);
    this.units.set(id, v); this.place(v); this.drawBanner(v);
    return v;
  }
  makeCatapult(color) {
    const g = new THREE.Group(); const body = this.modelClone('c1', 2.2); const b = new THREE.Box3().setFromObject(body); const sz = b.getSize(new THREE.Vector3());
    if (sz.x > sz.z) body.rotation.y = Math.PI / 2; g.add(body); this.tint(body, color);
    const pivot = new THREE.Group(); pivot.position.set(0, sz.y * 0.62, 0.25); g.add(pivot);
    const arm = this.modelClone('c2', 1.7); const ab = new THREE.Box3().setFromObject(arm); const as = ab.getSize(new THREE.Vector3());
    // 팔을 뒤(-Z)로 눕힘: 긴 축이 X면 Y축으로 돌림, 구멍 쪽(+X)이 회전 중심
    const holder = new THREE.Group(); holder.add(arm); arm.position.x = -ab.max.x; arm.position.y = -as.y / 2;
    holder.rotation.y = -Math.PI / 2; pivot.add(holder); pivot.rotation.x = 0.25;
    g.userData = { pivot, h: sz.y };
    return g;
  }
  splitTank() {
    if (!this._tankParts) this._tankParts = buildTankParts(this.G.c4.scene);
    const { hg, tg, mat, pivot, muzzleZ, muzzleY } = this._tankParts;
    const root = new THREE.Group(); const hull = new THREE.Group(); const turret = new THREE.Group();
    const hm = new THREE.Mesh(hg, mat), tm = new THREE.Mesh(tg, mat); hm.castShadow = tm.castShadow = true;
    hull.add(hm); turret.add(tm); turret.position.set(pivot.x, 0, pivot.z); hull.add(turret); root.add(hull);
    root.userData = { hull, turret, muzzleZ, muzzleY }; return root;
  }
  // 레일건 전차: Meshy 몸통(C3) + 포탑(C4)
  railTank() {
    const root = new THREE.Group(); const hull = new THREE.Group(); const turret = new THREE.Group();
    const h = this.modelClone('c3', 3.0); h.updateMatrixWorld(true); let hb = new THREE.Box3().setFromObject(h); const hs = hb.getSize(new THREE.Vector3());
    const hw = new THREE.Group(); hw.add(h); if (hs.x > hs.z) hw.rotation.y = Math.PI / 2; hull.add(hw); hw.updateMatrixWorld(true); hb = new THREE.Box3().setFromObject(hw);
    const t = this.modelClone('c4t', 2.3); const tw = new THREE.Group(); tw.add(t); tw.rotation.y = Math.PI / 2; turret.add(tw); tw.updateMatrixWorld(true); const tb = new THREE.Box3().setFromObject(tw);
    const tc = tb.getCenter(new THREE.Vector3()); tw.position.set(-tc.x, 0, -(tb.min.z + (tb.max.z - tb.min.z) * 0.3));
    turret.position.set(0, hb.max.y * 0.78, 0); hull.add(turret); root.add(hull);
    root.userData = { hull, turret, muzzleZ: tb.max.z - (tb.min.z + (tb.max.z - tb.min.z) * 0.3), muzzleY: (tb.max.y - tb.min.y) * 0.5 };
    return root;
  }
  drawBanner(v) {
    const key = [v.hp, v.lv, v.fort, v.owner].join('|'); if (v.bkey === key) return; v.bkey = key;
    const cv = v.banner.material.map.image; cv.width = 128; cv.height = 132; const x = cv.getContext('2d'); x.clearRect(0, 0, 128, 132);
    const css = NATION[this.g.players[v.owner].nation].css;
    x.fillStyle = css; x.strokeStyle = v.owner === this.human ? '#fff' : '#ffd0c8'; x.lineWidth = 6; x.beginPath(); x.moveTo(24, 10); x.lineTo(104, 10); x.lineTo(104, 70); x.lineTo(64, 92); x.lineTo(24, 70); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#fff'; x.font = 'bold 44px system-ui'; x.textAlign = 'center'; x.fillText(v.d.icon, 64, 62);
    if (v.lv > 1) { x.fillStyle = '#ffd54a'; x.font = 'bold 26px system-ui'; x.fillText('★'.repeat(v.lv - 1), 64, 124); }
    if (v.fort) { x.fillStyle = '#9fd0ff'; x.font = 'bold 26px system-ui'; x.fillText('🛡', 112, 30); }
    if (!v.d.civil) { x.fillStyle = '#000b'; x.fillRect(14, 96, 100, 12); x.fillStyle = v.hp > 50 ? '#4cd964' : v.hp > 25 ? '#ffb020' : '#ff4a3a'; x.fillRect(16, 98, 96 * Math.max(0, v.hp) / 100, 8); }
    v.banner.material.map.needsUpdate = true;
  }
  place(v) {
    const p = this.hexPos(v.tile); p.y = this.groundY(v.tile); if (v.ship) p.y = -0.2;
    v.root.position.copy(p); v.root.rotation.y = v.face;
    v.soldiers.forEach(s => { s.holder.position.set(s.slot[0], 0, s.slot[1]); s.holder.rotation.y = 0; s.home = s.holder.position.clone(); });
    v.banner.position.set(p.x, p.y + 2.7, p.z);
  }
  removeUnitVisual(v) { this.scene.remove(v.root); this.scene.remove(v.banner); this.units.delete(v.id); }
  play(s, name, { loop = false, t = 0, speed = 1, fade = 0.18, clampEnd = true } = {}) {
    const clip = this.CLIPS[name]; if (!clip) return 0;
    const a = s.mixer.clipAction(clip); a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = clampEnd; a.timeScale = speed; a.time = t;
    if (s.action && s.action !== a) a.crossFadeFrom(s.action, fade, false); a.play(); s.action = a; return clip.duration;
  }
  playHorse(s, name, { loop = true, t = 0, speed = 1 } = {}) {
    if (!s.hmixer) return;
    // horse_idle은 누워 쉬는 동작이라, 서 있는 자세는 걷기 첫 장면을 멈춰서 씀
    if (name === 'horse_idle') { name = 'horse_walk'; t = 0; speed = 0; }
    const clip = this.HCLIPS[name]; if (!clip) return;
    const a = s.hmixer.clipAction(clip); a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.timeScale = speed; a.time = t;
    if (s.haction && s.haction !== a) a.crossFadeFrom(s.haction, 0.2, false); a.play(); s.haction = a;
  }
  idle(v) { v.soldiers.forEach(s => { if (!s.alive) return; if (s.mounted) { this.play(s, 'sit', { loop: true }); this.playHorse(s, 'horse_idle'); } else this.play(s, 'Idle_9', { loop: true, t: Math.random() }); }); }
  walk(v, run = false) { v.soldiers.forEach(s => { if (!s.alive) return; if (s.mounted) this.playHorse(s, run ? 'horse_canter' : 'horse_walk'); else this.play(s, run ? 'Running' : 'Walking', { loop: true }); }); }

  // ---------- 시간 ----------
  wait(s) { return new Promise(r => this.tweens.push({ dur: s, t: 0, fn: () => {}, done: r })); }
  tween(dur, fn) { return new Promise(r => this.tweens.push({ dur, t: 0, fn, done: r })); }

  // ---------- 카메라·입력 ----------
  resize() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  lookAt(tile, instant = false, dist) { const p = this.hexPos(tile); const goal = { target: new THREE.Vector3(p.x, 0, p.z), dist: dist ?? this.cam.dist }; if (instant) { this.cam.target.copy(goal.target); this.cam.dist = goal.dist; this.camFocus = null; } else { this.camFocus = goal; this.releaseLater(); } }
  releaseLater() { clearTimeout(this._rel); this._rel = setTimeout(() => { if (!this.busy) this.camFocus = null; }, 900); }
  // 세로 화면에서도 두 유닛이 다 보이게 거리 계산
  focusPair(a, b, dist) {
    const sep = a.distanceTo(b); const half = Math.tan((this.camera.fov * Math.PI) / 360); const aspect = Math.min(1, this.camera.aspect);
    const need = (sep / 2 + 2.2) / (half * aspect) * 0.9;
    this.camFocus = { target: a.clone().lerp(b, 0.5).setY(0), dist: THREE.MathUtils.clamp(Math.max(dist * 0.8, need), 11, 42) };
  }
  initInput() {
    const c = this.canvas; const pointers = new Map(); let down = null, dragging = false, pinch = null;
    c.addEventListener('pointerdown', e => { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); down = { x: e.clientX, y: e.clientY, t0: this.cam.target.clone() }; dragging = false; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) { const [p1, p2] = [...pointers.values()]; const d = Math.hypot(p1.x - p2.x, p1.y - p2.y); if (pinch) { this.cam.dist = THREE.MathUtils.clamp(this.cam.dist * pinch / d, 9, 60); this.camFocus = null; } pinch = d; dragging = true; return; }
      if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 8) dragging = true;
      if (dragging) { this.camFocus = null; const k = this.cam.dist / (c.clientHeight || innerHeight) * 1.25; this.cam.target.copy(down.t0).add(new THREE.Vector3(-dx * k, 0, -dy * k * 1.35)); this.clampCam(); }
    });
    const up = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (!dragging && down && pointers.size === 0) { const i = this.pick(e.clientX, e.clientY); if (i >= 0 && this.onTap) this.onTap(i); } if (pointers.size === 0) down = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); down = null; pinch = null; });
    c.addEventListener('wheel', e => { this.cam.dist = THREE.MathUtils.clamp(this.cam.dist * (1 + Math.sign(e.deltaY) * 0.1), 9, 60); this.camFocus = null; e.preventDefault(); }, { passive: false });
  }
  clampCam() { if (!this.g) return; const w = this.g.W * R * SQ3, h = this.g.H * R * 1.5; this.cam.target.x = THREE.MathUtils.clamp(this.cam.target.x, -2, w); this.cam.target.z = THREE.MathUtils.clamp(this.cam.target.z, -2, h); }
  pick(cx, cy) {
    const rect = this.canvas.getBoundingClientRect(); const ndc = new THREE.Vector2((cx - rect.left) / rect.width * 2 - 1, -(cy - rect.top) / rect.height * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    // 땅 높이 0 평면과 만나는 점에서 가장 가까운 칸
    const hit = new THREE.Vector3(); if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.1), hit)) return -1;
    const r = hit.z / (R * 1.5), q = hit.x / (R * SQ3) - r / 2;
    // 육각 반올림
    let rq = Math.round(q), rr = Math.round(r), rs = Math.round(-q - r); const dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs + q + r);
    if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
    const t = tileAtQR(this.g, rq, rr); return t ? t.i : -1;
  }
  // 칸 표시: [{i, color, a}]
  mark(list, sel) {
    for (const o of this.overlay) this.mapRoot.remove(o); this.overlay = [];
    if (!this.fillGeo) this.fillGeo = new THREE.ShapeGeometry(this.hexShape).rotateX(-Math.PI / 2);
    for (const { i, color, a } of list) {
      const m = new THREE.Mesh(this.fillGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: a ?? 0.35, depthWrite: false }));
      const p = this.hexPos(i); m.position.set(p.x, (TERRAIN[this.g.tiles[i].t].land ? this.groundY(i) : -0.25) + 0.05, p.z); m.scale.setScalar(0.92); m.renderOrder = 3; this.mapRoot.add(m); this.overlay.push(m);
    }
    if (sel !== undefined && sel >= 0) { const p = this.hexPos(sel); this.selRing.position.set(p.x, this.groundY(sel) + 0.08, p.z); this.selRing.visible = true; } else this.selRing.visible = false;
  }

  // ---------- 효과 ----------
  puff(tex, pos, { vel = new THREE.Vector3(), size = 1, grow = 1, life = 1, add = false, color = 0xffffff, drag = 0.98, rise = 0 } = {}) {
    if (this.parts.length > 500) return;
    const m = new THREE.SpriteMaterial({ map: this.tex[tex], color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(m); s.position.copy(pos); s.scale.setScalar(size); this.scene.add(s);
    this.parts.push({ s, vel: vel.clone(), size, grow, life, t: 0, drag, rise });
  }
  flashLight(pos, color = 0xffaa55, power = 30, life = 0.25) { const l = new THREE.PointLight(color, power, 14, 2); l.position.copy(pos); this.scene.add(l); this.lights.push({ l, life, t: 0, p: power }); }
  explosion(pos, big = 1) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    this.flashLight(pos.clone().add(V(0, 1, 0)), 0xffb060, 60 * big, 0.4 * big);
    this.puff('flash', pos.clone().add(V(0, 0.6 * big, 0)), { size: 3 * big, grow: 1.5, life: 0.18, add: true });
    for (let i = 0; i < 12 * big; i++) this.puff('fire', pos.clone().add(V(0, 0.4, 0)), { vel: V((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6).multiplyScalar(big), size: (0.8 + Math.random()) * big, grow: 1.2, life: 0.45 + Math.random() * 0.3, add: true, drag: 0.9 });
    for (let i = 0; i < 10 * big; i++) this.puff('smoke', pos.clone().add(V(Math.random() - 0.5, 0.5, Math.random() - 0.5)), { vel: V((Math.random() - 0.5) * 2.5, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5).multiplyScalar(big), size: (1.2 + Math.random()) * big, grow: 2, life: 1.8 + Math.random(), drag: 0.95, color: 0x555049 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; this.puff('dust', pos.clone().add(V(0, 0.2, 0)), { vel: V(Math.cos(a) * 7 * big, 0.3, Math.sin(a) * 7 * big), size: 0.9 * big, grow: 1.5, life: 0.7, drag: 0.9 }); }
    this.spawnDebris(pos, big); this.shake(0.3 * big);
  }
  spawnDebris(pos, big) { if (!this.debGeo) { this.debGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12); this.debMat = new THREE.MeshStandardMaterial({ color: 0x4a4038 }); } for (let i = 0; i < 8 * big; i++) { const m = new THREE.Mesh(this.debGeo, this.debMat); m.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0)); this.scene.add(m); this.debris.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 7, 4 + Math.random() * 6, (Math.random() - 0.5) * 7), t: 0, y0: pos.y }); } }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  sparks(p) { p = p.clone(); p.y += 1; for (let i = 0; i < 10; i++) this.puff('fire', p, { vel: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5), size: 0.25, life: 0.3, add: true, color: 0xffe0a0 }); this.flashLight(p, 0xffd8a0, 10, 0.15); }
  floatText(pos, text, color = '#ff5a4a', scale = 1) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 96; const x = c.getContext('2d');
    x.font = 'bold 60px system-ui'; x.textAlign = 'center'; x.lineWidth = 10; x.strokeStyle = '#000a'; x.strokeText(text, 160, 70); x.fillStyle = color; x.fillText(text, 160, 70);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.scale.set(3 * scale, 0.9 * scale, 1); s.position.copy(pos); s.renderOrder = 10; this.scene.add(s);
    this.tween(1.5, k => { s.position.y = pos.y + k * 1.6; s.material.opacity = 1 - Math.max(0, k - 0.6) / 0.4; }).then(() => this.scene.remove(s));
  }
  cityGrowFx(i, big = 1) { const p = this.hexPos(i); p.y = this.groundY(i); for (let k = 0; k < 14 * big; k++) { const a = Math.random() * 6.28; this.puff('dust', p.clone().add(new THREE.Vector3(Math.cos(a) * 1.4, 0.3, Math.sin(a) * 1.4)), { vel: new THREE.Vector3(Math.cos(a) * 2, 1, Math.sin(a) * 2), size: 1.1, grow: 1.5, life: 1.1 }); } }
  smokeColumn(p, sec) { let t = 0; const id = setInterval(() => { t += 0.15; this.puff('smoke', p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 1, (Math.random() - 0.5) * 0.6)), { vel: new THREE.Vector3(0.3, 1.6, 0), size: 1, grow: 3, life: 3, color: 0x2e2b28 }); if (t > sec) clearInterval(id); }, 150); }

  // ---------- 피해·죽음 ----------
  center(v) { const p = this.hexPos(v.tile); p.y = this.groundY(v.tile); return p; }
  setHp(v, hp, anim = true) {
    v.hp = Math.max(0, hp); this.drawBanner(v);
    if (!v.soldiers.length) { if (anim && v.tank) { const h = v.tank.userData.hull; this.tween(0.35, k => { h.rotation.x = Math.sin(k * Math.PI * 3) * 0.06 * (1 - k); }); } return; }
    const n = v.soldiers.length; const want = v.hp <= 0 ? 0 : Math.ceil((v.hp / 100) * n);
    const alive = v.soldiers.filter(s => s.alive);
    alive.forEach((s, i) => {
      if (i >= want) { s.alive = false; if (!anim) { s.holder.visible = false; return; } this.wait(i * 0.12).then(() => { let d = 1.6; if (s.mounted) { this.tween(0.8, k => { s.holder.rotation.z = k * 1.2; }); } else d = this.play(s, Math.random() < 0.5 ? 'Dead' : 'dying_back', { speed: 1.2 }) / 1.2; this.wait(d + 0.8).then(() => this.tween(1.0, k => { s.holder.position.y = -k * 1.3; }).then(() => { s.holder.visible = false; })); }); }
      else if (anim) { if (s.mounted) this.tween(0.3, k => { s.holder.position.x = s.slot[0] + Math.sin(k * 20) * 0.05; }); else { this.play(s, Math.random() < 0.5 ? 'Hit_Reaction' : 'hit2', { speed: 1.5 }); this.wait(1.0).then(() => { if (s.alive && !v.busy) this.play(s, 'Idle_9', { loop: true }); }); } }
    });
  }
  killVisual(v) {
    v.dying = true; v.banner.visible = false;
    if (v.tank) { this.wait(0.3).then(() => { const p = this.center(v); this.explosion(p, 1.3); v.tank.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(0x2a2522); } }); this.smokeColumn(p, 6); }); this.wait(6).then(() => this.removeUnitVisual(v)); return; }
    if (v.truck || v.cat || v.ship) { this.wait(0.2).then(() => { this.explosion(this.center(v), 0.9); const o = v.truck || v.cat || v.ship; this.tween(1.5, k => { o.position.y = -k * (v.ship ? 1.5 : 0.6); o.rotation.z = k * 0.3; }).then(() => this.removeUnitVisual(v)); }); return; }
    this.wait(4).then(() => this.removeUnitVisual(v));
  }

  // ---------- 사건 연출 ----------
  visible(i) { return this.vis && this.vis.has(i); }
  async playEvent(ev, mineFast = false) {
    const g = this.g;
    switch (ev.k) {
      case 'spawn': { if (!this.units.has(ev.u)) { const v = this.makeUnit(ev.u, ev.type, ev.owner, ev.tile, 100); v.root.visible = ev.owner === this.human || this.visible(ev.tile); if (v.root.visible) { v.root.scale.setScalar(0.01); await this.tween(0.35, k => v.root.scale.setScalar(Math.max(0.01, k))); } } return; }
      case 'move': {
        const v = this.units.get(ev.u); if (!v) return;
        const show = ev.path.some(i => this.visible(i)) || ev.owner === this.human;
        if (!show || (this.fast && ev.owner !== this.human)) { v.tile = ev.path[ev.path.length - 1]; this.place(v); return; }
        if (ev.owner !== this.human && !this.fast) this.lookAt(ev.path[ev.path.length - 1]);
        await this.moveAlong(v, ev.path, ev.owner === this.human ? 0.42 : 0.3); return;
      }
      case 'attack': return this.attackFx(ev);
      case 'cityStrike': return this.cityStrikeFx(ev);
      case 'found': { const c = cityById(g, ev.city); if (c && this.seen && (this.visible(c.tile) || ev.owner === this.human)) { this.sync(g); this.cityGrowFx(c.tile, 1.5); this.lookAt(c.tile); await this.wait(0.6); } return; }
      case 'promote': { const v = this.units.get(ev.u); if (v && (ev.owner === this.human || this.visible(v.tile))) { const u = unitById(g, ev.u); if (u && u.type !== v.type) { this.removeUnitVisual(v); this.sync(g); } this.floatText(this.center(v).add(new THREE.Vector3(0, 3.6, 0)), '진급!', '#ffd54a'); } return; }
      case 'grow': { const c = cityById(g, ev.city); if (c && ev.owner === this.human) { const p = this.hexPos(c.tile); this.floatText(p.add(new THREE.Vector3(0, 4.2, 0)), '+1 인구', '#7dff9a', 0.8); } return; }
      case 'built': { const c = cityById(g, ev.city); if (c && ev.owner === this.human && ev.what.startsWith('b:')) { this.sync(g); } return; }
      case 'capture': { const c = cityById(g, ev.city); if (c && this.seen.has(c.tile)) { const p = this.hexPos(c.tile); this.lookAt(c.tile); this.floatText(p.add(new THREE.Vector3(0, 4.5, 0)), '점령!', '#ffd54a', 1.2); this.cityGrowFx(c.tile, 1.2); await this.wait(0.8); } return; }
      default: return;
    }
  }
  async moveAlong(v, path, per) {
    v.moving = true; this.walk(v);
    for (let k = 1; k < path.length; k++) {
      const a = this.hexPos(path[k - 1]); a.y = this.groundY(path[k - 1]); const b = this.hexPos(path[k]); b.y = this.groundY(path[k]); if (v.ship) { a.y = b.y = -0.2; }
      const yaw = Math.atan2(b.x - a.x, b.z - a.z); const y0 = v.root.rotation.y; let dy = yaw - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      await this.tween(per, t => { v.root.position.lerpVectors(a, b, t); v.root.rotation.y = y0 + dy * Math.min(1, t * 3); v.banner.position.set(v.root.position.x, v.root.position.y + 2.7, v.root.position.z); if (v.tank && Math.random() < 0.3) this.puff('dust', v.root.position.clone().add(new THREE.Vector3(0, 0.2, 0)), { size: 0.5, life: 0.6 }); });
      v.face = yaw; v.tile = path[k];
    }
    v.moving = false; this.idle(v); this.place(v);
  }
  faceTo(v, p) { const a = this.center(v); const yaw = Math.atan2(p.x - a.x, p.z - a.z); v.root.rotation.y = yaw; v.face = yaw; return yaw; }
  async attackFx(ev) {
    const g = this.g; const A = this.units.get(ev.a); const D = ev.d ? this.units.get(ev.d) : null; const C = ev.city ? this.cities.get(ev.city) : null;
    const show = this.visible(ev.from) || this.visible(ev.to) || ev.owner === this.human || (D && D.owner === this.human) || (ev.city && cityById(g, ev.city)?.owner === this.human);
    const pa = this.hexPos(ev.from); pa.y = this.groundY(ev.from); const pd = this.hexPos(ev.to); pd.y = this.groundY(ev.to);
    if (!A || !show) { if (A) { if (ev.killA) this.removeUnitVisual(A); else if (ev.advance || ev.capture) { A.tile = ev.to; this.place(A); } } if (D && ev.killD && !ev.capture) this.removeUnitVisual(D); return; }
    this.busy = true; A.busy = true; if (D) D.busy = true;
    this.focusPair(pa, pd, ev.ranged ? 16 : 12); await this.wait(0.45);
    this.faceTo(A, pd); if (D && !ev.ranged) this.faceTo(D, pa);
    const kind = A.d.anim; const hitD = () => { if (D) this.setHp(D, ev.hpD0 - ev.dmgD); if (C) { const c = cityById(g, ev.city); this.drawCityBanner(C, c || { name: '', pop: 0, owner: A.owner, capital: false, buildings: [] }, ev.hpD0 - ev.dmgD); this.puff('smoke', pd.clone().add(new THREE.Vector3(0, 1.5, 0)), { size: 2, grow: 2, life: 2, color: 0x555049 }); } if (ev.dmgD > 0) this.floatText(pd.clone().add(new THREE.Vector3(0, 3.4, 0)), '-' + ev.dmgD); };
    const hitA = () => { if (ev.dmgA > 0) { this.setHp(A, ev.hpA0 - ev.dmgA); this.floatText(pa.clone().add(new THREE.Vector3(0, 3.4, 0)), '-' + ev.dmgA); } };
    if (kind === 'melee' || kind === 'mounted' || (kind === 'rifle' && !ev.ranged && false) || kind === 'naval') await this.meleeFx(A, D, pa, pd, hitD, hitA, kind, ev);
    else if (kind === 'arrow') await this.arrowFx(A, pd, hitD);
    else if (kind === 'rifle') { await this.rifleFx(A, pa, pd, hitD); hitA(); }
    else if (kind === 'tank') { await this.tankFx(A, pa, pd, hitD); hitA(); }
    else if (kind === 'siege') await this.catapultFx(A, pa, pd, hitD);
    else if (kind === 'missile') await this.missileFx(A, pa, pd, hitD, ev);
    if (ev.splash) for (const s of ev.splash) { const v = this.units.get(s.u); if (v) { this.setHp(v, v.hp - s.dmg); this.floatText(this.center(v).add(new THREE.Vector3(0, 3.4, 0)), '-' + s.dmg); if (s.kill) this.killVisual(v); } }
    await this.wait(0.5);
    if (D && ev.killD) { if (ev.capture) { /* 민간인 포획: 다시 그림 */ this.removeUnitVisual(D); } else this.killVisual(D); }
    if (ev.killA) this.killVisual(A);
    else if (ev.advance || ev.capture) { await this.moveAlong(A, [ev.from, ev.to], 0.45); }
    this.idle(A); if (D && !ev.killD) this.idle(D);
    A.busy = false; if (D) D.busy = false; this.busy = false; this.releaseLater();
  }
  async meleeFx(A, D, pa, pd, hitD, hitA, kind, ev) {
    const as = A.soldiers.filter(s => s.alive); const dist = pa.distanceTo(pd) * 0.72;
    if (A.ship) { const s0 = A.root.position.clone(); const dir = pd.clone().sub(pa).normalize(); await this.tween(0.8, k => A.root.position.copy(s0).addScaledVector(dir, Math.sin(k * Math.PI / 2) * dist * 0.7)); this.sparks(pa.clone().lerp(pd, 0.6)); this.shake(0.2); hitD(); hitA(); await this.tween(0.8, k => A.root.position.copy(s0).addScaledVector(dir, (1 - k) * dist * 0.7)); return; }
    this.walk(A, true);
    await this.tween(kind === 'mounted' ? 0.75 : 0.9, k => as.forEach(s => { s.holder.position.z = s.slot[1] + k * dist; }));
    const ds = D ? D.soldiers.filter(s => s.alive) : [];
    if (D) { this.tween(0.3, k => ds.forEach(s => { s.holder.position.z = s.slot[1] + k * 0.5; })); ds.forEach(s => { if (s.mounted) return; this.play(s, D.d.id === 'spearman' ? 'thrust' : 'Left_Slash', { speed: 1.4, t: 0.2 }); }); }
    const atkClip = A.d.id === 'spearman' ? 'thrust' : 'Left_Slash';
    for (let round = 0; round < 2; round++) {
      as.forEach((s, i) => this.wait(i * 0.08).then(() => { if (s.mounted) { this.playHorse(s, 'horse_idle'); this.tween(0.4, k => { s.holder.rotation.x = -Math.sin(k * Math.PI) * 0.15; }); } else this.play(s, atkClip, { speed: 1.4, t: atkClip === 'thrust' ? 0.1 : 0.3 }); }));
      await this.wait(0.55); this.sparks(pa.clone().lerp(pd, 0.55)); await this.wait(0.5);
    }
    hitD(); hitA(); await this.wait(0.5);
    as.filter(s => s.alive).forEach(s => { s.holder.rotation.y = Math.PI; });
    this.walk(A);
    await this.tween(0.9, k => as.forEach(s => { if (s.alive) s.holder.position.z = s.slot[1] + (1 - k) * dist; }));
    as.forEach(s => { s.holder.rotation.y = 0; });
    if (D) ds.forEach(s => { if (s.alive) s.holder.position.z = s.slot[1]; });
  }
  async arrowFx(A, pd, hitD) {
    const as = A.soldiers.filter(s => s.alive);
    as.forEach(s => { s.holder.rotation.y = -Math.PI / 2; });
    as.forEach((s, i) => this.wait(i * 0.12).then(() => this.play(s, 'Archery_Shot', { t: 1.4, speed: 1.3 })));
    await this.wait((3.35 - 1.4) / 1.3);
    const flights = [];
    for (let vly = 0; vly < 2; vly++) as.forEach((s, i) => { const from = new THREE.Vector3(); s.holder.getWorldPosition(from); from.y += 1.1; const tgt = pd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2)); flights.push(this.wait(i * 0.1 + vly * 0.25).then(() => this.flyArrow(from, tgt))); });
    await Promise.all(flights); hitD(); await this.wait(0.6);
    as.forEach(s => { s.holder.rotation.y = 0; });
  }
  flyArrow(from, to) {
    if (!this.arrowGeo) { this.arrowGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.7, 4).rotateX(Math.PI / 2); this.arrowMat = new THREE.MeshStandardMaterial({ color: 0x5a4030 }); }
    let m; if (this.G.g7) { m = new THREE.Group(); const a = this.modelClone('g7', 0.8); a.rotation.y = Math.PI / 2; a.traverse(o => { if (o.isMesh) o.castShadow = false; }); m.add(a); } else m = new THREE.Mesh(this.arrowGeo, this.arrowMat); this.scene.add(m); const h = 2.5 + from.distanceTo(to) * 0.12; const prev = from.clone();
    return this.tween(0.9, k => { const p = from.clone().lerp(to, k); p.y += Math.sin(k * Math.PI) * h; m.position.copy(p); m.lookAt(p.clone().add(p.clone().sub(prev))); prev.copy(p); }).then(() => { this.puff('dust', to, { size: 0.5, life: 0.4 }); this.wait(1.2).then(() => this.scene.remove(m)); });
  }
  async rifleFx(A, pa, pd, hitD) {
    const as = A.soldiers.filter(s => s.alive); as.forEach(s => this.play(s, 'Walk_Forward_While_Shooting', { loop: true, t: Math.random() }));
    const dir = pd.clone().sub(pa).normalize();
    for (let b = 0; b < 14; b++) {
      const s = as[b % as.length]; const from = new THREE.Vector3(); s.holder.getWorldPosition(from); from.y += 1.05; from.addScaledVector(dir, 0.5);
      this.puff('flash', from, { size: 0.5, life: 0.06, add: true }); this.flashLight(from, 0xffd080, 6, 0.06);
      this.tracer(from, pd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 1.8)));
      await this.wait(0.09);
    }
    hitD(); this.idle(A);
  }
  tracer(from, to) { const geo = new THREE.BufferGeometry().setFromPoints([from, from.clone()]); const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe9a0, transparent: true })); this.scene.add(l); this.tween(0.12, k => { const p = from.clone().lerp(to, k); const tail = from.clone().lerp(to, Math.max(0, k - 0.35)); geo.setFromPoints([tail, p]); }).then(() => { this.puff('dust', to, { size: 0.35, life: 0.3 }); this.scene.remove(l); }); }
  async tankFx(A, pa, pd, hitD) {
    const { turret, hull, muzzleZ, muzzleY } = A.tank.userData; const want = 0; const from0 = turret.rotation.y;
    await this.tween(0.6, k => { turret.rotation.y = from0 + (want - from0) * (1 - Math.pow(1 - k, 3)); });
    for (let shot = 0; shot < 2; shot++) {
      A.tank.updateMatrixWorld(true); const muzzle = new THREE.Vector3(0, muzzleY, muzzleZ + 0.1); turret.localToWorld(muzzle);
      this.puff('flash', muzzle, { size: 2.2, life: 0.12, add: true }); this.flashLight(muzzle, 0xffc070, 40, 0.2);
      for (let i = 0; i < 6; i++) this.puff('smoke', muzzle, { vel: pd.clone().sub(pa).normalize().multiplyScalar(2 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2)), size: 0.9, grow: 2.5, life: 1.6, color: 0x8a847a });
      this.shake(0.15); this.tween(0.3, k => { hull.rotation.x = -Math.sin(k * Math.PI) * 0.05; });
      const target = pd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5, (Math.random() - 0.5) * 0.8));
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.08), new THREE.MeshBasicMaterial({ color: 0xffe0a0 })); this.scene.add(shell);
      await this.tween(0.22, k => { shell.position.lerpVectors(muzzle, target, k); });
      this.scene.remove(shell); this.explosion(target, 0.8);
      if (shot === 0) await this.wait(0.7);
    }
    hitD();
  }
  async catapultFx(A, pa, pd, hitD) {
    const { pivot, h } = A.cat.userData;
    await this.tween(0.5, k => { pivot.rotation.x = 0.25 - k * 0.2; });
    await this.tween(0.28, k => { pivot.rotation.x = 0.05 + k * 1.75; });
    const from = new THREE.Vector3(0, h * 1.4, 0.6); A.cat.localToWorld(from);
    if (!this.stoneGeo) { this.stoneGeo = new THREE.DodecahedronGeometry(0.22); this.stoneMat = new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 1 }); }
    const st = new THREE.Mesh(this.stoneGeo, this.stoneMat); st.castShadow = true; this.scene.add(st);
    const to = pd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6)); const hgt = 5 + from.distanceTo(to) * 0.25;
    await this.tween(1.15, k => { const p = from.clone().lerp(to, k); p.y += Math.sin(k * Math.PI) * hgt; st.position.copy(p); st.rotation.x += 0.2; });
    this.scene.remove(st); this.explosion(to, 0.75); hitD();
    await this.tween(0.8, k => { pivot.rotation.x = 1.8 - k * 1.55; });
  }
  async missileFx(A, pa, pd, hitD) {
    this.camFocus = { target: pa.clone(), dist: 14 }; await this.wait(0.4);
    const start = pa.clone().add(new THREE.Vector3(0, 1.4, 0));
    const holder = new THREE.Group(); const m = this.modelClone('c6', 2.0); this.tint(m, A.color); holder.add(m); this.scene.add(holder);
    for (let i = 0; i < 14; i++) this.puff('smoke', start.clone().setY(pa.y + 0.3), { vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 1.5, (Math.random() - 0.5) * 6), size: 1.5, grow: 2, life: 2.5, color: 0xb0aaa0, drag: 0.93 });
    this.flashLight(start, 0xffb060, 40, 0.5); this.shake(0.25);
    const top = pa.clone().lerp(pd, 0.5); top.y = 18 + pa.distanceTo(pd) * 0.35;
    const c1 = start.clone().add(new THREE.Vector3(0, 12, 0)), c2 = top.clone().lerp(pd, 0.3).setY(top.y);
    const bez = t => { const u = 1 - t; return start.clone().multiplyScalar(u * u * u).add(c1.clone().multiplyScalar(3 * u * u * t)).add(c2.clone().multiplyScalar(3 * u * t * t)).add(pd.clone().multiplyScalar(t * t * t)); };
    let prev = start.clone();
    await this.tween(2.8, k => {
      const t = Math.min(1, Math.max(0, k < 0.5 ? k * k * 1.2 : 1 - Math.pow(1 - k, 1.6) * 0.7)); const p = bez(t); holder.position.copy(p);
      const dv = p.clone().sub(prev); if (dv.lengthSq() > 1e-6) { holder.lookAt(p.clone().add(dv)); holder.rotateY(-Math.PI / 2); } prev.copy(p);
      this.puff('fire', p, { size: 0.9, life: 0.15, add: true }); this.puff('smoke', p, { vel: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.2, (Math.random() - 0.5) * 0.5), size: 0.9, grow: 2.5, life: 3, color: 0xd8d4cc, drag: 0.99 });
      this.camFocus = { target: p.clone().lerp(pd, 0.25).setY(0), dist: 16 + Math.sin(k * Math.PI) * 10 };
    });
    this.scene.remove(holder); this.camFocus = { target: pd.clone().setY(0), dist: 15 };
    this.explosion(pd, 2); this.shockwave(pd); this.smokeColumn(pd, 4); hitD(); await this.wait(1);
  }
  shockwave(p) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.2, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, depthWrite: false, side: THREE.DoubleSide })); ring.position.copy(p).setY(p.y + 0.25); this.scene.add(ring); this.tween(0.9, k => { ring.scale.setScalar(1 + k * 9); ring.material.opacity = 0.8 * (1 - k); }).then(() => this.scene.remove(ring)); }
  async cityStrikeFx(ev) {
    const g = this.g; const c = cityById(g, ev.city); const D = this.units.get(ev.d); if (!c || !D) return;
    const show = this.visible(c.tile) || this.visible(D.tile) || D.owner === this.human; const pd = this.center(D);
    if (!show) { if (ev.kill) this.removeUnitVisual(D); return; }
    this.busy = true; const pc = this.hexPos(c.tile); pc.y = 2.2; this.focusPair(pc, pd, 15); await this.wait(0.4);
    const modern = g.players[c.owner].techs.includes('gunpowder');
    if (modern) { for (let k = 0; k < 2; k++) { this.puff('flash', pc, { size: 1.6, life: 0.12, add: true }); this.flashLight(pc, 0xffc070, 30, 0.2); await this.wait(0.25); this.explosion(pd.clone().add(new THREE.Vector3((Math.random() - 0.5), 0.3, (Math.random() - 0.5))), 0.7); await this.wait(0.3); } }
    else { const fl = []; for (let k = 0; k < 6; k++) fl.push(this.wait(k * 0.08).then(() => this.flyArrow(pc.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.5, 0, (Math.random() - 0.5) * 1.5)), pd.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2))))); await Promise.all(fl); }
    this.setHp(D, D.hp - ev.dmg); this.floatText(pd.clone().add(new THREE.Vector3(0, 3.4, 0)), '-' + ev.dmg);
    await this.wait(0.6); if (ev.kill) this.killVisual(D); this.busy = false; this.releaseLater();
  }

  // ---------- 그리기 ----------
  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05) * this.speed * (this.fast ? 1.8 : 1);
    for (let i = this.tweens.length - 1; i >= 0; i--) { const w = this.tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.fn(k); if (k >= 1) { this.tweens.splice(i, 1); w.done && w.done(); } }
    for (const v of this.units.values()) if (v.root.visible) v.soldiers.forEach(s => { s.mixer.update(dt); s.hmixer && s.hmixer.update(dt); });
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { this.scene.remove(p.s); p.s.material.dispose(); this.parts.splice(i, 1); continue; } p.vel.multiplyScalar(Math.pow(p.drag, dt * 60)); p.vel.y += p.rise * dt; p.s.position.addScaledVector(p.vel, dt); p.s.scale.setScalar(p.size * (1 + p.grow * k)); p.s.material.opacity = 1 - k * k; }
    for (let i = this.lights.length - 1; i >= 0; i--) { const o = this.lights[i]; o.t += dt; o.l.intensity = o.p * Math.max(0, 1 - o.t / o.life); if (o.t > o.life) { this.scene.remove(o.l); this.lights.splice(i, 1); } }
    for (let i = this.debris.length - 1; i >= 0; i--) { const d = this.debris[i]; d.t += dt; d.v.y -= 18 * dt; d.m.position.addScaledVector(d.v, dt); d.m.rotation.x += dt * 8; if (d.m.position.y < d.y0 + 0.05) { d.m.position.y = d.y0 + 0.05; d.v.set(0, 0, 0); } if (d.t > 3) { this.scene.remove(d.m); this.debris.splice(i, 1); } }
    // 카메라
    const cam = this.cam; if (this.camFocus) { const f = 1 - Math.pow(0.02, dt); cam.target.lerp(this.camFocus.target, f); cam.dist += (this.camFocus.dist - cam.dist) * f; }
    const off = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
    this.camera.position.copy(cam.target).add(off);
    if (this.shakeAmt > 0) { this.camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.shakeAmt)); this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.2); }
    this.camera.lookAt(cam.target);
    this.sun.position.copy(cam.target).add(new THREE.Vector3(-14, 26, 12)); this.sun.target.position.copy(cam.target);
    const sh = Math.max(20, cam.dist * 0.9); Object.assign(this.sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh }); this.sun.shadow.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
  }
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color(1, 1, 1), FOGC = new THREE.Color(0.55, 0.57, 0.6);
function tileAtQR(g, q, r) { if (r < 0 || r >= g.H) return undefined; const col = q + Math.floor(r / 2); if (col < 0 || col >= g.W) return undefined; return g.tiles[r * g.W + col]; }
function radialTex(inner, outer) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner); gr.addColorStop(1, outer); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function normalize(obj, size, axis = 'max') {
  obj.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(obj); const s = b.getSize(new THREE.Vector3());
  const k = size / (axis === 'y' ? s.y : Math.max(s.x, s.y, s.z)); obj.scale.multiplyScalar(k);
  obj.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(obj); const c = b2.getCenter(new THREE.Vector3());
  obj.position.y -= b2.min.y; if (axis !== 'y') { obj.position.x -= c.x; obj.position.z -= c.z; } return obj;
}
function toFloat(geo) {
  const g2 = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) { const a = geo.attributes[k]; const arr = new Float32Array(a.count * a.itemSize); const src = a.isInterleavedBufferAttribute ? null : a.array; for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) { let v = a.getComponent(i, j); if (a.normalized && src && !(src instanceof Float32Array) && Math.abs(v) > 1.0001) v = THREE.MathUtils.denormalize(v, src); arr[i * a.itemSize + j] = v; } g2.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); }
  if (geo.index) g2.setIndex(geo.index.clone()); return g2;
}
// 전차: 하나로 나온 모델을 높이로 잘라 포탑(위)과 차체(아래)로 나눔
function buildTankParts(src) {
  const s = src.clone(true); normalize(s, 2.7); s.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(s); const cut = box.min.y + (box.max.y - box.min.y) * 0.5;
  const tp = [], tn = [], tu = [], hp = [], hn = [], hu = []; let mat;
  s.traverse(o => {
    if (!o.isMesh) return; mat = o.material; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld); const v = new THREE.Vector3(), n = new THREE.Vector3(); const vs = [], ns = [];
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); vs.push(v.x, v.y, v.z); if (N) { n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); ns.push(n.x, n.y, n.z); } }
    for (let i = 0; i < P.count; i += 3) { const cy = (vs[i * 3 + 1] + vs[i * 3 + 4] + vs[i * 3 + 7]) / 3; const up = cy > cut; for (let j = 0; j < 3; j++) { const q = (i + j) * 3; (up ? tp : hp).push(vs[q], vs[q + 1], vs[q + 2]); if (N) (up ? tn : hn).push(ns[q], ns[q + 1], ns[q + 2]); if (U) (up ? tu : hu).push(U.getX(i + j), U.getY(i + j)); } }
  });
  const mk = (p, n, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (n.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); if (u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g; };
  const hg = mk(hp, hn, hu), tg = mk(tp, tn, tu); tg.computeBoundingBox(); const c = new THREE.Vector3(); tg.boundingBox.getCenter(c);
  const pivot = new THREE.Vector3(c.x, 0, tg.boundingBox.min.z + (tg.boundingBox.max.z - tg.boundingBox.min.z) * 0.38); tg.translate(-pivot.x, 0, -pivot.z);
  return { hg, tg, mat, pivot, muzzleZ: tg.boundingBox.max.z - pivot.z, muzzleY: (tg.boundingBox.min.y + tg.boundingBox.max.y) / 2 };
}
// 무기(코드로 만든 것)
let wMat = null;
function weapon(kind) {
  if (!wMat) wMat = { iron: new THREE.MeshStandardMaterial({ color: 0xb8c0c8, metalness: 0.7, roughness: 0.35 }), wood: new THREE.MeshStandardMaterial({ color: 0x7a5330, roughness: 0.9 }), dark: new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.6 }) };
  const g = new THREE.Group(); const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  if (kind === 'sword') { add(new THREE.BoxGeometry(0.05, 0.62, 0.015), wMat.iron, 0, 0.36, 0); add(new THREE.BoxGeometry(0.2, 0.03, 0.04), wMat.dark, 0, 0.05, 0); add(new THREE.CylinderGeometry(0.018, 0.018, 0.14), wMat.wood, 0, -0.03, 0); }
  if (kind === 'spear') { add(new THREE.CylinderGeometry(0.018, 0.018, 1.9), wMat.wood, 0, 0.45, 0); add(new THREE.ConeGeometry(0.05, 0.2, 4), wMat.iron, 0, 1.48, 0); }
  if (kind === 'club') { add(new THREE.CylinderGeometry(0.03, 0.055, 0.55), wMat.wood, 0, 0.22, 0); }
  if (kind === 'bow') { const t = add(new THREE.TorusGeometry(0.5, 0.018, 6, 20, Math.PI * 0.8), wMat.wood, 0, 0, 0); t.rotation.z = Math.PI / 2 + Math.PI * 0.1; }
  if (kind === 'rifle') { add(new THREE.BoxGeometry(0.05, 0.75, 0.08), wMat.dark, 0, 0.25, 0); add(new THREE.BoxGeometry(0.04, 0.14, 0.12), wMat.dark, 0, 0.02, 0.06); }
  return g;
}
// Meshy 무기(G1~G6): 긴 쪽을 +Y로 세우고 손잡이를 원점에. [파일, 길이, 끝 방향(-1: 끝이 -X), 손잡이 위치(아래에서 비율)]
const WSPEC = { sword: ['g1', 0.9, -1, 0.1], spear: ['g2', 1.95, -1, 0.35], club: ['g5', 0.62, 1, 0.1], rifle: ['g6', 0.85, -1, 0.3], bow: ['g3', 1.05, -1, 0.5] };
const wCache = {};
function meshWeapon(kind, G) {
  const sp = WSPEC[kind]; if (!sp || !G || !G[sp[0]]) return null;
  const src = G[sp[0]].scene.clone(true); normalize(src, sp[1]);
  const inner = new THREE.Group(); inner.add(src); inner.rotation.z = sp[2] < 0 ? -Math.PI / 2 : Math.PI / 2;
  const mid = new THREE.Group(); mid.add(inner); mid.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(mid); const c = b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -(b.min.y + (b.max.y - b.min.y) * sp[3]), -c.z);
  src.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return mid;
}
function attachWeapon(model, kind, G) {
  const handName = kind === 'bow' ? 'LeftHand' : 'RightHand'; let hand; model.traverse(o => { if (o.isBone && o.name.endsWith(handName)) hand = o; }); if (!hand) return;
  const w = meshWeapon(kind, G) || weapon(kind); hand.add(w); model.updateMatrixWorld(true); const ws = new THREE.Vector3(); hand.getWorldScale(ws);
  const k = 1 / ws.x; w.scale.setScalar(k); w.position.set(0, 0.08 * k, 0);
  if (kind !== 'bow') {
    // 뼈대 기본 자세(A자)에서 무기가 몸 앞(+Z)을 향하게: 손 기준 회전을 세계 기준으로 계산
    const want = new THREE.Quaternion(); model.getWorldQuaternion(want); want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), kind === 'rifle' ? Math.PI / 2 : Math.PI / 2.6));
    const hq = new THREE.Quaternion(); hand.getWorldQuaternion(hq); w.quaternion.copy(hq.invert().multiply(want));
  }
}
// 방패(G4): 왼팔 바깥쪽, 앞을 바라보게
function attachShield(model, G) {
  if (!G || !G.g4) return; let arm; model.traverse(o => { if (o.isBone && o.name.endsWith('LeftForeArm')) arm = o; }); if (!arm) return;
  const s = G.g4.scene.clone(true); normalize(s, 0.55); const c = new THREE.Box3().setFromObject(s).getCenter(new THREE.Vector3()); s.position.sub(c);
  s.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const w = new THREE.Group(); w.add(s); arm.add(w); model.updateMatrixWorld(true);
  const ws = new THREE.Vector3(); arm.getWorldScale(ws); w.scale.setScalar(1 / ws.x);
  // 세계 기준으로 모델 왼쪽(+X)을 보게 돌린 뒤 팔 기준으로 바꿈
  const want = new THREE.Quaternion(); model.getWorldQuaternion(want); want.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2));
  const armQ = new THREE.Quaternion(); arm.getWorldQuaternion(armQ); w.quaternion.copy(armQ.invert().multiply(want));
  w.position.set(0, 0.14 / ws.x, 0);
}
// 화면 쪽은 타입 검사를 끈 파일이라 밖에서는 느슨한 타입으로 씀
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const View: any = ViewImpl;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type View = any;
