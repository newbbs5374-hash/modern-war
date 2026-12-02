// 등불 원정대 — 규칙(화면 없음). 한 판 = 던전 5층. 화면(view.ts)은 이 상태를 읽어 그리기만 해요.
import { BLESSINGS, ENEMIES, FLOORS, HEROES, MAX_ALIVE, REWARD, UPGRADES, wavesFor, type Blessing, type EnemyId, type HeroId } from './data';

export type Anim = 'idle' | 'run' | 'attack' | 'attack2' | 'cast' | 'dodge' | 'hit' | 'die' | 'spawn' | 'spin' | 'block' | 'cheer' | 'shoot';

export interface Ent {
  id: number;
  side: 'hero' | 'enemy';
  type: HeroId | EnemyId;
  x: number;
  z: number;
  face: number; // 바라보는 각도(라디안, 0 = +z)
  hp: number;
  maxHp: number;
  r: number;
  state: 'spawn' | 'chase' | 'windup' | 'recover' | 'stun' | 'dead';
  t: number;
  cd: number;
  slow: number; // 남은 느려짐 시간
  anim: Anim;
  animN: number; // 같은 동작 다시 틀 때 늘어남
  pattern?: number; // 보스 공격 차례
  moving: boolean;
}
export interface Shot {
  id: number;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  dmg: number;
  from: 'hero' | 'enemy';
  life: number;
  r: number;
  kind: 'bolt' | 'arrow' | 'curse';
  perfectChecked?: boolean;
}
export interface Tele {
  id: number;
  owner: number;
  shape: 'circle' | 'cone' | 'line';
  x: number;
  z: number;
  r: number; // 원·부채꼴 반지름, 직선 길이
  ang: number;
  arc: number;
  t: number;
  total: number;
  dmg: number;
  perfected?: boolean;
}
export interface Orb {
  id: number;
  x: number;
  z: number;
  v: number;
  age: number;
  heal?: boolean; // 빨간 회복 구슬
}
export interface Prop {
  x: number;
  z: number;
  r: number;
  kind: string;
  rot: number;
  solid: boolean;
}
export type Ev =
  | { t: 'swing'; id: number }
  | { t: 'hit'; x: number; z: number; v: number; crit: boolean; hero: boolean }
  | { t: 'die'; id: number; x: number; z: number; boss: boolean }
  | { t: 'spawn'; id: number }
  | { t: 'perfect' }
  | { t: 'dodge' }
  | { t: 'skill'; which: 1 | 2; x: number; z: number; r: number }
  | { t: 'boom'; x: number; z: number; r: number; kind: 'fire' | 'frost' | 'slam' | 'spark' }
  | { t: 'floor'; floor: number }
  | { t: 'clear'; floor: number }
  | { t: 'orb'; v: number }
  | { t: 'autoOff'; why: string }
  | { t: 'bonus'; v: number; why: string }
  | { t: 'hurt'; v: number }
  | { t: 'heal'; v: number }
  | { t: 'fire'; id: number }
  | { t: 'won' }
  | { t: 'lost' };

export interface Save {
  shards: number;
  up: Record<string, number>;
  bestCleared: number; // 끝까지 깬 가장 깊은 층(자동 전투 허용 범위)
  bossKills: number;
  runs: number;
  hero: HeroId;
  bestScore: number;
}
export const newSave = (): Save => ({ shards: 0, up: {}, bestCleared: 0, bossKills: 0, runs: 0, hero: 'knight', bestScore: 0 });

export interface Input {
  mx: number;
  mz: number;
  attack: boolean;
  dodge: boolean;
  s1: boolean;
  s2: boolean;
  autoAtk?: boolean; // 자동 공격(적이 가까이 있을 때만 휘두름)
}

export interface Result {
  won: boolean;
  floor: number;
  kills: number;
  time: number;
  manual: number;
  auto: number;
  bonus: number;
  chest: number;
  total: number;
  perfects: number;
  maxCombo: number;
  bonusLog: { why: string; v: number }[];
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const angDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export const ROOM = { hw: 22, hh: 30 }; // 방 반폭·반높이(월드 단위, 바닥 조각 4×4)

export class Run {
  rnd: () => number;
  hero: Ent;
  heroId: HeroId;
  enemies: Ent[] = [];
  shots: Shot[] = [];
  teles: Tele[] = [];
  orbs: Orb[] = [];
  props: Prop[] = [];
  events: Ev[] = [];
  floor = 1;
  phase: 'fight' | 'choose' | 'won' | 'lost' = 'fight';
  waves: EnemyId[][] = [];
  waveIdx = 0;
  waveDelay = 0;
  time = 0;
  kills = 0;
  // 영웅 상태
  atkT = 0;
  dodgeT = 0; // 대기
  dashT = 0; // 남은 돌진 시간
  dashDx = 0;
  dashDz = 0;
  inv = 0; // 무적
  s1T = 0;
  s2T = 0;
  buffT = 0; // 찰나의 빛
  spinT = 0; // 회전 베기 남은 시간
  spinTick = 0;
  chargeT = 0; // 방패 돌진
  chargeHit = new Set<number>();
  // 성장
  bless: Record<string, number> = {};
  choices: Blessing[] = [];
  // 보상
  auto = false;
  autoUsedFloor = false;
  autoUsedEver = false;
  hitThisFloor = false;
  combo = 0;
  comboT = 0;
  maxCombo = 0;
  bonus = 0;
  bonusLog: { why: string; v: number }[] = [];
  manual = 0;
  autoShards = 0;
  chest = 0;
  perfects = 0;
  private nid = 1;
  private save: Save;

