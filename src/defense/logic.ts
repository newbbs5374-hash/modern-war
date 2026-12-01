// 최후 방어선 — 게임 규칙(화면과 떨어진 순수 계산). 시험(logic.test.ts)이 이 파일만으로 한 판을 끝까지 돌려 봄.
export interface Vec {
  x: number;
  z: number;
}
export type TowerId = 'mg' | 'tank' | 'arty' | 'aa' | 'sam' | 'ew';
export type EnemyId = 'inf' | 'ugv' | 'ifv' | 'tank' | 'bm' | 'eng' | 'shahed' | 'swarm' | 'uav' | 'heli' | 'gunship';
export type Hits = 'ground' | 'air' | 'both';
export type ProjKind = 'bullet' | 'flak' | 'shell' | 'arty' | 'missile' | 'aura';

export interface TowerLevel {
  dmg: number;
  range: number;
  rate: number; // 1초에 쏘는 횟수
  splash?: number;
  slow?: number;
  cost: number;
}
export interface TowerDef {
  id: TowerId;
  name: string;
  role: string;
  desc: string;
  hits: Hits;
  proj: ProjKind;
  lv: TowerLevel[];
}

export const TOWERS: Record<TowerId, TowerDef> = {
  mg: {
    id: 'mg',
    name: '기관총 진지',
    role: '값싸고 빠른 연사',
    desc: '보병·드론을 빠르게 쓸어 담아요. 두꺼운 장갑엔 약해요.',
    hits: 'both',
    proj: 'bullet',
    lv: [
      { dmg: 8, range: 4.3, rate: 5, cost: 50 },
      { dmg: 12, range: 4.7, rate: 6, cost: 60 },
      { dmg: 18, range: 5.1, rate: 7, cost: 90 },
    ],
  },
  tank: {
    id: 'tank',
    name: 'K2 전차',
    role: '장갑 킬러',
    desc: '한 발이 묵직해요. 장갑차·전차를 잡는 데 최고.',
    hits: 'ground',
    proj: 'shell',
    lv: [
      { dmg: 70, range: 5.3, rate: 0.85, cost: 110 },
      { dmg: 110, range: 5.7, rate: 0.95, cost: 120 },
      { dmg: 170, range: 6.1, rate: 1.05, cost: 180 },
    ],
  },
  arty: {
    id: 'arty',
    name: 'K9 자주포',
    role: '먼 거리 광역 포격',
    desc: '멀리 떨어진 적 무리에 포탄을 떨어뜨려 한꺼번에 부숴요.',
    hits: 'ground',
    proj: 'arty',
    lv: [
      { dmg: 50, range: 8.6, rate: 0.42, splash: 1.8, cost: 150 },
      { dmg: 80, range: 9.4, rate: 0.48, splash: 2.0, cost: 150 },
      { dmg: 125, range: 10.2, rate: 0.55, splash: 2.3, cost: 220 },
    ],
  },
  aa: {
    id: 'aa',
    name: '비호 대공포',
    role: '대공 연사',
    desc: '쌍열 기관포로 드론·헬기를 빠르게 떨어뜨려요. 땅 위 적은 못 쏴요.',
    hits: 'air',
    proj: 'flak',
    lv: [
      { dmg: 14, range: 5.6, rate: 6, cost: 100 },
      { dmg: 21, range: 6.1, rate: 7, cost: 110 },
      { dmg: 30, range: 6.6, rate: 8, cost: 160 },
    ],
  },
  sam: {
    id: 'sam',
    name: '패트리어트',
    role: '장거리 대공 미사일',
    desc: '하늘 멀리 있는 헬기·대형기를 미사일로 정확히 맞혀요.',
    hits: 'air',
    proj: 'missile',
    lv: [
      { dmg: 140, range: 9.6, rate: 0.5, splash: 0.9, cost: 180 },
      { dmg: 220, range: 10.4, rate: 0.56, splash: 1.0, cost: 170 },
      { dmg: 340, range: 11.2, rate: 0.62, splash: 1.2, cost: 240 },
    ],
  },
  ew: {
    id: 'ew',
    name: '전자전 차량',
    role: '적 감속·드론 교란',
    desc: '전파로 주변 적을 느리게 만들고, 드론은 조금씩 고장 내요.',
    hits: 'both',
    proj: 'aura',
    lv: [
      { dmg: 10, range: 3.8, rate: 1, slow: 0.35, cost: 120 },
      { dmg: 18, range: 4.3, rate: 1, slow: 0.45, cost: 110 },
      { dmg: 28, range: 4.8, rate: 1, slow: 0.55, cost: 150 },
    ],
  },
};
export const TOWER_IDS: TowerId[] = ['mg', 'tank', 'arty', 'aa', 'sam', 'ew'];

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  speed: number;
  armor: number;
  bounty: number;
  leak: number; // 기지에 닿으면 깎는 체력
  air: boolean;
  alt?: number;
  drone?: boolean;
  boss?: boolean;
}
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  inf: { id: 'inf', name: '보병 분대', hp: 70, speed: 1.05, armor: 0, bounty: 6, leak: 1, air: false },
  ugv: { id: 'ugv', name: '무인 전투차', hp: 105, speed: 1.9, armor: 2, bounty: 8, leak: 1, air: false },
  ifv: { id: 'ifv', name: '장갑차', hp: 300, speed: 1.2, armor: 7, bounty: 17, leak: 2, air: false },
  tank: { id: 'tank', name: '적 전차', hp: 700, speed: 0.85, armor: 14, bounty: 32, leak: 3, air: false },
  bm: { id: 'bm', name: '탄도미사일 발사차', hp: 2600, speed: 0.62, armor: 12, bounty: 140, leak: 8, air: false, boss: true },
  eng: { id: 'eng', name: '중장갑 돌파 전차', hp: 4200, speed: 0.5, armor: 22, bounty: 200, leak: 10, air: false, boss: true },
  shahed: { id: 'shahed', name: '자폭 드론', hp: 48, speed: 2.5, armor: 0, bounty: 5, leak: 1, air: true, alt: 3.2, drone: true },
  swarm: { id: 'swarm', name: '드론 떼', hp: 32, speed: 2.1, armor: 0, bounty: 3, leak: 1, air: true, alt: 2.4, drone: true },
  uav: { id: 'uav', name: '정찰 무인기', hp: 260, speed: 1.3, armor: 3, bounty: 18, leak: 1, air: true, alt: 5.4, drone: true },
  heli: { id: 'heli', name: '공격 헬기', hp: 560, speed: 1.0, armor: 6, bounty: 36, leak: 3, air: true, alt: 4.2 },
  gunship: { id: 'gunship', name: '공중 포함(건쉽)', hp: 5200, speed: 0.55, armor: 10, bounty: 260, leak: 12, air: true, alt: 7.5, boss: true },
};

