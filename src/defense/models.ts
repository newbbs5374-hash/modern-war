// 최후 방어선 — 3D 모형 불러오기(저장소 public/battle3d/glb, 출처는 CREDITS 참고)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface Fit {
  file: string;
  rot?: number; // 앞쪽을 +Z로
  len?: number; // 가로·세로 중 긴 쪽 길이(월드 단위)
  h?: number; // 높이(월드 단위)
  bright?: number;
}
export const MODELS: Record<string, Fit> = {
  // 우리 부대
  t_mg: { file: 'Marine', h: 1.0 },
  t_sand: { file: 'DefSandbag', len: 1.7 },
  t_tank: { file: 'K2', rot: Math.PI, len: 2.35 },
  t_arty: { file: 'K9', rot: 0, len: 2.45 },
  t_aa: { file: 'Biho', rot: 0, len: 2.25 },
  t_sam: { file: 'SAM', rot: -Math.PI / 2, len: 2.4 },
  t_ew: { file: 'EW', rot: -Math.PI / 2, len: 2.2 },
  // 적
  e_inf: { file: 'Inf', h: 1.05 },
  e_ugv: { file: 'Ugv', len: 1.5 },
  e_ifv: { file: 'IFV', rot: 0, len: 2.1 },
  e_tank: { file: 'Tank', rot: Math.PI, len: 2.4 },
  e_bm: { file: 'BM', rot: Math.PI, len: 3.4 },
  e_eng: { file: 'Eng', len: 3.0 },
  e_shahed: { file: 'Shahed', rot: Math.PI, len: 1.3 },
  e_swarm: { file: 'Swarm', len: 0.95 },
  e_uav: { file: 'UAV', rot: Math.PI, len: 2.8 },
  e_heli: { file: 'Apache', rot: -Math.PI / 2, len: 2.8 },
  e_gunship: { file: 'Gunship', rot: Math.PI, len: 6 },
  // 지원
  f35: { file: 'F35', rot: Math.PI, len: 2.6 },
  tomahawk: { file: 'Tomahawk', rot: 0, len: 1.4 },
  // 기지
  radar: { file: 'DefRadar', len: 2.3 },
  bunker: { file: 'DefBunker', len: 2.4 },
  tent: { file: 'Tent', len: 1.7 },
  antenna: { file: 'Antenna_1', h: 2.6 },
  container: { file: 'Props_ContainerFull', len: 1.9 },
  crate: { file: 'Crate', h: 0.4 },
  barrel: { file: 'Barrel', h: 0.45 },
  sand: { file: 'DefSandbag', len: 1.6 },
  hedge: { file: 'DefHedgehog', h: 0.5 },
  barrier: { file: 'Barrier', len: 1.3 },
  // 주변
  tree1: { file: 'CommonTree_1', h: 3.0 },
  tree2: { file: 'CommonTree_2', h: 3.3 },
  tree3: { file: 'CommonTree_3', h: 2.9 },
  tree5: { file: 'CommonTree_5', h: 2.7 },
  pine1: { file: 'PineTree_1', h: 3.4 },
  pine2: { file: 'PineTree_2', h: 3.8 },
  pine3: { file: 'PineTree_3', h: 3.6 },
  birch: { file: 'BirchTree_1', h: 3.2 },
  dead: { file: 'CommonTree_Dead_1', h: 2.6 },
  rock1: { file: 'Rock_1', len: 0.9 },
  rock2: { file: 'Rock_2', len: 1.1 },
  rock5: { file: 'Rock_5', len: 1.4 },
  mrock: { file: 'Rock_Moss_1', h: 0.9 },
  bush: { file: 'Bush_1', h: 0.7 },
  bush2: { file: 'Bush_2', h: 0.6 },
  grass: { file: 'Grass', h: 0.35 },
  stump: { file: 'TreeStump', len: 0.6 },
  log: { file: 'WoodLog', len: 1.4 },
  ruinH: { file: 'RuinHouse', h: 2.2 },
  ruinB: { file: 'RuinBig', h: 3.2 },
  ruinP: { file: 'RuinPack', h: 2.4 },
  house: { file: 'Building2_Small', h: 2.2 },
  house2: { file: 'Building3_Small', h: 2.4 },
};

const ROOT = `${import.meta.env.BASE_URL}battle3d/glb/`;
const T: Record<string, THREE.Group> = {};

export function loadModels(onProgress: (k: number) => void): Promise<void> {
  const loader = new GLTFLoader();
  const keys = Object.keys(MODELS);
  const files = [...new Set(keys.map((k) => MODELS[k].file))];
  const raw: Record<string, THREE.Group> = {};
  let done = 0;
  return Promise.all(
    files.map(
      (f) =>
        new Promise<void>((res) => {
          loader.load(
            ROOT + f + '.glb',
            (g) => {
              raw[f] = g.scene;
              onProgress(++done / files.length);
              res();
            },
            undefined,
            () => {
              onProgress(++done / files.length);
              res();
            },
          );
        }),
    ),
  ).then(() => {
    for (const k of keys) {
      const fit = MODELS[k];
      const src = raw[fit.file];
      if (!src) continue;
      const o = src.clone(true);
      prepMaterials(o, k);
      const wrap = new THREE.Group();
      o.rotation.y = fit.rot ?? 0;
      wrap.add(o);
      wrap.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(wrap),
        sz = b.getSize(new THREE.Vector3());
      o.scale.multiplyScalar(fit.h ? fit.h / sz.y : (fit.len ?? 1) / Math.max(sz.x, sz.z));
      wrap.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(wrap),
        c = b2.getCenter(new THREE.Vector3());
      o.position.set(-c.x, -b2.min.y, -c.z);
      wrap.updateMatrixWorld(true);
      T[k] = wrap;
    }
  });
}

