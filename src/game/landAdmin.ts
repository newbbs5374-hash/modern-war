// 11-29 대장 결정 1번(추천 안 B): 🏛️ 국토관리부 신설.
// 도시가 200곳을 넘으면 하나하나 누르기 어려워서, 원래 나라별로 묶은 "권역"에 본부를 두고
// 지도자는 권역마다 지침 하나만 고름. 본부장이 지침대로 도시를 돌보고(하루 2~6번),
// 지도자에게는 예외(민심 바닥·반란 조짐·비싼 일·본부장 비리·본부 없는 큰 권역)만 올라옴.
// 점령지 관리청은 이 부처 밑의 점령지 담당으로 들어감(편입 지침이면 관리청 건의를 알아서 승인).
import { cityById } from '../data/cities';
import { countryById } from '../data/world';
import type { DistrictId } from '../data/civ';
import { budgetPerDay, type GameState } from './state';
import { cabinetOf } from './cabinet';
import { cityCiv, cityMarks, canUpgradeMark, upgradeMark, deposits, canMine, buildMine, markLevel, markMax, registerCityLoyaltyRows } from './civ';
import { actWhy, runAct } from './proposals';
import { myCityIds } from './zones';
import { polityOf } from './polity';
import { answerDemand, canAnswer, demandCost } from './governors';
import { approveAll, propsOfCity } from './occAdmin';
import { annexEntry, canVote, startVote } from './annex';
import { ctlOf } from './control';
import { canUnrestAct, doUnrestAct, unrestOf, unrestActCost } from './unrest';
import { pushReport } from './report';
import { addPresMod } from './approval';
import { goalsOf } from './goals';

const H = 3600e3;
const DAY = 24 * H;

export type Policy = 'grow' | 'loyal' | 'calm' | 'res' | 'culture' | 'annex';
export const POLICIES: Record<Policy, { icon: string; name: string; text: string }> = {
  grow: { icon: '📈', name: '성장', text: '공업·연구 구역과 도시 시설 발전을 먼저 해요' },
  loyal: { icon: '😊', name: '민심', text: '민심 70 밑이면 배급·위문, 주거 구역을 먼저 지어요' },
  calm: { icon: '🛡️', name: '안정', text: '반란·불안 도시부터 치안을 잡고, 무너진 곳을 고쳐요' },
  res: { icon: '⛏️', name: '자원', text: '매장지마다 채굴장, 공업 구역을 먼저 지어요' },
  culture: { icon: '🎭', name: '문화', text: '문화·관광 시설을 올리고 대리 순방을 자주 해요' },
  annex: { icon: '🗳️', name: '편입', text: '점령지 관리청 건의를 승인하고, 장악도 60이 넘으면 편입 투표를 열어요' },
};
export type Job = 'district' | 'mark' | 'mine' | 'demand' | 'ration' | 'police' | 'repair' | 'tour';
export const JOBS: Record<Job, { icon: string; name: string }> = {
  district: { icon: '🏗️', name: '구역 짓기' },
  mark: { icon: '🏛️', name: '고유 시설 발전' },
  mine: { icon: '⛏️', name: '채굴장' },
  demand: { icon: '🧑‍⚖️', name: '지사 요구 처리' },
  ration: { icon: '🍞', name: '배급·위문' },
  police: { icon: '🚓', name: '치안·점령지 관리' },
  repair: { icon: '🩹', name: '피해 복구' },
  tour: { icon: '🚌', name: '대리 순방' },
};
export const JOB_IDS = Object.keys(JOBS) as Job[];