export interface WaveGroup {
  e: EnemyId;
  n: number;
  gap: number; // 몇 초마다 하나
  at: number; // 공격 시작 뒤 몇 초부터
}
export interface Wave {
  title: string;
  groups: WaveGroup[];
}
const g = (e: EnemyId, n: number, gap: number, at = 0): WaveGroup => ({ e, n, gap, at });
export const WAVES: Wave[] = [
  { title: '정찰 보병이 다가와요', groups: [g('inf', 8, 1.3)] },
  { title: '무인 전투차가 섞였어요', groups: [g('inf', 10, 1.1), g('ugv', 4, 1.6, 6)] },
  { title: '하늘에서 자폭 드론!', groups: [g('ugv', 7, 1.3), g('shahed', 5, 1.4, 4)] },
  { title: '장갑차 부대', groups: [g('inf', 10, 0.9), g('ifv', 4, 2.6, 3)] },
  { title: '드론 떼 습격', groups: [g('shahed', 9, 0.9), g('swarm', 10, 0.45, 6)] },
  { title: '빠른 기갑 돌파', groups: [g('ugv', 10, 0.8), g('ifv', 6, 2.0, 4)] },
  { title: '적 전차 등장', groups: [g('inf', 12, 0.8), g('tank', 3, 4, 5)] },
  { title: '공격 헬기 편대', groups: [g('swarm', 12, 0.5), g('heli', 3, 3.5, 4)] },
  { title: '전차·장갑차 합동 공격', groups: [g('ifv', 7, 1.6), g('tank', 5, 3.2, 4)] },
  { title: '⚠ 거대 미사일 발사차', groups: [g('ifv', 6, 1.8), g('bm', 1, 1, 6), g('shahed', 10, 0.7, 8)] },
  { title: '하늘을 덮은 무인기', groups: [g('uav', 4, 3), g('shahed', 14, 0.6, 2), g('heli', 4, 3, 8)] },
  { title: '기갑 대공세', groups: [g('ugv', 14, 0.6), g('tank', 8, 2.4, 4)] },
  { title: '드론 폭풍', groups: [g('swarm', 30, 0.3), g('heli', 5, 2.6, 5), g('uav', 3, 4, 8)] },
  { title: '총공세 전야', groups: [g('ifv', 10, 1.2), g('tank', 9, 2.2, 3), g('heli', 5, 3, 6), g('uav', 4, 3, 10)] },
  { title: '⚠ 최후 공세 — 건쉽과 돌파 전차', groups: [g('tank', 8, 2.4), g('eng', 2, 14, 6), g('gunship', 1, 1, 14), g('shahed', 20, 0.5, 10), g('heli', 6, 3, 18)] },
];

