// 천년 전선(가칭) — 게임 규칙(화면과 분리). 상태는 JSON 그대로 저장 가능한 모양
import {
  BUILDING, BUILDINGS, DIFFS, MAPS, NATION, NATIONS, PROMO, PROMOS, SKILLS, SPACESHIP_COST, TECH, TECHS, TERRAIN, UNIT, UNITS, XP_LEVELS,
  techCost, type Diff, type MapSize, type Terrain, type UnitDef,
} from './data';

export interface Tile { i: number; col: number; row: number; q: number; r: number; t: Terrain; owner: number; city: number; hut?: boolean; dist?: string }
export interface Unit {
  id: number; type: string; owner: number; tile: number; hp: number; moves: number; xp: number; promos: string[];
  acted: boolean; moved: boolean; fort: boolean; cd: number; boost: number; sleep?: boolean; goal?: number;
}
export interface City {
  id: number; name: string; owner: number; founder: number; tile: number; pop: number; food: number; prodStore: number; culture: number;
  build: string | null; buildings: string[]; hp: number; capital: boolean; struck: boolean; worked: number[]; ship?: number;
}
export interface Player {
  id: number; nation: string; human: boolean; alive: boolean; gold: number; sci: number; research: string | null; goal: string | null;
  techs: string[]; war: number[]; seen: number[]; capital: number; kills: number; lost: number; warSince: Record<string, number>;
}
export type Ev =
  | { k: 'move'; u: number; path: number[]; owner: number }
  | { k: 'attack'; a: number; d?: number; city?: number; from: number; to: number; dmgA: number; dmgD: number; killA: boolean; killD: boolean; ranged: boolean; capture?: boolean; advance?: boolean; owner: number; hpD0: number; hpA0: number; splash?: { u: number; dmg: number; kill: boolean }[] }
  | { k: 'cityStrike'; city: number; d: number; dmg: number; kill: boolean; owner: number }
  | { k: 'found'; city: number; owner: number }
  | { k: 'spawn'; u: number; owner: number; type: string; tile: number }
  | { k: 'promote'; u: number; owner: number }
  | { k: 'grow'; city: number; owner: number }
  | { k: 'built'; city: number; what: string; owner: number }
  | { k: 'tech'; p: number; tech: string; owner: number }
  | { k: 'capture'; city: number; from: number; to: number; owner: number }
  | { k: 'war'; a: number; b: number; owner: number }
  | { k: 'peace'; a: number; b: number; owner: number }
  | { k: 'hut'; u: number; text: string; owner: number }
  | { k: 'dead'; p: number; owner: number }
  | { k: 'win'; p: number; how: string; owner: number };

export interface Game {
  v: number; seed: number; rng: number; W: number; H: number; size: MapSize; diff: Diff;
  tiles: Tile[]; units: Unit[]; cities: City[]; players: Player[];
  turn: number; maxTurn: number; nextId: number; cur: number;
  winner: { p: number; how: string } | null; log: string[]; events: Ev[];
}

// ---------- 난수 ----------
export function rand(g: Game): number {
  g.rng = (g.rng + 0x6d2b79f5) | 0; let t = g.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (g: Game, n: number) => Math.floor(rand(g) * n);

// ---------- 육각 칸 ----------
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export function tileAt(g: Game, q: number, r: number): Tile | undefined {
  if (r < 0 || r >= g.H) return undefined; const col = q + Math.floor(r / 2);
  if (col < 0 || col >= g.W) return undefined; return g.tiles[r * g.W + col];
}
export function neighbors(g: Game, i: number): number[] {
  const t = g.tiles[i]; const out: number[] = [];
  for (const [dq, dr] of DIRS) { const n = tileAt(g, t.q + dq, t.r + dr); if (n) out.push(n.i); }
  return out;
}
export function hexDist(g: Game, a: number, b: number): number {
  const A = g.tiles[a], B = g.tiles[b];
  return (Math.abs(A.q - B.q) + Math.abs(A.q + A.r - B.q - B.r) + Math.abs(A.r - B.r)) / 2;
}
export function within(g: Game, i: number, rad: number): number[] {
  const t = g.tiles[i]; const out: number[] = [];
  for (let dq = -rad; dq <= rad; dq++) for (let dr = Math.max(-rad, -dq - rad); dr <= Math.min(rad, -dq + rad); dr++) { const n = tileAt(g, t.q + dq, t.r + dr); if (n) out.push(n.i); }
  return out;
}

// ---------- 지도 만들기 ----------
function noiseField(g: Game, W: number, H: number, scale: number): number[] {
  const gw = Math.ceil(W / scale) + 2, gh = Math.ceil(H / scale) + 2; const grid: number[] = [];
  for (let i = 0; i < gw * gh; i++) grid.push(rand(g));
  const sm = (x: number) => x * x * (3 - 2 * x); const out: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = x / scale, fy = y / scale; const x0 = Math.floor(fx), y0 = Math.floor(fy); const tx = sm(fx - x0), ty = sm(fy - y0);
    const v = (a: number, b: number) => grid[b * gw + a];
    const top = v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx, bot = v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx;
    out.push(top * (1 - ty) + bot * ty);
  }
  return out;
}
function genMap(g: Game) {
  const { W, H } = g;
  const e1 = noiseField(g, W, H, 5), e2 = noiseField(g, W, H, 2.5), moist = noiseField(g, W, H, 4), rough = noiseField(g, W, H, 2);
  const elev: number[] = [];
  for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
    const i = row * W + col; const nx = (col + 0.5) / W * 2 - 1, ny = (row + 0.5) / H * 2 - 1;
    const fall = Math.max(Math.abs(nx) ** 3, Math.abs(ny) ** 3) * 0.9 + (nx * nx + ny * ny) * 0.12;
    elev.push(e1[i] * 0.7 + e2[i] * 0.3 - fall);
  }
  const sorted = [...elev].sort((a, b) => a - b); const seaLevel = sorted[Math.floor(sorted.length * 0.42)]; const mtLevel = sorted[Math.floor(sorted.length * 0.97)];
  g.tiles = [];
  for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
    const i = row * W + col; const q = col - Math.floor(row / 2); let t: Terrain;
    const lat = Math.abs((row + 0.5) / H * 2 - 1);
    if (elev[i] < seaLevel) t = 'ocean';
    else if (elev[i] > mtLevel) t = 'mountain';
    else if (rough[i] > 0.72) t = 'hill';
    else if (lat > 0.82) t = 'tundra';
    else if (moist[i] < 0.25 && lat < 0.5) t = 'desert';
    else if (moist[i] > 0.62) t = 'forest';
    else t = moist[i] > 0.42 ? 'grass' : 'plains';
    g.tiles.push({ i, col, row, q, r: row, t, owner: -1, city: -1 });
  }
  for (const t of g.tiles) if (t.t === 'ocean' && neighbors(g, t.i).some(n => TERRAIN[g.tiles[n].t].land)) t.t = 'coast';
}
function landComponents(g: Game): number[][] {
  const seen = new Uint8Array(g.tiles.length); const comps: number[][] = [];
  for (const t of g.tiles) {
    if (seen[t.i] || !TERRAIN[t.t].pass || !TERRAIN[t.t].land) continue;
    const comp: number[] = []; const st = [t.i]; seen[t.i] = 1;
    while (st.length) { const c = st.pop()!; comp.push(c); for (const n of neighbors(g, c)) { const nt = g.tiles[n]; if (!seen[n] && TERRAIN[nt.t].land && TERRAIN[nt.t].pass) { seen[n] = 1; st.push(n); } } }
    comps.push(comp);
  }
  return comps.sort((a, b) => b.length - a.length);
}
export function siteScore(g: Game, i: number): number {
  let s = 0; for (const n of within(g, i, 2)) { const T = TERRAIN[g.tiles[n].t]; s += T.food * 1.2 + T.prod + T.gold * 0.5 + (g.tiles[n].t === 'coast' ? 0.3 : 0); }
  const own = g.tiles[i].t; if (own === 'hill') s += 2; if (own === 'desert' || own === 'tundra') s -= 4;
  return s;
}