const matCache = new Map<THREE.Material, THREE.Material>();
function prepMaterials(o: THREE.Object3D, key: string): void {
  const nature = /^(tree|pine|birch|dead|rock|mrock|bush|grass|stump|log)/.test(key);
  o.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = key !== 'grass';
    mesh.receiveShadow = true;
    const one = (mt: THREE.Material): THREE.Material => {
      if (matCache.has(mt)) return matCache.get(mt)!;
      const n = mt.clone() as THREE.MeshStandardMaterial;
      const vc = !!mesh.geometry.attributes.color;
      if (n.color) {
        if (vc) n.color.setScalar(1.35);
        else {
          const c = n.color;
          c.setRGB(Math.min(1, c.r * 1.55 + 0.02), Math.min(1, c.g * 1.55 + 0.02), Math.min(1, c.b * 1.55 + 0.02));
        }
      }
      n.metalness = nature ? 0 : Math.min(0.35, n.metalness ?? 0);
      n.roughness = nature ? 0.95 : Math.max(0.55, n.roughness ?? 0.7);
      n.flatShading = nature || !mesh.geometry.attributes.normal;
      n.needsUpdate = true;
      matCache.set(mt, n);
      return n;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
}

export function has(k: string): boolean {
  return !!T[k];
}

const tintCache = new Map<string, Map<THREE.Material, THREE.Material>>();
export interface Tint {
  tag: string;
  hull: number;
  dark: number;
  light: number;
}
/** 모형 하나 복제. tint를 주면 밝기에 따라 그 편 색표로 다시 칠함(적·아군 구분) */
export function model(k: string, tint?: Tint): THREE.Group {
  const src = T[k];
  if (!src) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: 0x777777 })));
    return g;
  }
  const o = src.clone(true);
  if (tint) {
    const key = k + tint.tag;
    let cache = tintCache.get(key);
    if (!cache) tintCache.set(key, (cache = new Map()));
    const hull = new THREE.Color(tint.hull),
      dark = new THREE.Color(tint.dark),
      light = new THREE.Color(tint.light),
      track = new THREE.Color(0x26241f);
    // 이 모형 안에서 밝기 순위로 칠함(아주 어두운 모형도 검게 뭉개지지 않게)
    const ls: number[] = [];
    const hsl = { h: 0, s: 0, l: 0 };
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const c = (mt as THREE.MeshStandardMaterial).color;
        if (c && !(mt as THREE.MeshStandardMaterial).vertexColors) ls.push(c.getHSL(hsl, THREE.SRGBColorSpace).l);
      }
    });
    const lo = Math.min(...ls, 1),
      hi = Math.max(...ls, 0),
      span = hi - lo;
    o.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh) return;
      const one = (mt: THREE.Material): THREE.Material => {
        if (!cache!.has(mt)) {
          const n = mt.clone() as THREE.MeshStandardMaterial;
          if (n.color && n.vertexColors) {
            n.color.copy(hull).multiplyScalar(2.4);
          } else if (n.color) {
            n.color.getHSL(hsl, THREE.SRGBColorSpace);
            const r = span > 0.15 ? (hsl.l - lo) / span : hsl.l <= lo + 0.001 && ls.length > 1 ? 0.3 : 0.6;
            if (hsl.s > 0.45 && hsl.h > 0.45 && hsl.h < 0.6) n.color.set(0x2c4a5a);
            else if (r < 0.12 && span > 0.15) n.color.copy(track);
            else if (r < 0.42) n.color.copy(dark);
            else if (r < 0.8) n.color.copy(hull);
            else n.color.copy(light);
          }
          n.metalness = 0.15;
          n.roughness = 0.75;
          cache!.set(mt, n);
        }
        return cache!.get(mt)!;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
    });
  }
  return o;
}

/** 같은 모형을 많이 깔 때(나무·바위) — 그리기 횟수를 줄이려고 InstancedMesh로 */
export function scatter(k: string, mats: THREE.Matrix4[], shadow = true): THREE.Group {
  const out = new THREE.Group();
  const src = T[k];
  if (!src || !mats.length) return out;
  src.updateMatrixWorld(true);
  src.traverse((m) => {
    const mesh = m as THREE.Mesh;
    if (!mesh.isMesh) return;
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, mats.length);
    const rel = mesh.matrixWorld;
    const tmp = new THREE.Matrix4();
    mats.forEach((M, i) => im.setMatrixAt(i, tmp.multiplyMatrices(M, rel)));
    im.castShadow = shadow;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    out.add(im);
  });
  return out;
}