export interface Difficulty {
  id: 'easy' | 'normal' | 'hard';
  name: string;
  hp: number;
  gold: number;
  base: number;
}
export const DIFFS: Difficulty[] = [
  { id: 'easy', name: '쉬움', hp: 0.78, gold: 300, base: 25 },
  { id: 'normal', name: '보통', hp: 1, gold: 240, base: 20 },
  { id: 'hard', name: '어려움', hp: 1.2, gold: 230, base: 15 },
];

/* ───────── 지도 ───────── */
// 위(-z)에서 적이 오고 아래(+z) 기지로 내려오는 구불길. 화면은 세로(412×891)에 맞춤.
export const ROUTE: Vec[] = [
  { x: -3.5, z: -34 },
  { x: -3.5, z: -22 },
  { x: 5.5, z: -22 },
  { x: 5.5, z: -12 },
  { x: -5.5, z: -12 },
  { x: -5.5, z: -2 },
  { x: 5, z: -2 },
  { x: 5, z: 7 },
  { x: 0, z: 7 },
  { x: 0, z: 16.5 },
];
export const HQ: Vec = { x: 0, z: 17.5 };
export const PADS: Vec[] = [
  { x: 1, z: -26.5 },
  { x: -8, z: -24 },
  { x: 1, z: -17 },
  { x: 9.2, z: -16.5 },
  { x: -2.2, z: -17 },
  { x: -1.5, z: -7 },
  { x: 2.2, z: -7 },
  { x: -9.2, z: -7 },
  { x: 9, z: -6 },
  { x: -1.3, z: 2.6 },
  { x: 2.4, z: 2.6 },
  { x: -8.8, z: 4 },
  { x: 8.6, z: 4 },
  { x: -3.6, z: 11.5 },
  { x: 3.6, z: 11.5 },
];
export const AIR_SPAWN_Z = -36;