export interface Region {
  hq: boolean;
  head: number | null;
  policy: Policy;
  sinceMs: number;
}
export type ExcKind = 'loy' | 'big' | 'leak' | 'rebel' | 'nohq' | 'full';
export interface LandExc {
  id: number;
  kind: ExcKind;
  region: string;
  city?: string;
  text: string;
  /** 'big'이면 승인할 일 */
  job?: Job;
  cost?: number;
  atMs: number;
  untilMs: number;
}
export interface LandState {
  /** 부처를 세웠는지 */
  on: boolean;
  minister: number | null;
  regions: Record<string, Region>;
  jobs: Job[];
  /** 지방 예산: 하루 수입의 몇 % */
  pct: number;
  dayKey: number;
  spent: number;
  nextMs: number;
  seq: number;
  exc: LandExc[];
  log: string[];
  done: number;
  /** 도시 → 같은 일 다시 할 수 있는 시각(일마다) */
  cool: Record<string, number>;
  /** 도시 민심 효과(배급·순방) */
  fx: Record<string, Array<{ v: number; untilMs: number; why: string }>>;
  /** 예외 종류별 마지막 알림(같은 것 반복 막기) */
  seen: Record<string, number>;
  /** 11-29 💎 긴급 돌봄 오늘 산 횟수 */
  rush?: { day: number; n: number };
}

export const FOUND_DAYS = 3;
export const HQ_DAYS = 1;
export const HQ_MAX = 12;
export const REGION_GOOD = 20;
export const PCT_STEPS = [5, 10, 15, 25, 40];
export const BIG_SHARE = 0.05;
export const EXC_MAX = 6;
export const EXC_TTL = 24 * H;
export const LOY_LOW = 35;
export const LEAK_LOYAL = 45;
export const LEAK_RATE = 0.15;

export const landOf = (s: GameState): LandState =>
  s.land ?? { on: false, minister: null, regions: {}, jobs: ['district', 'mark', 'mine', 'demand', 'ration', 'police', 'repair'], pct: 15, dayKey: 0, spent: 0, nextMs: 0, seq: 1, exc: [], log: [], done: 0, cool: {}, fx: {}, seen: {} };
const withLand = (s: GameState, f: (l: LandState) => void): GameState => {
  const l = structuredClone(landOf(s));
  f(l);
  return { ...s, land: l };
};
const me = (s: GameState) => s.player.countryId;
const income = (s: GameState) => Math.max(1, budgetPerDay(s, me(s)));
/** 하루(실제 24시간) 지방 예산 */
export const dayBudget = (s: GameState) => Math.round(income(s) * 24 * (landOf(s).pct / 100));
/** 이 값이 넘는 한 건은 지도자에게 올림 */
export const bigLine = (s: GameState) => Math.round(income(s) * 24 * BIG_SHARE);
export const foundCost = (s: GameState) => Math.round(income(s) * FOUND_DAYS);
export const hqCost = (s: GameState) => Math.round(income(s) * HQ_DAYS);

const person = (s: GameState, id: number | null) => (id == null ? null : (cabinetOf(s).people.find((p) => p.id === id) ?? null));
const adminOf = (s: GameState, id: number | null) => person(s, id)?.stats.행정 ?? 0;
/** 하루에 도시를 돌보는 횟수(장관 행정이 높을수록) */
export const roundsPerDay = (s: GameState) => Math.max(2, Math.min(6, 2 + Math.floor(adminOf(s, landOf(s).minister) / 5)));
/** 본부 최대 수 */
export const hqMax = (s: GameState) => Math.min(HQ_MAX, 3 + Math.floor(adminOf(s, landOf(s).minister) / 3));
/** 본부 한 곳이 한 번에 하는 일 수 */
export const actsOf = (s: GameState, r: Region, cities: number) => {
  const base = 2 + Math.floor(adminOf(s, r.head) / 6);
  return Math.max(1, Math.round(base * Math.min(1, REGION_GOOD / Math.max(1, cities))));
};