// ---------- 새 게임 ----------
export interface NewGameOpts { seed?: number; nation: string; size: MapSize; diff: Diff; ais?: number; allAI?: boolean }
export function newGame(o: NewGameOpts): Game {
  const M = MAPS[o.size]; const seed = o.seed ?? Math.floor(Math.random() * 1e9);
  for (let attempt = 0; attempt < 20; attempt++) {
    const g: Game = { v: 1, seed, rng: seed + attempt * 7919, W: M.W, H: M.H, size: o.size, diff: o.diff, tiles: [], units: [], cities: [], players: [], turn: 1, maxTurn: M.turns, nextId: 1, cur: 0, winner: null, log: [], events: [] };
    genMap(g);
    const comps = landComponents(g); const main = comps[0];
    const n = 1 + (o.ais ?? M.ais);
    if (!main || main.length < n * 22) continue;
    // 시작 자리: 큰 땅 위에서 서로 멀리
    const cand = main.filter(i => { const t = g.tiles[i].t; return t === 'grass' || t === 'plains' || t === 'hill'; }).filter(i => siteScore(g, i) > 14);
    if (cand.length < n * 3) continue;
    const starts: number[] = [cand[ri(g, cand.length)]];
    while (starts.length < n) {
      let best = -1, bd = -1;
      for (const c of cand) { const d = Math.min(...starts.map(s => hexDist(g, s, c))) + siteScore(g, c) * 0.08; if (d > bd) { bd = d; best = c; } }
      starts.push(best);
    }
    if (Math.min(...starts.flatMap((s, i) => starts.slice(i + 1).map(t => hexDist(g, s, t)))) < 6) continue;
    const others = NATIONS.filter(x => x.id !== o.nation); const picks = [o.nation];
    while (picks.length < n) { const k = others.splice(ri(g, others.length), 1)[0]; picks.push(k.id); }
    picks.forEach((nat, pi) => {
      const p: Player = { id: pi, nation: nat, human: pi === 0 && !o.allAI, alive: true, gold: 10, sci: 0, research: null, goal: null, techs: [], war: [], seen: [], capital: -1, kills: 0, lost: 0, warSince: {} };
      g.players.push(p);
      const s = starts[pi]; addUnit(g, 'settler', pi, s, false);
      const near = neighbors(g, s).filter(x => isLandPass(g, x) && !unitAt(g, x));
      if (near.length) addUnit(g, 'warrior', pi, near[0], false);
      if (pi > 0 && DIFFS[o.diff].aiExtra && near.length > 1) addUnit(g, 'warrior', pi, near[1], false);
    });
    // 고대 유적(탐험 보상)
    for (const i of main) { const t = g.tiles[i]; if (t.t !== 'mountain' && starts.every(s => hexDist(g, s, i) >= 4) && rand(g) < 0.035) t.hut = true; }
    for (const p of g.players) updateSeen(g, p.id);
    for (const p of g.players) if (!p.human) chooseResearch(g, p);
    g.events = [];
    return g;
  }
  throw new Error('지도 만들기 실패');
}

// ---------- 찾기 ----------
export const unitAt = (g: Game, i: number) => g.units.find(u => u.tile === i);
export const cityAt = (g: Game, i: number) => (g.tiles[i].city >= 0 ? g.cities.find(c => c.id === g.tiles[i].city && c.tile === i) : undefined);
export const cityById = (g: Game, id: number) => g.cities.find(c => c.id === id);
export const unitById = (g: Game, id: number) => g.units.find(u => u.id === id);
export const isLandPass = (g: Game, i: number) => { const T = TERRAIN[g.tiles[i].t]; return T.land && T.pass; };
export const atWar = (g: Game, a: number, b: number) => a !== b && g.players[a].war.includes(b);
export const has = (p: Player, tech: string | null) => !tech || p.techs.includes(tech);
export const defOf = (u: Unit) => UNIT[u.type];

function addUnit(g: Game, type: string, owner: number, tile: number, ev = true): Unit {
  const d = UNIT[type];
  const u: Unit = { id: g.nextId++, type, owner, tile, hp: 100, moves: d.moves, xp: 0, promos: [], acted: false, moved: false, fort: false, cd: 0, boost: 0 };
  g.units.push(u); if (ev) g.events.push({ k: 'spawn', u: u.id, owner, type, tile }); return u;
}
function removeUnit(g: Game, u: Unit) { const k = g.units.indexOf(u); if (k >= 0) g.units.splice(k, 1); }

// ---------- 유닛 능력치 ----------
export function promoSum(u: Unit, key: 'atk' | 'def' | 'moves' | 'range' | 'vsCity' | 'heal' | 'vsRanged'): number { let s = 0; for (const id of u.promos) s += PROMO[id]?.[key] ?? 0; return s; }
export function maxMoves(g: Game, u: Unit): number {
  const d = defOf(u); let m = d.moves + promoSum(u, 'moves');
  if (d.naval && g.players[u.owner].nation === 'england') m += 1;
  return m;
}
export const rangeOf = (u: Unit) => (defOf(u).range ? defOf(u).range! + promoSum(u, 'range') : 0);
export function level(u: Unit) { return u.promos.length + 1; }
export function promoReady(u: Unit): boolean { const d = defOf(u); return !d.civil && u.promos.length < XP_LEVELS.length && u.xp >= XP_LEVELS[u.promos.length]; }
export function promoChoices(u: Unit) { const tiers = PROMOS[defOf(u).cls]; return tiers[u.promos.length] ?? []; }

function nationBonusCS(g: Game, u: Unit, attacking: boolean): number {
  const nat = g.players[u.owner].nation; const d = defOf(u);
  if (nat === 'mongol' && d.cls === 'mounted') return 5;
  if (nat === 'greece' && d.cls === 'melee' && !attacking) return 4;
  return 0;
}
// 전투력(공격/방어, 원거리 여부, 상대)
export function unitStrength(g: Game, u: Unit, role: 'atk' | 'def', ranged: boolean, vs?: Unit | City): number {
  const d = defOf(u);
  let s = ranged && role === 'atk' ? (d.rcs ?? d.cs) : d.cs;
  s -= Math.round((100 - u.hp) / 10);
  if (role === 'atk') { s += promoSum(u, 'atk') + u.boost; if (vs && 'pop' in vs) { s += (d.vsCity ?? 0) + promoSum(u, 'vsCity'); if (ranged && d.cls === 'ranged') s -= 8; } }
  else {
    s += promoSum(u, 'def'); const T = TERRAIN[g.tiles[u.tile].t]; s += T.def; if (u.fort) s += 4;
    if (vs && 'type' in vs && defOf(vs).cls === 'mounted' && d.vsMounted) s += d.vsMounted;
    if (ranged) s += promoSum(u, 'vsRanged');
    // 측면 지원: 공격받는 유닛 옆의 우리 편(문명6처럼 공격자 쪽 지원은 공격 때 계산)
  }
  s += nationBonusCS(g, u, role === 'atk');
  return Math.max(1, s);
}
export function bestMeleeCS(g: Game, owner: number): number {
  const p = g.players[owner]; let best = 20;
  for (const d of UNITS) if (!d.civil && !d.rcs && !d.naval && has(p, d.tech)) best = Math.max(best, d.cs);
  return best;
}
export function cityMaxHp(c: City) { return 200 + (c.buildings.includes('walls') ? 100 : 0); }
export function cityStrength(g: Game, c: City): number {
  let s = bestMeleeCS(g, c.owner) + 3 + Math.floor(c.pop / 2) + (c.buildings.includes('walls') ? 8 : 0);
  if (TERRAIN[g.tiles[c.tile].t].def) s += 3;
  s -= Math.round((cityMaxHp(c) - c.hp) / 30);
  return Math.max(5, s);
}
function support(g: Game, attacker: Unit, targetTile: number): number {
  let n = 0; for (const x of neighbors(g, targetTile)) { const v = unitAt(g, x); if (v && v !== attacker && v.owner === attacker.owner && !defOf(v).civil) n++; }
  return n * 2;
}
function defSupport(g: Game, d: Unit): number {
  let n = 0; for (const x of neighbors(g, d.tile)) { const v = unitAt(g, x); if (v && v !== d && v.owner === d.owner && !defOf(v).civil) n++; }
  return n;
}
export const dmgFor = (diff: number) => 30 * Math.exp(0.04 * diff);