/** 꺾이는 곳을 둥글게(모서리 반지름 r) 깎은 길을 촘촘한 점으로 */
function roundedRoute(pts: Vec[], r: number): Vec[] {
  const out: Vec[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1],
      b = pts[i],
      c = pts[i + 1];
    const d1 = Math.hypot(b.x - a.x, b.z - a.z),
      d2 = Math.hypot(c.x - b.x, c.z - b.z);
    const rr = Math.min(r, d1 / 2, d2 / 2);
    const p1 = { x: b.x + ((a.x - b.x) / d1) * rr, z: b.z + ((a.z - b.z) / d1) * rr };
    const p2 = { x: b.x + ((c.x - b.x) / d2) * rr, z: b.z + ((c.z - b.z) / d2) * rr };
    for (let k = 0; k <= 10; k++) {
      const t = k / 10,
        u = 1 - t;
      out.push({ x: u * u * p1.x + 2 * u * t * b.x + t * t * p2.x, z: u * u * p1.z + 2 * u * t * b.z + t * t * p2.z });
    }
  }
  out.push(pts[pts.length - 1]);
  // 고르게 다시 나눔(0.25 간격)
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z));
  const L = cum[cum.length - 1],
    res: Vec[] = [];
  let j = 0;
  for (let s = 0; s <= L; s += 0.25) {
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    res.push({ x: out[j].x + (out[j + 1].x - out[j].x) * t, z: out[j].z + (out[j + 1].z - out[j].z) * t });
  }
  res.push(out[out.length - 1]);
  return res;
}
export const PATH = roundedRoute(ROUTE, 2.4);
const PATH_STEP = 0.25;
export const PATH_LEN = (PATH.length - 2) * PATH_STEP + Math.hypot(PATH[PATH.length - 1].x - PATH[PATH.length - 2].x, PATH[PATH.length - 1].z - PATH[PATH.length - 2].z);

export function pathAt(s: number): { x: number; z: number; dx: number; dz: number } {
  const f = Math.max(0, Math.min(PATH.length - 1.001, s / PATH_STEP));
  const i = Math.floor(f),
    t = f - i;
  const a = PATH[i],
    b = PATH[Math.min(i + 1, PATH.length - 1)];
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = Math.hypot(dx, dz) || 1;
  return { x: a.x + dx * t, z: a.z + dz * t, dx: dx / l, dz: dz / l };
}
/** 땅 위 점에서 길까지 가장 가까운 거리 */
export function distToPath(x: number, z: number): number {
  let m = 1e9;
  for (const p of PATH) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2);
  return Math.sqrt(m);
}

/* ───────── 상태 ───────── */
export interface Enemy {
  uid: number;
  def: EnemyDef;
  hp: number;
  maxHp: number;
  s: number; // 땅: 길 위 거리
  off: number; // 길 옆으로 비킨 정도
  x: number;
  z: number;
  y: number;
  dir: number; // 바라보는 방향(라디안, +z 기준)
  slow: number; // 지금 받는 감속(0~)
  air0?: Vec;
  airT: number; // 하늘: 0~1 진행
  airLen: number;
  weave: number;
  dead: boolean;
  leaked: boolean;
  hitFlash: number;
}
export interface Tower {
  uid: number;
  def: TowerDef;
  lv: number; // 0~2
  pad: number;
  x: number;
  z: number;
  cd: number;
  yaw: number;
  target: number; // 적 uid, 없으면 -1
  spent: number;
  kills: number;
}
export interface Proj {
  uid: number;
  kind: ProjKind;
  from: { x: number; y: number; z: number };
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  target: number;
  t: number;
  dur: number;
  dmg: number;
  splash: number;
  hits: Hits;
  tower: number;
  arc: number;
}
export type GameEvent =
  | { t: 'fire'; tower: Tower; target: Enemy; kind: ProjKind }
  | { t: 'hit'; x: number; y: number; z: number; kind: ProjKind | 'strike' | 'cruise'; big: number }
  | { t: 'kill'; e: Enemy }
  | { t: 'leak'; e: Enemy }
  | { t: 'spawn'; e: Enemy }
  | { t: 'wave'; n: number }
  | { t: 'clear'; n: number; bonus: number }
  | { t: 'build'; tower: Tower }
  | { t: 'upgrade'; tower: Tower }
  | { t: 'sell'; tower: Tower; refund: number }
  | { t: 'strike'; x: number; z: number; dir: number }
  | { t: 'cruise'; x: number; z: number; target: number }
  | { t: 'end'; win: boolean };

export interface Support {
  id: 'strike' | 'cruise';
  name: string;
  cd: number;
  left: number;
}