/** 내 도시를 원래 나라별로 묶은 권역 */
export function regionsOf(s: GameState): Array<{ key: string; name: string; cities: string[] }> {
  const by: Record<string, string[]> = {};
  for (const id of myCityIds(s)) (by[cityById(id).home] ??= []).push(id);
  return Object.entries(by)
    .map(([key, cities]) => ({ key, name: key === me(s) ? `${countryById(key).name} 본토` : `${countryById(key).name} 권역`, cities }))
    .sort((a, b) => (a.key === me(s) ? -1 : b.key === me(s) ? 1 : b.cities.length - a.cities.length));
}
export const regionOf = (s: GameState, key: string): Region => landOf(s).regions[key] ?? { hq: false, head: null, policy: key === me(s) ? 'grow' : 'calm', sinceMs: s.worldMs };
export const hqCount = (s: GameState) => Object.values(landOf(s).regions).filter((r) => r.hq).length;
/** 다른 자리(부처·참모·다른 본부)에 없는 사람 */
export function freePeople(s: GameState) {
  const l = landOf(s);
  const used = new Set<number>([...(l.minister != null ? [l.minister] : []), ...Object.values(l.regions).map((r) => r.head).filter((x): x is number => x != null)]);
  return cabinetOf(s)
    .people.filter((p) => !p.seat && !p.post && !used.has(p.id) && (p.group === '관료' || p.group === '인재' || p.group === '공공' || p.group === '정계'))
    .sort((a, b) => b.stats.행정 - a.stats.행정);
}

/* ───────── 지도자가 하는 일 ───────── */
export function canFound(s: GameState): string | null {
  if (landOf(s).on) return '이미 세웠어요';
  if (myCityIds(s).length < 8) return '도시가 8곳은 넘어야 해요';
  if (s.nations[me(s)].treasury < foundCost(s)) return `나라 예산 ${foundCost(s).toLocaleString()} 필요`;
  return null;
}
export function found(s: GameState): GameState {
  if (canFound(s)) return s;
  const pay = foundCost(s);
  let ns: GameState = { ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], treasury: s.nations[me(s)].treasury - pay } } };
  const best = freePeople(ns)[0];
  ns = withLand(ns, (l) => {
    l.on = true;
    l.minister = best?.id ?? null;
    l.nextMs = ns.worldMs;
    // 본토 본부는 바로 엶
    l.regions[me(ns)] = { hq: true, head: null, policy: 'grow', sinceMs: ns.worldMs };
    l.log.unshift(`🏛️ 국토관리부를 세웠어요${best ? ` · 장관 ${best.name}` : ''}`);
  });
  return pushReport(ns, { icon: '🏛️', text: `국토관리부가 문을 열었습니다. 권역마다 지침을 정해 주시면 도시는 본부가 돌봅니다.` });
}
export function canOpenHq(s: GameState, key: string): string | null {
  const l = landOf(s);
  if (!l.on) return '국토관리부부터 세우세요';
  if (regionOf(s, key).hq) return '이미 본부가 있어요';
  if (hqCount(s) >= hqMax(s)) return `본부는 ${hqMax(s)}곳까지(장관 행정이 높으면 더)`;
  if (s.nations[me(s)].treasury < hqCost(s)) return `나라 예산 ${hqCost(s).toLocaleString()} 필요`;
  return null;
}
export function openHq(s: GameState, key: string): GameState {
  if (canOpenHq(s, key)) return s;
  const ns: GameState = { ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], treasury: s.nations[me(s)].treasury - hqCost(s) } } };
  const head = freePeople(ns)[0];
  return withLand(ns, (l) => {
    l.regions[key] = { ...regionOf(ns, key), hq: true, head: head?.id ?? null, sinceMs: ns.worldMs };
    l.log.unshift(`🏢 ${countryById(key).name} 권역 본부를 열었어요${head ? ` · 본부장 ${head.name}` : ''}`);
  });
}
export function closeHq(s: GameState, key: string): GameState {
  return withLand(s, (l) => {
    if (!l.regions[key] || key === me(s)) return;
    l.regions[key] = { ...l.regions[key], hq: false, head: null };
  });
}
export function setPolicy(s: GameState, key: string, p: Policy): GameState {
  return withLand(s, (l) => {
    l.regions[key] = { ...regionOf(s, key), policy: p };
  });
}
export function setHead(s: GameState, key: string, pid: number | null): GameState {
  return withLand(s, (l) => {
    l.regions[key] = { ...regionOf(s, key), head: pid };
  });
}
export function setMinister(s: GameState, pid: number | null): GameState {
  return withLand(s, (l) => {
    l.minister = pid;
  });
}
export function toggleJob(s: GameState, j: Job): GameState {
  return withLand(s, (l) => {
    l.jobs = l.jobs.includes(j) ? l.jobs.filter((x) => x !== j) : [...l.jobs, j];
  });
}
export function setPct(s: GameState, pct: number): GameState {
  return withLand(s, (l) => {
    l.pct = pct;
  });
}
export const spentToday = (s: GameState) => (landOf(s).dayKey === Math.floor(s.worldMs / DAY) ? landOf(s).spent : 0);

