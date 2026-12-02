// 등불 원정대 — three.js 화면. logic.ts의 Run 상태를 읽어서 그리기만 해요.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ROOM, type Anim, type Ent, type Ev, type Run } from './logic';
import { FLOORS, type EnemyId, type HeroId } from './data';

const ROOT = `${import.meta.env.BASE_URL}lantern/models/`;
const CHAR_FILES = ['knight', 'mage', 'rogue', 'barbarian', 'skeleton_minion', 'skeleton_warrior', 'skeleton_rogue', 'skeleton_mage'];
const WEAPONS = ['skeleton_blade', 'skeleton_axe', 'skeleton_staff', 'skeleton_crossbow', 'skeleton_shield_small_a', 'skeleton_shield_large_a'];
const PIECES = [
  'floor_tile_large', 'floor_tile_large_rocks', 'floor_tile_small_broken_A', 'floor_dirt_large', 'wall', 'wall_corner', 'wall_cracked', 'wall_broken', 'wall_doorway',
  'wall_gated', 'wall_arched', 'pillar', 'pillar_decorated', 'torch_mounted', 'barrel_large', 'barrel_small_stack', 'box_stacked', 'crates_stacked', 'chest', 'chest_gold',
  'coin_stack_large', 'banner_patternA_red', 'banner_thin_blue', 'rubble_half', 'candle_triple', 'table_medium_broken', 'keg', 'column', 'sword_shield_broken', 'shelf_small_candles', 'trunk_large_A',
];

interface CharLook {
  file: string;
  show?: string[]; // 보일 무기 이름(나머지 무기는 숨김)
  right?: string; // 오른손에 붙일 무기
  left?: string;
  scale?: number;
  tint?: number;
}
const LOOK: Record<HeroId | EnemyId, CharLook> = {
  knight: { file: 'knight', show: ['1H_Sword', 'Round_Shield'] },
  mage: { file: 'mage', show: ['2H_Staff'] },
  rogue: { file: 'rogue', show: ['Knife', 'Knife_Offhand'] },
  barbarian: { file: 'barbarian', show: ['2H_Axe'] },
  minion: { file: 'skeleton_minion', right: 'skeleton_blade' },
  rogue_e: { file: 'skeleton_rogue', right: 'skeleton_blade' },
  warrior: { file: 'skeleton_warrior', right: 'skeleton_axe', left: 'skeleton_shield_large_a', scale: 1.12 },
  mage_e: { file: 'skeleton_mage', right: 'skeleton_staff' },
  archer: { file: 'skeleton_minion', right: 'skeleton_crossbow', tint: 0x9fd0a0 },
  boss: { file: 'skeleton_warrior', right: 'skeleton_axe', left: 'skeleton_shield_large_a', scale: 2.0, tint: 0xffb0a0 },
} as unknown as Record<HeroId | EnemyId, CharLook>;
function lookFor(e: Ent): CharLook {
  const L = LOOK as unknown as Record<string, CharLook>;
  if (e.side === 'enemy' && e.type === 'rogue') return L.rogue_e;
  if (e.side === 'enemy' && e.type === 'mage') return L.mage_e;
  return L[e.type];
}
const WEAPON_NAMES = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable', '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug'];

const CLIP: Record<Anim, string> = {
  idle: 'Idle', run: 'Running_A', attack: '1H_Melee_Attack_Slice_Diagonal', attack2: '1H_Melee_Attack_Chop', cast: 'Spellcast_Shoot', dodge: 'Dodge_Forward', hit: 'Hit_A',
  die: 'Death_A', spawn: 'Skeletons_Awaken_Standing', spin: '2H_Melee_Attack_Spin', block: 'Block', cheer: 'Cheer', shoot: 'Spellcast_Shoot',
};
const ONE_SHOT: Partial<Record<Anim, number>> = { attack: 0.42, attack2: 0.42, cast: 0.55, dodge: 0.32, hit: 0.35, die: 1.2, spawn: 1.0, spin: 1.0, block: 0.45, cheer: 2.0, shoot: 0.38 };

interface CharView {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  cur?: THREE.AnimationAction;
  curName: string;
  animN: number;
  oneShotT: number;
  flash: number;
  mats: THREE.MeshStandardMaterial[];
  hp?: THREE.Mesh;
  hpBg?: THREE.Mesh;
  gone: number;
}