export class Game {
  diff: Difficulty;
  gold: number;
  baseHp: number;
  baseMax: number;
  wave = 0; // 끝낸 공격 수(진행 중이면 그 번호)
  inWave = false;
  waveTime = 0;
  spawnQ: { at: number; e: EnemyId }[] = [];
  enemies: Enemy[] = [];
  towers: (Tower | null)[] = PADS.map(() => null);
  projs: Proj[] = [];
  events: GameEvent[] = [];
  time = 0;
  over: 0 | 1 | -1 = 0;
  kills = 0;
  leaks = 0;
  nextAuto = -1; // 다음 공격 자동 시작까지 남은 초(-1이면 기다림)
  support: Support[] = [
    { id: 'strike', name: '공습', cd: 38, left: 6 },
    { id: 'cruise', name: '순항 미사일', cd: 28, left: 6 },
  ];
  pending: { at: number; fn: () => void }[] = [];
  private uid = 1;
  private seed: number;

  constructor(diff: Difficulty = DIFFS[1], seed = 7) {
    this.diff = diff;
    this.gold = diff.gold;
    this.baseHp = this.baseMax = diff.base;
    this.seed = seed;
  }
  rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  get totalWaves(): number {
    return WAVES.length;
  }
  nextWave(): Wave | null {
    return WAVES[this.wave] ?? null;
  }

  /** 다음 공격 시작(쉬는 중 일찍 부르면 남은 시간만큼 보너스) */
  startWave(): number {
    if (this.inWave || this.over || this.wave >= WAVES.length) return 0;
    let bonus = 0;
    if (this.nextAuto > 0) {
      bonus = Math.round(this.nextAuto * 1.5);
      this.gold += bonus;
    }
    const w = WAVES[this.wave];
    this.wave++;
    this.inWave = true;
    this.waveTime = 0;
    this.nextAuto = -1;
    this.spawnQ = [];
    for (const gr of w.groups) for (let i = 0; i < gr.n; i++) this.spawnQ.push({ at: gr.at + i * gr.gap, e: gr.e });
    this.spawnQ.sort((a, b) => a.at - b.at);
    this.events.push({ t: 'wave', n: this.wave });
    return bonus;
  }

  canBuild(pad: number, id: TowerId): boolean {
    return !this.towers[pad] && this.gold >= TOWERS[id].lv[0].cost && !this.over;
  }
  build(pad: number, id: TowerId): Tower | null {
    if (!this.canBuild(pad, id)) return null;
    const def = TOWERS[id],
      p = PADS[pad];
    this.gold -= def.lv[0].cost;
    const t: Tower = { uid: this.uid++, def, lv: 0, pad, x: p.x, z: p.z, cd: 0.3, yaw: Math.atan2(HQ.x - p.x, -1), target: -1, spent: def.lv[0].cost, kills: 0 };
    // 처음엔 적이 오는 쪽(위)을 봄
    t.yaw = Math.PI;
    this.towers[pad] = t;
    this.events.push({ t: 'build', tower: t });
    return t;
  }
  upgradeCost(t: Tower): number {
    return t.lv < 2 ? t.def.lv[t.lv + 1].cost : 0;
  }
  upgrade(t: Tower): boolean {
    if (t.lv >= 2 || this.gold < this.upgradeCost(t)) return false;
    const c = this.upgradeCost(t);
    this.gold -= c;
    t.spent += c;
    t.lv++;
    this.events.push({ t: 'upgrade', tower: t });
    return true;
  }
  refund(t: Tower): number {
    return Math.floor(t.spent * 0.7);
  }
  sell(t: Tower): void {
    const r = this.refund(t);
    this.gold += r;
    this.towers[t.pad] = null;
    this.events.push({ t: 'sell', tower: t, refund: r });
  }