/* ───────── 도시 하나에 할 수 있는 일 ───────── */
interface Plan {
  job: Job;
  cost: number;
  run: (s: GameState) => GameState;
  text: string;
}
const DIST_BY: Record<Policy, DistrictId[]> = {
  grow: ['industry', 'lab', 'housing'],
  loyal: ['housing', 'industry'],
  calm: ['housing'],
  res: ['industry', 'housing'],
  culture: ['housing', 'lab'],
  annex: ['housing'],
};
const coolKey = (city: string, job: Job) => `${city}:${job}`;
const cooled = (l: LandState, s: GameState, city: string, job: Job) => (l.cool[coolKey(city, job)] ?? 0) <= s.worldMs;
export const fxOf = (s: GameState, city: string) => (landOf(s).fx[city] ?? []).filter((f) => f.untilMs > s.worldMs).reduce((a, f) => a + f.v, 0);
const rationCost = (s: GameState, city: string) => Math.round(income(s) * 0.08 * Math.max(1, cityById(city).value));
const tourCost = (s: GameState) => Math.round(income(s) * 0.05);
const repairCost = (s: GameState, city: string) => Math.round(income(s) * 0.12 * Math.max(1, cityById(city).value));

function plansFor(s: GameState, city: string, pol: Policy, jobs: Job[]): Plan[] {
  const l = landOf(s);
  const out: Plan[] = [];
  const cc = cityCiv(s, city);
  const loyLine = pol === 'loyal' ? 70 : pol === 'calm' ? 55 : 45;
  const name = cityById(city).name;
  const has = (j: Job) => jobs.includes(j) && cooled(l, s, city, j);
  // 치안·점령지
  if (has('police')) {
    const u = unrestOf(s, city);
    if (u) {
      const a = (pol === 'calm' ? 'troops' : 'soothe') as 'troops' | 'soothe';
      if (!canUnrestAct(s, city, a)) out.push({ job: 'police', cost: unrestActCost(s, city, a), run: (x) => doUnrestAct(x, city, a).state, text: `${name} 불안 진정` });
    }
    if (annexEntry(s, city) && propsOfCity(s, city).length && (pol === 'annex' || pol === 'calm' || pol === 'loyal'))
      out.push({ job: 'police', cost: 0, run: (x) => approveAll(x, city).state, text: `${name} 점령지 관리청 건의 승인` });
  }
  if (pol === 'annex' && annexEntry(s, city) && ctlOf(annexEntry(s, city)) >= 60 && !canVote(s, city)) out.push({ job: 'police', cost: 0, run: (x) => startVote(x, city), text: `${name} 편입 투표 시작` });
  // 지사 요구
  if (has('demand')) {
    const d = polityOf(s).demand;
    if (d && d.cityId === city && !canAnswer(s, true)) out.push({ job: 'demand', cost: demandCost(s, d), run: (x) => answerDemand(x, true), text: `${name} 지사 요구 들어줌` });
  }
  // 민심
  if (has('ration') && cc.loyalty < loyLine) out.push({ job: 'ration', cost: rationCost(s, city), run: (x) => addFx(x, city, 6, 48, '🍞 국토관리부 배급·위문'), text: `${name} 배급·위문(민심 +6)` });
  // 복구
  if (has('repair')) {
    const d = s.world.defense?.[city];
    if (d != null && d < 70) out.push({ job: 'repair', cost: repairCost(s, city), run: (x) => ({ ...x, world: { ...x.world, defense: { ...x.world.defense, [city]: Math.min(100, d + 30) } } }), text: `${name} 피해 복구(방어 +30)` });
  }
  // 대리 순방
  if (jobs.includes('tour') && cooled(l, s, city, 'tour') && (pol === 'culture' || pol === 'loyal' || cc.loyalty < 60))
    out.push({ job: 'tour', cost: tourCost(s), run: (x) => addFx(x, city, 3, 72, '🚌 대리 순방'), text: `${name} 대리 순방(민심 +3)` });
  // 채굴장
  if (has('mine') && (pol === 'res' || pol === 'grow')) {
    const dep = deposits(city).find((d) => !canMine(s, city, d.tile));
    if (dep) out.push({ job: 'mine', cost: 0, run: (x) => buildMine(x, city, dep.tile), text: `${name} ${dep.res} 채굴장` });
  }
  // 고유 시설
  if (has('mark') && (pol === 'grow' || pol === 'culture' || pol === 'loyal')) {
    const marks = cityMarks(city)
      .filter((m) => !m.home && markLevel(s, city, m.id) < markMax(city, m.id) && !canUpgradeMark(s, city, m.id))
      .sort((a, b) => (pol === 'culture' ? (a.kind === 'culture' ? -1 : 1) - (b.kind === 'culture' ? -1 : 1) : 0) || markLevel(s, city, a.id) - markLevel(s, city, b.id));
    if (marks[0]) out.push({ job: 'mark', cost: 0, run: (x) => upgradeMark(x, city, marks[0].id), text: `${name} ${marks[0].name} 발전` });
  }
  // 구역
  if (has('district')) {
    for (const id of DIST_BY[pol]) {
      if (actWhy(s, { kind: 'district', city, id }).why) continue;
      out.push({ job: 'district', cost: 0, run: (x) => runAct(x, { kind: 'district', city, id }), text: `${name} ${id === 'industry' ? '공업 구역' : id === 'housing' ? '주거 구역' : id === 'lab' ? '연구소' : id} 짓기` });
      break;
    }
  }
  return out;
}
function addFx(s: GameState, city: string, v: number, hours: number, why: string): GameState {
  return withLand(s, (l) => {
    l.fx[city] = [...(l.fx[city] ?? []).filter((f) => f.untilMs > s.worldMs), { v, untilMs: s.worldMs + hours * H, why }];
  });
}
const COOL_H: Record<Job, number> = { district: 6, mark: 6, mine: 6, demand: 1, ration: 48, police: 12, repair: 24, tour: 72 };