interface Particle {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
  c: THREE.Color;
  g: number;
}

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  private gltfs = new Map<string, GLTF>();
  private pieces = new Map<string, THREE.Object3D>();
  private roomGroup = new THREE.Group();
  private chars = new Map<number, CharView>();
  private shotMeshes = new Map<number, THREE.Object3D>();
  private teleMeshes = new Map<number, { fill: THREE.Mesh; edge: THREE.Mesh }>();
  private orbMeshes = new Map<number, THREE.Mesh>();
  private lantern = new THREE.PointLight(0xffb85c, 30, 20, 1.4);
  private sun = new THREE.DirectionalLight(0x9fb4ff, 0.7);
  private torches: THREE.PointLight[] = [];
  private exitGlow: THREE.PointLight;
  private camTarget = new THREE.Vector3();
  private shake = 0;
  private builtFloor = -1;
  private parts: Particle[] = [];
  private partGeo = new THREE.BufferGeometry();
  private partPoints: THREE.Points;
  private rings: { m: THREE.Mesh; t: number; max: number; r: number }[] = [];
  private slashes: { m: THREE.Mesh; t: number }[] = [];
  chestObj: THREE.Object3D | null = null;
  private torchSpots: THREE.Vector3[] = [];
  private flashes: THREE.PointLight[] = [];
  private fx: { obj: THREE.Object3D; t: number; max: number; up: (k: number, dt: number) => void }[] = [];
  private swirlTex = swirlTexture();
  private glowTex = dotTexture();
  private blobTex = blobTexture();
  private bigParts: Particle[] = [];
  private bigGeo = new THREE.BufferGeometry();
  private tornado: THREE.Group | null = null;
  time = 0;
  slowMo = 0;

  constructor(canvas: HTMLCanvasElement) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = new THREE.Color(0x07090f);
    this.scene.fog = new THREE.Fog(0x07090f, 34, 70);
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.5, 120);
    this.scene.add(new THREE.HemisphereLight(0x5a6c99, 0x1a1410, 0.9));
    this.scene.add(new THREE.AmbientLight(0x2a3350, 0.6));
    this.sun.position.set(-8, 24, 6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    sc.left = -16;
    sc.right = 16;
    sc.top = 16;
    sc.bottom = -16;
    sc.far = 60;
    this.sun.shadow.bias = -0.0015;
    this.scene.add(this.sun, this.sun.target);
    this.lantern.castShadow = false;
    this.scene.add(this.lantern);
    this.exitGlow = new THREE.PointLight(0x8fd8ff, 0, 16, 1.5);
    this.scene.add(this.exitGlow, this.roomGroup);
    // 파티클
    const N = 700;
    this.partGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.partGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.partGeo.setDrawRange(0, 0);
    this.partPoints = new THREE.Points(
      this.partGeo,
      new THREE.PointsMaterial({ size: 0.45, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.partPoints.frustumCulled = false;
    this.scene.add(this.partPoints);
    // 큰 연기·불꽃 입자
    const NB = 260;
    this.bigGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 3), 3));
    this.bigGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NB * 3), 3));
    this.bigGeo.setDrawRange(0, 0);
    const bigPts = new THREE.Points(this.bigGeo, new THREE.PointsMaterial({ size: 1.6, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    bigPts.frustumCulled = false;
    this.scene.add(bigPts);
    // 폭발 순간 빛(돌려 씀)
    for (let i = 0; i < 3; i++) {
      const L = new THREE.PointLight(0xffa040, 0, 18, 1.6);
      this.flashes.push(L);
      this.scene.add(L);
    }
    // 후처리(빛 번짐)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.45, 0.92);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  async load(onProgress: (k: number) => void) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const all = [...CHAR_FILES, ...WEAPONS, ...PIECES.map((p) => 'd_' + p)];
    let done = 0;
    await Promise.all(
      all.map(async (f) => {
        const g = await loader.loadAsync(ROOT + f + '.glb');
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = !f.startsWith('d_floor');
            m.receiveShadow = true;
          }
        });
        if (f.startsWith('d_')) this.pieces.set(f.slice(2), g.scene);
        else this.gltfs.set(f, g);
        done++;
        onProgress(done / all.length);
      }),
    );
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private piece(name: string, x: number, z: number, rot = 0, y = 0, s = 1) {
    const src = this.pieces.get(name);
    if (!src) return null;
    const o = src.clone();
    o.position.set(x, y, z);
    o.rotation.y = rot;
    o.scale.setScalar(s);
    this.roomGroup.add(o);
    return o;
  }

  /** 같은 조각을 여러 개 한 번에 그림(큰 맵을 가볍게) */
  private instanced(name: string, list: { x: number; z: number; rot: number; y?: number }[], shadow: boolean) {
    const src = this.pieces.get(name);
    if (!src || !list.length) return;
    src.updateMatrixWorld(true);
    const tmp = new THREE.Object3D();
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const im = new THREE.InstancedMesh(m.geometry, m.material, list.length);
      list.forEach((t, i) => {
        tmp.position.set(t.x, t.y ?? 0, t.z);
        tmp.rotation.set(0, t.rot, 0);
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix.clone().multiply(m.matrixWorld));
      });
      im.castShadow = shadow;
      im.receiveShadow = true;
      this.roomGroup.add(im);
    });
  }

  /** 층이 바뀌면 방을 새로 지음 */
  buildRoom(run: Run) {
    this.builtFloor = run.floor;
    for (const c of [...this.roomGroup.children]) this.roomGroup.remove(c);
    this.chestObj = null;
    const hw = ROOM.hw;
    const hh = ROOM.hh;
    const rnd = seeded(run.floor * 97 + 13);
    const floor: { x: number; z: number; rot: number }[] = [];
    for (let x = -hw + 2; x < hw; x += 4) for (let z = -hh + 2; z < hh; z += 4) floor.push({ x, z, rot: Math.floor(rnd() * 4) * (Math.PI / 2) });
    this.instanced('floor_tile_large', floor, false);
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 1 }));
    dark.rotation.x = -Math.PI / 2;
    dark.position.y = -0.12;
    this.roomGroup.add(dark);
    // 벽
    const walls: Record<string, { x: number; z: number; rot: number }[]> = { wall: [], wall_cracked: [], wall_arched: [], wall_broken: [] };
    const kinds = Object.keys(walls);
    const pickW = () => kinds[rnd() < 0.7 ? 0 : 1 + Math.floor(rnd() * 3)];
    for (let x = -hw + 2; x < hw; x += 4) if (Math.abs(x) > 1) walls[pickW()].push({ x, z: -hh - 0.5, rot: 0 });
    for (let z = -hh + 2; z < hh; z += 4) {
      walls[pickW()].push({ x: -hw - 0.5, z, rot: Math.PI / 2 });
      walls[pickW()].push({ x: hw + 0.5, z, rot: -Math.PI / 2 });
    }
    for (const k of kinds) this.instanced(k, walls[k], true);
    this.piece('wall_doorway', 0, -hh - 0.5, 0);
    this.piece('wall_corner', -hw - 0.5, -hh - 0.5, 0);
    this.piece('wall_corner', hw + 0.5, -hh - 0.5, -Math.PI / 2);
    const cols: { x: number; z: number; rot: number }[] = [];
    for (let x = -hw; x <= hw; x += 4) cols.push({ x, z: hh + 0.4, rot: 0 });
    this.instanced('column', cols, true);
    // 깃발
    for (let x = -hw + 6; x < hw - 2; x += 12) this.piece(run.floor === FLOORS ? 'banner_patternA_red' : 'banner_thin_blue', x, -hh, 0);
    // 횃불(모형은 많이, 빛은 가까운 몇 개만)
    this.torchSpots = [];
    const torches: { x: number; z: number; rot: number; y: number }[] = [];
    for (let x = -hw + 4; x <= hw - 4; x += 8) torches.push({ x: x + 2, z: -hh, rot: 0, y: 2.4 });
    for (let z = -hh + 6; z < hh - 2; z += 9) {
      torches.push({ x: -hw, z, rot: Math.PI / 2, y: 2.4 });
      torches.push({ x: hw, z, rot: -Math.PI / 2, y: 2.4 });
    }
    this.instanced('torch_mounted', torches, false);
    for (const t of torches) {
      const p = new THREE.Vector3(t.x + Math.sin(t.rot) * 0.9, 3.2, t.z + Math.cos(t.rot) * 0.9);
      this.torchSpots.push(p);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xff9a3a, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.copy(p);
      fl.scale.setScalar(1.6);
      this.roomGroup.add(fl);
    }
    if (!this.torches.length) {
      for (let i = 0; i < 5; i++) {
        const L = new THREE.PointLight(0xff8a3a, 16, 13, 1.8);
        this.scene.add(L);
        this.torches.push(L);
      }
    }
    // 소품(종류별로 묶어서)
    const byKind = new Map<string, { x: number; z: number; rot: number }[]>();
    for (const p of run.props) {
      if (!byKind.has(p.kind)) byKind.set(p.kind, []);
      byKind.get(p.kind)!.push({ x: p.x, z: p.z, rot: p.rot });
    }
    for (const [k, list] of byKind) this.instanced(k, list, true);
    this.exitGlow.position.set(0, 2.5, -hh + 1);
    this.exitGlow.intensity = 0;
  }

  // ── 캐릭터 ──
  private makeChar(e: Ent): CharView {
    const look = lookFor(e);
    const g = this.gltfs.get(look.file)!;
    const root = skClone(g.scene);
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = e.side === 'hero';
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        if (look.tint) mat.color.multiply(new THREE.Color(look.tint));
        mat.emissive = new THREE.Color(0x000000);
        m.material = mat;
        mats.push(mat);
        if (look.show && WEAPON_NAMES.includes(o.name)) o.visible = look.show.includes(o.name);
        if (e.type === 'boss' && /Eyes/.test(o.name)) {
          mat.emissive = new THREE.Color(0xff2a10);
          mat.emissiveIntensity = 3;
        }
      }
    });
    const attach = (bone: string, w?: string) => {
      if (!w) return;
      const b = root.getObjectByName(bone);
      const wg = this.gltfs.get(w);
      if (!b || !wg) return;
      const wo = wg.scene.clone();
      wo.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = e.side === 'hero';
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          mat.emissive = new THREE.Color(0);
          m.material = mat;
          mats.push(mat);
        }
      });
      b.add(wo);
    };
    attach('handslot.r', look.right);
    attach('handslot.l', look.left);
    root.scale.setScalar(look.scale ?? 1);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false, opacity: 0.75 }));
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.04;
    blob.scale.setScalar(e.r * 1.6);
    root.add(blob);
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const c of g.animations) actions.set(c.name, mixer.clipAction(c));
    this.scene.add(root);
    const cv: CharView = { root, mixer, actions, curName: '', animN: -1, oneShotT: 0, flash: 0, mats, gone: 0 };
    if (e.side === 'enemy') {
      const w = e.type === 'boss' ? 3 : 1.3;
      cv.hpBg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false }));
      cv.hp = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.16), new THREE.MeshBasicMaterial({ color: e.type === 'boss' ? 0xff4a3a : 0xe04848, depthTest: false }));
      cv.hpBg.renderOrder = 10;
      cv.hp.renderOrder = 11;
      this.scene.add(cv.hpBg, cv.hp);
    }
    this.playClip(cv, e.anim, e);
    cv.animN = e.animN;
    return cv;
  }

  private playClip(cv: CharView, a: Anim, e: Ent) {
    let name = CLIP[a];
    if (e.side === 'enemy' && a === 'shoot' && e.type === 'archer') name = '1H_Ranged_Shoot';
    if (e.side === 'enemy' && a === 'attack2') name = '2H_Melee_Attack_Chop';
    if (e.side === 'hero' && e.type === 'mage' && (a === 'attack' || a === 'attack2')) name = 'Spellcast_Shoot';
    if (e.side === 'hero' && a === 'spawn') name = 'Idle';
    const act = cv.actions.get(name) ?? cv.actions.get('Idle');
    if (!act) return;
    const want = ONE_SHOT[a];
    act.reset();
    act.enabled = true;
    if (want) {
      act.setLoop(a === 'spin' ? THREE.LoopRepeat : THREE.LoopOnce, a === 'spin' ? 2 : 1);
      act.clampWhenFinished = true;
      let dur = want;
      if (e.side === 'enemy' && (a === 'attack' || a === 'attack2' || a === 'shoot' || a === 'cast')) dur = (e.type === 'boss' ? 1.0 : 0.6) + 0.35;
      act.timeScale = a === 'die' || a === 'cheer' || a === 'spawn' ? 1 : act.getClip().duration / (a === 'spin' ? dur / 2 : dur);
      cv.oneShotT = a === 'die' ? 999 : dur;
    } else {
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.timeScale = a === 'run' ? 1.1 : 1;
      cv.oneShotT = 0;
    }
    if (cv.cur && cv.cur !== act) cv.cur.fadeOut(0.12);
    act.fadeIn(0.12).play();
    cv.cur = act;
    cv.curName = a;
  }

  // ── 그리기 ──
  frame(run: Run, dt: number, events: Ev[]) {
    this.time += dt;
    if (this.builtFloor !== run.floor) this.buildRoom(run);
    const all = [run.hero, ...run.enemies];
    const seen = new Set<number>();
    for (const e of all) {
      seen.add(e.id);
      let cv = this.chars.get(e.id);
      if (!cv) {
        cv = this.makeChar(e);
        this.chars.set(e.id, cv);
      }
      cv.root.position.set(e.x, 0, e.z);
      // 부드럽게 돌기
      const cur = cv.root.rotation.y;
      let d = e.face - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      cv.root.rotation.y = cur + d * Math.min(1, dt * 16);
      if (cv.animN !== e.animN) {
        cv.animN = e.animN;
        this.playClip(cv, e.anim, e);
      } else if (cv.oneShotT > 0) {
        cv.oneShotT -= dt;
      } else if (e.state !== 'dead') {
        const base: Anim = e.moving || (e.side === 'hero' && run.dashT > 0) ? 'run' : 'idle';
        if (cv.curName !== base) this.playClip(cv, base, e);
      }
      cv.mixer.update(dt);
      // 맞았을 때 번쩍
      if (cv.flash > 0) cv.flash -= dt;
      const fl = Math.max(0, cv.flash) * 5;
      for (const m of cv.mats) if (!(e.type === 'boss' && m.emissiveIntensity === 3)) m.emissive.setRGB(fl, fl * 0.9, fl * 0.8);
      // 기절·느려짐 색
      if (e.slow > 0) for (const m of cv.mats) m.emissive.setRGB(0.05, 0.2, 0.45);
      if (cv.hp && cv.hpBg) {
        const show = e.state !== 'dead' && e.hp < e.maxHp;
        cv.hp.visible = cv.hpBg.visible = show;
        const top = e.type === 'boss' ? 5.6 : e.type === 'warrior' ? 3.3 : 3.0;
        cv.hpBg.position.set(e.x, top, e.z);
        cv.hp.position.set(e.x - ((1 - e.hp / e.maxHp) * (cv.hp.geometry as THREE.PlaneGeometry).parameters.width) / 2, top, e.z);
        cv.hp.scale.x = Math.max(0.001, e.hp / e.maxHp);
        cv.hp.quaternion.copy(this.camera.quaternion);
        cv.hpBg.quaternion.copy(this.camera.quaternion);
      }
    }
    for (const [id, cv] of this.chars) {
      if (seen.has(id)) continue;
      this.scene.remove(cv.root);
      if (cv.hp) this.scene.remove(cv.hp);
      if (cv.hpBg) this.scene.remove(cv.hpBg);
      this.chars.delete(id);
    }
    this.syncShots(run);
    this.syncTeles(run);
    this.syncOrbs(run, dt);
    for (const ev of events) this.onEvent(ev, run);
    // 출구 빛
    const clear = run.phase === 'choose' || run.phase === 'won';
    this.exitGlow.intensity += ((clear ? 50 : 0) - this.exitGlow.intensity) * Math.min(1, dt * 3);
    // 등불
    const h = run.hero;
    const flick = 1 + Math.sin(this.time * 13) * 0.04 + Math.sin(this.time * 7.3) * 0.05;
    this.lantern.position.set(h.x, 5.5, h.z + 1.2);
    this.lantern.intensity = 34 * flick * (run.bless.reach ? 1.15 : 1);
    // 가까운 횃불 5개에만 빛을 줌
    const near = [...this.torchSpots].sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
    for (let i = 0; i < this.torches.length; i++) {
      const sp = near[i];
      if (!sp) continue;
      this.torches[i].position.copy(sp);
      this.torches[i].intensity = 16 * (1 + Math.sin(this.time * 11 + i * 2.1) * 0.12 + Math.sin(this.time * 23 + i) * 0.06);
    }
    // 회오리·돌진 잔상
    if (this.tornado) {
      this.tornado.position.set(h.x, 0, h.z);
      if (run.spinT <= 0) {
        this.scene.remove(this.tornado);
        this.tornado = null;
      } else {
        this.tornado.children.forEach((c, i) => (c.rotation.z -= dt * (14 + i * 4)));
        if (Math.random() < 0.8) this.emit(h.x + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 2, h.z + (Math.random() - 0.5) * 6, 1, 0xffe3a0, 3, 0.4);
      }
    }
    if (run.chargeT > 0) {
      this.emit(h.x, 1.0, h.z, 3, 0x9fd8ff, 1.5, 0.45);
      this.emitBig(h.x, 0.6, h.z, 1, 0x3a5a88, 0.8, 0.5);
    }
    if (run.buffT > 0 && Math.random() < 0.5) this.emit(h.x, 1.6, h.z, 1, 0x8fe3ff, 2, 0.4);
    this.stepFx(dt);
    this.sun.position.set(h.x - 8, 24, h.z + 6);
    this.sun.target.position.set(h.x, 0, h.z);
    // 카메라
    const tx = THREE.MathUtils.clamp(h.x, -ROOM.hw + 7, ROOM.hw - 7);
    const tz = THREE.MathUtils.clamp(h.z, -ROOM.hh + 9, ROOM.hh - 7.5);
    this.camTarget.lerp(new THREE.Vector3(tx, 0, tz), Math.min(1, dt * 5));
    const sh = this.shake > 0 ? this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.camera.position.set(this.camTarget.x + (Math.random() - 0.5) * sh, 22 + (Math.random() - 0.5) * sh, this.camTarget.z + 17);
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 2);
    this.stepParticles(dt);
    this.stepRings(dt);
    this.composer.render();
  }

  private syncShots(run: Run) {
    const seen = new Set<number>();
    for (const s of run.shots) {
      seen.add(s.id);
      let m = this.shotMeshes.get(s.id);
      if (!m) {
        const col = s.kind === 'bolt' ? 0x8fe3ff : s.kind === 'curse' ? 0xc35bff : 0xffe3a0;
        if (s.kind === 'arrow') {
          m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 5), new THREE.MeshBasicMaterial({ color: col }));
          m.rotation.x = Math.PI / 2;
          const g = new THREE.Group();
          g.add(m);
          m = g;
        } else {
          const g = new THREE.Group();
          g.add(new THREE.Mesh(new THREE.SphereGeometry(s.r * 0.6, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })));
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false }));
          glow.scale.setScalar(s.r * 5);
          g.add(glow);
          m = g;
        }
        this.scene.add(m);
        this.shotMeshes.set(s.id, m);
      }
      m.position.set(s.x, 1.5, s.z);
      m.rotation.y = Math.atan2(s.dx, s.dz);
      if (s.kind !== 'arrow' && Math.random() < 0.7) this.emit(s.x, 1.5, s.z, 1, s.kind === 'bolt' ? 0x6fd0ff : 0xb04dff, 0.6, 0.35);
    }
    for (const [id, m] of this.shotMeshes)
      if (!seen.has(id)) {
        this.scene.remove(m);
        this.shotMeshes.delete(id);
      }
  }

  private syncTeles(run: Run) {
    const seen = new Set<number>();
    for (const t of run.teles) {
      seen.add(t.id);
      let tm = this.teleMeshes.get(t.id);
      if (!tm) {
        let g: THREE.BufferGeometry;
        let eg: THREE.BufferGeometry;
        if (t.shape === 'circle') {
          g = new THREE.CircleGeometry(1, 40);
          eg = new THREE.RingGeometry(0.94, 1, 48);
        } else if (t.shape === 'cone') {
          g = new THREE.CircleGeometry(1, 32, -t.arc / 2 + Math.PI / 2, t.arc);
          eg = new THREE.RingGeometry(0.94, 1, 32, 1, -t.arc / 2 + Math.PI / 2, t.arc);
        } else {
          g = new THREE.PlaneGeometry(0.25, 1).translate(0, 0.5, 0);
          eg = new THREE.PlaneGeometry(0.08, 1).translate(0, 0.5, 0);
        }
        const fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.35, depthWrite: false }));
        const edge = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.9, depthWrite: false }));
        for (const m of [fill, edge]) {
          m.rotation.x = -Math.PI / 2;
          m.renderOrder = 2;
          this.scene.add(m);
        }
        tm = { fill, edge };
        this.teleMeshes.set(t.id, tm);
      }
      const k = Math.min(1, t.t / t.total);
      const late = t.total - t.t < 0.35;
      for (const m of [tm.fill, tm.edge]) {
        m.position.set(t.x, 0.08, t.z);
        m.rotation.z = t.ang - Math.PI / 2 + (t.shape === 'line' ? Math.PI / 2 : 0);
      }
      if (t.shape === 'line') {
        tm.fill.scale.set(1, t.r, 1);
        tm.edge.scale.set(1, t.r, 1);
        (tm.fill.material as THREE.MeshBasicMaterial).opacity = late ? 0.75 : 0.3;
        tm.fill.rotation.z = t.ang + Math.PI;
        tm.edge.rotation.z = t.ang + Math.PI;
      } else {
        tm.edge.scale.setScalar(t.r);
        tm.fill.scale.setScalar(Math.max(0.01, t.r * k));
        (tm.fill.material as THREE.MeshBasicMaterial).opacity = late ? 0.55 : 0.3;
      }
      (tm.edge.material as THREE.MeshBasicMaterial).color.setHex(late ? 0xffe14a : 0xff6a4a);
    }
    for (const [id, tm] of this.teleMeshes)
      if (!seen.has(id)) {
        this.scene.remove(tm.fill, tm.edge);
        this.teleMeshes.delete(id);
      }
  }

  private orbGeo = new THREE.OctahedronGeometry(0.28);
  private orbMat = new THREE.MeshBasicMaterial({ color: 0xffd36b });
  private syncOrbs(run: Run, dt: number) {
    const seen = new Set<number>();
    for (const o of run.orbs) {
      seen.add(o.id);
      let m = this.orbMeshes.get(o.id);
      if (!m) {
        m = new THREE.Mesh(this.orbGeo, this.orbMat);
        this.scene.add(m);
        this.orbMeshes.set(o.id, m);
      }
      m.position.set(o.x, 0.9 + Math.sin(this.time * 6 + o.id) * 0.2, o.z);
      m.rotation.y += dt * 4;
    }
    for (const [id, m] of this.orbMeshes)
      if (!seen.has(id)) {
        this.scene.remove(m);
        this.orbMeshes.delete(id);
        const h = run.hero;
        this.emit(h.x, 1.4, h.z, 4, 0xffd36b, 2, 0.4);
      }
  }

  private onEvent(ev: Ev, run: Run) {
    switch (ev.t) {
      case 'hit': {
        if (ev.hero) {
          this.shake = Math.max(this.shake, 0.5);
          this.emit(ev.x, 1.4, ev.z, 10, 0xff3a3a, 4, 0.4);
          const cv = this.chars.get(run.hero.id);
          if (cv) cv.flash = 0.12;
        } else {
          this.emit(ev.x, 1.3, ev.z, ev.crit ? 12 : 4, ev.crit ? 0xffd36b : 0xdfe8ff, ev.crit ? 7 : 4, 0.35);
          if (ev.crit) {
            this.shake = Math.max(this.shake, 0.18);
            this.burst(ev.x, 1.3, ev.z, 1.6, 0xffd36b, 0.16);
          }
          for (const [id, cv] of this.chars) {
            const e = run.enemies.find((x) => x.id === id);
            if (e && Math.abs(e.x - ev.x) < 0.01 && Math.abs(e.z - ev.z) < 0.01) cv.flash = 0.1;
          }
        }
        break;
      }
      case 'swing': {
        const h = run.hero;
        this.swirl(h.x, h.z, run.def.range * run.reach());
        break;
      }
      case 'fire':
        if (ev.id === run.hero.id) this.burst(run.hero.x, 1.6, run.hero.z, 1.4, 0x8fe3ff, 0.15);
        break;
      case 'die':
        this.emit(ev.x, 1.2, ev.z, ev.boss ? 80 : 12, 0xcfd8e8, ev.boss ? 9 : 5, 0.7);
        this.emitBig(ev.x, 0.6, ev.z, ev.boss ? 30 : 3, 0x6a5a8a, 1.5, 0.8);
        if (ev.boss) {
          this.shake = 1.2;
          this.ring(ev.x, ev.z, 12, 0xffd36b, 1.2);
          this.lightFlash(ev.x, ev.z, 0xffd36b, 120, 0.8);
          this.chestObj = this.piece(run.chest ? 'chest_gold' : 'chest', ev.x, ev.z, 0);
        }
        break;
      case 'perfect':
        this.slowMo = 0.35;
        this.ring(run.hero.x, run.hero.z, 4, 0x8fe3ff, 0.45);
        this.emit(run.hero.x, 1.3, run.hero.z, 24, 0x8fe3ff, 6, 0.5);
        this.lightFlash(run.hero.x, run.hero.z, 0x8fe3ff, 50, 0.35);
        break;
      case 'dodge':
        this.emit(run.hero.x, 0.6, run.hero.z, 8, 0x9fb4ff, 2, 0.35);
        this.emitBig(run.hero.x, 0.3, run.hero.z, 3, 0x2a3550, 1, 0.4);
        break;
      case 'boom':
        if (ev.kind === 'fire') this.fireBlast(ev.x, ev.z, ev.r);
        else if (ev.kind === 'frost') this.frostNova(ev.x, ev.z, ev.r);
        else if (ev.kind === 'slam') {
          this.ring(ev.x, ev.z, ev.r, 0xff5a3a, 0.5);
          this.decal(ev.x, ev.z, ev.r * 0.9, 0x000000, 0.55, 2.5);
          this.emitBig(ev.x, 0.4, ev.z, 14, 0x6a4a3a, 3, 0.9);
          this.shake = Math.max(this.shake, 0.8);
        } else {
          this.burst(ev.x, 1, ev.z, ev.r * 1.4, 0xffc45a, 0.25);
          this.emit(ev.x, 0.8, ev.z, 14, 0xffc45a, 6, 0.5);
        }
        break;
      case 'skill':
        if (run.heroId === 'knight' && ev.which === 1) this.startTornado(run, ev.r);
        if (run.heroId === 'knight' && ev.which === 2) {
          this.ring(ev.x, ev.z, 3, 0x9fd8ff, 0.35);
          this.lightFlash(ev.x, ev.z, 0x9fd8ff, 40, 0.3);
        }
        break;
      case 'spawn': {
        const e = run.enemies.find((x) => x.id === ev.id);
        if (e) {
          this.emit(e.x, 0.3, e.z, e.type === 'boss' ? 60 : 8, 0x8a5bff, e.type === 'boss' ? 6 : 3, 0.8);
          if (e.type === 'boss') {
            this.shake = 0.8;
            this.lightFlash(e.x, e.z, 0x8a5bff, 90, 1);
          }
        }
        break;
      }
      case 'heal':
        this.emit(run.hero.x, 1.2, run.hero.z, 16, 0x6bff8a, 3, 0.6);
        break;
      case 'clear':
        this.ring(run.hero.x, run.hero.z, 10, 0xffd36b, 0.8);
        break;
      default:
        break;
    }
  }

  // ── 효과 ──
  private addFx(obj: THREE.Object3D, max: number, up: (k: number, dt: number) => void) {
    this.scene.add(obj);
    this.fx.push({ obj, t: 0, max, up });
    up(0, 0);
  }
  private stepFx(dt: number) {
    for (const f of this.fx) {
      f.t += dt;
      f.up(Math.min(1, f.t / f.max), dt);
    }
    for (const f of this.fx.filter((x) => x.t >= x.max)) {
      this.scene.remove(f.obj);
      f.obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
      });
    }
    this.fx = this.fx.filter((x) => x.t < x.max);
    for (const L of this.flashes) L.intensity = Math.max(0, L.intensity - dt * (L.userData.fade ?? 100));
  }
  private flatMat(tex: THREE.Texture, col: number) {
    return new THREE.MeshBasicMaterial({ map: tex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  }
  /** 기본 공격 360도 베기 */
  private swirl(x: number, z: number, r: number) {
    const g = new THREE.Group();
    const a = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flatMat(this.swirlTex, 0xfff0c8));
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flatMat(this.swirlTex, 0xffb85c));
    a.rotation.x = b.rotation.x = -Math.PI / 2;
    a.position.y = 1.0;
    b.position.y = 0.5;
    g.add(a, b);
    g.position.set(x, 0, z);
    const start = Math.random() * Math.PI * 2;
    this.addFx(g, 0.24, (k) => {
      a.rotation.z = start - k * Math.PI * 1.6;
      b.rotation.z = start - k * Math.PI * 1.3 + 0.6;
      a.scale.setScalar(r * (0.75 + 0.3 * k));
      b.scale.setScalar(r * (0.6 + 0.4 * k));
      (a.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      (b.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
    });
    for (let i = 0; i < 8; i++) {
      const ang = Math.random() * Math.PI * 2;
      this.emit(x + Math.sin(ang) * r * 0.9, 1, z + Math.cos(ang) * r * 0.9, 1, 0xffe3a0, 2.5, 0.3);
    }
  }
  /** 회전 베기: 영웅을 따라다니는 회오리 */
  private startTornado(run: Run, r: number) {
    if (this.tornado) this.scene.remove(this.tornado);
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flatMat(this.swirlTex, i % 2 ? 0xffd36b : 0xfff0c8));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.4 + i * 0.65;
      m.scale.setScalar(r * (1 - i * 0.12));
      (m.material as THREE.MeshBasicMaterial).opacity = 0.85 - i * 0.12;
      g.add(m);
    }
    g.position.set(run.hero.x, 0, run.hero.z);
    this.scene.add(g);
    this.tornado = g;
    this.ring(run.hero.x, run.hero.z, r, 0xffe3a0, 0.5);
    this.lightFlash(run.hero.x, run.hero.z, 0xffd36b, 50, 1);
  }
  /** 화염 폭발 */
  private fireBlast(x: number, z: number, r: number) {
    const ball = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xffa040, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.addFx(ball, 0.12, (k) => {
      ball.position.set(x, 9 * (1 - k) + 0.5, z);
      ball.scale.setScalar(2.2);
    });
    this.burst(x, 1.2, z, r * 2.6, 0xff8a2a, 0.45);
    this.burst(x, 1.2, z, r * 1.4, 0xfff0c0, 0.2);
    this.ring(x, z, r, 0xff7a2a, 0.45);
    this.decal(x, z, r * 0.9, 0x000000, 0.6, 3);
    this.emitBig(x, 0.5, z, 26, 0xff6a1a, 5, 0.7, 4);
    this.emitBig(x, 1.0, z, 10, 0x3a2a22, 2, 1.2, 3);
    this.emit(x, 0.6, z, 30, 0xffc45a, 9, 0.6);
    this.lightFlash(x, z, 0xff8a2a, 140, 0.5);
    this.shake = Math.max(this.shake, 0.45);
  }
  /** 서리 고리: 얼음 가시가 솟음 */
  private frostNova(x: number, z: number, r: number) {
    const g = new THREE.Group();
    const geo = new THREE.ConeGeometry(0.35, 2.2, 5);
    const mat = new THREE.MeshStandardMaterial({ color: 0xbfeaff, emissive: 0x3a8ad8, emissiveIntensity: 0.8, roughness: 0.2, transparent: true });
    const n = 16;
    const spikes: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const d = r * (0.55 + Math.random() * 0.35);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      m.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5);
      spikes.push(m);
      g.add(m);
    }
    g.position.set(x, 0, z);
    this.addFx(g, 1.1, (k) => {
      const up = k < 0.15 ? k / 0.15 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      for (const m of spikes) {
        m.scale.set(1, Math.max(0.01, up), 1);
        m.position.y = 1.1 * up - 0.1;
      }
      mat.opacity = Math.min(1, up * 1.2);
    });
    this.ring(x, z, r, 0x7fd8ff, 0.5);
    this.decal(x, z, r, 0x2a7ad8, 0.45, 2.5, true);
    this.emit(x, 1, z, 34, 0xcff4ff, 6, 0.8);
    this.lightFlash(x, z, 0x7fd8ff, 90, 0.5);
  }
  /** 바닥 자국(그을음·서리) */
  private decal(x: number, z: number, r: number, col: number, op: number, life: number, add = false) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({ map: add ? this.glowTex : this.blobTex, color: add ? col : 0xffffff, transparent: true, depthWrite: false, opacity: op, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.06, z);
    m.scale.setScalar(r);
    this.addFx(m, life, (k) => ((m.material as THREE.MeshBasicMaterial).opacity = op * (1 - k * k)));
  }
  /** 순간 번쩍(빛 구슬) */
  private burst(x: number, y: number, z: number, size: number, col: number, life: number) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: col, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(x, y, z);
    this.addFx(sp, life, (k) => {
      sp.scale.setScalar(size * (0.5 + k));
      sp.material.opacity = 1 - k;
    });
  }
  private lightFlash(x: number, z: number, col: number, power: number, life: number) {
    const L = this.flashes.reduce((a, b) => (a.intensity <= b.intensity ? a : b));
    L.color.setHex(col);
    L.position.set(x, 3, z);
    L.intensity = power;
    L.userData.fade = power / life;
  }

  private ring(x: number, z: number, r: number, col: number, life: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.12, z);
    this.scene.add(m);
    this.rings.push({ m, t: 0, max: life, r });
  }
  private stepRings(dt: number) {
    for (const r of this.rings) {
      r.t += dt;
      const k = r.t / r.max;
      r.m.scale.setScalar(Math.max(0.01, r.r * (0.3 + 0.7 * Math.min(1, k * 1.4))));
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
    }
    for (const r of this.rings.filter((x) => x.t >= x.max)) {
      this.scene.remove(r.m);
      r.m.geometry.dispose();
    }
    this.rings = this.rings.filter((x) => x.t < x.max);
    for (const s of this.slashes) {
      s.t -= dt;
      (s.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.t / 0.18) * 0.8;
    }
    for (const s of this.slashes.filter((x) => x.t <= 0)) {
      this.scene.remove(s.m);
      s.m.geometry.dispose();
    }
    this.slashes = this.slashes.filter((x) => x.t > 0);
  }

  emit(x: number, y: number, z: number, n: number, col: number, speed: number, life: number) {
    const c = new THREE.Color(col);
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 690) this.parts.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.parts.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.cos(a) * s, Math.random() * speed * 0.8, Math.sin(a) * s), life: life * (0.6 + Math.random() * 0.4), max: life, c, g: -6 });
    }
  }
  emitBig(x: number, y: number, z: number, n: number, col: number, speed: number, life: number, rise = 1.5) {
    const c = new THREE.Color(col);
    for (let i = 0; i < n; i++) {
      if (this.bigParts.length > 250) this.bigParts.shift();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.bigParts.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(Math.cos(a) * s, rise * (0.5 + Math.random()), Math.sin(a) * s), life: life * (0.6 + Math.random() * 0.4), max: life, c, g: 0 });
    }
  }
  private stepParticles(dt: number) {
    const pos = this.partGeo.getAttribute('position') as THREE.BufferAttribute;
    const col = this.partGeo.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.v.y += p.g * dt;
      p.v.multiplyScalar(1 - dt * 2);
      p.p.addScaledVector(p.v, dt);
      const k = p.life / p.max;
      pos.setXYZ(n, p.p.x, Math.max(0.05, p.p.y), p.p.z);
      col.setXYZ(n, p.c.r * k, p.c.g * k, p.c.b * k);
      n++;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    this.partGeo.setDrawRange(0, n);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    const bp = this.bigGeo.getAttribute('position') as THREE.BufferAttribute;
    const bc = this.bigGeo.getAttribute('color') as THREE.BufferAttribute;
    let m = 0;
    for (const p of this.bigParts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.v.multiplyScalar(1 - dt * 3);
      p.p.addScaledVector(p.v, dt);
      const k = p.life / p.max;
      bp.setXYZ(m, p.p.x, Math.max(0.1, p.p.y), p.p.z);
      bc.setXYZ(m, p.c.r * k * 0.8, p.c.g * k * 0.8, p.c.b * k * 0.8);
      m++;
    }
    this.bigParts = this.bigParts.filter((p) => p.life > 0);
    this.bigGeo.setDrawRange(0, m);
    bp.needsUpdate = true;
    bc.needsUpdate = true;
  }

  /** 월드 좌표 → 화면 좌표(0~1) */
  project(x: number, y: number, z: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, on: v.z < 1 };
  }
}

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
function seeded(s: number) {
  let a = s >>> 0;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

function swirlTexture() {
  // 둥글게 휘감는 베기 자국(가운데는 비고, 한쪽으로 꼬리가 흐려짐)
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const cx = 128;
  for (let i = 0; i < 220; i++) {
    const t = i / 220;
    const a = t * Math.PI * 2;
    const alpha = Math.pow(t, 1.6);
    const w = 6 + 22 * t;
    g.strokeStyle = `rgba(255,255,255,${alpha * 0.55})`;
    g.lineWidth = w;
    g.beginPath();
    g.arc(cx, cx, 100 - w / 2 + 6, a, a + 0.05);
    g.stroke();
  }
  const gr = g.createRadialGradient(cx, cx, 60, cx, cx, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.75, 'rgba(255,255,255,0.12)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,0.9)');
  gr.addColorStop(0.6, 'rgba(0,0,0,0.5)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