export interface Forecast { ranged: boolean; sa: number; sd: number; dmgD: number; dmgA: number; killD: boolean; mods: string[]; city?: City; target?: Unit }
export function forecast(g: Game, a: Unit, tile: number): Forecast | null {
  const d = defOf(a); const ranged = !!d.rcs; const c = cityAt(g, tile); const t = unitAt(g, tile);
  const mods: string[] = [];
  if (c && c.owner !== a.owner) {
    const sa = unitStrength(g, a, 'atk', ranged, c) + (ranged ? 0 : support(g, a, tile)); const sd = cityStrength(g, c);
    if ((d.vsCity ?? 0) + promoSum(a, 'vsCity')) mods.push(`+${(d.vsCity ?? 0) + promoSum(a, 'vsCity')} 공성`);
    if (ranged && d.cls === 'ranged') mods.push('-8 원거리→도시');
    const dmgD = Math.round(dmgFor(sa - sd)); const dmgA = ranged ? 0 : Math.round(dmgFor(sd - sa));
    return { ranged, sa, sd, dmgD: Math.min(dmgD, c.hp), dmgA: Math.min(dmgA, a.hp), killD: dmgD >= c.hp, mods, city: c };
  }
  if (!t || t.owner === a.owner) return null;
  if (defOf(t).civil) return { ranged, sa: unitStrength(g, a, 'atk', ranged, t), sd: 0, dmgD: t.hp, dmgA: 0, killD: true, mods: ['민간 유닛 포획'], target: t };
  const sup = ranged ? 0 : support(g, a, tile);
  const sa = unitStrength(g, a, 'atk', ranged, t) + sup; const sd = unitStrength(g, t, 'def', ranged, a) + defSupport(g, t) * 2 * (ranged ? 0 : 1);
  if (sup) mods.push(`+${sup} 측면 지원`);
  const T = TERRAIN[g.tiles[tile].t]; if (T.def) mods.push(`적 +${T.def} ${T.name}`);
  if (t.fort) mods.push('적 +4 경계 태세');
  if (a.hp < 100) mods.push(`-${Math.round((100 - a.hp) / 10)} 다친 상태`);
  if (a.boost) mods.push(`+${a.boost} 기술`);
  if (promoSum(a, 'atk')) mods.push(`+${promoSum(a, 'atk')} 진급`);
  if (defOf(a).cls === 'mounted' && defOf(t).vsMounted) mods.push(`적 +${defOf(t).vsMounted} 대기병`);
  const dmgD = Math.round(dmgFor(sa - sd)); const dmgA = ranged ? 0 : Math.round(dmgFor(sd - sa));
  return { ranged, sa, sd, dmgD: Math.min(dmgD, t.hp), dmgA: Math.min(dmgA, a.hp), killD: dmgD >= t.hp, mods, target: t };
}

// ---------- 이동 ----------
function enemyZOC(g: Game, owner: number, i: number): boolean {
  for (const n of neighbors(g, i)) {
    const u = unitAt(g, n); if (u && atWar(g, owner, u.owner) && !defOf(u).civil) return true;
    const c = cityAt(g, n); if (c && atWar(g, owner, c.owner)) return true;
  }
  return false;
}
function canEnter(g: Game, u: Unit, i: number): boolean {
  const d = defOf(u); const T = TERRAIN[g.tiles[i].t];
  if (d.naval) { if (T.land) { const c = cityAt(g, i); return !!c && c.owner === u.owner; } return true; }
  if (!T.land || !T.pass) return false;
  const c = cityAt(g, i); if (c && c.owner !== u.owner) return false;
  return true;
}
export interface Reach { cost: Map<number, number>; prev: Map<number, number> }
export function reachable(g: Game, u: Unit): Reach {
  const cost = new Map<number, number>(), prev = new Map<number, number>(); const left = new Map<number, number>();
  cost.set(u.tile, 0); left.set(u.tile, u.moves); const open = [u.tile];
  while (open.length) {
    open.sort((a, b) => left.get(b)! - left.get(a)!); const c = open.shift()!; const rem = left.get(c)!;
    if (rem <= 0) continue;
    for (const n of neighbors(g, c)) {
      if (!canEnter(g, u, n)) continue;
      const o = unitAt(g, n); if (o && o.owner !== u.owner) continue;
      const step = TERRAIN[g.tiles[n].t].land ? TERRAIN[g.tiles[n].t].cost : 1;
      let r = rem - step; if (r < 0) r = 0; // 남은 이동력이 모자라도 한 칸은 들어갈 수 있음
      if (c !== u.tile && enemyZOC(g, u.owner, c) && enemyZOC(g, u.owner, n)) r = 0;
      if (enemyZOC(g, u.owner, n)) r = Math.min(r, 0);
      if (!left.has(n) || left.get(n)! < r) { left.set(n, r); cost.set(n, u.moves - r); prev.set(n, c); open.push(n); }
    }
  }
  // 다른 유닛이 있는 칸에서는 멈출 수 없음(지나갈 수는 있음)
  for (const k of [...cost.keys()]) if (k !== u.tile && unitAt(g, k)) cost.delete(k);
  cost.delete(u.tile);
  return { cost, prev };
}
export function pathFromReach(r: Reach, from: number, to: number): number[] {
  const path = [to]; let c = to; let guard = 0; while (c !== from && guard++ < 999) { c = r.prev.get(c)!; if (c === undefined) return []; path.unshift(c); }
  return path;
}
export function moveUnit(g: Game, u: Unit, to: number): boolean {
  if (u.moves <= 0) return false;
  const r = reachable(g, u); if (!r.cost.has(to)) return false;
  const path = pathFromReach(r, u.tile, to); if (path.length < 2) return false;
  u.moves = Math.max(0, u.moves - r.cost.get(to)!); u.tile = to; u.moved = true; u.fort = false; u.sleep = false;
  g.events.push({ k: 'move', u: u.id, path, owner: u.owner });
  for (const i of path) revealAround(g, u.owner, i, sightOf(u));
  const t = g.tiles[to]; if (t.hut) { t.hut = false; hut(g, u); }
  return true;
}
const sightOf = (u: Unit) => (defOf(u).naval ? 3 : 2);
function hut(g: Game, u: Unit) {
  const p = g.players[u.owner]; const roll = rand(g); let text = '';
  if (roll < 0.35) { const n = 30 + ri(g, 40); p.gold += n; text = `금 +${n}`; }
  else if (roll < 0.6) { const n = 20 + g.turn; p.sci += n; text = `과학 +${n}`; }
  else if (roll < 0.8 && !defOf(u).civil) { u.xp += 15; text = '경험치 +15'; }
  else { const free = neighbors(g, u.tile).find(x => isLandPass(g, x) && !unitAt(g, x) && !cityAt(g, x)); if (free !== undefined) { addUnit(g, bestUnit(g, u.owner, 'melee') ?? 'warrior', u.owner, free); text = '병사들이 합류했습니다'; } else { p.gold += 40; text = '금 +40'; } }
  g.events.push({ k: 'hut', u: u.id, text, owner: u.owner });
}

// ---------- 시야 ----------
function revealAround(g: Game, p: number, i: number, rad: number) { const s = g.players[p].seen; for (const n of within(g, i, rad)) if (!s.includes(n)) s.push(n); }
export function updateSeen(g: Game, p: number) {
  for (const u of g.units) if (u.owner === p) revealAround(g, p, u.tile, sightOf(u));
  for (const c of g.cities) if (c.owner === p) revealAround(g, p, c.tile, 3);
}
export function visibleSet(g: Game, p: number): Set<number> {
  const v = new Set<number>();
  for (const u of g.units) if (u.owner === p) for (const n of within(g, u.tile, sightOf(u))) v.add(n);
  for (const c of g.cities) if (c.owner === p) for (const n of within(g, c.tile, 3)) v.add(n);
  for (const t of g.tiles) if (t.owner === p) v.add(t.i);
  return v;
}

