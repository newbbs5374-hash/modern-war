// 11-30 2차 수정안 ②: 국무회의. 장관이 3일마다 자기 부처 계획(3~5건)을 세워 올리고, 지도자는 결재만 한다.
//  - 부처마다 맡기는 정도: 직접(계획 없음) · 결재(올라온 계획을 승인) · 위임(지침 안에서 알아서)
//  - 🤖 자동 내정: 모든 부처를 한 번에 위임으로. 새 판은 켠 채로 시작(대장 결정), 첫 계획 하나는 직접 결재해 보게 함
//  - 장관 능력이 속도(하루 2~6건)·비용(115~85%)·효과(70~130%)·사고(12~2%)를 정함 → 사람을 잘 뽑는 일이 곧 내정
//  - 계획이 끝나면 A~F 성적과 방향 6가지에 따른 성과가 나라에 돌아옴
import { originEff } from './origin';
import { MINISTRIES, ministryById, type MinistryId, type Trait, type Grade } from '../data/cabinet';
import { Rng } from './rng';
import { CITIES } from '../data/cities';
import { bumpApproval } from './approval';
import { ministryPower } from './cabinet';
import { addResearch, cityCiv, researchRate } from './civ';
import { addPressure, RISK_IDS } from './econRisk';
import { actCost, actMoney, actTitle, actWhy, bumpLoyal, ministerSpeaker, planCands, propOf, runAct, type PlanTag, type PropAct } from './proposals';
import { budgetPerDay, type GameState } from './state';

const H = 3600e3;
const DAY = 24 * H;
/** 계획을 올리는 간격 */
export const PLAN_EVERY_MS = 3 * DAY;
/** 처음에 부처마다 이만큼씩 엇갈려 올림(한꺼번에 24건이 쏟아지지 않게) */
export const PLAN_STAGGER_MS = 3 * H;
/** 결재를 기다리는 기한. 넘으면 계획은 사라지고 다음 차례를 기다림 */
export const PLAN_WAIT_MS = 2 * DAY;
/** 실행 기한(넘으면 남은 건은 건너뜀) */
export const PLAN_RUN_MS = 4 * DAY;
/** 첫 결재 안내가 나오는 때(취임 2일째) */
export const TUTORIAL_AT_MS = DAY;

export type Dir = 'grow' | 'stable' | 'people' | 'reform' | 'guard' | 'prestige';
export const DIRS: Record<Dir, { icon: string; name: string; gain: string }> = {
  grow: { icon: '📈', name: '성장', gain: '나라 예산 +3시간치' },
  stable: { icon: '⚖️', name: '안정', gain: '경제 위험 압력 −3' },
  people: { icon: '🧺', name: '민생', gain: '민심 낮은 도시 5곳 +4' },
  reform: { icon: '🔬', name: '개혁', gain: '연구 두 줄 +2시간치' },
  guard: { icon: '🛡️', name: '안보', gain: '국방비 +3시간치' },
  prestige: { icon: '🌐', name: '위상', gain: '명성 +3 · 지지도 +1' },
};
export const DIR_IDS = Object.keys(DIRS) as Dir[];
/** 성향 12가지 → 방향 6가지 */
export const TRAIT_DIR: Record<Trait, Dir> = {
  실용주의: 'grow', 혁신가: 'grow',
  신중파: 'stable', 원칙주의: 'stable',
  인기인: 'people', 현장형: 'people',
  청렴: 'reform', 냉철: 'reform',
  강경파: 'guard', 충직: 'guard',
  협상가: 'prestige', 야심: 'prestige',
};
const TAG_DIR: Record<PlanTag, Dir> = { econ: 'grow', org: 'stable', people: 'people', sci: 'reform', mil: 'guard' };
/** 등급마다 한 계획에 담는 건수 */
export const GRADE_ITEMS: Record<Grade, number> = { 일반: 3, 우수: 4, 영웅: 5, 전설: 5 };