  useSupport(id: Support['id']): boolean {
    const s = this.support.find((q) => q.id === id)!;
    if (s.left > 0 || this.over) return false;
    const live = this.enemies.filter((e) => !e.dead && !e.leaked);
    if (id === 'strike') {
      const ground = live.filter((e) => !e.def.air);
      if (!ground.length) return false;
      // 적이 가장 많이 모인 곳
      let best = ground[0],
        bc = -1;
      for (const a of ground) {
        let c = 0;
        for (const b of ground) if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 7) c += 1 + b.hp / 400;
        if (c > bc) {
          bc = c;
          best = a;
        }
      }
      const s0 = best.s + best.def.speed * 1.2;
      const pa = pathAt(s0);
      const dir = Math.atan2(pa.dx, pa.dz);
      this.events.push({ t: 'strike', x: pa.x, z: pa.z, dir });
      [-1.6, 0, 1.6].forEach((k, i) => {
        const q = pathAt(s0 + k);
        this.later(1.25 + i * 0.12, () => {
          this.blast(q.x, 0.2, q.z, 2.4, 180, 'ground');
          this.events.push({ t: 'hit', x: q.x, y: 0.2, z: q.z, kind: 'strike', big: 2 });
        });
      });
    } else {
      if (!live.length) return false;
      const tgt = live.reduce((a, b) => (b.hp > a.hp ? b : a));
      this.events.push({ t: 'cruise', x: tgt.x, z: tgt.z, target: tgt.uid });
      this.later(1.5, () => {
        const e = this.enemies.find((q) => q.uid === tgt.uid && !q.dead && !q.leaked) ?? tgt;
        this.blast(e.x, e.y, e.z, 1.6, 520, 'both');
        this.events.push({ t: 'hit', x: e.x, y: e.y, z: e.z, kind: 'cruise', big: 2.4 });
      });
    }
    s.left = s.cd;
    return true;
  }
  later(dt: number, fn: () => void): void {
    this.pending.push({ at: this.time + dt, fn });
  }

  private spawn(id: EnemyId): void {
    const def = ENEMIES[id];
    const hp = Math.round(def.hp * this.diff.hp * (1 + Math.max(0, this.wave - 1) * 0.06));
    const e: Enemy = {
      uid: this.uid++,
      def,
      hp,
      maxHp: hp,
      s: 0,
      off: def.boss ? 0 : (this.rnd() - 0.5) * (id === 'inf' ? 1.1 : 0.8),
      x: 0,
      z: 0,
      y: 0,
      dir: 0,
      slow: 0,
      airT: 0,
      airLen: 1,
      weave: this.rnd() * 6.28,
      dead: false,
      leaked: false,
      hitFlash: 0,
    };
    if (def.air) {
      const x0 = (this.rnd() - 0.5) * 16;
      e.air0 = { x: x0, z: AIR_SPAWN_Z };
      e.airLen = Math.hypot(HQ.x - x0, HQ.z + 0.5 - AIR_SPAWN_Z);
      e.y = def.alt ?? 4;
    }
    this.placeEnemy(e);
    this.enemies.push(e);
    this.events.push({ t: 'spawn', e });
  }
  private placeEnemy(e: Enemy): void {
    if (e.def.air && e.air0) {
      const t = e.airT,
        a = e.air0;
      const bx = a.x + (HQ.x - a.x) * t,
        bz = a.z + (HQ.z - 0.5 - a.z) * t;
      const dx = HQ.x - a.x,
        dz = HQ.z - 0.5 - a.z,
        l = Math.hypot(dx, dz);
      const amp = (e.def.boss ? 2.5 : 1.4) * Math.sin(t * Math.PI);
      const w = Math.sin(t * 9 + e.weave) * amp;
      const px = e.x,
        pz = e.z;
      e.x = bx + (-dz / l) * w;
      e.z = bz + (dx / l) * w;
      if (t > 0) e.dir = Math.atan2(e.x - px, e.z - pz);
      else e.dir = Math.atan2(dx, dz);
      e.y = (e.def.alt ?? 4) * Math.min(1, (1 - t) * 6 + 0.25);
    } else {
      const p = pathAt(e.s);
      e.x = p.x - p.dz * e.off;
      e.z = p.z + p.dx * e.off;
      e.dir = Math.atan2(p.dx, p.dz);
    }
  }
  /** 기지까지 남은 거리(작을수록 급함) */
  remain(e: Enemy): number {
    return e.def.air ? (1 - e.airT) * e.airLen : PATH_LEN - e.s;
  }
  damage(e: Enemy, dmg: number, tower?: Tower): void {
    if (e.dead || e.leaked) return;
    const d = Math.max(dmg * 0.25, dmg - e.def.armor);
    e.hp -= d;
    e.hitFlash = 0.12;
    if (e.hp <= 0) {
      e.dead = true;
      this.kills++;
      if (tower) tower.kills++;
      this.gold += e.def.bounty;
      this.events.push({ t: 'kill', e });
    }
  }
  blast(x: number, y: number, z: number, r: number, dmg: number, hits: Hits, tower?: Tower): void {
    for (const e of this.enemies) {
      if (e.dead || e.leaked) continue;
      if (hits === 'ground' && e.def.air) continue;
      if (hits === 'air' && !e.def.air) continue;
      const d = Math.hypot(e.x - x, e.z - z, (e.y - y) * 0.5);
      if (d < r) this.damage(e, dmg * (d < r * 0.4 ? 1 : 0.6), tower);
    }
  }

  update(dt: number): void {
    if (this.over) return;
    this.time += dt;
    for (const s of this.support) s.left = Math.max(0, s.left - dt);
    if (this.pending.length) {
      const due = this.pending.filter((p) => p.at <= this.time);
      this.pending = this.pending.filter((p) => p.at > this.time);
      due.forEach((p) => p.fn());
    }
    // 자동 다음 공격
    if (!this.inWave && this.nextAuto > 0) {
      this.nextAuto -= dt;
      if (this.nextAuto <= 0) {
        this.nextAuto = 0;
        this.startWave();
      }
    }
    if (this.inWave) {
      this.waveTime += dt;
      while (this.spawnQ.length && this.spawnQ[0].at <= this.waveTime) this.spawn(this.spawnQ.shift()!.e);
    }
    // 감속 계산(전자전)
    for (const e of this.enemies) e.slow = 0;
    for (const t of this.towers) {
      if (!t || t.def.proj !== 'aura') continue;
      const L = t.def.lv[t.lv];
      for (const e of this.enemies) {
        if (e.dead || e.leaked) continue;
        if (Math.hypot(e.x - t.x, e.z - t.z) < L.range) e.slow = Math.max(e.slow, (L.slow ?? 0) * (e.def.boss ? 0.5 : 1));
      }
    }
    // 적 이동
    for (const e of this.enemies) {
      if (e.dead || e.leaked) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const sp = e.def.speed * (1 - e.slow);
      if (e.def.air) {
        e.airT += (sp * dt) / e.airLen;
        if (e.airT >= 1) this.leak(e);
      } else {
        e.s += sp * dt;
        if (e.s >= PATH_LEN) this.leak(e);
      }
      if (!e.leaked) this.placeEnemy(e);
    }
    // 포탑
    for (const t of this.towers) if (t) this.towerTick(t, dt);
    // 날아가는 탄
    for (const p of this.projs) {
      p.t += dt;
      const tg = p.target >= 0 ? this.enemies.find((e) => e.uid === p.target) : undefined;
      if (tg && !tg.dead && !tg.leaked && (p.kind === 'missile' || p.kind === 'shell')) {
        p.tx = tg.x;
        p.ty = tg.y + (tg.def.air ? 0 : 0.35);
        p.tz = tg.z;
      }
      const k = Math.min(1, p.t / p.dur);
      p.x = p.from.x + (p.tx - p.from.x) * k;
      p.z = p.from.z + (p.tz - p.from.z) * k;
      p.y = p.from.y + (p.ty - p.from.y) * k + Math.sin(k * Math.PI) * p.arc;
      if (k >= 1) {
        p.t = -1;
        const tower = this.towers.find((q) => q && q.uid === p.tower) ?? undefined;
        if (p.splash > 0) this.blast(p.tx, p.ty, p.tz, p.splash, p.dmg, p.hits, tower);
        else if (tg) this.damage(tg, p.dmg, tower);
        this.events.push({ t: 'hit', x: p.tx, y: p.ty, z: p.tz, kind: p.kind, big: p.kind === 'arty' ? 1.3 : p.kind === 'missile' ? 1 : 0.6 });
      }
    }
    this.projs = this.projs.filter((p) => p.t >= 0);
    this.enemies = this.enemies.filter((e) => !e.dead && !e.leaked);
    // 공격 끝
    if (this.inWave && !this.spawnQ.length && !this.enemies.length) {
      this.inWave = false;
      const bonus = 40 + this.wave * 6;
      this.gold += bonus;
      this.events.push({ t: 'clear', n: this.wave, bonus });
      if (this.wave >= WAVES.length) {
        this.over = 1;
        this.events.push({ t: 'end', win: true });
      } else this.nextAuto = 14;
    }
  }
  private leak(e: Enemy): void {
    e.leaked = true;
    this.leaks++;
    this.baseHp = Math.max(0, this.baseHp - e.def.leak);
    this.events.push({ t: 'leak', e });
    if (this.baseHp <= 0 && !this.over) {
      this.over = -1;
      this.events.push({ t: 'end', win: false });
    }
  }
  private towerTick(t: Tower, dt: number): void {
    const L = t.def.lv[t.lv];
    t.cd -= dt;
    if (t.def.proj === 'aura') {
      if (t.cd <= 0) {
        t.cd = 1 / L.rate;
        let any = false;
        for (const e of this.enemies) {
          if (e.dead || e.leaked) continue;
          if (Math.hypot(e.x - t.x, e.z - t.z) >= L.range) continue;
          any = true;
          if (e.def.drone) this.damage(e, L.dmg + e.def.armor, t);
        }
        if (any) this.events.push({ t: 'fire', tower: t, target: this.enemies[0], kind: 'aura' });
      }
      return;
    }
    // 목표: 사거리 안에서 기지에 가장 가까운 적
    let best: Enemy | null = null,
      br = 1e9;
    for (const e of this.enemies) {
      if (e.dead || e.leaked) continue;
      if (t.def.hits === 'ground' && e.def.air) continue;
      if (t.def.hits === 'air' && !e.def.air) continue;
      const d = Math.hypot(e.x - t.x, e.z - t.z);
      if (d > L.range) continue;
      const r = this.remain(e);
      if (r < br) {
        br = r;
        best = e;
      }
    }
    t.target = best ? best.uid : -1;
    if (!best) return;
    const want = Math.atan2(best.x - t.x, best.z - t.z);
    let dy = want - t.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const turn = (t.def.id === 'arty' || t.def.id === 'sam' ? 2.5 : 6) * dt;
    t.yaw += Math.max(-turn, Math.min(turn, dy));
    if (t.cd > 0 || Math.abs(dy) > 0.5) return;
    t.cd = 1 / L.rate;
    const kind = t.def.proj;
    this.events.push({ t: 'fire', tower: t, target: best, kind });
    if (kind === 'bullet' || kind === 'flak') {
      this.damage(best, L.dmg, t);
      return;
    }
    const from = { x: t.x + Math.sin(t.yaw) * 0.6, y: kind === 'missile' ? 1.0 : 0.7, z: t.z + Math.cos(t.yaw) * 0.6 };
    const d = Math.hypot(best.x - t.x, best.z - t.z);
    let tx = best.x,
      tz = best.z;
    let dur = kind === 'shell' ? 0.12 + d * 0.02 : kind === 'arty' ? 1.0 + d * 0.09 : 0.5 + d * 0.09;
    if (kind === 'arty') {
      // 움직임을 앞질러 떨어뜨림
      const lead = best.s + best.def.speed * (1 - best.slow) * dur;
      const q = pathAt(lead);
      tx = q.x - q.dz * best.off;
      tz = q.z + q.dx * best.off;
    }
    dur = Math.max(0.1, dur);
    this.projs.push({
      uid: this.uid++,
      kind,
      from,
      x: from.x,
      y: from.y,
      z: from.z,
      tx,
      ty: best.def.air ? best.y : 0.3,
      tz,
      target: kind === 'arty' ? -1 : best.uid,
      t: 0,
      dur,
      dmg: L.dmg,
      splash: L.splash ?? 0,
      hits: t.def.hits,
      tower: t.uid,
      arc: kind === 'arty' ? 3 + d * 0.35 : kind === 'missile' ? 1.4 : 0,
    });
  }
  stars(): number {
    if (this.over !== 1) return 0;
    const r = this.baseHp / this.baseMax;
    return r >= 0.9 ? 3 : r >= 0.5 ? 2 : 1;
  }
}