function pushExc(l: LandState, s: GameState, e: Omit<LandExc, 'id' | 'atMs' | 'untilMs'>, every = DAY): void {
  const k = `${e.kind}:${e.city ?? e.region}`;
  if ((l.seen[k] ?? 0) > s.worldMs) return;
  if (l.exc.length >= EXC_MAX) return;
  l.seen[k] = s.worldMs + every;
  l.exc.push({ ...e, id: l.seq++, atMs: s.worldMs, untilMs: s.worldMs + EXC_TTL });
}

/** 한 번 돌보기(모든 본부) */
export function landRound(s: GameState): GameState {
  let ns = s;
  const day = Math.floor(s.worldMs / DAY);
  ns = withLand(ns, (l) => {
    if (l.dayKey !== day) {
      l.dayKey = day;
      l.spent = 0;
    }
    l.exc = l.exc.filter((e) => e.untilMs > s.worldMs);
    for (const k of Object.keys(l.fx)) {
      l.fx[k] = l.fx[k].filter((f) => f.untilMs > s.worldMs);
      if (!l.fx[k].length) delete l.fx[k];
    }
    for (const [k, v] of Object.entries(l.cool)) if (v <= s.worldMs) delete l.cool[k];
  });
  const cap = dayBudget(ns);
  const big = bigLine(ns);
  let did = 0;
  const notes: string[] = [];
  for (const reg of regionsOf(ns)) {
    const r = regionOf(ns, reg.key);
    if (!r.hq) {
      if (reg.cities.length >= 5) ns = withLand(ns, (l) => pushExc(l, ns, { kind: 'nohq', region: reg.key, text: `🏚️ ${reg.name} ${reg.cities.length}곳에 본부가 없어 아무도 돌보지 않아요(분리 움직임 민심 −3)` }, 2 * DAY));
      continue;
    }
    const head = person(ns, r.head);
    const leak = head && head.loyalty < LEAK_LOYAL ? LEAK_RATE : 0;
    if (leak) ns = withLand(ns, (l) => pushExc(l, ns, { kind: 'leak', region: reg.key, text: `🔁 본부장 ${head!.name} 충성 ${Math.round(head!.loyalty)} · 예산이 ${Math.round(leak * 100)}% 새는 중(교체?)` }));
    if (reg.cities.length > REGION_GOOD) ns = withLand(ns, (l) => pushExc(l, ns, { kind: 'full', region: reg.key, text: `📦 ${reg.name} ${reg.cities.length}곳 · 본부 한 곳이 맡기엔 많아 일이 느려요(본부장 행정↑)` }, 3 * DAY));
    let acts = actsOf(ns, r, reg.cities.length);
    // 급한 도시부터: 불안·민심 낮은 곳
    const order = [...reg.cities].sort((a, b) => (unrestOf(ns, b) ? 1 : 0) - (unrestOf(ns, a) ? 1 : 0) || cityCiv(ns, a).loyalty - cityCiv(ns, b).loyalty);
    for (const city of order) {
      if (acts <= 0) break;
      const loy = cityCiv(ns, city).loyalty;
      if (loy < LOY_LOW) ns = withLand(ns, (l) => pushExc(l, ns, { kind: 'loy', region: reg.key, city, text: `😟 ${cityById(city).name} 민심 ${Math.round(loy)}${unrestOf(ns, city) ? ' · 반란 조짐' : ''} → 배급 승인?`, job: 'ration', cost: rationCost(ns, city) }));
      for (const p of plansFor(ns, city, r.policy, landOf(ns).jobs)) {
        if (acts <= 0) break;
        const cost = Math.round(p.cost * (1 + leak));
        if (cost > big) {
          ns = withLand(ns, (l) => pushExc(l, ns, { kind: 'big', region: reg.key, city, text: `💸 ${p.text} · ${cost.toLocaleString()}(한 건 한도 넘음) → 승인?`, job: p.job, cost }));
          continue;
        }
        if (spentToday(ns) + cost > cap) break;
        if (ns.nations[me(ns)].treasury < cost) break;
        const before = ns;
        let next = p.run(ns);
        if (next === before) continue;
        if (cost) next = { ...next, nations: { ...next.nations, [me(next)]: { ...next.nations[me(next)], treasury: next.nations[me(next)].treasury - cost } } };
        ns = withLand(next, (l) => {
          l.spent = spentToday(next) + cost;
          l.cool[coolKey(city, p.job)] = next.worldMs + COOL_H[p.job] * H;
          l.done++;
        });
        notes.push(p.text);
        did++;
        acts--;
      }
    }
  }
  if (did) ns = withLand(ns, (l) => (l.log = [`🏛️ ${notes.slice(0, 3).join(' · ')}${notes.length > 3 ? ` 외 ${notes.length - 3}건` : ''}`, ...l.log].slice(0, 30)));
  return ns;
}