export type Mode = 'direct' | 'approve' | 'delegate';
export const MODES: Record<Mode, { icon: string; name: string; text: string }> = {
  direct: { icon: '🎮', name: '직접', text: '지금처럼 내가 하나씩 해요. 장관은 건의만 해요.' },
  approve: { icon: '✍️', name: '결재', text: '장관이 계획을 올리면 내가 승인해요.' },
  delegate: { icon: '🤝', name: '위임', text: '지침 안에서 장관이 알아서 해요. 큰 건만 물어봐요.' },
};

export interface PlanItem {
  act: PropAct;
  title: string;
  cost: string;
  money: number;
  why: string;
  st: 'wait' | 'done' | 'skip';
  note?: string;
}
export interface CouncilPlan {
  id: number;
  min: MinistryId;
  who: string;
  whoName: string;
  role: string;
  dir: Dir;
  items: PlanItem[];
  /** pending 결재 대기 · run 실행 중 · done 끝 */
  st: 'pending' | 'run' | 'done';
  atMs: number;
  /** 다음 건을 처리할 시각 */
  nextMs: number;
  startMs?: number;
  /** 위임으로 자동 승인됨 */
  auto?: boolean;
  /** 왜 물어보는지(위임인데 결재함에 온 까닭) */
  ask?: string;
  /** 첫 결재 안내용 */
  tut?: boolean;
  accidents: number;
  /** 11-30 직접 돕기(game/plays.ts): 이 계획 효과 덤 0~0.3 */
  help?: number;
  grade?: string;
  result?: string;
}
export interface MinCard {
  n: number;
  /** 점수 합(평균 = sum / n) */
  sum: number;
  last: string;
  /** A로 끝낸 수(10이면 명장관) */
  a: number;
}
export interface CouncilGuide {
  /** 위임한 계획이 하루(실제 24시간)에 쓸 수 있는 돈 = 하루 수입의 이 비율 */
  cap: number;
  /** 방향 우선순위(합 10점) */
  pri: Record<Dir, number>;
  /** 한 건이 하루 한도를 넘으면 물어보기 */
  askBig: boolean;
}
export interface CouncilState {
  seed: number;
  seq: number;
  bornMs: number;
  auto: boolean;
  modes: Partial<Record<MinistryId, Mode>>;
  plans: CouncilPlan[];
  next: Partial<Record<MinistryId, number>>;
  cards: Partial<Record<MinistryId, MinCard>>;
  guide: CouncilGuide;
  spent: { day: number; v: number };
  /** 첫 결재를 해 봤는지 */
  tutDone: boolean;
  /** 끝난 계획(최근 20개) */
  done: CouncilPlan[];
  log: string[];
}
// 한도 기본값 50%: 기획안은 25%였는데, 초반에는 시설 한 건(2,000~5,000)이 하루 수입의 25%를 넘어 하루 한 건도 못 해서 올림
export const defaultGuide = (): CouncilGuide => ({ cap: 0.5, pri: { grow: 2, stable: 2, people: 2, reform: 2, guard: 1, prestige: 1 }, askBig: true });

/** 옛 저장: 📨 자동 모두 승인을 켜 둔 판만 자동 내정으로 시작. 새 판(newCouncil)은 켠 채로 */
export const councilOf = (s: GameState): CouncilState =>
  s.council ?? { seed: (s.world.seed ^ 0x2c0ffee) >>> 0, seq: 1, bornMs: s.worldMs, auto: !!s.props?.autoAll, modes: {}, plans: [], next: {}, cards: {}, guide: defaultGuide(), spent: { day: 0, v: 0 }, tutDone: true, done: [], log: [] };
/** 새 판: 자동 내정 켬 + 첫 결재 안내 남김 */
export const newCouncil = (seed: number, nowMs: number): CouncilState => ({ seed: (seed ^ 0x2c0ffee) >>> 0, seq: 1, bornMs: nowMs, auto: true, modes: {}, plans: [], next: {}, cards: {}, guide: defaultGuide(), spent: { day: 0, v: 0 }, tutDone: false, done: [], log: [] });