// ---------- 전투 ----------
function gainXp(u: Unit, n: number) { if (!defOf(u).civil) u.xp += n; }
export function canAttack(g: Game, u: Unit, tile: number): boolean {
  if (u.acted || u.moves <= 0 || defOf(u).civil) return false;
  const c = cityAt(g, tile); const t = unitAt(g, tile);
  const enemyOwner = c ? c.owner : t ? t.owner : -1; if (enemyOwner < 0 || !atWar(g, u.owner, enemyOwner)) return false;
  const d = defOf(u); const dist = hexDist(g, u.tile, tile);
  if (d.rcs) return dist <= rangeOf(u) && dist > 0;
  if (dist !== 1) return false;
  if (d.naval) return !TERRAIN[g.tiles[tile].t].land || !!c;
  return TERRAIN[g.tiles[tile].t].land;
}
export function attackTargets(g: Game, u: Unit): number[] {
  const d = defOf(u); if (d.civil) return [];
  const rad = d.rcs ? rangeOf(u) : 1; return within(g, u.tile, rad).filter(i => i !== u.tile && canAttack(g, u, i));
}
function rollDmg(g: Game, avg: number) { return Math.max(1, Math.round(avg * (0.8 + rand(g) * 0.4))); }
export function attack(g: Game, a: Unit, tile: number): boolean {
  if (!canAttack(g, a, tile)) return false;
  const f = forecast(g, a, tile)!; const d = defOf(a); const from = a.tile; const hpA0 = a.hp;
  a.acted = true; a.moves = 0; a.fort = false; a.moved = true;
  if (f.city) {
    const c = f.city; const hpD0 = c.hp;
    const dmgD = Math.min(c.hp, rollDmg(g, dmgFor(f.sa - f.sd))); const dmgA = f.ranged ? 0 : Math.min(a.hp, rollDmg(g, dmgFor(f.sd - f.sa)));
    c.hp -= dmgD; a.hp -= dmgA; const killA = a.hp <= 0;
    let capture = false;
    if (c.hp <= 0 && !f.ranged && !killA && !d.naval) { capture = true; }
    else if (c.hp <= 0) c.hp = 0; // 원거리·배로는 체력만 0, 근접으로 들어가야 점령
    gainXp(a, f.ranged ? 3 : 4);
    g.events.push({ k: 'attack', a: a.id, city: c.id, from, to: tile, dmgA, dmgD, killA, killD: capture, ranged: f.ranged, capture, owner: a.owner, hpD0, hpA0 });
    if (killA) { removeUnit(g, a); g.players[a.owner].lost++; }
    if (capture) captureCity(g, c, a);
    return true;
  }
  const t = f.target!; const hpD0 = t.hp;
  if (defOf(t).civil) {
    // 민간 유닛은 잡아 옴
    const prevOwner = t.owner; t.owner = a.owner; t.moves = 0;
    if (!d.rcs) { a.tile = tile; }
    const free = neighbors(g, tile).find(x => isLandPass(g, x) && !unitAt(g, x) && !cityAt(g, x));
    if (!d.rcs && free !== undefined) t.tile = free; else if (!d.rcs) removeUnit(g, t);
    g.events.push({ k: 'attack', a: a.id, d: t.id, from, to: tile, dmgA: 0, dmgD: 0, killA: false, killD: true, ranged: !!d.rcs, capture: true, advance: !d.rcs, owner: a.owner, hpD0, hpA0 });
    g.players[prevOwner].lost++;
    return true;
  }
  const dmgD = Math.min(t.hp, rollDmg(g, dmgFor(f.sa - f.sd))); const dmgA = f.ranged ? 0 : Math.min(a.hp, rollDmg(g, dmgFor(f.sd - f.sa)));
  t.hp -= dmgD; a.hp -= dmgA; t.fort = false;
  const killD = t.hp <= 0, killA = a.hp <= 0;
  gainXp(a, (f.ranged ? 3 : 5) + (killD ? 2 : 0)); gainXp(t, 2);
  let advance = false;
  const splash: { u: number; dmg: number; kill: boolean }[] = [];
  if (a.type === 'missile') {
    for (const n of neighbors(g, tile)) { const v = unitAt(g, n); if (v && atWar(g, a.owner, v.owner) && !defOf(v).civil) { const dm = Math.min(v.hp, 8); v.hp -= dm; splash.push({ u: v.id, dmg: dm, kill: v.hp <= 0 }); if (v.hp <= 0) { removeUnit(g, v); g.players[v.owner].lost++; g.players[a.owner].kills++; } } }
  }
  if (killD) { removeUnit(g, t); g.players[t.owner].lost++; g.players[a.owner].kills++; if (!f.ranged && !killA && !cityAt(g, tile) && canEnter(g, a, tile)) { a.tile = tile; advance = true; } }
  if (killA) { removeUnit(g, a); g.players[a.owner].lost++; g.players[t.owner].kills++; }
  g.events.push({ k: 'attack', a: a.id, d: t.id, from, to: tile, dmgA, dmgD, killA, killD, ranged: f.ranged, advance, owner: a.owner, hpD0, hpA0, splash: splash.length ? splash : undefined });
  if (advance) revealAround(g, a.owner, tile, sightOf(a));
  return true;
}
function captureCity(g: Game, c: City, a: Unit) {
  const from = c.owner; const inside = unitAt(g, c.tile); if (inside && inside !== a) removeUnit(g, inside);
  c.owner = a.owner; c.pop = Math.max(1, c.pop - 1); c.hp = Math.round(cityMaxHp(c) * 0.3); c.build = null; c.prodStore = 0; c.capital = false; c.ship = undefined;
  a.tile = c.tile;
  for (const t of g.tiles) if (t.city === c.id) t.owner = a.owner;
  g.events.push({ k: 'capture', city: c.id, from, to: a.owner, owner: a.owner });
  revealAround(g, a.owner, c.tile, 3);
  checkAlive(g, from);
}
export function cityCanStrike(g: Game, c: City): number[] {
  if (c.struck || c.hp <= 0) return [];
  return within(g, c.tile, 2).filter(i => { const u = unitAt(g, i); return !!u && atWar(g, c.owner, u.owner); });
}
export function cityStrike(g: Game, c: City, tile: number): boolean {
  if (!cityCanStrike(g, c).includes(tile)) return false;
  const u = unitAt(g, tile)!; c.struck = true;
  const sa = cityStrength(g, c); const sd = unitStrength(g, u, 'def', true);
  const dmg = Math.min(u.hp, rollDmg(g, dmgFor(sa - sd))); u.hp -= dmg; const kill = u.hp <= 0;
  if (kill) { removeUnit(g, u); g.players[u.owner].lost++; g.players[c.owner].kills++; }
  g.events.push({ k: 'cityStrike', city: c.id, d: u.id, dmg, kill, owner: c.owner });
  return true;
}

// ---------- 진급·업그레이드·기술 ----------
export function promote(g: Game, u: Unit, id: string): boolean {
  if (!promoReady(u) || !promoChoices(u).some(p => p.id === id)) return false;
  u.promos.push(id); u.hp = Math.min(100, u.hp + 50);
  g.events.push({ k: 'promote', u: u.id, owner: u.owner }); return true;
}
export function upgradeCost(u: Unit): number { const d = defOf(u); if (!d.up) return 0; return Math.round((UNIT[d.up].cost - d.cost) * 1.5 + 10); }
export function canUpgrade(g: Game, u: Unit): boolean {
  const d = defOf(u); if (!d.up) return false; const p = g.players[u.owner];
  return has(p, UNIT[d.up].tech) && p.gold >= upgradeCost(u) && u.moves > 0 && !u.acted && ownedBy(g, u.tile) === u.owner;
}
const ownedBy = (g: Game, i: number) => g.tiles[i].owner;
export function upgrade(g: Game, u: Unit): boolean {
  if (!canUpgrade(g, u)) return false; const p = g.players[u.owner]; p.gold -= upgradeCost(u);
  u.type = defOf(u).up!; u.moves = 0; u.acted = true; g.events.push({ k: 'promote', u: u.id, owner: u.owner }); return true;
}
export function useSkill(u: Unit): boolean {
  const s = SKILLS[defOf(u).cls]; if (!s || u.cd > 0 || u.acted) return false;
  u.cd = s.cd; if (s.atk) u.boost = s.atk; if (s.moves) u.moves += s.moves; return true;
}
export function fortify(u: Unit) { u.fort = true; u.moves = 0; u.sleep = true; }