/** 15분마다: 돌볼 차례면 한 번 돌봄 */
export function landTick(s: GameState): GameState {
  const l = s.land;
  if (!l?.on || s.worldMs < l.nextMs) return s;
  const ns = landRound(s);
  return withLand(ns, (x) => (x.nextMs = ns.worldMs + DAY / roundsPerDay(ns)));
}

/** 11-29 고과금 밸런스: 💎 긴급 돌봄(지금 한 번 더 돌봄, 하루 2번, 20 → 30) */
export const RUSH_MAX = 2;
export const rushPrice = (n: number) => Math.round(20 * Math.pow(1.5, n));
export const rushToday = (s: GameState) => {
  const r = landOf(s).rush;
  return r && r.day === Math.floor(s.worldMs / DAY) ? r.n : 0;
};
export function canRush(s: GameState): string | null {
  if (!landOf(s).on) return '국토관리부가 없어요';
  const n = rushToday(s);
  if (n >= RUSH_MAX) return `오늘 ${RUSH_MAX}번 다 했어요`;
  if ((s.goals?.ruby ?? 0) < rushPrice(n)) return `루비 ${rushPrice(n)} 필요`;
  return null;
}
export function rush(s: GameState): GameState {
  if (canRush(s)) return s;
  const n = rushToday(s);
  const g = goalsOf(s);
  const ns = landRound({ ...s, goals: { ...g, ruby: g.ruby - rushPrice(n) } });
  return withLand(ns, (l) => (l.rush = { day: Math.floor(s.worldMs / DAY), n: n + 1 }));
}