export const modeOf = (s: GameState, min: MinistryId): Mode => {
  const c = councilOf(s);
  return c.auto ? 'delegate' : (c.modes[min] ?? 'approve');
};
export const pendingPlans = (s: GameState) => councilOf(s).plans.filter((p) => p.st === 'pending');
export const runningPlans = (s: GameState) => councilOf(s).plans.filter((p) => p.st === 'run');
export const councilBadge = (s: GameState) => pendingPlans(s).length;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const me = (s: GameState) => s.player.countryId;
const income24 = (s: GameState) => Math.max(1, budgetPerDay(s, me(s))) * 24;

/** 장관 능력이 정하는 것 */
export function minAbility(s: GameState, min: MinistryId): { power: number; perDay: number; eff: number; costMult: number; accident: number } {
  const power = ministryPower(s, min);
  const sp = ministerSpeaker(s, min);
  const k = clamp(power / 1.5, 0, 1);
  const st = sp?.person?.stats;
  // 행정·군수가 높을수록 싸게(둘 평균 40 → 115%, 90 → 85%)
  const adm = st ? ((st['행정'] ?? 60) + (st['군수'] ?? 60)) / 2 : 50;
  const loyal = sp?.loyalty ?? 50;
  const bad = sp?.person?.hidden === '비리 전력' ? 0.04 : 0;
  return {
    power,
    perDay: (2 + 4 * k) * (1 + originEff(s, 'planSpeed')),
    eff: 0.7 + 0.6 * k,
    costMult: clamp(1.15 - 0.3 * clamp((adm - 40) / 50, 0, 1), 0.85, 1.15),
    accident: clamp(0.12 - 0.1 * clamp((loyal - 30) / 60, 0, 1) + bad - (sp?.trait === '청렴' ? 0.02 : 0), 0.02, 0.16) * (1 - originEff(s, 'autoSafe')),
  };
}
/** 위임한 부처의 효과: 90%에서 장관 능력이 높으면 100%까지 */
export const delegateEff = (power: number) => 0.9 + 0.1 * clamp(power, 0, 1);
/** 오늘 위임 계획이 쓸 수 있는 남은 돈 */
export function capLeft(s: GameState): number {
  const c = councilOf(s);
  const day = Math.floor(s.worldMs / DAY);
  return Math.max(0, income24(s) * c.guide.cap - (c.spent.day === day ? c.spent.v : 0));
}

const withC = (s: GameState, f: (c: CouncilState) => void): GameState => {
  const c = structuredClone(councilOf(s));
  f(c);
  return { ...s, council: c };
};
const clog = (c: CouncilState, t: string) => {
  c.log = [t, ...c.log].slice(0, 40);
};

/** 계획 하나 만들기(올릴 일이 없으면 null). dir을 주면 그 방향으로(고치기) */
export function makePlan(s: GameState, min: MinistryId, rng: Rng, id: number, dir?: Dir): CouncilPlan | null {
  const sp = ministerSpeaker(s, min);
  if (!sp) return null;
  const c = councilOf(s);
  const d = dir ?? TRAIT_DIR[sp.trait];
  const busy = new Set(c.plans.flatMap((p) => p.items.filter((i) => i.st === 'wait').map((i) => JSON.stringify(i.act))));
  const cands = planCands(s, sp, rng).filter((x) => !busy.has(JSON.stringify(x.act)));
  if (!cands.length) return null;
  const pri = c.guide.pri;
  // 급한 정도 × 장관 방향(1.6배) × 지침 우선순위(0~4점 → 0.7~1.5배). 눈이 어두우면 조금 뒤섞임
  const score = (x: (typeof cands)[number]) => x.w * (TAG_DIR[x.tag] === d ? 1.6 : 1) * (0.7 + 0.2 * Math.min(4, pri[TAG_DIR[x.tag]] ?? 1)) * (1 + (1 - sp.sense) * (rng.next() - 0.5));
  const n = GRADE_ITEMS[sp.person?.grade ?? '일반'];
  const picked: typeof cands = [];
  const seen = new Set<string>();
  for (const x of [...cands].map((x) => ({ x, v: score(x) })).sort((a, b) => b.v - a.v)) {
    // 같은 도시·같은 종류가 한 계획에 겹치지 않게
    const k = x.x.act.kind === 'district' || x.x.act.kind === 'mark' ? `${x.x.act.kind}:${x.x.act.city}` : JSON.stringify(x.x.act);
    if (seen.has(k)) continue;
    seen.add(k);
    picked.push(x.x);
    if (picked.length >= n) break;
  }
  if (!picked.length) return null;
  return {
    id,
    min,
    who: sp.key,
    whoName: sp.name,
    role: sp.role,
    dir: d,
    items: picked.map((x) => ({ act: x.act, title: actTitle(s, x.act, sp), cost: actCost(s, x.act), money: actMoney(s, x.act), why: x.why, st: 'wait' as const })),
    st: 'pending',
    atMs: s.worldMs,
    nextMs: s.worldMs,
    accidents: 0,
  };
}