export function availableTechs(p: Player) { return TECHS.filter(t => !p.techs.includes(t.id) && t.req.every(r => p.techs.includes(r))); }
// 목표 기술까지 필요한 기술(앞선 것부터)
export function techPath(p: Player, goal: string): string[] {
  const out: string[] = []; const visit = (id: string) => { if (p.techs.includes(id) || out.includes(id)) return; for (const r of TECH[id].req) visit(r); out.push(id); };
  visit(goal); return out;
}
export function setResearch(p: Player, id: string) {
  if (p.techs.includes(id)) return; const path = techPath(p, id); p.goal = id; p.research = path[0];
}
function chooseResearch(g: Game, p: Player) {
  if (p.goal && !p.techs.includes(p.goal)) { p.research = techPath(p, p.goal)[0]; return; }
  p.goal = null;
  const av = availableTechs(p); if (!av.length) { p.research = null; return; }
  if (p.human) { p.research = null; return; }
  // AI: 싼 것부터, 유닛 여는 기술을 조금 더 좋아함
  const score = (t: typeof av[0]) => techCost(t.id) * (UNITS.some(u => u.tech === t.id) ? 0.8 : 1) * (0.85 + rand(g) * 0.3);
  av.sort((a, b) => score(a) - score(b)); p.research = av[0].id;
}

// ---------- 도시 ----------
export function canFound(g: Game, u: Unit): boolean {
  if (u.type !== 'settler') return false; const t = g.tiles[u.tile];
  if (!isLandPass(g, u.tile) || t.city >= 0 && cityAt(g, u.tile)) return false;
  if (t.owner >= 0 && t.owner !== u.owner) return false;
  return g.cities.every(c => hexDist(g, c.tile, u.tile) >= 4);
}
export function foundCity(g: Game, u: Unit): City | null {
  if (!canFound(g, u)) return null; const p = g.players[u.owner];
  const names = NATION[p.nation].cities; const used = g.cities.filter(c => c.founder === p.id).length;
  const first = !g.cities.some(c => c.founder === p.id);
  const c: City = { id: g.nextId++, name: names[used % names.length] + (used >= names.length ? ' ' + (Math.floor(used / names.length) + 1) : ''), owner: p.id, founder: p.id, tile: u.tile, pop: 1, food: 0, prodStore: 0, culture: 0, build: null, buildings: [], hp: 200, capital: first, struck: false, worked: [] };
  if (first) p.capital = c.id;
  g.cities.push(c); removeUnit(g, u);
  for (const i of within(g, c.tile, 1)) { const t = g.tiles[i]; if (t.owner < 0 || i === c.tile) { t.owner = p.id; t.city = c.id; } }
  g.tiles[c.tile].hut = false;
  revealAround(g, p.id, c.tile, 3);
  assignWork(g, c);
  if (!p.human) c.build = aiPickBuild(g, c);
  g.events.push({ k: 'found', city: c.id, owner: p.id });
  return c;
}
export function tileYield(g: Game, i: number, owner: number) {
  const t = g.tiles[i]; const T = TERRAIN[t.t]; const p = g.players[owner];
  let food = T.food, prod = T.prod, gold = T.gold;
  if (t.t === 'grass' || t.t === 'plains') food += 1; // 농장
  if (t.t === 'hill' && has(p, 'mining')) prod += 1; // 광산
  return { food, prod, gold };
}
function assignWork(g: Game, c: City) {
  const own = g.tiles.filter(t => t.city === c.id && t.i !== c.tile && t.t !== 'mountain');
  const takenByOthers = new Set(g.cities.filter(x => x !== c).flatMap(x => x.worked));
  const cand = own.filter(t => !takenByOthers.has(t.i)).map(t => { const y = tileYield(g, t.i, c.owner); return { i: t.i, s: y.food * 1.5 + y.prod * 1.3 + y.gold * 0.6 }; });
  cand.sort((a, b) => b.s - a.s); c.worked = cand.slice(0, c.pop).map(x => x.i);
}
export function cityYield(g: Game, c: City) {
  const p = g.players[c.owner]; const nat = p.nation;
  let food = 3, prod = 2, gold = 2, sci = 1.5 + c.pop * 0.6;
  for (const i of c.worked) { const y = tileYield(g, i, c.owner); food += y.food; prod += y.prod; gold += y.gold; }
  if (has(p, 'animal')) food += 1;
  if (c.buildings.includes('granary')) food += 2;
  if (c.buildings.includes('barracks')) prod += 1;
  if (c.buildings.includes('campus')) sci += 3;
  if (c.buildings.includes('university') && c.buildings.includes('campus')) sci += 4;
  if (c.buildings.includes('market')) gold += 4;
  if (c.capital) { prod += 1; gold += 2; sci += 1; }
  gold += c.pop * 0.3;
  let prodMul = 1; if (c.buildings.includes('factory')) prodMul += 0.25; if (nat === 'rome') prodMul += 0.15; if (nat === 'usa' && has(p, 'industry')) prodMul += 0.25;
  let sciMul = 1; if (c.buildings.includes('lab') && c.buildings.includes('campus')) sciMul += 0.5; if (has(p, 'printing')) sciMul += 0.1; if (nat === 'korea') sciMul += 0.2;
  let foodMul = 1; if (nat === 'egypt') foodMul += 0.15;
  let goldMul = 1; if (nat === 'china') goldMul += 0.2; if (nat === 'england') goldMul += 0.1;
  const ai = p.human ? 1 : DIFFS[g.diff].ai;
  const eat = c.pop * 2;
  return { food: food * foodMul - eat, foodGross: food * foodMul, prod: prod * prodMul * ai, gold: gold * goldMul * ai, sci: sci * sciMul * ai };
}
export const growNeed = (pop: number) => Math.round(10 + 6 * pop + Math.pow(pop, 1.6));
export function buildCost(g: Game, c: City, what: string): number {
  if (what === 'spaceship') return SPACESHIP_COST;
  if (what.startsWith('b:')) return BUILDING[what.slice(2)].cost;
  const d = UNIT[what]; if (d.id === 'settler') { const n = g.cities.filter(x => x.owner === c.owner).length; return 50 + n * 15; }
  return d.cost;
}
export function buildOptions(g: Game, c: City): string[] {
  const p = g.players[c.owner]; const out: string[] = [];
  const coastal = neighbors(g, c.tile).some(n => !TERRAIN[g.tiles[n].t].land);
  for (const d of UNITS) if (has(p, d.tech) && (!d.naval || coastal) && !(d.id === 'settler' && c.pop < 2)) {
    // 더 나은 같은 줄 유닛이 있으면 예전 것은 숨김
    const better = UNITS.find(x => x.id === d.up && has(p, x.tech)); if (!better) out.push(d.id);
  }
  for (const b of BUILDINGS) if (has(p, b.tech) && !c.buildings.includes(b.id)) {
    if ((b.id === 'university' || b.id === 'lab') && !c.buildings.includes('campus')) continue;
    out.push('b:' + b.id);
  }
  if (has(p, 'space') && !g.cities.some(x => x.owner === c.owner && x.build === 'spaceship' && x !== c)) out.push('spaceship');
  return out;
}
export function buildName(what: string) { if (what === 'spaceship') return '이주선 발사'; if (what.startsWith('b:')) return BUILDING[what.slice(2)].name; return UNIT[what].name; }
export function turnsFor(g: Game, c: City, what: string): number { const y = cityYield(g, c); const need = buildCost(g, c, what) - (c.build === what ? c.prodStore : 0); return Math.max(1, Math.ceil(need / Math.max(1, y.prod))); }
export function setBuild(g: Game, c: City, what: string) { if (!buildOptions(g, c).includes(what)) return false; if (c.build !== what) c.prodStore = Math.floor(c.prodStore * 0.5); c.build = what; return true; }
export function buyCost(g: Game, c: City, what: string) { const left = buildCost(g, c, what) - (c.build === what ? c.prodStore : 0); return Math.max(10, Math.round(left * 2.2)); }
export function buy(g: Game, c: City, what: string): boolean {
  if (what === 'spaceship' || !buildOptions(g, c).includes(what)) return false; const p = g.players[c.owner]; const cost = buyCost(g, c, what); if (p.gold < cost) return false;
  if (!what.startsWith('b:') && !freeSpawn(g, c, UNIT[what])) return false;
  p.gold -= cost; complete(g, c, what); if (c.build === what) { c.build = null; c.prodStore = 0; } return true;
}
function freeSpawn(g: Game, c: City, d: UnitDef): number | undefined {
  if (!unitAt(g, c.tile)) return c.tile;
  return neighbors(g, c.tile).find(n => !unitAt(g, n) && (d.naval ? !TERRAIN[g.tiles[n].t].land : isLandPass(g, n)) && !cityAt(g, n));
}
function districtTile(g: Game, c: City): number | undefined {
  const cand = g.tiles.filter(t => t.city === c.id && t.i !== c.tile && TERRAIN[t.t].land && TERRAIN[t.t].pass && !t.dist && hexDist(g, t.i, c.tile) === 1);
  cand.sort((a, b) => (a.t === 'hill' ? 1 : 0) - (b.t === 'hill' ? 1 : 0)); return cand[0]?.i;
}
function complete(g: Game, c: City, what: string): boolean {
  if (what === 'spaceship') { g.winner = g.winner ?? { p: c.owner, how: 'science' }; g.events.push({ k: 'win', p: c.owner, how: 'science', owner: c.owner }); return true; }
  if (what.startsWith('b:')) {
    const b = BUILDING[what.slice(2)]; c.buildings.push(b.id);
    if (b.district) { const dt = districtTile(g, c); if (dt !== undefined) g.tiles[dt].dist = b.id; }
    if (b.id === 'walls') c.hp += 100;
    g.events.push({ k: 'built', city: c.id, what, owner: c.owner }); return true;
  }
  const d = UNIT[what]; const at = freeSpawn(g, c, d); if (at === undefined) return false;
  const u = addUnit(g, what, c.owner, at); if (c.buildings.includes('barracks') && !d.civil) u.xp += 15;
  if (d.id === 'settler') { c.pop = Math.max(1, c.pop - 1); assignWork(g, c); }
  g.events.push({ k: 'built', city: c.id, what, owner: c.owner });
  return true;
}
function expandBorder(g: Game, c: City) {
  const need = 8 + g.tiles.filter(t => t.city === c.id).length * 2.5;
  if (c.culture < need) return; c.culture -= need;
  const cand = g.tiles.filter(t => t.owner < 0 && hexDist(g, t.i, c.tile) <= 3 && neighbors(g, t.i).some(n => g.tiles[n].city === c.id));
  if (!cand.length) return;
  cand.sort((a, b) => { const ya = tileYield(g, a.i, c.owner), yb = tileYield(g, b.i, c.owner); return (yb.food + yb.prod + yb.gold) - (ya.food + ya.prod + ya.gold) + (hexDist(g, a.i, c.tile) - hexDist(g, b.i, c.tile)) * 0.8 + (b.hut ? 1 : 0); });
  const t = cand[0]; t.owner = c.owner; t.city = c.id; revealAround(g, c.owner, t.i, 1);
}
function processCity(g: Game, c: City) {
  const y = cityYield(g, c);
  // 성장
  c.food += y.food;
  if (c.food >= growNeed(c.pop)) { c.food -= growNeed(c.pop); c.pop++; g.events.push({ k: 'grow', city: c.id, owner: c.owner }); }
  else if (c.food < 0) { if (c.pop > 1) { c.pop--; c.food = growNeed(c.pop) / 2; } else c.food = 0; }
  // 문화 → 국경
  c.culture += 1 + c.pop * 0.5; expandBorder(g, c);
  assignWork(g, c);
  // 생산
  if (!c.build) { if (!g.players[c.owner].human) c.build = aiPickBuild(g, c); }
  if (c.build) {
    if (!buildOptions(g, c).includes(c.build) && c.build !== 'spaceship') c.build = null;
    else {
      c.prodStore += y.prod; const cost = buildCost(g, c, c.build);
      if (c.prodStore >= cost) { if (complete(g, c, c.build)) { c.prodStore -= cost; const p = g.players[c.owner]; c.build = p.human ? (c.build.startsWith('b:') || c.build === 'settler' || c.build === 'spaceship' ? null : c.build) : aiPickBuild(g, c); } }
    }
  }
  // 회복
  c.hp = Math.min(cityMaxHp(c), c.hp + 20); c.struck = false;
}
export function playerYield(g: Game, p: Player) {
  let gold = 0, sci = 0; for (const c of g.cities) if (c.owner === p.id) { const y = cityYield(g, c); gold += y.gold; sci += y.sci; }
  const nUnits = g.units.filter(u => u.owner === p.id && !defOf(u).civil).length; const nCities = g.cities.filter(c => c.owner === p.id).length;
  const upkeep = Math.max(0, nUnits - (2 + nCities * 2)) * 1;
  return { gold: gold - upkeep, sci, upkeep };
}