/* ───────── 예외 처리 ───────── */
export function excCanDo(s: GameState, id: number): string | null {
  const e = landOf(s).exc.find((x) => x.id === id);
  if (!e) return '없는 보고예요';
  if (e.cost && s.nations[me(s)].treasury < e.cost) return '나라 예산이 모자라요';
  return null;
}
/** 예외 승인: 배급·비싼 일 그대로 하기 */
export function excApprove(s: GameState, id: number): GameState {
  if (excCanDo(s, id)) return s;
  const e = landOf(s).exc.find((x) => x.id === id)!;
  let ns = s;
  if (e.city && e.job) {
    const r = regionOf(s, e.region);
    const p = e.job === 'ration' ? { run: (x: GameState) => addFx(x, e.city!, 8, 48, '🍞 지도자 특별 배급') } : plansFor(s, e.city, r.policy, JOB_IDS).find((x) => x.job === e.job);
    if (p) ns = p.run(ns);
    if (e.cost) ns = { ...ns, nations: { ...ns.nations, [me(ns)]: { ...ns.nations[me(ns)], treasury: ns.nations[me(ns)].treasury - e.cost } } };
  }
  if (e.kind === 'leak') {
    const r = regionOf(s, e.region);
    const next = freePeople(s)[0];
    ns = withLand(ns, (l) => (l.regions[e.region] = { ...r, head: next?.id ?? null }));
    if (next) ns = addPresMod(ns, '🔁 비리 본부장 교체', 1, 24);
  }
  if (e.kind === 'nohq' && !canOpenHq(ns, e.region)) ns = openHq(ns, e.region);
  return withLand(ns, (l) => (l.exc = l.exc.filter((x) => x.id !== id)));
}
export function excDismiss(s: GameState, id: number): GameState {
  return withLand(s, (l) => (l.exc = l.exc.filter((x) => x.id !== id)));
}

/** 국토관리부가 주는 도시 민심(배급·순방) · 본부 없는 큰 권역의 분리 움직임 */
registerCityLoyaltyRows((s, cityId) => {
  const l = s.land;
  if (!l?.on || s.world.owner[cityId] !== s.player.countryId) return [];
  const rows: Array<[string, number]> = [];
  const v = fxOf(s, cityId);
  if (v) rows.push(['🏛️ 국토관리부 돌봄', v]);
  const key = cityById(cityId).home;
  if (key !== s.player.countryId && !l.regions[key]?.hq && myCityIds(s).filter((id) => cityById(id).home === key).length >= 5) rows.push(['🏚️ 본부 없는 권역(분리 움직임)', -3]);
  return rows;
});