/** 계획에 남은 건이 쓸 돈 합 */
export const planMoney = (p: CouncilPlan) => p.items.filter((i) => i.st === 'wait').reduce((a, i) => a + i.money, 0);

/** 결재: 승인. drop = 빼고 싶은 건의 차례 */
export function approvePlan(s: GameState, id: number, drop: number[] = []): GameState {
  const p0 = councilOf(s).plans.find((x) => x.id === id && x.st === 'pending');
  if (!p0) return s;
  const ns = withC(s, (c) => {
    const p = c.plans.find((x) => x.id === id)!;
    p.items.forEach((it, i) => {
      if (drop.includes(i)) {
        it.st = 'skip';
        it.note = '지도자가 뺌';
      }
    });
    p.st = 'run';
    p.startMs = s.worldMs;
    p.nextMs = s.worldMs;
    if (p.tut) c.tutDone = true;
    clog(c, `✍️ ${ministryById(p.min).name} 계획 승인(${p.items.filter((i) => i.st === 'wait').length}건)`);
  });
  // 직접 결재해 주면 장관 충성 +1
  return p0.auto ? ns : bumpLoyal(ns, p0.who, 1);
}
/** 결재: 돌려보내기(충성 −1, 6시간 뒤 새 계획) */
export function returnPlan(s: GameState, id: number): GameState {
  const p0 = councilOf(s).plans.find((x) => x.id === id && x.st === 'pending');
  if (!p0) return s;
  const ns = withC(s, (c) => {
    c.plans = c.plans.filter((x) => x.id !== id);
    c.next[p0.min] = s.worldMs + 6 * H;
    if (p0.tut) c.tutDone = true;
    clog(c, `↩️ ${ministryById(p0.min).name} 계획을 돌려보냄`);
  });
  return bumpLoyal(ns, p0.who, -1);
}
/** 결재: 방향을 바꿔 다시 짜게 함 */
export function redirectPlan(s: GameState, id: number, dir: Dir): GameState {
  const c0 = councilOf(s);
  const p0 = c0.plans.find((x) => x.id === id && x.st === 'pending');
  if (!p0) return s;
  const without: GameState = { ...s, council: { ...c0, plans: c0.plans.filter((x) => x.id !== id) } };
  const rng = new Rng((c0.seed ^ (id * 7919)) >>> 0);
  const np = makePlan(without, p0.min, rng, id, dir);
  if (!np) return s;
  np.tut = p0.tut;
  np.ask = p0.ask;
  return { ...s, council: { ...c0, plans: c0.plans.map((x) => (x.id === id ? np : x)) } };
}
export function setMode(s: GameState, min: MinistryId, m: Mode): GameState {
  return withC(s, (c) => {
    c.modes[min] = m;
  });
}
/** 🤖 자동 내정: 모든 부처 위임. 📨 보고의 자동 모두 승인도 같이 켜고 끔 */
export function setAuto(s: GameState, on: boolean): GameState {
  const ns = withC(s, (c) => {
    c.auto = on;
  });
  return { ...ns, props: { ...propOf(ns), autoAll: on } };
}
export function setGuide(s: GameState, g: Partial<CouncilGuide>): GameState {
  return withC(s, (c) => {
    c.guide = { ...c.guide, ...g, pri: { ...c.guide.pri, ...(g.pri ?? {}) } };
    c.guide.cap = clamp(c.guide.cap, 0.05, 0.6);
  });
}
/** 방향 우선순위 한 칸 올리기·내리기(합 10점, 방향마다 0~4점) */
export function bumpPri(s: GameState, d: Dir, v: 1 | -1): GameState {
  const g = councilOf(s).guide;
  const sum = DIR_IDS.reduce((a, k) => a + g.pri[k], 0);
  const nv = g.pri[d] + v;
  if (nv < 0 || nv > 4 || (v > 0 && sum >= 10)) return s;
  return setGuide(s, { pri: { ...g.pri, [d]: nv } });
}