  constructor(heroId: HeroId, save: Save, seed = Date.now()) {
    this.rnd = mulberry(seed);
    this.heroId = heroId;
    this.save = save;
    const h = HEROES[heroId];
    const hp = Math.round(h.hp * (1 + this.up('hp')));
    this.hero = this.mk('hero', heroId, 0, ROOM.hh - 5, hp, 0.65);
    this.hero.state = 'chase';
    this.hero.face = Math.PI;
    this.enterFloor(1);
  }

  private up(id: string) {
    const u = UPGRADES.find((x) => x.id === id)!;
    return (this.save.up[id] ?? 0) * u.per;
  }
  private mk(side: Ent['side'], type: Ent['type'], x: number, z: number, hp: number, r: number): Ent {
    return { id: this.nid++, side, type, x, z, face: 0, hp, maxHp: hp, r, state: 'spawn', t: 0, cd: 0, slow: 0, anim: 'idle', animN: 0, moving: false };
  }
  private play(e: Ent, a: Anim) {
    e.anim = a;
    e.animN++;
  }

  // ── 영웅 능력치 ──
  get def() {
    return HEROES[this.heroId];
  }
  atk() {
    let a = this.def.atk * (1 + this.up('atk')) * (1 + 0.2 * (this.bless.atk ?? 0));
    if (this.buffT > 0) a *= 2;
    return a;
  }
  rate() {
    return this.def.rate / (1 + 0.18 * (this.bless.rate ?? 0));
  }
  speed() {
    return this.def.speed * (1 + 0.12 * (this.bless.speed ?? 0));
  }
  reach() {
    return 1 + 0.25 * (this.bless.reach ?? 0);
  }
  crit() {
    return 0.08 + 0.12 * (this.bless.crit ?? 0);
  }
  dodgeCd() {
    return 0.85 * Math.pow(0.7, this.bless.dodge ?? 0);
  }
  cdr() {
    return Math.pow(0.78, this.bless.cdr ?? 0);
  }
  shardMul() {
    return (1 + this.up('shard')) * (1 + 0.2 * (this.bless.shard ?? 0));
  }
  autoAllowed() {
    return this.floor <= this.save.bestCleared;
  }