// ---------- 턴 ----------
function startTurn(g: Game, p: Player) {
  for (const u of g.units) if (u.owner === p.id) {
    // 쉬었으면 회복(도시 25, 우리 땅 15, 밖 10)
    if (!u.moved && !u.acted && u.hp < 100) { const own = g.tiles[u.tile].owner === p.id; const inCity = !!cityAt(g, u.tile); u.hp = Math.min(100, u.hp + (inCity ? 25 : own ? 15 : 10) + promoSum(u, 'heal')); }
    u.moves = maxMoves(g, u); u.acted = false; u.moved = false; u.boost = 0; if (u.cd > 0) u.cd--;
    if (u.fort) u.moves = maxMoves(g, u);
  }
}
function endPlayerTurn(g: Game, p: Player) {
  for (const c of g.cities.filter(c => c.owner === p.id)) processCity(g, c);
  const y = playerYield(g, p);
  p.gold = Math.max(0, p.gold + y.gold);
  if (p.research) {
    p.sci += y.sci; const cost = techCost(p.research);
    if (p.sci >= cost) { p.sci -= cost; p.techs.push(p.research); g.events.push({ k: 'tech', p: p.id, tech: p.research, owner: p.id }); p.research = null; chooseResearch(g, p); }
  } else { p.sci += y.sci * 0.5; chooseResearch(g, p); }
  updateSeen(g, p.id);
}
function checkAlive(g: Game, pid: number) {
  const p = g.players[pid]; if (!p.alive) return;
  if (g.cities.some(c => c.owner === pid)) return;
  if (p.capital < 0 && g.units.some(u => u.owner === pid && u.type === 'settler')) return;
  p.alive = false; for (const u of [...g.units]) if (u.owner === pid) removeUnit(g, u);
  for (const q of g.players) q.war = q.war.filter(x => x !== pid);
  p.war = [];
  g.events.push({ k: 'dead', p: pid, owner: pid });
}
export function score(g: Game, p: Player): number {
  const cs = g.cities.filter(c => c.owner === p.id);
  return cs.reduce((s, c) => s + c.pop * 3 + 8 + c.buildings.length * 2, 0) + p.techs.length * 5 + p.kills + (g.tiles.filter(t => t.owner === p.id).length >> 2);
}
function checkVictory(g: Game) {
  if (g.winner) return;
  const alive = g.players.filter(p => p.alive);
  if (alive.length === 1) { g.winner = { p: alive[0].id, how: 'domination' }; }
  else {
    // 정복: 다른 모든 나라의 첫 수도를 가짐(나라가 없어졌으면 그 나라는 통과)
    for (const p of alive) {
      const others = g.players.filter(o => o.id !== p.id);
      if (others.every(o => !o.alive || (o.capital >= 0 && cityById(g, o.capital)?.owner === p.id))) { g.winner = { p: p.id, how: 'domination' }; break; }
    }
  }
  if (!g.winner && g.turn > g.maxTurn) { const best = [...alive].sort((a, b) => score(g, b) - score(g, a))[0]; g.winner = { p: best.id, how: 'score' }; }
  if (g.winner) g.events.push({ k: 'win', p: g.winner.p, how: g.winner.how, owner: g.winner.p });
}
// 사람 턴 끝 → AI 모두 → 다음 턴 시작
export function endTurn(g: Game) {
  if (g.winner) return;
  const order = g.players.filter(p => p.alive);
  const human = g.players.find(p => p.human && p.alive);
  if (human) endPlayerTurn(g, human);
  if (g.winner) return;
  for (const p of order) {
    if (p.human || !p.alive) continue;
    g.cur = p.id; startTurn(g, p); aiTurn(g, p); endPlayerTurn(g, p);
    if (g.winner) return;
  }
  for (const p of g.players) checkAlive(g, p.id);
  g.turn++; g.cur = human ? human.id : 0;
  checkVictory(g);
  if (human && human.alive) startTurn(g, human);
}
// 사람이 아직 정할 것(턴 끝내기 전)
export function pendingChoices(g: Game, pid: number): { kind: 'research' | 'build' | 'promote' | 'unit'; id?: number }[] {
  const p = g.players[pid]; const out: { kind: 'research' | 'build' | 'promote' | 'unit'; id?: number }[] = [];
  if (!p.research && availableTechs(p).length) out.push({ kind: 'research' });
  for (const c of g.cities) if (c.owner === pid && !c.build) out.push({ kind: 'build', id: c.id });
  for (const u of g.units) if (u.owner === pid && promoReady(u)) out.push({ kind: 'promote', id: u.id });
  for (const u of g.units) if (u.owner === pid && u.moves > 0 && !u.acted && !u.sleep && !u.fort) out.push({ kind: 'unit', id: u.id });
  return out;
}