const GRADE_AT: Array<[string, number, number]> = [
  ['A', 90, 1.2],
  ['B', 75, 1],
  ['C', 60, 0.7],
  ['D', 40, 0.4],
  ['F', 0, 0],
];
/** 방향에 따른 성과(k = 장관 효과 × 성적 × 위임 효과) */
function reward(s: GameState, d: Dir, k: number): { state: GameState; text: string } {
  if (k <= 0) return { state: s, text: '성과 없음' };
  const id = me(s);
  const hour = Math.max(1, budgetPerDay(s, id));
  switch (d) {
    case 'grow': {
      const v = Math.round(hour * 3 * k);
      return { state: { ...s, nations: { ...s.nations, [id]: { ...s.nations[id], treasury: s.nations[id].treasury + v } } }, text: `나라 예산 +${v.toLocaleString('ko-KR')}` };
    }
    case 'guard': {
      const v = Math.round(hour * 3 * k);
      return { state: { ...s, nations: { ...s.nations, [id]: { ...s.nations[id], def: (s.nations[id].def ?? 0) + v } } }, text: `국방비 +${v.toLocaleString('ko-KR')}` };
    }
    case 'stable': {
      let ns = s;
      for (const r of RISK_IDS) ns = addPressure(ns, r, -3 * k);
      return { state: ns, text: `경제 위험 압력 −${(3 * k).toFixed(1)}` };
    }
    case 'people': {
      if (!s.civ) return { state: s, text: '성과 없음' };
      const low = CITIES.filter((c) => s.world.owner[c.id] === id)
        .map((c) => ({ id: c.id, l: cityCiv(s, c.id).loyalty }))
        .sort((a, b) => a.l - b.l)
        .slice(0, 5);
      const cities = { ...s.civ.cities };
      for (const c of low) cities[c.id] = { ...cityCiv(s, c.id), loyalty: Math.min(100, c.l + 4 * k) };
      return { state: { ...s, civ: { ...s.civ, cities } }, text: `민심 낮은 도시 ${low.length}곳 +${(4 * k).toFixed(1)}` };
    }
    case 'reform': {
      const pts = researchRate(s) * 2 * k;
      return { state: addResearch(addResearch(s, 'mil', pts), 'soc', pts), text: `연구 +${(2 * k).toFixed(1)}시간치` };
    }
    case 'prestige': {
      const v = Math.round(3 * k);
      return { state: bumpApproval({ ...s, officer: { ...s.officer, fame: s.officer.fame + v } }, k), text: `명성 +${v} · 지지도 +${k.toFixed(1)}` };
    }
  }
}