  // ── 층 ──
  private enterFloor(f: number) {
    this.floor = f;
    this.enemies = [];
    this.shots = [];
    this.teles = [];
    this.orbs = [];
    this.waves = wavesFor(f, this.rnd);
    this.waveIdx = 0;
    this.waveDelay = 1.2;
    this.pending = [];
    this.hitThisFloor = false;
    this.autoUsedFloor = this.auto;
    this.hero.x = 0;
    this.hero.z = ROOM.hh - 5;
    this.hero.face = Math.PI;
    this.buildProps();
    if (this.auto && !this.autoAllowed()) {
      this.auto = false;
      this.events.push({ t: 'autoOff', why: '처음 가는 층은 직접 싸워야 해요' });
    }
    this.phase = 'fight';
    this.events.push({ t: 'floor', floor: f });
  }
  private buildProps() {
    const P: Prop[] = [];
    const r = this.rnd;
    const hw = ROOM.hw;
    const hh = ROOM.hh;
    const free = (x: number, z: number, m: number) =>
      !P.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + m) && Math.hypot(x, z - (hh - 5)) > 6 && Math.abs(x) < hw - 2 && Math.abs(z) < hh - 2;
    if (this.floor === FLOORS) {
      // 보스 방: 둥글게 선 기둥
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        P.push({ x: Math.sin(a) * 15, z: -4 + Math.cos(a) * 15, r: 0.85, kind: 'pillar_decorated', rot: 0, solid: true });
      }
    } else {
      // 기둥 줄(복도 느낌) + 흩어진 기둥
      const cols = 3 + Math.floor(r() * 2);
      for (let i = 0; i < cols; i++) {
        const z = -hh + 8 + (i * (hh * 2 - 18)) / (cols - 1);
        for (const x of [-9, 9]) if (r() < 0.85) P.push({ x: x + (r() - 0.5) * 2, z, r: 0.85, kind: 'pillar', rot: 0, solid: true });
      }
      for (let i = 0; i < 40 && P.length < 18; i++) {
        const x = (r() * 2 - 1) * (hw - 4);
        const z = (r() * 2 - 1) * (hh - 6);
        if (free(x, z, 5)) P.push({ x, z, r: 0.85, kind: 'pillar', rot: 0, solid: true });
      }
      // 방 안 짐 무더기(부딪힘)
      const piles = ['barrel_large', 'crates_stacked', 'box_stacked', 'barrel_small_stack', 'keg', 'trunk_large_A', 'table_medium_broken'];
      for (let i = 0; i < 60 && P.length < 30; i++) {
        const x = (r() * 2 - 1) * (hw - 4);
        const z = (r() * 2 - 1) * (hh - 6);
        if (free(x, z, 4)) P.push({ x, z, r: 1.0, kind: piles[Math.floor(r() * piles.length)], rot: r() * Math.PI * 2, solid: true });
      }
    }
    // 벽가 장식(가장자리)
    const deco = ['barrel_large', 'barrel_small_stack', 'box_stacked', 'crates_stacked', 'keg', 'trunk_large_A', 'table_medium_broken', 'rubble_half', 'sword_shield_broken', 'candle_triple', 'shelf_small_candles'];
    for (let i = 0; i < 26; i++) {
      const side = Math.floor(r() * 3);
      const k = deco[Math.floor(r() * deco.length)];
      let x = 0;
      let z = 0;
      if (side === 0) {
        x = -hw + 1.4;
        z = -hh + 3 + r() * (hh * 2 - 8);
      } else if (side === 1) {
        x = hw - 1.4;
        z = -hh + 3 + r() * (hh * 2 - 8);
      } else {
        x = (r() < 0.5 ? -1 : 1) * (3.5 + r() * (hw - 5));
        z = -hh + 1.5;
      }
      P.push({ x, z, r: 1.0, kind: k, rot: r() * Math.PI * 2, solid: true });
    }
    this.props = P;
  }

  // ── 한 걸음 ──
  step(dt: number, inp: Input) {
    if (this.phase !== 'fight') {
      this.events.length = 0;
      return;
    }
    this.time += dt;
    if (this.auto) {
      if (!this.autoAllowed()) {
        this.auto = false;
        this.events.push({ t: 'autoOff', why: '처음 가는 층은 직접 싸워야 해요' });
      } else {
        this.autoUsedFloor = true;
        this.autoUsedEver = true;
        inp = this.autoInput();
      }
    }
    this.stepHero(dt, inp);
    this.stepEnemies(dt);
    this.stepShots(dt);
    this.stepTeles(dt);
    this.stepOrbs(dt);
    this.stepWaves(dt);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
  }

  private addBonus(v: number, why: string) {
    if (this.auto) return;
    const room = REWARD.bonusCap - this.bonus;
    if (room <= 0) return;
    const add = Math.min(v, room);
    this.bonus += add;
    const last = this.bonusLog.find((b) => b.why === why);
    if (last) last.v += add;
    else this.bonusLog.push({ why, v: add });
    this.events.push({ t: 'bonus', v: add, why });
  }

  private stepHero(dt: number, inp: Input) {
    const h = this.hero;
    this.atkT -= dt;
    this.dodgeT -= dt;
    this.s1T -= dt;
    this.s2T -= dt;
    this.inv -= dt;
    this.buffT -= dt;
    let mx = inp.mx;
    let mz = inp.mz;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
    }
    // 회피
    if (inp.dodge && this.dodgeT <= 0 && this.dashT <= 0 && this.chargeT <= 0) {
      let dx = mx;
      let dz = mz;
      if (Math.hypot(dx, dz) < 0.2) {
        dx = Math.sin(h.face);
        dz = Math.cos(h.face);
      }
      const l = Math.hypot(dx, dz) || 1;
      this.dashDx = dx / l;
      this.dashDz = dz / l;
      this.dashT = 0.2;
      this.inv = 0.38;
      this.dodgeT = this.dodgeCd();
      h.face = Math.atan2(this.dashDx, this.dashDz);
      this.play(h, 'dodge');
      this.events.push({ t: 'dodge' });
      this.checkPerfect();
    }
    // 스킬
    if (inp.s1 && this.s1T <= 0 && this.dashT <= 0) this.skill1();
    if (inp.s2 && this.s2T <= 0 && this.dashT <= 0) this.skill2();

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.moveEnt(h, this.dashDx * 22 * dt, this.dashDz * 22 * dt);
      return;
    }
    if (this.chargeT > 0) {
      this.chargeT -= dt;
      this.moveEnt(h, Math.sin(h.face) * 17 * dt, Math.cos(h.face) * 17 * dt);
      for (const e of this.enemies) {
        if (e.state === 'dead' || this.chargeHit.has(e.id)) continue;
        if (dist(e, h) < e.r + 1.6) {
          this.chargeHit.add(e.id);
          this.damage(e, this.atk() * 1.6, false);
          if (e.type !== 'boss') {
            e.state = 'stun';
            e.t = 1.4;
            this.teles = this.teles.filter((t) => t.owner !== e.id);
          }
        }
      }
      return;
    }
    if (this.spinT > 0) {
      this.spinT -= dt;
      this.spinTick -= dt;
      if (this.spinTick <= 0) {
        this.spinTick = 0.25;
        for (const e of this.enemies) if (e.state !== 'dead' && dist(e, h) < 3.6 * this.reach() + e.r) this.damage(e, this.atk() * 0.9, true);
      }
    }
    // 이동
    const sp = this.speed() * (this.spinT > 0 ? 0.6 : 1);
    if (ml > 0.15) {
      this.moveEnt(h, mx * sp * dt, mz * sp * dt);
      h.face = Math.atan2(mx, mz);
      h.moving = true;
    } else h.moving = false;
    // 공격(버전 2: 360도. 기사는 주변 전체, 마법사는 가까운 적 3마리)
    const reachR = this.def.melee ? this.def.range * this.reach() + 0.6 : this.def.range;
    const want = inp.attack || (inp.autoAtk && !!this.nearest(h, reachR + 0.5));
    if (want && this.atkT <= 0 && this.spinT <= 0) {
      this.atkT = this.rate();
      if (this.def.melee) {
        const tgt = this.nearest(h, reachR + 1);
        if (tgt && !h.moving) h.face = Math.atan2(tgt.x - h.x, tgt.z - h.z);
        this.play(h, h.animN % 2 ? 'attack' : 'attack2');
        const R = this.def.range * this.reach();
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const d = dist(e, h);
          if (d > R + e.r) continue;
          if (this.def.arc < 6.2) {
            const a = Math.atan2(e.x - h.x, e.z - h.z);
            if (d > 1.2 && Math.abs(angDiff(a, h.face)) > this.def.arc / 2) continue;
          }
          this.damage(e, this.atk(), true);
        }
        this.events.push({ t: 'swing', id: h.id });
      } else {
        const tg = this.enemies
          .filter((e) => e.state !== 'dead' && e.state !== 'spawn' && dist(e, h) < this.def.range)
          .sort((a, b) => dist(a, h) - dist(b, h))
          .slice(0, 3);
        this.play(h, 'shoot');
        const dirs = tg.length ? tg.map((e) => Math.atan2(e.x - h.x, e.z - h.z)) : [h.face];
        if (tg.length && !h.moving) h.face = dirs[0];
        for (const a of dirs) {
          const dx = Math.sin(a);
          const dz = Math.cos(a);
          this.shots.push({ id: this.nid++, x: h.x + dx * 0.8, z: h.z + dz * 0.8, dx, dz, speed: 21, dmg: this.atk(), from: 'hero', life: this.def.range / 21, r: 0.45 * this.reach(), kind: 'bolt' });
        }
        this.events.push({ t: 'fire', id: h.id });
      }
    } else if (!h.moving && this.atkT < -0.4 && this.spinT <= 0 && h.anim !== 'idle' && h.anim !== 'hit') this.play(h, 'idle');
  }

  private skill1() {
    const h = this.hero;
    if (this.heroId === 'knight') {
      this.spinT = 1.0;
      this.spinTick = 0;
      this.play(h, 'spin');
      this.events.push({ t: 'skill', which: 1, x: h.x, z: h.z, r: 3.6 * this.reach() });
    } else {
      const tgt = this.nearest(h, 12);
      const x = tgt ? tgt.x : h.x + Math.sin(h.face) * 5;
      const z = tgt ? tgt.z : h.z + Math.cos(h.face) * 5;
      if (tgt) h.face = Math.atan2(tgt.x - h.x, tgt.z - h.z);
      const R = 3.2 * this.reach();
      for (const e of this.enemies) if (e.state !== 'dead' && Math.hypot(e.x - x, e.z - z) < R + e.r) this.damage(e, this.atk() * 2.8, true);
      this.play(h, 'cast');
      this.events.push({ t: 'skill', which: 1, x, z, r: R }, { t: 'boom', x, z, r: R, kind: 'fire' });
    }
    this.s1T = this.def.s1.cd * this.cdr();
  }
  private skill2() {
    const h = this.hero;
    if (this.heroId === 'knight') {
      const tgt = this.nearest(h, 9);
      if (tgt) h.face = Math.atan2(tgt.x - h.x, tgt.z - h.z);
      this.chargeT = 0.38;
      this.inv = Math.max(this.inv, 0.4);
      this.chargeHit.clear();
      this.play(h, 'block');
      this.events.push({ t: 'skill', which: 2, x: h.x, z: h.z, r: 2 });
    } else {
      const R = 5 * this.reach();
      for (const e of this.enemies) {
        if (e.state === 'dead' || dist(e, h) > R + e.r) continue;
        this.damage(e, this.atk() * 1.3, true);
        e.slow = 3.5;
      }
      this.play(h, 'cast');
      this.events.push({ t: 'skill', which: 2, x: h.x, z: h.z, r: R }, { t: 'boom', x: h.x, z: h.z, r: R, kind: 'frost' });
    }
    this.s2T = this.def.s2.cd * this.cdr();
  }

  private checkPerfect() {
    const h = this.hero;
    let ok = false;
    for (const t of this.teles) {
      if (t.perfected || t.total - t.t > 0.4 || t.t > t.total) continue;
      if (t.shape === 'line') continue;
      if (this.inTele(t, h.x, h.z, h.r)) {
        t.perfected = true;
        ok = true;
      }
    }
    for (const s of this.shots) {
      if (s.from !== 'enemy' || s.perfectChecked) continue;
      const rx = h.x - s.x;
      const rz = h.z - s.z;
      const along = rx * s.dx + rz * s.dz;
      const side = Math.abs(rx * s.dz - rz * s.dx);
      if (along > 0 && along < 3.2 && side < h.r + s.r + 0.3) {
        s.perfectChecked = true;
        ok = true;
      }
    }
    if (ok) {
      this.perfects++;
      this.events.push({ t: 'perfect' });
      this.addBonus(REWARD.perfectBonus, '완벽 회피');
      if (this.bless.perfect) this.buffT = 2;
      this.inv = Math.max(this.inv, 0.55);
    }
  }

  private nearest(from: { x: number; z: number }, max: number): Ent | null {
    let best: Ent | null = null;
    let bd = max;
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'spawn') continue;
      const d = dist(e, from);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  private moveEnt(e: Ent, dx: number, dz: number) {
    e.x += dx;
    e.z += dz;
    const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    e.x = lim(e.x, ROOM.hw - 1.0 - e.r * 0.5);
    e.z = Math.max(-ROOM.hh + 1.3 + e.r * 0.5, Math.min(ROOM.hh - 1.0, e.z));
    for (const p of this.props) {
      if (!p.solid) continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      const m = p.r + e.r;
      if (d < m && d > 0.001) {
        e.x = p.x + ((e.x - p.x) / d) * m;
        e.z = p.z + ((e.z - p.z) / d) * m;
      }
    }
  }

  damage(e: Ent, v: number, canCrit: boolean) {
    if (e.state === 'dead') return;
    const crit = canCrit && this.rnd() < this.crit();
    const d = Math.round(v * (crit ? 2 : 1) * (0.9 + this.rnd() * 0.2));
    e.hp -= d;
    this.events.push({ t: 'hit', x: e.x, z: e.z, v: d, crit, hero: false });
    if (this.bless.leech) this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + d * 0.04 * this.bless.leech);
    // 콤보
    this.combo++;
    this.comboT = 3;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    if (this.combo % REWARD.comboStep === 0) this.addBonus(REWARD.comboBonus, '콤보');
    if (e.hp <= 0) this.kill(e);
    else if (e.state !== 'windup' && e.type !== 'boss' && e.state !== 'stun') this.play(e, 'hit');
  }

  private kill(e: Ent) {
    e.hp = 0;
    e.state = 'dead';
    e.t = 0;
    this.play(e, 'die');
    this.kills++;
    this.teles = this.teles.filter((t) => t.owner !== e.id);
    const def = ENEMIES[e.type as EnemyId];
    const boss = e.type === 'boss';
    const n = boss ? 10 : 1;
    for (let i = 0; i < n; i++) this.orbs.push({ id: this.nid++, x: e.x + (this.rnd() - 0.5) * (boss ? 4 : 0.6), z: e.z + (this.rnd() - 0.5) * (boss ? 4 : 0.6), v: def.shards / n, age: 0 });
    if (!boss && this.rnd() < 0.06) this.orbs.push({ id: this.nid++, x: e.x, z: e.z, v: 0, age: 0, heal: true });
    this.events.push({ t: 'die', id: e.id, x: e.x, z: e.z, boss });
    if (this.bless.boom && !boss) {
      const R = 2.6;
      this.events.push({ t: 'boom', x: e.x, z: e.z, r: R, kind: 'spark' });
      for (const o of this.enemies) if (o !== e && o.state !== 'dead' && dist(o, e) < R + o.r) this.damage(o, this.atk() * 0.8 * this.bless.boom, false);
    }
    if (boss) {
      // 남은 졸개 정리
      for (const o of this.enemies) if (o.state !== 'dead') this.kill(o);
      if (!this.autoUsedFloor) {
        this.addBonus(REWARD.bossManualBonus, '보스 직접 처치');
        this.chest = REWARD.bossChest;
      }
    }
  }

  private hurt(v: number, src?: Ent) {
    const h = this.hero;
    if (this.inv > 0 || this.phase !== 'fight') return;
    const d = Math.round(v * (0.9 + this.rnd() * 0.2));
    h.hp -= d;
    this.hitThisFloor = true;
    this.combo = 0;
    this.inv = 0.5;
    this.events.push({ t: 'hurt', v: d }, { t: 'hit', x: h.x, z: h.z, v: d, crit: false, hero: true });
    if (this.dashT <= 0 && this.spinT <= 0 && this.chargeT <= 0) this.play(h, 'hit');
    if (src && this.bless.thorn && src.state !== 'dead') {
      const keep = this.combo;
      this.damage(src, this.atk() * 0.8 * this.bless.thorn, false);
      this.combo = keep;
    }
    if (h.hp <= 0) {
      h.hp = 0;
      h.state = 'dead';
      this.play(h, 'die');
      this.phase = 'lost';
      this.events.push({ t: 'lost' });
    }
  }

  // ── 적 ──
  private stepEnemies(dt: number) {
    const h = this.hero;
    for (const e of this.enemies) {
      const def = ENEMIES[e.type as EnemyId];
      e.t -= dt;
      e.cd -= dt;
      if (e.slow > 0) e.slow -= dt;
      const slowK = e.slow > 0 ? 0.5 : 1;
      e.moving = false;
      if (e.state === 'dead') continue;
      if (e.state === 'spawn') {
        if (e.t <= 0) {
          e.state = 'chase';
          e.cd = 0.4 + this.rnd() * 0.8;
        }
        continue;
      }
      if (e.state === 'stun') {
        if (e.t <= 0) e.state = 'chase';
        continue;
      }
      const d = dist(e, h);
      const toH = Math.atan2(h.x - e.x, h.z - e.z);
      if (e.state === 'windup') {
        if (e.t <= 0) this.release(e, def);
        continue;
      }
      if (e.state === 'recover') {
        if (e.t <= 0) e.state = 'chase';
        continue;
      }
      // 보스: 졸개 부르기
      if (e.type === 'boss') {
        e.pattern = e.pattern ?? 0;
        const rage = e.hp < e.maxHp * 0.5;
        if (e.cd <= 0 && e.pattern % 4 === 3) {
          e.pattern++;
          e.cd = rage ? 1.2 : 1.8;
          this.play(e, 'cheer');
          e.state = 'recover';
          e.t = 1.0;
          const n = rage ? 7 : 5;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + this.rnd();
            this.spawnEnemy(this.rnd() < 0.5 ? 'minion' : this.rnd() < 0.5 ? 'rogue' : 'archer', e.x + Math.sin(a) * 4, e.z + Math.cos(a) * 4);
          }
          continue;
        }
      }
      // 이동
      let mx = 0;
      let mz = 0;
      if (def.ranged) {
        const want = def.keep ?? 7;
        if (d > want + 1) {
          mx = Math.sin(toH);
          mz = Math.cos(toH);
        } else if (d < want - 1.5) {
          mx = -Math.sin(toH);
          mz = -Math.cos(toH);
        } else {
          mx = Math.cos(toH) * 0.4;
          mz = -Math.sin(toH) * 0.4;
        }
      } else if (d > def.range * 0.8) {
        mx = Math.sin(toH);
        mz = Math.cos(toH);
      }
      // 서로 밀어내기
      for (const o of this.enemies) {
        if (o === e || o.state === 'dead') continue;
        const od = dist(o, e);
        const m = o.r + e.r;
        if (od < m && od > 0.01) {
          mx += ((e.x - o.x) / od) * 0.8;
          mz += ((e.z - o.z) / od) * 0.8;
        }
      }
      const ml = Math.hypot(mx, mz);
      const sp = def.speed * slowK * (e.type === 'boss' && e.hp < e.maxHp * 0.5 ? 1.25 : 1);
      if (ml > 0.1) {
        this.moveEnt(e, (mx / Math.max(1, ml)) * sp * dt, (mz / Math.max(1, ml)) * sp * dt);
        e.moving = true;
      }
      e.face = toH;
      if (e.anim !== 'run' && e.moving && e.anim !== 'hit') this.play(e, 'run');
      if (!e.moving && e.anim === 'run') this.play(e, 'idle');
      // 공격 시작
      if (e.cd <= 0 && d < def.range + h.r) this.windup(e, def, toH);
    }
    this.enemies = this.enemies.filter((e) => !(e.state === 'dead' && e.t < -2.5));
  }

  private windup(e: Ent, def: (typeof ENEMIES)[EnemyId], toH: number) {
    const h = this.hero;
    e.state = 'windup';
    let wt = def.windup;
    let shape = def.shape;
    let area = def.area;
    let arc = def.arc ?? 0;
    let cx = e.x;
    let cz = e.z;
    if (e.type === 'boss') {
      const rage = e.hp < e.maxHp * 0.5;
      const p = (e.pattern = (e.pattern ?? 0) + 1) % 4;
      wt = rage ? 0.8 : 1.0;
      if (p === 1 || p === 0) {
        shape = 'cone';
        area = 5;
        arc = 2.6;
      } else {
        shape = 'circle';
        area = 3.6;
        cx = h.x;
        cz = h.z; // 영웅 자리 내려찍기
      }
    }
    e.t = wt;
    e.face = toH;
    if (def.ranged) this.play(e, e.type === 'mage' ? 'cast' : 'shoot');
    else this.play(e, e.type === 'boss' && shape === 'circle' ? 'attack2' : 'attack');
    if (def.ranged && e.type === 'mage') return; // 마법사는 바닥 예고 대신 손에 빛
    this.teles.push({ id: this.nid++, owner: e.id, shape, x: cx, z: cz, r: area, ang: toH, arc, t: 0, total: wt, dmg: def.dmg * this.scale() });
  }

  private release(e: Ent, def: (typeof ENEMIES)[EnemyId]) {
    const h = this.hero;
    e.state = 'recover';
    e.t = 0.35;
    e.cd = def.cd * (0.85 + this.rnd() * 0.3);
    if (def.ranged) {
      const a = e.type === 'archer' ? (this.teles.find((t) => t.owner === e.id)?.ang ?? e.face) : Math.atan2(h.x - e.x, h.z - e.z);
      this.teles = this.teles.filter((t) => t.owner !== e.id);
      const dx = Math.sin(a);
      const dz = Math.cos(a);
      this.shots.push({ id: this.nid++, x: e.x + dx, z: e.z + dz, dx, dz, speed: def.shot!, dmg: def.dmg * this.scale(), from: 'enemy', life: 2.4, r: e.type === 'mage' ? 0.55 : 0.35, kind: e.type === 'mage' ? 'curse' : 'arrow' });
      this.events.push({ t: 'fire', id: e.id });
    }
  }

  private scale() {
    return 1 + 0.16 * (this.floor - 1);
  }

  private inTele(t: Tele, x: number, z: number, r: number) {
    const d = Math.hypot(x - t.x, z - t.z);
    if (t.shape === 'circle') return d < t.r + r * 0.6;
    if (t.shape === 'cone') {
      if (d > t.r + r * 0.6) return false;
      if (d < 0.8) return true;
      return Math.abs(angDiff(Math.atan2(x - t.x, z - t.z), t.ang)) < t.arc / 2;
    }
    return false;
  }

  private stepTeles(dt: number) {
    const done: Tele[] = [];
    for (const t of this.teles) {
      t.t += dt;
      if (t.shape === 'line') {
        // 궁수: 조준선이 영웅을 따라가다 마지막 0.35초 고정
        const o = this.enemies.find((e) => e.id === t.owner);
        if (o && t.total - t.t > 0.35) {
          t.ang = Math.atan2(this.hero.x - o.x, this.hero.z - o.z);
          t.x = o.x;
          t.z = o.z;
        }
        if (t.t >= t.total) done.push(t);
        continue;
      }
      if (t.t >= t.total) {
        done.push(t);
        const o = this.enemies.find((e) => e.id === t.owner);
        if (o && o.type === 'boss') this.events.push({ t: 'boom', x: t.x, z: t.z, r: t.r, kind: 'slam' });
        if (this.inTele(t, this.hero.x, this.hero.z, this.hero.r)) this.hurt(t.dmg, o);
      }
    }
    // 선 예고는 release에서 지움(방향을 읽은 뒤)
    this.teles = this.teles.filter((t) => !done.includes(t) || t.shape === 'line');
    this.teles = this.teles.filter((t) => t.shape !== 'line' || this.enemies.some((e) => e.id === t.owner && e.state === 'windup'));
  }

  private stepShots(dt: number) {
    const h = this.hero;
    for (const s of this.shots) {
      s.x += s.dx * s.speed * dt;
      s.z += s.dz * s.speed * dt;
      s.life -= dt;
      if (Math.abs(s.x) > ROOM.hw || Math.abs(s.z) > ROOM.hh) s.life = 0;
      for (const p of this.props) if (p.solid && Math.hypot(s.x - p.x, s.z - p.z) < p.r) s.life = 0;
      if (s.life <= 0) continue;
      if (s.from === 'hero') {
        for (const e of this.enemies) {
          if (e.state === 'dead' || e.state === 'spawn') continue;
          if (Math.hypot(e.x - s.x, e.z - s.z) < e.r + s.r) {
            this.damage(e, s.dmg, true);
            s.life = 0;
            break;
          }
        }
      } else if (Math.hypot(h.x - s.x, h.z - s.z) < h.r + s.r) {
        if (this.inv <= 0) {
          this.hurt(s.dmg);
          s.life = 0;
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }

  private stepOrbs(dt: number) {
    const h = this.hero;
    for (const o of this.orbs) {
      o.age += dt;
      const d = Math.hypot(h.x - o.x, h.z - o.z);
      if (o.age > 0.6 && (d < 3 || o.age > 1.6 || this.phase !== 'fight')) {
        const k = Math.min(1, dt * 12);
        o.x += (h.x - o.x) * k;
        o.z += (h.z - o.z) * k;
      }
      if (d < 0.7 && o.age > 0.6) {
        o.age = -99;
        if (o.heal) {
          h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.1);
          this.events.push({ t: 'heal', v: Math.round(h.maxHp * 0.1) });
          continue;
        }
        const v = o.v * this.shardMul();
        if (this.auto) this.autoShards += v * REWARD.autoRate;
        else this.manual += v;
        this.events.push({ t: 'orb', v });
      }
    }
    this.orbs = this.orbs.filter((o) => o.age > -1);
  }

  private spawnEnemy(type: EnemyId, x?: number, z?: number) {
    const def = ENEMIES[type];
    const h = this.hero;
    let px = x ?? 0;
    let pz = z ?? 0;
    if (x === undefined) {
      // 큰 맵: 영웅 주변 8~14칸 둘레(화면 가장자리 밖)에서 나타남
      for (let i = 0; i < 30; i++) {
        const a = this.rnd() * Math.PI * 2;
        const d = 8 + this.rnd() * 6;
        px = Math.max(-ROOM.hw + 2, Math.min(ROOM.hw - 2, h.x + Math.sin(a) * d));
        pz = Math.max(-ROOM.hh + 2.5, Math.min(ROOM.hh - 2, h.z + Math.cos(a) * d));
        if (Math.hypot(px - h.x, pz - h.z) > 7 && !this.props.some((p) => Math.hypot(px - p.x, pz - p.z) < p.r + 1.2)) break;
      }
    }
    const hp = Math.round(def.hp * (1 + 0.22 * (this.floor - 1)));
    const e = this.mk('enemy', type, px, pz, hp, def.r);
    this.moveEnt(e, 0, 0);
    e.t = type === 'boss' ? 2.2 : 1.0;
    e.face = Math.atan2(h.x - px, h.z - pz);
    this.play(e, 'spawn');
    this.enemies.push(e);
    this.events.push({ t: 'spawn', id: e.id });
  }

  private pending: EnemyId[] = [];
  private trickle = 0;
  private stepWaves(dt: number) {
    const alive = this.enemies.filter((e) => e.state !== 'dead').length;
    // 대기 중인 적을 조금씩 내보냄(한꺼번에 너무 많지 않게)
    if (this.pending.length) {
      this.trickle -= dt;
      if (this.trickle <= 0 && alive < MAX_ALIVE) {
        this.trickle = 0.18;
        this.spawnEnemy(this.pending.shift()!);
      }
      return;
    }
    if (this.waveIdx < this.waves.length) {
      const prev = this.waveIdx ? this.waves[this.waveIdx - 1].length : 0;
      if (alive <= Math.max(1, Math.floor(prev * 0.25))) {
        this.waveDelay -= dt;
        if (this.waveDelay <= 0) {
          const w = this.waves[this.waveIdx++];
          if (w[0] === 'boss') {
            const h = this.hero;
            this.spawnEnemy('boss', Math.max(-ROOM.hw + 4, Math.min(ROOM.hw - 4, h.x)), Math.max(-ROOM.hh + 5, h.z - 12));
          } else this.pending.push(...w);
          this.waveDelay = 1.0;
        }
      }
      return;
    }
    if (alive === 0 && this.orbs.length === 0) this.clearFloor();
  }

  private clearFloor() {
    const h = this.hero;
    const f = this.floor;
    if (!this.hitThisFloor) this.addBonus(REWARD.noHitBonus, '안 맞고 층 깨기');
    // 층 깬 보상(바로 받음)
    const v = REWARD.floorClear * f * this.shardMul();
    if (this.autoUsedFloor) this.autoShards += v * REWARD.autoRate;
    else this.manual += v;
    this.events.push({ t: 'clear', floor: f }, { t: 'orb', v });
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * this.up('heal'));
    if (f > this.save.bestCleared) this.save.bestCleared = f;
    if (f >= FLOORS) {
      this.phase = 'won';
      this.play(h, 'cheer');
      this.events.push({ t: 'won' });
      return;
    }
    this.phase = 'choose';
    this.play(h, 'idle');
    const pool = BLESSINGS.filter((b) => !(b.id === 'perfect' && this.bless.perfect) && !(b.id === 'boom' && (this.bless.boom ?? 0) >= 2));
    const picks: Blessing[] = [];
    while (picks.length < 3 && pool.length) {
      const i = Math.floor(this.rnd() * pool.length);
      const b = pool[i];
      if (b.rare && this.rnd() < 0.5 && pool.length > 3) continue;
      picks.push(b);
      pool.splice(i, 1);
    }
    this.choices = picks;
  }

  choose(i: number) {
    if (this.phase !== 'choose') return;
    const b = this.choices[i] ?? this.choices[0];
    this.bless[b.id] = (this.bless[b.id] ?? 0) + 1;
    if (b.id === 'hp') {
      const nm = Math.round(this.hero.maxHp * 1.25);
      this.hero.maxHp = nm;
      this.hero.hp = nm;
    }
    this.choices = [];
    this.enterFloor(this.floor + 1);
  }
  /** 자동: 지금 상태에 맞는 축복 고르기 */
  autoChoice(): number {
    const pref = ['atk', 'rate', 'hp', 'leech', 'crit', 'reach', 'cdr', 'boom', 'thorn', 'speed', 'dodge', 'shard', 'perfect'];
    let best = 0;
    let bs = 99;
    this.choices.forEach((c, i) => {
      let s = pref.indexOf(c.id);
      if (c.id === 'hp' && this.hero.hp < this.hero.maxHp * 0.5) s = -1;
      if (s < bs) {
        bs = s;
        best = i;
      }
    });
    return best;
  }

  setAuto(on: boolean): string | null {
    if (on && !this.autoAllowed()) return `자동 전투는 깬 층(${this.save.bestCleared}층)까지만 돼요`;
    this.auto = on;
    if (on) {
      this.autoUsedFloor = true;
      this.autoUsedEver = true;
    }
    return null;
  }

  // ── 자동 전투(일부러 완벽하지 않게) ──
  private autoTick = 0;
  private autoInput(): Input {
    const h = this.hero;
    const inp: Input = { mx: 0, mz: 0, attack: false, dodge: false, s1: false, s2: false };
    this.autoTick -= 1 / 60;
    const tgt = this.nearest(h, 99);
    // 위험 피하기: 끝나가는 예고 안에 있으면 바깥으로(가끔 늦음)
    for (const t of this.teles) {
      if (t.shape === 'line') continue;
      if (t.total - t.t < 0.45 && this.inTele(t, h.x, h.z, h.r)) {
        const a = Math.atan2(h.x - t.x, h.z - t.z);
        inp.mx = Math.sin(a);
        inp.mz = Math.cos(a);
        if (this.rnd() < 0.05) inp.dodge = true;
        return inp;
      }
    }
    if (tgt) {
      const d = dist(tgt, h);
      const want = this.def.melee ? this.def.range * this.reach() * 0.75 : 6.5;
      const a = Math.atan2(tgt.x - h.x, tgt.z - h.z);
      if (d > want + 0.6) {
        inp.mx = Math.sin(a);
        inp.mz = Math.cos(a);
      } else if (!this.def.melee && d < 4) {
        inp.mx = -Math.sin(a);
        inp.mz = -Math.cos(a);
      }
      inp.attack = d < (this.def.melee ? this.def.range * this.reach() + tgt.r + 0.3 : this.def.range);
      const near = this.enemies.filter((e) => e.state !== 'dead' && dist(e, h) < 5).length;
      if (this.autoTick <= 0) {
        this.autoTick = 0.5;
        inp.s1 = near >= 3 || tgt.type === 'boss';
        inp.s2 = (this.heroId === 'mage' ? near >= 2 : d < 8 && near >= 2) || tgt.type === 'boss';
      }
    } else {
      // 남은 빛 조각 줍기
      const o = this.orbs[0];
      if (o) {
        const a = Math.atan2(o.x - h.x, o.z - h.z);
        inp.mx = Math.sin(a);
        inp.mz = Math.cos(a);
      }
    }
    return inp;
  }

  result(): Result {
    const manual = this.manual;
    const auto = this.autoShards;
    const total = Math.round(manual * (1 + this.bonus) + auto + this.chest);
    return {
      won: this.phase === 'won',
      floor: this.floor,
      kills: this.kills,
      time: this.time,
      manual: Math.round(manual),
      auto: Math.round(auto),
      bonus: this.bonus,
      chest: this.chest,
      total,
      perfects: this.perfects,
      maxCombo: this.maxCombo,
      bonusLog: this.bonusLog,
    };
  }
}

/** 판이 끝나면 저장에 반영 */
export function applyResult(save: Save, r: Result) {
  save.shards += r.total;
  save.runs++;
  if (r.won) save.bossKills++;
  if (r.total > save.bestScore) save.bestScore = r.total;
}