// ---------- 외교 ----------
export function declareWar(g: Game, a: number, b: number) {
  if (a === b || atWar(g, a, b)) return; g.players[a].war.push(b); g.players[b].war.push(a);
  g.players[a].warSince[b] = g.turn; g.players[b].warSince[a] = g.turn;
  g.events.push({ k: 'war', a, b, owner: a });
}
export function makePeace(g: Game, a: number, b: number) {
  g.players[a].war = g.players[a].war.filter(x => x !== b); g.players[b].war = g.players[b].war.filter(x => x !== a);
  // 남의 땅에 있는 유닛은 자기 땅 가장 가까운 곳으로
  for (const u of g.units) { const o = g.tiles[u.tile].owner; if ((u.owner === a && o === b) || (u.owner === b && o === a)) { const home = g.tiles.filter(t => t.owner === u.owner && !unitAt(g, t.i) && (defOf(u).naval ? !TERRAIN[t.t].land || cityAt(g, t.i) : isLandPass(g, t.i))).sort((x, y) => hexDist(g, x.i, u.tile) - hexDist(g, y.i, u.tile))[0]; if (home) u.tile = home.i; } }
  g.events.push({ k: 'peace', a, b, owner: a });
}
export function power(g: Game, pid: number) { return g.units.filter(u => u.owner === pid && !defOf(u).civil).reduce((s, u) => s + (defOf(u).rcs ?? defOf(u).cs) * u.hp / 100, 0) + g.cities.filter(c => c.owner === pid).length * 10; }
export function aiAcceptsPeace(g: Game, ai: number, other: number): boolean {
  const since = g.players[ai].warSince[other] ?? 0; if (g.turn - since < 8) return false;
  return power(g, ai) < power(g, other) * 1.1;
}