/** 계획 끝내기: 성적과 성과 */
function finishPlan(s: GameState, id: number): GameState {
  const c0 = councilOf(s);
  const p = c0.plans.find((x) => x.id === id);
  if (!p) return s;
  const asked = p.items.filter((i) => i.note !== '지도자가 뺌');
  const done = asked.filter((i) => i.st === 'done').length;
  const late = p.startMs !== undefined && s.worldMs - p.startMs > PLAN_RUN_MS - 1;
  const score = clamp(Math.round((done / Math.max(1, asked.length)) * 100 - p.accidents * 10 - (late ? 10 : 0)), 0, 100);
  const [grade, , gm] = GRADE_AT.find(([, at]) => score >= at)!;
  const ab = minAbility(s, p.min);
  const k = ab.eff * gm * (p.auto ? delegateEff(ab.power) : 1) * (1 + (p.help ?? 0));
  const r = reward(s, p.dir, k);
  let ns = r.state;
  if (grade === 'A' || grade === 'B') ns = bumpLoyal(ns, p.who, grade === 'A' ? 2 : 1);
  // 부처 경험(청사 올리기 조건에 쓰이는 일한 횟수)
  if (ns.cabinet && done > 0) ns = { ...ns, cabinet: { ...ns.cabinet, minWork: { ...(ns.cabinet.minWork ?? {}), [p.min]: (ns.cabinet.minWork?.[p.min] ?? 0) + 1 } } };
  return withC(ns, (c) => {
    const q = c.plans.find((x) => x.id === id)!;
    q.st = 'done';
    q.grade = grade;
    q.result = `${done}/${asked.length}건 · ${r.text}${p.accidents ? ` · 사고 ${p.accidents}번` : ''}`;
    c.plans = c.plans.filter((x) => x.id !== id);
    c.done = [q, ...c.done].slice(0, 20);
    const card = c.cards[p.min] ?? { n: 0, sum: 0, last: '', a: 0 };
    c.cards[p.min] = { n: card.n + 1, sum: card.sum + score, last: grade, a: card.a + (grade === 'A' ? 1 : 0) };
    clog(c, `${DIRS[p.dir].icon} ${ministryById(p.min).name} 계획 끝 · 성적 ${grade} · ${q.result}`);
  });
}

/** 부처 성적 평균(없으면 null) */
export function cardOf(s: GameState, min: MinistryId): { avg: number; grade: string; n: number; last: string; a: number } | null {
  const c = councilOf(s).cards[min];
  if (!c || !c.n) return null;
  const avg = Math.round(c.sum / c.n);
  return { avg, grade: GRADE_AT.find(([, at]) => avg >= at)![0], n: c.n, last: c.last, a: c.a };
}
/** 명장관의 유산: 한 부처에서 A 10번이면 그 부처 계획 성과 +3%(영구) — 표시용 */
export const legacyOn = (s: GameState, min: MinistryId) => (councilOf(s).cards[min]?.a ?? 0) >= 10;