// ---------- 컴퓨터 나라(AI) ----------
export function bestUnit(g: Game, owner: number, cls: 'melee' | 'ranged' | 'mounted' | 'siege' | 'armor' | 'naval'): string | null {
  const p = g.players[owner]; let best: UnitDef | null = null;
  for (const d of UNITS) if (d.cls === cls && has(p, d.tech) && (!best || d.cs + (d.rcs ?? 0) > best.cs + (best.rcs ?? 0))) best = d;
  return best?.id ?? null;
}
function aiMilPick(g: Game, pid: number, opts: string[]): string | null {
  const roll = rand(g);
  const pick = roll < 0.38 ? bestUnit(g, pid, 'melee') : roll < 0.6 ? bestUnit(g, pid, 'ranged') : roll < 0.75 ? bestUnit(g, pid, 'siege') : roll < 0.95 ? (bestUnit(g, pid, 'armor') ?? bestUnit(g, pid, 'mounted')) : bestUnit(g, pid, 'melee');
  if (pick && opts.includes(pick)) return pick; const m = bestUnit(g, pid, 'melee'); return m && opts.includes(m) ? m : null;
}
function aiPickBuild(g: Game, c: City): string | null {
  const opts = buildOptions(g, c); const p = g.players[c.owner]; const mine = g.cities.filter(x => x.owner === p.id);
  const mil = g.units.filter(u => u.owner === p.id && !defOf(u).civil).length + g.cities.filter(x => x.owner === p.id && x.build && UNIT[x.build] && !UNIT[x.build].civil).length;
  const settlers = g.units.filter(u => u.owner === p.id && u.type === 'settler').length + g.cities.filter(x => x.owner === p.id && x.build === 'settler').length;
  const war = p.war.length > 0; const target = MAPS[g.size].ais >= 4 ? 8 : 6;
  if (opts.includes('spaceship')) return 'spaceship';
  if (mil < 1 + mine.length) return aiMilPick(g, p.id, opts);
  if (opts.includes('settler') && mine.length + settlers < target && settlers < (mine.length < 4 ? 2 : 1) && (!war || mil > 3 + mine.length) && hasSiteFor(g, p.id)) return 'settler';
  if (war && mil < 4 + mine.length * 2) { const u = aiMilPick(g, p.id, opts); if (u) return u; }
  if (mil < 2 + Math.ceil(mine.length * 1.5) + Math.floor(g.turn / 40)) { const u = aiMilPick(g, p.id, opts); if (u) return u; }
  const order = war ? ['b:walls', 'b:barracks', 'b:granary', 'b:campus', 'b:market', 'b:university', 'b:factory', 'b:lab'] : ['b:granary', 'b:campus', 'b:market', 'b:barracks', 'b:walls', 'b:university', 'b:factory', 'b:lab'];
  for (const b of order) if (opts.includes(b) && !(b === 'b:walls' && !war && c.pop < 5)) return b;
  return aiMilPick(g, p.id, opts);
}
function hasSiteFor(g: Game, pid: number) { return g.cities.some(c => c.owner === pid && findSite(g, pid, c.tile) !== undefined); }
function findSite(g: Game, pid: number, from: number): number | undefined {
  if (from < 0) return undefined; let best: number | undefined, bs = -1e9;
  for (const t of g.tiles) {
    if (!isLandPass(g, t.i) || (t.owner >= 0 && t.owner !== pid) || t.t === 'desert' || t.t === 'tundra') continue;
    const d = hexDist(g, from, t.i); if (d > 12) continue;
    if (!g.cities.every(c => hexDist(g, c.tile, t.i) >= 4)) continue;
    if (unitAt(g, t.i) && unitAt(g, t.i)!.owner !== pid) continue;
    const s = siteScore(g, t.i) - d * 0.9; if (s > bs) { bs = s; best = t.i; }
  }
  return best;
}
// 여러 턴에 걸친 길(유닛은 막는 것으로 치지 않음)
export function longPath(g: Game, u: Unit, to: number): number[] {
  const dist = new Map<number, number>([[u.tile, 0]]), prev = new Map<number, number>(); const open = [u.tile];
  while (open.length) {
    open.sort((a, b) => dist.get(a)! - dist.get(b)!); const c = open.shift()!; if (c === to) break;
    for (const n of neighbors(g, c)) {
      if (!canEnter(g, u, n) && n !== to) continue;
      const e = unitAt(g, n); const pen = e && e.owner !== u.owner && n !== to ? 6 : 0;
      const nd = dist.get(c)! + (TERRAIN[g.tiles[n].t].land ? Math.min(3, TERRAIN[g.tiles[n].t].cost) : 1) + pen;
      if (!dist.has(n) || dist.get(n)! > nd) { dist.set(n, nd); prev.set(n, c); open.push(n); }
    }
  }
  if (!dist.has(to)) return []; const path = [to]; let c = to; while (c !== u.tile) { c = prev.get(c)!; path.unshift(c); } return path;
}
function stepToward(g: Game, u: Unit, to: number): boolean {
  if (u.moves <= 0) return false; const path = longPath(g, u, to); if (path.length < 2) return false;
  const r = reachable(g, u); for (let k = path.length - 1; k >= 1; k--) if (r.cost.has(path[k])) return moveUnit(g, u, path[k]);
  // 길이 막히면 가까워지는 아무 칸
  let best: number | undefined, bd = hexDist(g, u.tile, to); for (const k of r.cost.keys()) { const d = hexDist(g, k, to); if (d < bd) { bd = d; best = k; } }
  return best !== undefined ? moveUnit(g, u, best) : false;
}
function aiTurn(g: Game, p: Player) {
  // 외교: 강하면 전쟁, 지면 평화
  const others = g.players.filter(o => o.alive && o.id !== p.id);
  const myPow = power(g, p.id);
  for (const o of others) {
    const met = g.cities.some(c => c.owner === o.id && p.seen.includes(c.tile)) || g.units.some(u => u.owner === o.id && p.seen.includes(u.tile));
    if (!met) continue;
    if (!atWar(g, p.id, o.id)) {
      const ratio = myPow / Math.max(1, power(g, o.id)); const early = g.turn < 25;
      const near = g.cities.some(c => c.owner === o.id && g.cities.some(m => m.owner === p.id && hexDist(g, c.tile, m.tile) <= 10));
      if (!early && p.war.length === 0 && near && (ratio > 1.4 || (g.turn > 60 && ratio > 1.0 && rand(g) < 0.05))) declareWar(g, p.id, o.id);
    } else if (!o.human && aiAcceptsPeace(g, p.id, o.id) && aiAcceptsPeace(g, o.id, p.id) && rand(g) < 0.3) makePeace(g, p.id, o.id);
  }
  // 연구
  if (!p.research) chooseResearch(g, p);
  // 업그레이드
  for (const u of g.units.filter(u => u.owner === p.id)) if (canUpgrade(g, u) && p.gold > upgradeCost(u) + 40) upgrade(g, u);
  // 진급(공격 쪽 먼저)
  for (const u of g.units.filter(u => u.owner === p.id)) while (promoReady(u)) promote(g, u, promoChoices(u)[0].id);
  // 금으로 사기
  for (const c of g.cities.filter(c => c.owner === p.id)) if (c.build && p.gold > buyCost(g, c, c.build) + 60 && c.build !== 'spaceship') buy(g, c, c.build);
  // 유닛
  const myCities = g.cities.filter(c => c.owner === p.id);
  const enemies = new Set(p.war);
  for (const u of [...g.units.filter(u => u.owner === p.id)]) {
    if (!g.units.includes(u)) continue;
    const d = defOf(u);
    if (u.type === 'settler') { aiSettler(g, u); continue; }
    // 도시 지키기: 도시마다 하나
    const inCity = cityAt(g, u.tile);
    if (inCity && inCity.owner === p.id && !d.rcs && g.units.filter(x => x.owner === p.id && x.tile === u.tile).length === 1) {
      const nearEnemy = enemies.size ? within(g, u.tile, 1).map(i => unitAt(g, i)).find(e => e && enemies.has(e.owner) && forecast(g, u, e.tile) && forecast(g, u, e.tile)!.dmgD > forecast(g, u, e.tile)!.dmgA) : undefined;
      if (nearEnemy) attack(g, u, nearEnemy.tile); else if (!u.fort) fortify(u);
      continue;
    }
    // 공격할 수 있으면 공격(좋은 조건)
    const tg = attackTargets(g, u).map(t => ({ t, f: forecast(g, u, t)! })).filter(x => x.f).sort((a, b) => (b.f.killD ? 100 : 0) + b.f.dmgD - b.f.dmgA - ((a.f.killD ? 100 : 0) + a.f.dmgD - a.f.dmgA));
    if (tg.length && (tg[0].f.ranged || tg[0].f.dmgD >= tg[0].f.dmgA * 0.9 || tg[0].f.killD) && !(u.hp < 35 && !tg[0].f.ranged)) {
      if (SKILLS[d.cls]?.atk && u.cd === 0) useSkill(u);
      attack(g, u, tg[0].t); continue;
    }
    // 다치면 쉬기
    if (u.hp < 45) { const home = myCities.sort((a, b) => hexDist(g, a.tile, u.tile) - hexDist(g, b.tile, u.tile))[0]; if (home && hexDist(g, home.tile, u.tile) > 2) stepToward(g, u, home.tile); continue; }
    // 전쟁이면 가까운 적 도시로
    if (enemies.size && !d.naval) {
      const targets = g.cities.filter(c => enemies.has(c.owner)).sort((a, b) => hexDist(g, a.tile, u.tile) - hexDist(g, b.tile, u.tile));
      const tgt = targets[0];
      if (tgt) {
        const dd = hexDist(g, u.tile, tgt.tile);
        if (d.rcs && dd <= rangeOf(u)) continue;
        // 모여서 가기: 너무 혼자면 기다림
        const friends = g.units.filter(x => x.owner === p.id && !defOf(x).civil && hexDist(g, x.tile, u.tile) <= 3).length;
        if (dd > 6 || friends >= 3 || g.turn % 3 === 0) stepToward(g, u, d.rcs ? neighbors(g, tgt.tile)[0] ?? tgt.tile : tgt.tile);
        // 이동 뒤 공격할 수 있으면
        const tg2 = attackTargets(g, u).map(t => ({ t, f: forecast(g, u, t)! })).filter(x => x.f && (x.f.ranged || x.f.dmgD >= x.f.dmgA || x.f.killD));
        if (tg2.length) attack(g, u, tg2[0].t);
        continue;
      }
    }
    // 평화: 탐험하거나 도시 근처 경계
    if (d.naval) { const r = reachable(g, u); const ks = [...r.cost.keys()]; if (ks.length) moveUnit(g, u, ks[ri(g, ks.length)]); continue; }
    if (g.turn < 40 && g.units.filter(x => x.owner === p.id && !defOf(x).civil).indexOf(u) === 1) { const unseen = g.tiles.filter(t => !p.seen.includes(t.i) && isLandPass(g, t.i)); if (unseen.length) { unseen.sort((a, b) => hexDist(g, a.i, u.tile) - hexDist(g, b.i, u.tile)); stepToward(g, u, unseen[0].i); continue; } }
    const hutT = g.tiles.find(t => t.hut && p.seen.includes(t.i) && hexDist(g, t.i, u.tile) <= 5); if (hutT) { stepToward(g, u, hutT.i); continue; }
    const weak = myCities.filter(c => !unitAt(g, c.tile)).sort((a, b) => hexDist(g, a.tile, u.tile) - hexDist(g, b.tile, u.tile))[0];
    if (weak) { stepToward(g, u, weak.tile); continue; }
    if (!u.fort && rand(g) < 0.5) fortify(u);
  }
  // 도시 원거리 공격
  for (const c of g.cities.filter(c => c.owner === p.id)) { const t = cityCanStrike(g, c); if (t.length) { t.sort((a, b) => unitAt(g, a)!.hp - unitAt(g, b)!.hp); cityStrike(g, c, t[0]); } }
}
function aiSettler(g: Game, u: Unit) {
  const p = g.players[u.owner];
  if (!g.cities.some(c => c.owner === p.id) && canFound(g, u)) { foundCity(g, u); return; }
  if (u.goal === undefined || !g.cities.every(c => hexDist(g, c.tile, u.goal!) >= 4) || (g.tiles[u.goal].owner >= 0 && g.tiles[u.goal].owner !== p.id)) u.goal = findSite(g, p.id, u.tile);
  if (u.goal === undefined) { if (canFound(g, u)) foundCity(g, u); return; }
  if (u.tile === u.goal) { if (!foundCity(g, u)) u.goal = undefined; return; }
  stepToward(g, u, u.goal);
  if (u.tile === u.goal && u.moves >= 0) foundCity(g, u);
}

// ---------- 저장 ----------
export function save(g: Game): string { const { events: _e, ...rest } = g; void _e; return JSON.stringify(rest); }
export function load(s: string): Game { const g = JSON.parse(s) as Game; g.events = []; return g; }
export { TECHS, UNITS, BUILDINGS, NATIONS };