/** 15분마다: 계획 올리기 → 위임이면 자동 승인 → 실행 → 끝내기 */
export function councilTick(s: GameState): GameState {
  if (!s.cabinet || s.ending) return s;
  let ns = s;
  let c = structuredClone(councilOf(s));
  const now = s.worldMs;
  const rng = new Rng(c.seed);
  let changed = !s.council;

  // 1) 기한이 지난 결재 대기 계획은 사라짐
  const stale = c.plans.filter((p) => p.st === 'pending' && !p.tut && now - p.atMs > PLAN_WAIT_MS);
  if (stale.length) {
    c.plans = c.plans.filter((p) => !stale.includes(p));
    for (const p of stale) clog(c, `⌛ ${ministryById(p.min).name} 계획이 결재를 못 받고 사라졌어요`);
    changed = true;
  }

  // 2) 새 계획(한 번에 한 부처만: 가볍게)
  const idx = MINISTRIES.findIndex((m, i) => {
    if (c.next[m.id] === undefined) {
      c.next[m.id] = c.bornMs + TUTORIAL_AT_MS + i * PLAN_STAGGER_MS;
      changed = true;
    }
    return now >= c.next[m.id]! && !c.plans.some((p) => p.min === m.id) && (c.auto || (c.modes[m.id] ?? 'approve') !== 'direct');
  });
  if (idx >= 0) {
    const m = MINISTRIES[idx];
    ns = { ...ns, council: c };
    const sp = ministerSpeaker(ns, m.id);
    const plan = sp ? makePlan(ns, m.id, rng, c.seq, undefined) : null;
    // 충성이 40 아래면 늦게 올림(다음 차례가 12시간 더 늦음)
    c.next[m.id] = now + PLAN_EVERY_MS + (sp && sp.loyalty < 40 ? 12 * H : 0);
    if (!sp || !plan) c.next[m.id] = now + 12 * H; // 사람이 없거나 올릴 일이 없으면 12시간 뒤 다시 봄
    if (plan) {
      c.seq++;
      const delegated = c.auto || c.modes[m.id] === 'delegate';
      if (!c.tutDone && !c.plans.some((p) => p.tut)) {
        plan.tut = true;
        plan.ask = '첫 결재: 장관이 올린 계획을 한 번 직접 승인해 보세요';
      } else if (delegated) {
        const cap = income24(ns) * c.guide.cap;
        const big = c.guide.askBig ? plan.items.find((i) => i.money > cap) : undefined;
        if (big) plan.ask = `큰 건이 있어요: ${big.title}`;
        else {
          plan.st = 'run';
          plan.auto = true;
          plan.startMs = now;
        }
      }
      c.plans.push(plan);
      clog(c, `📋 ${plan.whoName} ${plan.role}이(가) ${DIRS[plan.dir].name} 계획 ${plan.items.length}건을 ${plan.st === 'run' ? '시작했어요(위임)' : '올렸어요'}`);
    }
    changed = true;
  }

  // 3) 실행
  const finish: number[] = [];
  for (const p of c.plans) {
    if (p.st !== 'run') continue;
    const overdue = p.startMs !== undefined && now - p.startMs > PLAN_RUN_MS;
    const it = p.items.find((i) => i.st === 'wait');
    if (!it || overdue) {
      for (const i of p.items) if (i.st === 'wait') {
        i.st = 'skip';
        i.note = '기한을 넘김';
      }
      finish.push(p.id);
      changed = true;
      continue;
    }
    if (now < p.nextMs) continue;
    ns = { ...ns, council: c };
    const ab = minAbility(ns, p.min);
    const w = actWhy(ns, it.act);
    if (w.why) {
      if (!w.wait) {
        it.st = 'skip';
        it.note = w.why;
        changed = true;
      }
      continue; // 돈·자원이 모이기를 기다림
    }
    const money = Math.round(actMoney(ns, it.act) * ab.costMult);
    const day = Math.floor(now / DAY);
    const spent = c.spent.day === day ? c.spent.v : 0;
    if (p.auto && money > 0 && spent + money > income24(ns) * c.guide.cap) continue; // 오늘 한도를 다 씀: 내일 이어서
    const id = me(ns);
    const before = ns.nations[id].treasury;
    ns = runAct(ns, it.act);
    const paid = before - ns.nations[id].treasury;
    // 장관 행정력만큼 싸게·비싸게(낸 돈의 −15% ~ +15%)
    const extra = Math.round(paid * (ab.costMult - 1));
    if (paid > 0 && extra !== 0) ns = { ...ns, nations: { ...ns.nations, [id]: { ...ns.nations[id], treasury: Math.max(0, ns.nations[id].treasury - extra) } } };
    it.st = 'done';
    c.spent = { day, v: spent + Math.max(0, paid + extra) };
    p.nextMs = now + DAY / ab.perDay;
    // 사고: 지연 · 예산 새기 · 구설
    if (rng.chance(ab.accident)) {
      p.accidents++;
      const kind = rng.next();
      if (kind < 0.45) {
        p.nextMs += 6 * H;
        it.note = '⏳ 일이 늦어졌어요(+6시간)';
      } else if (kind < 0.8 && paid > 0) {
        const leak = Math.round(paid * 0.2);
        ns = { ...ns, nations: { ...ns.nations, [id]: { ...ns.nations[id], treasury: Math.max(0, ns.nations[id].treasury - leak) } } };
        it.note = `💸 예산이 샜어요(−${leak.toLocaleString('ko-KR')})`;
      } else {
        ns = bumpApproval(ns, -1);
        it.note = '📰 구설에 올랐어요(지지도 −1)';
      }
      clog(c, `⚠️ ${ministryById(p.min).name}: ${it.title} · ${it.note}`);
    }
    changed = true;
  }
  if (!changed) return s;
  c.seed = rng.seed;
  ns = { ...ns, council: c };
  for (const id of finish) ns = finishPlan(ns, id);
  return ns;
}
