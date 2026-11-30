// 문명식 운영: 연구 두 줄 · 나라 체제와 정책 카드 · 호감/협정/불만 장부 · 분쟁 지역 영향력 · 국제 회의 · 도시 구역/민심/인구.
// 순수 계산(새 상태를 돌려줌). 상태는 GameState.civ 한 칸에만 둔다(다른 기능과 겹치지 않게).
import { isP5 } from './unscSeats';
import { archWhy, isArchRival } from '../data/archRivals';
import { growReach } from './aiGrowth';
import { CLAIM_INFLUENCE, CLAIM_TENSION, REAL_ISLANDS, claimsIsland } from '../data/islands';
import { instSum } from './institutions';
import { originEff, originOf } from './origin';
import { cabBuild, cabFavor, cabGrowth, cabLoyalty, cabRes, cabResearch } from './cabinet';
import { lawEff, lawRows } from './laws';
import { splitBuild, splitEco, splitFavor, splitLoyalty, splitOf } from './policy';
import { CITIES, cityById, isCoastalCity, type City } from '../data/cities';
import { UNITS } from '../data/catalog';
import { SPECIALS } from '../data/specials';
import {
  AGENDAS,
  AGREES,
  AGREE_FAVOR,
  AI_INFLUENCE_PER_TICK,
  CARDS,
  CARD_SWAP_COST,
  CARD_SWAP_FREE_MS,
  COUNCIL_ANSWER_MS,
  COUNCIL_EFFECT_MS,
  COUNCIL_EVERY_MS,
  DISTRICTS,
  DISTRICT_SLOTS,
  ENVOY_COOLDOWN_MS,
  ENVOY_COST,
  ENVOY_INFLUENCE,
  ERAS,
  ERA_TENSION,
  FAVOR_DECAY_PER_DAY,
  GOVS,
  GOV_CHANGE_COST,
  GOV_CHAOS,
  GOV_CHAOS_MS,
  GRIEVANCE,
  GRIEVANCE_DECAY_PER_DAY,
  GROW_NEED_PER_POP,
  INFLUENCE_MAX,
  ISLAND_LEAD_MIN,
  ISLAND_REQUEST_INFLUENCE,
  ISLAND_REQUEST_MS,
  ISLAND_RES_PER_HOUR,
  LOYALTY_OK,
  LOYALTY_SPEED,
  POP_BUDGET,
  POP_MAX,
  RESEARCH_BASE,
  RESEARCH_PER_LAB,
  RESEARCH_PER_LAB_ADJ,
  RESEARCH_PER_POP,
  RESEARCH_PER_SCIENCE_PACT,
  TECH_ERA_MULT,
  TECH_MONEY_K,
  TECH_RES,
  TECH_RES_K,
  START_CARDS,
  TECHS,
  agendaById,
  agreeById,
  cardById,
  districtById,
  govById,
  govSlots,
  techById,
  techForUnit,
  type AgendaId,
  type AgreeId,
  type DistrictId,
  type Eff,
  type Era,
  type EurekaKey,
  type GovId,
  type Tech,
  AI_GOV_EFF,
} from '../data/civ';
import { UNIT_COST, BASIC_RES, CITY_RES, COMPOSITE_PER_INDUSTRY, LUXURIES, PROCESSED, LUXURY_LOYALTY, OCCUPIED_RES, RESOURCES, RES_ICON, type Res } from '../data/economy';
import { HEX_DIRS, PIONEER_ISLANDS, hexKey } from '../data/hexmap';
import { cityMap, isSeaCell, type CityTile } from '../data/cityMap';
import { CITY_EFF_CAP, HOME_BELT, HOMETOWNS, HOMETOWN_LOYALTY, KR_CITY_INFO, MARK_KIND, MARK_MAX, MARK_SCALE, homeBuildCost, isHometown, type CityEff, type Landmark } from '../data/krCities';
import { COUNTRIES, countryById } from '../data/world';
import { facBonus, facilityEffects } from './facility';
import { Rng } from './rng';
import { embassyFavor } from './embassy';
import type { GameState } from './state';
import { homeOf, isAlive, isPuppet, isRival, pairKey, relationOf, sameBloc, type WorldEvent } from './world';

const H = 3600e3;
const DAY = 24 * H;

// ── 상태 ──

export interface FavorNote {
  text: string;
  v: number;
  t: number;
}
export interface Agreement {
  id: number;
  who: string;
  kind: AgreeId;
  untilMs: number;
}
export interface DistrictState {
  id: DistrictId;
  /** 칸 "q,r" */
  tile: string;
  /** 다 지어지는 시각 */
  doneMs: number;
  /** 완공 소식을 알렸는지 */
  told?: boolean;
}
export interface CityCiv {
  loyalty: number;
  pop: number;
  grow: number;
  districts: DistrictState[];
  /** 채굴장(지도 칸 매장지 위, 자원 3안) */
  mines?: MineState[];
  /** 실제 시설 발전 단계(11/24, 대한민국 도시). 없으면 처음 단계 */
  marks?: Record<string, { lv: number; doneMs: number }>;
}
export interface MineState {
  tile: string;
  res: Res;
  doneMs: number;
}
export interface CouncilOpen {
  id: number;
  agenda: AgendaId;
  target?: string;
  untilMs: number;
  /** 내 표(null = 아직) */
  vote: boolean | null;
  /** 11-28 내가 올린 안건 · 로비로 내 표를 따라오게 한 나라 */
  mine?: boolean;
  lobbied?: string[];
}
export interface CouncilActive {
  agenda: AgendaId;
  target?: string;
  untilMs: number;
}
export interface CivState {
  done: string[];
  eureka: string[];
  /** 지금 단계에 쌓인 점수 */
  progress: Record<string, number>;
  /** 끝낸 단계 수(0~2, 3단계를 다 끝내면 done으로 옮김). 11-24 3단계 연구 — 옛 저장엔 없음 */
  stage?: Record<string, number>;
  /** 비용(예산·자원)을 이미 낸 연구(11-27). 옛 저장엔 없음 — 진행 중인 연구는 낸 것으로 침 */
  paid?: string[];
  cur: { mil: string | null; soc: string | null };
  /** 11-27 화면 4: 찍어 둔 연구 목표(줄마다 하나). 가는 길이 빛나고, 연구가 끝나면 다음 걸음을 알아서 시작 */
  goal?: { mil?: string | null; soc?: string | null };
  /** 고르지 않은 동안 모인 연구 점수(다음 연구에 씀, 12시간치까지) */
  bank: { mil: number; soc: number };
  era: Era;
  gov: GovId | null;
  chaosUntil: number;
  cards: Array<string | null>;
  lastSwapMs: number;
  aiGov: Record<string, GovId>;
  notes: Record<string, FavorNote[]>;
  grievance: Record<string, number>;
  agreements: Agreement[];
  influence: Record<string, Record<string, number>>;
  envoyReadyMs: number;
  /** 섬 → 부탁을 들어준 주기 번호 */
  reqDone: Record<string, number>;
  council: { on: boolean; nextMs: number; open: CouncilOpen | null; active: CouncilActive[]; last: string | null; proposeMs?: number };
  cities: Record<string, CityCiv>;
  nextId: number;
  log: string[];
}

/** AI 나라 체제: 성향마다 두 가지 중 나라 순서대로 하나(11-23 체제 8가지) */
const AI_GOV: Record<string, [GovId, GovId]> = { 공격형: ['navy', 'junta'], 경제형: ['merchant', 'technocracy'], 방어형: ['assembly', 'federation'], 기회주의: ['sanctum', 'republic'] };

export function newCiv(s: Pick<GameState, 'world' | 'worldMs'>): CivState {
  const aiGov: Record<string, GovId> = {};
  COUNTRIES.forEach((c, i) => (aiGov[c.id] = AI_GOV[s.world.personalities[c.id]]?.[i % 2] ?? 'assembly'));
  const influence: Record<string, Record<string, number>> = {};
  for (const p of PIONEER_ISLANDS) influence[p.id] = {};
  return {
    done: [],
    eureka: [],
    progress: {},
    cur: { mil: null, soc: null },
    bank: { mil: 0, soc: 0 },
    era: 1,
    gov: null,
    chaosUntil: 0,
    cards: [],
    lastSwapMs: -Infinity,
    aiGov,
    notes: {},
    grievance: {},
    agreements: [],
    influence,
    envoyReadyMs: 0,
    reqDone: {},
    council: { on: true, nextMs: s.worldMs + COUNCIL_EVERY_MS, open: null, active: [], last: null },
    cities: {},
    nextId: 1,
    log: [],
  };
}

/** 11-27 나라가 늘어난 옛 저장: 새 나라의 AI 체제를 새 판과 같은 규칙으로 채움 */
export function fillAiGov(c: CivState, world: GameState['world']): void {
  c.aiGov ??= {};
  COUNTRIES.forEach((x, i) => {
    if (!c.aiGov[x.id]) c.aiGov[x.id] = AI_GOV[world.personalities[x.id]]?.[i % 2] ?? 'assembly';
  });
}

let fallback: CivState | null = null;
/** 옛 저장·시험용 상태에도 안전하게 */
export function civOf(s: GameState): CivState {
  if (s.civ) return s.civ;
  return (fallback ??= newCiv(s));
}
function cloneCiv(c: CivState): CivState {
  return structuredClone(c);
}
function withCiv(s: GameState, f: (c: CivState, s: GameState) => GameState | void): GameState {
  const c = cloneCiv(civOf(s));
  const out = f(c, s);
  return { ...(out ?? s), civ: c };
}
function clog(c: CivState, text: string) {
  c.log.unshift(text);
  if (c.log.length > 10) c.log.length = 10;
}
function worldEvent(s: GameState, text: string): GameState {
  const ev: WorldEvent = { t: s.worldMs, kind: '외교', text, mine: true };
  return { ...s, world: { ...s.world, events: [ev, ...s.world.events].slice(0, 150) } };
}

// ── 효과 합치기 ──

/** 지금 켜진 모든 효과(연구 + 체제 + 카드 + 회의 결과) */
export function civEffects(s: GameState): Eff[] {
  const c = civOf(s);
  const out: Eff[] = [];
  for (const id of c.done) {
    const t = techById(id);
    if (t?.eff) out.push(t.eff);
  }
  out.push(...policyEffects(s));
  out.push(...facilityEffects(s));
  return out;
}
/** 11-27 AI 나라 체제 효과(세계 전투 계산에 넘김). 내 나라는 빠짐 */
export function aiGovEff(s: GameState): Record<string, { power?: number; overseas?: number; defense?: number }> {
  const c = civOf(s);
  const out: Record<string, { power?: number; overseas?: number; defense?: number }> = {};
  for (const [id, g] of Object.entries(c.aiGov ?? {})) {
    if (id === s.player.countryId || !AI_GOV_EFF[g]) continue;
    const { power, overseas, defense } = AI_GOV_EFF[g];
    if (power || overseas || defense) out[id] = { power, overseas, defense };
  }
  return out;
}
/** AI 나라 체제 예산 배율 */
export function aiGovBudget(s: GameState, id: string): number {
  if (id === s.player.countryId) return 1;
  const g = civOf(s).aiGov?.[id];
  return 1 + ((g && AI_GOV_EFF[g]?.budget) || 0);
}
/** 11-27 체제·카드·회의 결과를 합친 지금 효과(체제 화면 요약) [아이콘·이름, 값] */
export function policySummary(s: GameState): Array<[string, string]> {
  const list = policyEffects(s);
  const sum = (k: NumKey) => list.reduce((a, e) => a + (e[k] ?? 0), 0);
  const pct = (v: number) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
  const num = (v: number) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v))}`;
  const out: Array<[string, string]> = [];
  const doms: Array<['육' | '해' | '공', string]> = [['육', '육군'], ['해', '해군'], ['공', '공군']];
  for (const [k, icon, name] of [['power', '💪', '전투력'], ['build', '🔨', '모집 빠르기']] as const) {
    const v = doms.map(([d]) => domSum(list, k, d));
    if (v.every((x) => Math.abs(x) < 1e-9)) continue;
    if (v[0] === v[1] && v[1] === v[2]) out.push([`${icon} ${name}`, pct(v[0])]);
    else doms.forEach(([, n], i) => v[i] && out.push([`${icon} ${n} ${name}`, pct(v[i])]));
  }
  const rows: Array<[NumKey, string, (v: number) => string]> = [
    ['research', '🔬 연구', pct],
    ['budget', '💰 나라 예산', pct],
    ['res', '⛏️ 자원', pct],
    ['loyalty', '🙂 민심', num],
    ['favor', '🤝 모든 나라 호감', num],
    ['influence', '🕊️ 분쟁 지역 영향력', pct],
    ['mission', '🎯 임무 성공률', (v) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%p`],
    ['trade', '🚢 무역 값 이득', pct],
    ['contracts', '🔁 정기 계약 칸', num],
    ['votes', '🗳️ 국제 회의 표', num],
    ['growth', '👪 도시 성장', pct],
    ['district', '🏗️ 구역 짓는 시간', (v) => pct(-v)],
  ];
  for (const [k, name, f] of rows) {
    const v = sum(k);
    if (Math.abs(v) > 1e-9) out.push([name, f(v)]);
  }
  if (civOf(s).gov === 'sanctum') out.push(['🧪 갈륨 레이더 연구', '2배 빨리']);
  return out;
}
/** 바꿀 수 있는 효과만(체제 + 끼운 카드 + 회의 결과). 전투력은 이 값을 지금 가진 모든 부대에 바로 씀(11-27) */
export function policyEffects(s: GameState): Eff[] {
  const c = civOf(s);
  const out: Eff[] = [];
  if (c.gov) out.push(govById(c.gov).eff);
  const slots = c.gov ? govSlots(govById(c.gov), s.player.rankIndex) : [];
  c.cards.forEach((id, i) => {
    if (i >= slots.length || !id) return;
    const card = cardById(id);
    if (card) out.push(card.eff);
  });
  for (const a of c.council.active) if (a.untilMs > s.worldMs) out.push(agendaById(a.agenda).yes);
  return out;
}
type NumKey = 'research' | 'budget' | 'res' | 'loyalty' | 'favor' | 'influence' | 'mission' | 'trade' | 'contracts' | 'votes' | 'growth' | 'district';
export function effSum(s: GameState, k: NumKey): number {
  return civEffects(s).reduce((a, e) => a + (e[k] ?? 0), 0);
}
function domOf(unit: string): '육' | '해' | '공' {
  const d = UNITS.find((u) => u.name === unit)?.domain;
  return d === '해' ? '해' : d === '공' ? '공' : '육';
}
export function effDom(s: GameState, k: 'build' | 'power', dom: '육' | '해' | '공'): number {
  return civEffects(s).reduce((a, e) => a + (e[k] && (e[k]!.dom === 'all' || e[k]!.dom === dom) ? e[k]!.v : 0), 0);
}
const domSum = (list: Eff[], k: 'build' | 'power', dom: '육' | '해' | '공') => list.reduce((a, e) => a + (e[k] && (e[k]!.dom === 'all' || e[k]!.dom === dom) ? e[k]!.v : 0), 0);
/** 체제·카드·회의 결과의 전투력 덤(병과별) */
export function policyPower(s: GameState, dom: '육' | '해' | '공'): number {
  return domSum(policyEffects(s), 'power', dom);
}
/**
 * 체제·카드 전투력 배율: 지금 가진 부대 모두에 바로 붙음(바꾸면 바로 달라짐).
 * 부대 구성(육·해·공 전투력 비중)으로 가중 평균. 부대가 없으면 육군 기준.
 */
export function policyPowerMult(s: GameState): number {
  let w = 0;
  let t = 0;
  for (const [n, k] of Object.entries(s.economy.army)) {
    if (!(k > 0)) continue;
    const sp = SPECIALS.find((d) => d.name === n);
    const base = k * Math.max(1, UNIT_COST[sp ? sp.base : n]?.power ?? 5);
    w += base * (1 + policyPower(s, domOf(sp ? sp.base : n)));
    t += base;
  }
  return Math.max(0.5, t ? w / t : 1 + policyPower(s, '육'));
}

// ── 연구 ──

export const hasTech = (s: GameState, id: string) => civOf(s).done.includes(id);
/** 기술 하나는 3단계로 나눠 연구(11-24 대장: 연구 시간을 늘리려고). 단계마다 원래 시간만큼 걸림 */
export const TECH_STAGES = 3;
/** 한 단계에 드는 시간(점수) */
/** 성지 회의가 2배 빨리 하는 갈륨 연구 */
export const GALLIUM_TECHS = ['m-crystal'];
export function techCost(s: GameState, t: Tech): number {
  // 성지 회의: 갈륨 연구는 2배 빨리(11-27 실제로 넣음)
  const gallium = civOf(s).gov === 'sanctum' && GALLIUM_TECHS.includes(t.id) ? 0.5 : 1;
  return t.hours * (TECH_ERA_MULT[t.era] ?? 1) * (civOf(s).eureka.includes(t.id) ? 0.5 : 1) * gallium;
}
/** 한 단계에 드는 예산·자원(11-27) */
export function techStagePrice(t: Tech): { money: number; res: Partial<Record<Res, number>> } {
  const money = Math.round(TECH_MONEY_K * t.hours * t.era);
  const res: Partial<Record<Res, number>> = {};
  if (t.era >= 2) for (const r of TECH_RES[t.line]) res[r as Res] = Math.max(1, Math.round(TECH_RES_K * t.hours * t.era));
  return { money, res };
}
/** 이미 비용을 낸 연구인지: 낸 목록에 있거나, 이미 진행된(옛 저장 포함) 연구 */
export function techPaid(s: GameState, id: string): boolean {
  const c = civOf(s);
  return !!(c.paid?.includes(id) || c.cur.mil === id || c.cur.soc === id || (c.progress[id] ?? 0) > 0 || (c.stage?.[id] ?? 0) > 0 || c.done.includes(id));
}
/** 시작할 때 낼 비용: 남은 단계 수만큼(이미 냈으면 0) */
export function techPrice(s: GameState, t: Tech): { money: number; res: Partial<Record<Res, number>> } {
  if (techPaid(s, t.id)) return { money: 0, res: {} };
  const n = TECH_STAGES - techStage(s, t.id);
  const p = techStagePrice(t);
  return { money: p.money * n, res: Object.fromEntries(Object.entries(p.res).map(([r, v]) => [r, v! * n])) };
}
/** 비용이 모자라면 이유, 아니면 null */
export function techPayWhy(s: GameState, id: string): string | null {
  const t = techById(id);
  if (!t) return '없는 연구';
  const p = techPrice(s, t);
  if (s.nations[s.player.countryId].treasury < p.money) return `나라 예산 ${p.money.toLocaleString()} 필요`;
  for (const [r, v] of Object.entries(p.res)) if ((s.economy.stock[r as Res] ?? 0) < v!) return `${RES_ICON[r as Res] ?? ''}${r} ${v} 필요`;
  return null;
}
/** 끝낸 단계 수(0~3) */
export function techStage(s: GameState, id: string): number {
  const c = civOf(s);
  return c.done.includes(id) ? TECH_STAGES : Math.min(TECH_STAGES - 1, c.stage?.[id] ?? 0);
}
/** 남은 점수(모든 단계 합) */
export function techLeft(s: GameState, t: Tech): number {
  if (hasTech(s, t.id)) return 0;
  const per = techCost(s, t);
  return Math.max(0, (TECH_STAGES - techStage(s, t.id)) * per - (civOf(s).progress[t.id] ?? 0));
}
/** 전체 진행 0~1 */
export function techProgress(s: GameState, t: Tech): number {
  if (hasTech(s, t.id)) return 1;
  const per = techCost(s, t);
  return Math.min(1, (techStage(s, t.id) * per + (civOf(s).progress[t.id] ?? 0)) / (TECH_STAGES * per));
}
export function canResearch(s: GameState, id: string): string | null {
  const t = techById(id);
  if (!t) return '없는 연구';
  if (hasTech(s, id)) return '이미 끝냈어요';
  const miss = t.needs.filter((n) => !hasTech(s, n));
  if (miss.length) return `먼저: ${miss.map((n) => techById(n)!.name).join(', ')}`;
  return null;
}
export function startResearch(s: GameState, id: string): GameState {
  if (canResearch(s, id) || techPayWhy(s, id)) return s;
  const t = techById(id)!;
  const p = techPrice(s, t);
  let ns = s;
  if (p.money || Object.keys(p.res).length) {
    const me = s.player.countryId;
    const stock = { ...s.economy.stock };
    for (const [r, v] of Object.entries(p.res)) stock[r as Res] -= v!;
    ns = { ...s, economy: { ...s.economy, stock }, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - p.money } } };
  }
  return withCiv(ns, (c) => {
    if (!c.paid?.includes(id)) c.paid = [...(c.paid ?? []), id];
    c.cur[t.line] = id;
  });
}

/** 목표까지 남은 연구(먼저 해야 하는 것부터, 목표가 마지막) */
export function techPath(s: GameState, goalId: string): Tech[] {
  const out: Tech[] = [];
  const seen = new Set<string>();
  const walk = (id: string) => {
    if (seen.has(id) || hasTech(s, id)) return;
    seen.add(id);
    const t = techById(id);
    if (!t) return;
    for (const n of t.needs) walk(n);
    out.push(t);
  };
  walk(goalId);
  return out;
}
export const techGoalOf = (s: GameState, line: 'mil' | 'soc') => {
  const id = civOf(s).goal?.[line];
  return id && !hasTech(s, id) ? techById(id) ?? null : null;
};
/** 목표를 찍거나(같은 걸 다시 찍으면 풂) 지움 */
export function setTechGoal(s: GameState, line: 'mil' | 'soc', id: string | null): GameState {
  return withCiv(s, (c) => {
    c.goal = { ...(c.goal ?? {}), [line]: id && c.goal?.[line] !== id ? id : null };
  });
}
/** 목표로 가는 길에서 지금 바로 연구할 수 있는 첫 걸음 */
export function goalNext(s: GameState, line: 'mil' | 'soc'): Tech | null {
  const g = techGoalOf(s, line);
  if (!g) return null;
  return techPath(s, g.id).find((t) => t.line === line && !canResearch(s, t.id)) ?? null;
}
/** 세계 판단마다: 연구 칸이 비었고 목표가 있으면 다음 걸음을 알아서 시작(값을 못 내면 기다림) */
export function techGoalTick(s: GameState): GameState {
  const c = civOf(s);
  if (!c.goal) return s;
  let ns = s;
  for (const line of ['mil', 'soc'] as const) {
    if (civOf(ns).cur[line] || !c.goal[line]) continue;
    const next = goalNext(ns, line);
    if (next) ns = startResearch(ns, next.id);
  }
  return ns;
}

/** 실제 1시간에 쌓이는 연구 점수(두 줄이 따로 같은 속도로) */
export function researchRate(s: GameState): number {
  return researchBreakdown(s).reduce((a, [, v]) => a + v, 0) * (chaos(s) ? 1 - GOV_CHAOS : 1);
}
export function researchBreakdown(s: GameState): Array<[string, number]> {
  const me = s.player.countryId;
  const c = civOf(s);
  const rows: Array<[string, number]> = [['기본', RESEARCH_BASE]];
  let pop = 0;
  let lab = 0;
  for (const [id, cc] of Object.entries(c.cities)) {
    if (s.world.owner[id] !== me) continue;
    pop += cc.pop;
    for (const d of cc.districts) if (d.id === 'lab' && d.doneMs <= s.worldMs) lab += RESEARCH_PER_LAB + RESEARCH_PER_LAB_ADJ * adjCount(id, d.tile, 'lab', cc);
  }
  rows.push(['도시 인구', pop * RESEARCH_PER_POP]);
  if (lab) rows.push(['🔬 연구소 구역', lab]);
  const pacts = activeAgreements(s).filter((a) => a.kind === 'science').length;
  if (pacts) rows.push(['🔬 연구 협력 협정', pacts * RESEARCH_PER_SCIENCE_PACT]);
  const tx = activeAgreements(s).filter((a) => a.kind === 'techx').length;
  if (tx) rows.push(['🧪 기술 교류 협정', tx * RESEARCH_PER_SCIENCE_PACT * 0.5]);
  const eff = effSum(s, 'research');
  if (eff) rows.push(['연구·체제·카드', eff]);
  const labB = facBonus(s, '국방과학연구소');
  if (labB) rows.push(['🧬 국방과학연구소', labB]);
  if (countryById(me).ability.effect.includes('연구 속도 +25%')) rows.push([`🌟 ${countryById(me).ability.name}`, 0.25]);
  const og = originEff(s, 'research');
  if (og) rows.push([`🎓 출신(${originOf(s)!.name})`, og]);
  const cr = cabResearch(s);
  if (cr) rows.push(['🔬 과학기술부', cr]);
  const ce = cityEffTotal(s).research;
  if (ce) rows.push(['🏙️ 도시 특성·실제 시설·군사 연구시설', ce]);
  const inst = instSum(s.world, me, 'lab') + instSum(s.world, me, 'univ');
  if (inst) rows.push(['🏛️ 도시 기관(연구소·대학)', inst]);
  rows.push(...lawRows(s, 'research'));
  return rows;
}

function eraOf(c: CivState): Era {
  let era: Era = 1;
  for (const e of [1, 2, 3] as Era[]) {
    const n = TECHS.filter((t) => t.era === e && c.done.includes(t.id)).length;
    if (n >= 4 && era === e) era = (e + 1) as Era;
  }
  return era;
}

function finishTech(ns: GameState, c: CivState, t: Tech): GameState {
  c.done.push(t.id);
  c.cur[t.line] = null;
  delete c.progress[t.id];
  if (c.stage) delete c.stage[t.id];
  if (c.paid) c.paid = c.paid.filter((x) => x !== t.id);
  const what = [t.units?.length ? `병과 ${t.units.join('·')}` : '', t.cards?.length ? `카드 ${t.cards.length}장` : '', t.districts?.length ? `구역 ${t.districts.map((d) => districtById(d).name).join('·')}` : '', t.agree?.length ? `협정 ${t.agree.map((a) => agreeById(a).name).join('·')}` : ''].filter(Boolean).join(' · ');
  clog(c, `${t.icon} ${t.name} 연구 완료${what ? ` → ${what}` : ''}`);
  const era = eraOf(c);
  if (era > c.era) {
    c.era = era;
    const pairs = { ...ns.world.pairs };
    const me = ns.player.countryId;
    for (const o of COUNTRIES) {
      if (o.id === me) continue;
      const k = pairKey(me, o.id);
      const p = pairs[k];
      if (p && isRival(me, o.id) && p.rel !== '전쟁') pairs[k] = { ...p, tension: Math.min(99, p.tension + ERA_TENSION) };
    }
    ns = worldEvent({ ...ns, world: { ...ns.world, pairs } }, `${ERAS[era].icon} ${countryById(me).name}, ${ERAS[era].name}에 들어섰어요. 맞수 나라들이 긴장해요.`);
    clog(c, `${ERAS[era].icon} ${ERAS[era].name}에 들어섰어요!`);
  }
  return ns;
}

/** 번뜩임: 해낸 일에 맞는 연구가 절반으로 */
export function eureka(s: GameState, ev: EurekaKey): GameState {
  const c0 = civOf(s);
  const hits = TECHS.filter((t) => {
    if (!t.eureka || c0.eureka.includes(t.id) || c0.done.includes(t.id)) return false;
    const k = t.eureka.key;
    if (k.kind !== ev.kind) return false;
    if (k.kind === 'train' && ev.kind === 'train') return k.name === ev.name && ev.stars >= k.stars;
    if (k.kind === 'mission' && ev.kind === 'mission') return k.name === ev.name;
    if (k.kind === 'talk' && ev.kind === 'talk') return !k.att || k.att === ev.att;
    if (k.kind === 'district' && ev.kind === 'district') return k.id === ev.id;
    if (k.kind === 'agree' && ev.kind === 'agree') return k.id === ev.id;
    if (k.kind === 'rank' && ev.kind === 'rank') return ev.at >= k.at;
    if (k.kind === 'army' && ev.kind === 'army') return ev.count >= k.count;
    return k.kind === 'island';
  });
  if (!hits.length) return s;
  return withCiv(s, (c) => {
    for (const t of hits) {
      c.eureka.push(t.id);
      clog(c, `💡 번뜩임! ${t.eureka!.text} → ${t.name} 연구가 절반으로`);
    }
  });
}

// ── 체제 · 정책 카드 ──

export function chaos(s: GameState): boolean {
  return civOf(s).chaosUntil > s.worldMs;
}
export function canSetGov(s: GameState, id: GovId): string | null {
  const c = civOf(s);
  if (c.gov === id) return '지금 체제예요';
  const g = govById(id);
  if (g.needs && !hasTech(s, g.needs)) return `${techById(g.needs)?.name ?? ''} 연구 뒤 고를 수 있어요`;
  if (c.gov && !hasTech(s, 's-charter')) return '국가 헌장 연구 뒤 바꿀 수 있어요';
  if (c.gov && s.nations[s.player.countryId].treasury < GOV_CHANGE_COST) return `나라 예산 ${GOV_CHANGE_COST.toLocaleString()} 필요`;
  return null;
}
export function setGov(s: GameState, id: GovId): GameState {
  if (canSetGov(s, id)) return s;
  const first = !civOf(s).gov;
  const me = s.player.countryId;
  const ns = first ? s : { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - GOV_CHANGE_COST } } };
  return withCiv(ns, (c) => {
    c.gov = id;
    c.cards = c.cards.slice(0, 8);
    if (!first) c.chaosUntil = s.worldMs + GOV_CHAOS_MS;
    clog(c, `${govById(id).icon} ${govById(id).name} 체제${first ? '를 골랐어요' : '로 바꿨어요(하루 동안 혼란: 생산 −20%)'}`);
  });
}
export function unlockedCards(s: GameState): string[] {
  const c = civOf(s);
  const set = new Set(START_CARDS);
  for (const id of c.done) for (const k of techById(id)?.cards ?? []) set.add(k);
  return CARDS.map((x) => x.id).filter((id) => set.has(id));
}
export function swapCost(s: GameState): number {
  return s.worldMs - civOf(s).lastSwapMs >= CARD_SWAP_FREE_MS ? 0 : CARD_SWAP_COST;
}
export function canPutCard(s: GameState, slot: number, cardId: string | null): string | null {
  const c = civOf(s);
  if (!c.gov) return '먼저 체제를 골라요';
  const slots = govSlots(govById(c.gov), s.player.rankIndex);
  if (slot < 0 || slot >= slots.length) return '아직 없는 칸(호칭이 오르면 늘어요)';
  if (cardId === null) return null;
  const card = cardById(cardId);
  if (!card || !unlockedCards(s).includes(cardId)) return '아직 못 쓰는 카드';
  if (slots[slot] !== '자유' && slots[slot] !== card.kind) return `${slots[slot]} 칸에는 ${slots[slot]} 카드만`;
  if (c.cards.includes(cardId) && c.cards[slot] !== cardId) return '이미 끼운 카드';
  const cost = c.cards[slot] ? swapCost(s) : 0;
  if (s.nations[s.player.countryId].treasury < cost) return `바꾸기 비용 ${cost.toLocaleString()} 필요`;
  return null;
}
export function putCard(s: GameState, slot: number, cardId: string | null): GameState {
  if (canPutCard(s, slot, cardId)) return s;
  const c0 = civOf(s);
  const replacing = !!c0.cards[slot];
  const cost = replacing ? swapCost(s) : 0;
  const me = s.player.countryId;
  const ns = cost ? { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - cost } } } : s;
  return withCiv(ns, (c) => {
    while (c.cards.length <= slot) c.cards.push(null);
    c.cards[slot] = cardId;
    if (replacing) c.lastSwapMs = s.worldMs;
  });
}

// ── 외교: 호감 · 협정 · 불만 ──

export function activeAgreements(s: GameState, who?: string): Agreement[] {
  return civOf(s).agreements.filter((a) => a.untilMs > s.worldMs && (!who || a.who === who));
}
/** 그 나라이 나를 얼마나 좋아하는지와 이유 */
export function favorReasons(s: GameState, id: string): Array<[string, number]> {
  const me = s.player.countryId;
  const c = civOf(s);
  const rows: Array<[string, number]> = [];
  const rel = relationOf(s.world, me, id);
  const relV = { 연합: 25, 휴전: -10, 전쟁: -50, 중립: 0 }[rel];
  if (relV) rows.push([rel === '연합' ? '연합국' : rel === '전쟁' ? '전쟁 중' : '휴전 중', relV]);
  if (sameBloc(me, id)) rows.push(['같은 협약', 8]);
  if (isArchRival(me, id)) rows.push([`숙적(${archWhy(me, id)})`, -15]);
  else if (isRival(me, id)) rows.push(['맞수', -10]);
  if (countryById(me).faith === countryById(id).faith) rows.push(['같은 신앙', 5]);
  if (c.gov) {
    if (c.aiGov[id] === c.gov) rows.push([`같은 체제(${govById(c.gov).name})`, 5]);
    else rows.push(['다른 체제', -3]);
  }
  for (const a of activeAgreements(s, id)) rows.push([`${agreeById(a.kind).icon} ${agreeById(a.kind).name} 협정`, AGREE_FAVOR[a.kind]]);
  const emb = embassyFavor(s, id);
  if (emb) rows.push(['🏢 대사관', emb]);
  const eff = effSum(s, 'favor');
  if (eff) rows.push(['연구·카드', eff]);
  for (const n of c.notes[id] ?? []) if (Math.round(n.v)) rows.push([n.text, Math.round(n.v)]);
  const g = c.grievance[id] ?? 0;
  if (g >= 1) rows.push(['😠 불만 장부', -Math.round(g)]);
  const sf = Math.round(splitFavor(s));
  if (sf) rows.push([`🌐 외교 예산 ${splitOf(s).dip}%`, sf]);
  const of = Math.round(originEff(s, 'favor') + (countryById(me).faith === countryById(id).faith ? originEff(s, 'favorFaith') : -originEff(s, 'favorFaith') / 3));
  if (of) rows.push([`🎓 출신(${originOf(s)!.name})`, of]);
  const cf = Math.round(cabFavor(s));
  if (cf) rows.push(['🌐 외교부', cf]);
  rows.push(...lawRows(s, 'favor'));
  return rows;
}
export function favorOf(s: GameState, id: string): number {
  return Math.max(-100, Math.min(100, Math.round(favorReasons(s, id).reduce((a, [, v]) => a + v, 0))));
}
export function favorName(v: number): { name: string; icon: string } {
  if (v >= 50) return { name: '아주 좋아함', icon: '😍' };
  if (v >= 20) return { name: '좋아함', icon: '🙂' };
  if (v > -20) return { name: '보통', icon: '😐' };
  if (v > -50) return { name: '싫어함', icon: '😒' };
  return { name: '아주 싫어함', icon: '😡' };
}
/** 대화 결과·회의 투표처럼 쌓이는 호감 이유(시간이 지나면 줄어듦) */
export function addFavorNote(s: GameState, id: string, text: string, v: number): GameState {
  if (!id || id === s.player.countryId) return s;
  return withCiv(s, (c) => {
    const list = (c.notes[id] ??= []);
    const same = list.find((n) => n.text === text);
    if (same) same.v = Math.max(-60, Math.min(60, same.v + v));
    else list.unshift({ text, v, t: s.worldMs });
    if (list.length > 6) list.length = 6;
  });
}
/** 불만 장부: 맞은 나라 + 이웃 나라도 같이 */
export function addGrievance(s: GameState, id: string, v: number, why: string): GameState {
  const me = s.player.countryId;
  return withCiv(s, (c) => {
    c.grievance[id] = (c.grievance[id] ?? 0) + v;
    for (const o of COUNTRIES) {
      if (o.id === id || o.id === me) continue;
      if (sameBloc(o.id, id) || countryById(o.id).continent === countryById(id).continent) c.grievance[o.id] = (c.grievance[o.id] ?? 0) + v * GRIEVANCE.neighbor;
    }
    clog(c, `😠 ${why} → ${countryById(id).name} 불만 +${Math.round(v)} (이웃 나라도 기억해요)`);
  });
}
/** 내가 선전포고했을 때(대화·지도자 명령 모두): 기습·협정 깨기·성지 휴전 어기기는 오래 남음 */
export function onPlayerWar(before: GameState, after: GameState, id: string): GameState {
  const favor = favorOf(before, id);
  const pacts = activeAgreements(before, id);
  let s = after;
  let v = GRIEVANCE.war;
  const why: string[] = ['선전포고'];
  if (favor > 0 || pacts.length) {
    v = GRIEVANCE.surprise;
    why[0] = '기습 침공';
  }
  if (pacts.length) {
    v += GRIEVANCE.brokeAgree;
    why.push('협정 깨기');
  }
  if (civOf(before).council.active.some((a) => a.agenda === 'truce' && a.untilMs > before.worldMs)) {
    v += GRIEVANCE.holy;
    why.push('성지 휴전 어김');
  }
  s = addGrievance(s, id, v, why.join(' · '));
  if (pacts.length) s = withCiv(s, (c) => void (c.agreements = c.agreements.filter((a) => a.who !== id)));
  return s;
}

export function canAgree(s: GameState, id: string, kind: AgreeId): string | null {
  const me = s.player.countryId;
  const a = agreeById(kind);
  const tech = TECHS.find((t) => t.agree?.includes(kind));
  if (tech && !hasTech(s, tech.id)) return `${tech.name} 연구 필요`;
  if (id === me || !isAlive(s.world, id)) return '할 수 없는 나라';
  if (relationOf(s.world, me, id) === '전쟁') return '전쟁 중이에요';
  if (activeAgreements(s, id).some((x) => x.kind === kind)) return '이미 맺었어요';
  if (favorOf(s, id) < a.favorNeed) return `호감 ${a.favorNeed} 이상이어야 받아 줘요`;
  if (s.nations[me].treasury < a.cost) return `나라 예산 ${a.cost.toLocaleString()} 필요`;
  return null;
}
export function makeAgreement(s: GameState, id: string, kind: AgreeId): GameState {
  if (canAgree(s, id, kind)) return s;
  const me = s.player.countryId;
  const a = agreeById(kind);
  let ns: GameState = { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - a.cost } } };
  ns = withCiv(ns, (c) => {
    c.agreements = c.agreements.filter((x) => x.untilMs > s.worldMs);
    c.agreements.push({ id: c.nextId++, who: id, kind, untilMs: s.worldMs + a.hours * H });
    clog(c, `${a.icon} ${countryById(id).name}와 ${a.name} 협정(${a.hours}시간)`);
  });
  ns = worldEvent(ns, `${a.icon} ${countryById(me).name}·${countryById(id).name}, ${a.name} 협정을 맺었어요.`);
  return eureka(ns, { kind: 'agree', id: kind });
}
/** 그 나라와 무역할 때 이득(항로 개방 + 체제·카드 − 회의 금수) */
export function tradeEdge(s: GameState, id: string): number {
  const route = activeAgreements(s, id).some((a) => a.kind === 'route') ? 0.1 : 0;
  return Math.max(-0.3, Math.min(0.3, route + effSum(s, 'trade')));
}
export function extraContracts(s: GameState): number {
  return Math.round(effSum(s, 'contracts'));
}
/** 협정 중엔 긴장이 오르지 않는 나라 */
export function calmWith(s: GameState, id: string): boolean {
  return activeAgreements(s, id).some((a) => a.kind === 'nonagg' || a.kind === 'defense');
}
export function defenseMult(s: GameState): number {
  return 1 + 0.05 * Math.min(3, activeAgreements(s).filter((a) => a.kind === 'defense').length);
}

// ── 분쟁 지역 영향력 ──

export function islandLeader(s: GameState, island: string): { id: string | null; v: number } {
  const inf = civOf(s).influence[island] ?? {};
  let best: string | null = null;
  let v = 0;
  for (const [id, x] of Object.entries(inf)) if (x > v) [best, v] = [id, x];
  return { id: v >= ISLAND_LEAD_MIN ? best : null, v };
}
export function myIslands(s: GameState): string[] {
  return PIONEER_ISLANDS.filter((p) => islandLeader(s, p.id).id === s.player.countryId).map((p) => p.id);
}
/** 영향력 쌓이는 배율. 섬을 넘기면 그 섬을 실제로 다투는 나라일 때 덤(+20%) */
export function influenceMult(s: GameState, island?: string): number {
  return 1 + effSum(s, 'influence') + (hasTech(s, 's-envoy') ? 0.2 : 0) + (island && claimsIsland(island, s.player.countryId) ? CLAIM_INFLUENCE : 0);
}
export function canEnvoy(s: GameState, island: string): string | null {
  if (!PIONEER_ISLANDS.some((p) => p.id === island)) return '없는 섬';
  if (s.worldMs < civOf(s).envoyReadyMs) return '사절이 돌아오는 중';
  if (s.nations[s.player.countryId].treasury < ENVOY_COST) return `나라 예산 ${ENVOY_COST.toLocaleString()} 필요`;
  return null;
}
function addInfluence(c: CivState, island: string, who: string, v: number) {
  const m = (c.influence[island] ??= {});
  m[who] = Math.max(0, Math.min(INFLUENCE_MAX, (m[who] ?? 0) + v));
}
/** 11-28 분쟁 지역 사건 결과: 영향력 더하기·빼기(0~최대) */
export function addIslandInfluence(s: GameState, island: string, who: string, v: number): GameState {
  return withCiv(s, (c) => addInfluence(c, island, who, v));
}
export function sendEnvoy(s: GameState, island: string): GameState {
  if (canEnvoy(s, island)) return s;
  const me = s.player.countryId;
  const before = myIslands(s).length;
  let ns: GameState = { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - ENVOY_COST } } };
  ns = withCiv(ns, (c) => {
    addInfluence(c, island, me, ENVOY_INFLUENCE * influenceMult(s, island));
    c.envoyReadyMs = s.worldMs + ENVOY_COOLDOWN_MS;
    clog(c, `🕊️ ${PIONEER_ISLANDS.find((p) => p.id === island)!.name}에 사절 → 영향력 +${Math.round(ENVOY_INFLUENCE * influenceMult(s, island))}`);
  });
  return myIslands(ns).length > before ? eureka(ns, { kind: 'island' }) : ns;
}
/** 섬 부탁(주기마다 바뀜): 자원 몇 개 보내기 */
export function islandRequest(s: GameState, island: string): { res: Res; qty: number; period: number; done: boolean } {
  const i = PIONEER_ISLANDS.findIndex((p) => p.id === island);
  const period = Math.floor(s.worldMs / ISLAND_REQUEST_MS);
  const rng = new Rng((period * 977 + i * 131 + 7) >>> 0);
  const res = rng.pick([...RESOURCES]);
  const qty = 3 + Math.floor(rng.next() * 6);
  return { res, qty, period, done: civOf(s).reqDone[island] === period };
}
export function canFulfill(s: GameState, island: string): string | null {
  const r = islandRequest(s, island);
  if (r.done) return '이번 부탁은 들어줬어요';
  if (s.economy.stock[r.res] < r.qty) return `${r.res} ${r.qty}개 필요`;
  return null;
}
export function fulfillRequest(s: GameState, island: string): GameState {
  if (canFulfill(s, island)) return s;
  const r = islandRequest(s, island);
  const me = s.player.countryId;
  const before = myIslands(s).length;
  const ns = withCiv({ ...s, economy: { ...s.economy, stock: { ...s.economy.stock, [r.res]: s.economy.stock[r.res] - r.qty } } }, (c) => {
    c.reqDone[island] = r.period;
    addInfluence(c, island, me, ISLAND_REQUEST_INFLUENCE * influenceMult(s, island));
    clog(c, `🏝️ ${PIONEER_ISLANDS.find((p) => p.id === island)!.name} 부탁(${r.res} ${r.qty}개) 들어줌 → 영향력 +${Math.round(ISLAND_REQUEST_INFLUENCE * influenceMult(s, island))}`);
  });
  return myIslands(ns).length > before ? eureka(ns, { kind: 'island' }) : ns;
}

// ── 국제 회의 ──

export function councilVotes(s: GameState, id: string): number {
  const c = civOf(s);
  const led = PIONEER_ISLANDS.filter((p) => islandLeader(s, p.id).id === id).length;
  const gov = id === s.player.countryId ? Math.round(effSum(s, 'votes')) : c.aiGov[id] === 'sanctum' ? 1 : 0;
  return 1 + led + gov + (isP5(s, id) ? 1 : 0);
}
export function voteCouncil(s: GameState, yes: boolean): GameState {
  const o = civOf(s).council.open;
  if (!o || o.vote !== null) return s;
  return withCiv(s, (c) => {
    c.council.open!.vote = yes;
  });
}
export function setCouncilOn(s: GameState, on: boolean): GameState {
  return withCiv(s, (c) => {
    c.council.on = on;
    if (!on) c.council.open = null;
    else c.council.nextMs = Math.max(c.council.nextMs, s.worldMs + 60e3);
  });
}
/** 부관이 대신 고르는 표(체제 성향대로) */
function aideVote(c: CivState, a: AgendaId): boolean {
  const g = c.gov ?? 'assembly';
  if (a === 'embargo') return g === 'navy';
  if (a === 'sanction') return g === 'navy' || g === 'sanctum';
  return g !== 'navy' || a === 'science';
}
function aiVote(s: GameState, id: string, o: CouncilOpen, rng: Rng): boolean {
  const me = s.player.countryId;
  const p = s.world.personalities[id];
  if (o.agenda === 'sanction' && o.target) {
    if (id === o.target) return false;
    const r = relationOf(s.world, id, o.target);
    if (r === '전쟁') return true;
    if (r === '연합') return false;
    return rng.chance(0.35);
  }
  // 11-28 로비한 나라는 내 표를 따라옴
  if (o.vote !== null && o.lobbied?.includes(id)) return o.vote;
  // 나를 좋아하면 내 표를 따라가는 편
  if (o.vote !== null && favorOf(s, id) >= 30 && rng.chance(0.6)) return o.vote;
  const base: Record<AgendaId, number> = { embargo: 0.35, sanction: 0.4, truce: 0.55, science: 0.6, islands: 0.5 };
  const lean = p === '공격형' ? (o.agenda === 'truce' ? -0.25 : 0.05) : p === '경제형' ? (o.agenda === 'embargo' ? -0.2 : 0.05) : 0;
  return rng.chance(base[o.agenda] + lean + (id === me ? 0 : 0));
}
function openCouncil(s: GameState, c: CivState) {
  const rng = new Rng((Math.floor(s.worldMs / COUNCIL_EVERY_MS) * 2654435761 + s.world.seed) >>> 0);
  const a = rng.pick(AGENDAS);
  let target: string | undefined;
  if (a.id === 'sanction') {
    // 가장 많이 싸우는(전쟁이 많은) 나라을 제재 대상으로
    const alive = COUNTRIES.map((x) => x.id).filter((id) => isAlive(s.world, id));
    const wars = (id: string) => alive.filter((o) => o !== id && relationOf(s.world, id, o) === '전쟁').length;
    target = [...alive].sort((x, y) => wars(y) - wars(x) || (rng.next() < 0.5 ? -1 : 1))[0];
  }
  c.council.open = { id: c.nextId++, agenda: a.id, target, untilMs: s.worldMs + COUNCIL_ANSWER_MS, vote: null };
  c.council.nextMs = s.worldMs + COUNCIL_EVERY_MS;
  clog(c, `🏛️ 국제 회의 안건: ${a.icon} ${a.name}${target ? `(${countryById(target).name})` : ''} — ${COUNCIL_ANSWER_MS / H}시간 안에 투표`);
}
function closeCouncil(s: GameState, c: CivState): GameState {
  const o = c.council.open!;
  const me = s.player.countryId;
  if (o.vote === null) {
    o.vote = aideVote(c, o.agenda);
    clog(c, `부관이 체제 성향대로 ${o.vote ? '찬성' : '반대'}표를 던졌어요.`);
  }
  const rng = new Rng((o.id * 7919 + s.world.seed) >>> 0);
  let yes = 0;
  let no = 0;
  const tmp: GameState = { ...s, civ: c };
  // 11-28 안보리 거부권: 상임이사국이 반대하면 제재·수출 금지는 막힘
  let veto: string | null = null;
  for (const x of COUNTRIES) {
    if (!isAlive(s.world, x.id)) continue;
    const v = councilVotes(tmp, x.id);
    const say = x.id === me ? o.vote : aiVote(tmp, x.id, o, rng);
    if (say) yes += v;
    else {
      no += v;
      if (!veto && isP5(s, x.id) && (o.agenda === 'sanction' || o.agenda === 'embargo') && (x.id === me || x.id === o.target || (o.target && relationOf(s.world, x.id, o.target) === '연합'))) veto = x.id;
    }
  }
  const a = agendaById(o.agenda);
  const pass = yes > no && !veto;
  c.council.open = null;
  c.council.last = `${a.icon} ${a.name}${o.target ? `(${countryById(o.target).name})` : ''}: 찬성 ${yes} · 반대 ${no} → ${pass ? '통과' : veto ? `${countryById(veto).name} 거부권으로 부결` : '부결'} (내 표: ${o.vote ? '찬성' : '반대'})`;
  clog(c, `🏛️ ${c.council.last}`);
  let ns: GameState = { ...s, civ: c };
  if (pass) {
    c.council.active = c.council.active.filter((x) => x.untilMs > s.worldMs);
    c.council.active.push({ agenda: o.agenda, target: o.target, untilMs: s.worldMs + COUNCIL_EFFECT_MS });
    if (o.agenda === 'truce') {
      const pairs = { ...s.world.pairs };
      for (const [k, p] of Object.entries(pairs)) pairs[k] = { ...p, tension: Math.max(0, p.tension - 15) };
      ns = { ...ns, world: { ...ns.world, pairs } };
    }
  }
  // 제재 대상은 찬성한 나를 미워하고, 반대해 주면 고마워함
  if (o.agenda === 'sanction' && o.target && o.target !== me) {
    const n = c.notes[o.target] ?? (c.notes[o.target] = []);
    n.unshift({ text: o.vote ? '회의에서 제재에 찬성함' : '회의에서 제재를 막아 줌', v: o.vote ? -15 : 15, t: s.worldMs });
    if (n.length > 6) n.length = 6;
  }
  return worldEvent(ns, `🏛️ 국제 회의 ${c.council.last}`);
}
// ── 11-28 국제 회의 안건 올리기 · 로비 ──
export const PROPOSE_COST = 3000;
export const PROPOSE_WAIT_MS = 24 * H;
export const LOBBY_MAX = 3;
/** 로비 비용: 그 나라 표 1장마다 */
export const LOBBY_PER_VOTE = 1200;
const treasuryOf = (s: GameState) => s.nations[s.player.countryId]?.treasury ?? 0;
const payMe = (s: GameState, v: number): GameState => {
  const me = s.player.countryId;
  return { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - v } } };
};
export function canPropose(s: GameState, agenda: AgendaId, target?: string): string | null {
  const c = civOf(s).council;
  if (!c.on) return '국제 회의가 꺼져 있어요';
  if (c.open) return '지금 열린 안건이 끝나야 해요';
  if (s.worldMs < (c.proposeMs ?? 0)) return `${Math.ceil(((c.proposeMs ?? 0) - s.worldMs) / H)}시간 뒤에 다시 올릴 수 있어요`;
  const a = agendaById(agenda);
  if (a.target && (!target || target === s.player.countryId || !isAlive(s.world, target))) return '제재할 나라를 골라요';
  if (treasuryOf(s) < PROPOSE_COST) return `나라 예산 ${PROPOSE_COST.toLocaleString('ko-KR')} 필요`;
  return null;
}
export function proposeCouncil(s: GameState, agenda: AgendaId, target?: string): GameState {
  if (canPropose(s, agenda, target)) return s;
  const a = agendaById(agenda);
  return withCiv(payMe(s, PROPOSE_COST), (c) => {
    const untilMs = s.worldMs + COUNCIL_ANSWER_MS;
    c.council.open = { id: c.nextId++, agenda, target: a.target ? target : undefined, untilMs, vote: true, mine: true, lobbied: [] };
    c.council.proposeMs = s.worldMs + PROPOSE_WAIT_MS;
    c.council.nextMs = Math.max(c.council.nextMs, untilMs + 60e3);
    clog(c, `🏛️ 우리가 안건을 올렸어요: ${a.icon} ${a.name}${a.target && target ? `(${countryById(target).name})` : ''} — 찬성표를 던졌어요`);
  });
}
export const lobbyCost = (s: GameState, id: string) => councilVotes(s, id) * LOBBY_PER_VOTE;
export function canLobby(s: GameState, id: string): string | null {
  const o = civOf(s).council.open;
  const me = s.player.countryId;
  if (!o) return '열린 안건이 없어요';
  if (o.vote === null) return '먼저 표를 던져요';
  if (id === me || !isAlive(s.world, id)) return '고를 수 없는 나라';
  if (id === o.target) return '안건 대상 나라는 설득할 수 없어요';
  if (relationOf(s.world, me, id) === '전쟁') return '전쟁 중인 나라';
  if ((o.lobbied ?? []).includes(id)) return '이미 설득했어요';
  if ((o.lobbied ?? []).length >= LOBBY_MAX) return `한 회의에 ${LOBBY_MAX}곳까지`;
  if (treasuryOf(s) < lobbyCost(s, id)) return `나라 예산 ${lobbyCost(s, id).toLocaleString('ko-KR')} 필요`;
  return null;
}
export function lobby(s: GameState, id: string): GameState {
  if (canLobby(s, id)) return s;
  const cost = lobbyCost(s, id);
  return withCiv(payMe(s, cost), (c) => {
    c.council.open!.lobbied = [...(c.council.open!.lobbied ?? []), id];
    clog(c, `🤝 ${countryById(id).name}에 로비: 우리 표를 따라와요(−${cost.toLocaleString('ko-KR')})`);
  });
}
/** 지금 표를 세면(로비·내 표 반영, AI 표는 어림: 확률 50% 넘으면 찬성) */
export function councilTally(s: GameState): { yes: number; no: number; sure: number } | null {
  const o = civOf(s).council.open;
  if (!o) return null;
  const me = s.player.countryId;
  let yes = 0;
  let no = 0;
  let sure = 0;
  for (const x of COUNTRIES) {
    if (!isAlive(s.world, x.id)) continue;
    const v = councilVotes(s, x.id);
    if (x.id === me) {
      if (o.vote === null) continue;
      if (o.vote) yes += v;
      else no += v;
      sure += v;
    } else if (o.vote !== null && o.lobbied?.includes(x.id)) {
      if (o.vote) yes += v;
      else no += v;
      sure += v;
    }
  }
  return { yes, no, sure };
}

/** 회의 제재 중인 나라의 나라 예산 배율 */
export function sanctionMult(s: GameState, id: string): number {
  return civOf(s).council.active.some((a) => a.agenda === 'sanction' && a.target === id && a.untilMs > s.worldMs) ? 0.8 : 1;
}

// ── 도시 구역 · 민심 · 인구 ──

/** 도시 화면 칸(11/24부터 도시마다 따로, 예전의 약 4.5배) */
export function cityTiles(cityId: string): CityTile[] {
  return cityMap(cityId).tiles;
}
export type Terrain = '평지' | '산' | '유적' | '바닷가';
const hash = (q: number, r: number) => {
  let h = (q * 374761393 + r * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const citySeed = (id: string) => [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 3);
/** 옆 칸이 바다인지: 도시 칸도 이웃 땅도 아닌 칸(대한민국 도시는 실제 바다) */
function seaNear(place: string, q: number, r: number): boolean {
  if (!isCoastalCity(place)) return false;
  return isSeaCell(cityMap(place), q, r);
}
/** 바닷가 칸: 실제로 바다에 닿은 도시의 가장자리 칸 */
export function isCoast(cityId: string, q: number, r: number): boolean {
  return seaAround(cityId, q, r) > 0;
}
export function seaAround(cityId: string, q: number, r: number): number {
  if (!cityMap(cityId).at.has(hexKey(q, r))) return 0;
  return HEX_DIRS.filter((d) => seaNear(cityId, q + d.q, r + d.r)).length;
}
/** 칸 지형(정해진 규칙이라 늘 같음): 바닷가 · 산 15% · 유적 5% · 나머지 평지. 이웃 칸끼리 조금 닮게(산줄기) */
export function terrainOf(cityId: string, q: number, r: number): Terrain {
  if (isCoast(cityId, q, r)) return '바닷가';
  const sd = citySeed(cityId);
  const at = (a: number, b: number) => hash(a * 3 + sd, b * 5 - sd);
  let h = at(q, r) * 2;
  for (const d of HEX_DIRS) h += at(q + d.q, r + d.r) * 0.5;
  h /= 5;
  // 고르게 섞은 값은 가운데로 몰리므로 끝쪽을 산·유적으로
  if (q === 0 && r === 0) return '평지';
  return h > 0.65 ? '산' : at(r, q) < 0.04 ? '유적' : '평지';
}
const parse = (k: string) => k.split(',').map(Number) as [number, number];

export function cityCiv(s: GameState, cityId: string): CityCiv {
  return civOf(s).cities[cityId] ?? defaultCity(s, cityById(cityId));
}
function defaultCity(s: GameState, c: City): CityCiv {
  const home = homeOf(s.world, c.id) === s.player.countryId;
  return { loyalty: home ? 70 : 50, pop: c.size - 1, grow: 0, districts: [] };
}
export function districtSlots(s: GameState, cityId: string): number {
  return DISTRICT_SLOTS[cityById(cityId).size] + (hasTech(s, 's-federal') ? 1 : 0);
}
export function districtUnlocked(s: GameState, id: DistrictId): boolean {
  const d = districtById(id);
  if (d.tech) return hasTech(s, d.tech);
  return !!d.free || TECHS.some((t) => t.districts?.includes(id) && hasTech(s, t.id));
}
export function canDistrict(s: GameState, cityId: string, tile: string, id: DistrictId): string | null {
  const d = districtById(id);
  const tech = d.tech ? techById(d.tech) : TECHS.find((t) => t.districts?.includes(id));
  if (!districtUnlocked(s, id)) return `${tech?.name ?? '연구'} 연구 필요`;
  if (s.world.owner[cityId] !== s.player.countryId) return '우리 도시가 아니에요';
  if ((id === 'harbor' || d.coastal) && !isCoastalCity(cityId)) return '바다에 닿지 않은 도시예요';
  const cc = cityCiv(s, cityId);
  if (cc.districts.length >= districtSlots(s, cityId)) return `이 도시는 구역 ${districtSlots(s, cityId)}개까지`;
  const t = cityTiles(cityId).find((x) => hexKey(x.q, x.r) === tile);
  if (!t) return '이 도시 칸이 아니에요';
  if (t.center) return '도심 칸에는 못 지어요';
  if (cc.districts.some((x) => x.tile === tile)) return '이미 구역이 있어요';
  if ((cc.mines ?? []).some((x) => x.tile === tile)) return '채굴장이 있는 칸이에요';
  if (markAt(cityId, tile)) return `${markAt(cityId, tile)!.name} 자리예요`;
  if (cc.districts.some((x) => x.id === id) && id !== 'housing' && id !== 'industry') return `${d.name}은 도시마다 1개`;
  const ter = terrainOf(cityId, t.q, t.r);
  if (d.where === '바닷가 칸' && ter !== '바닷가') return '바닷가 칸에만 지어요';
  if (d.where === '평지 칸' && ter !== '평지') return '평지 칸에만 지어요';
  if (d.where === '평지·바닷가 칸' && ter !== '평지' && ter !== '바닷가') return '산·유적 칸에는 못 지어요';
  const me = s.player.countryId;
  if (s.nations[me].treasury < d.cost) return `나라 예산 ${d.cost.toLocaleString()} 필요`;
  for (const [r, v] of Object.entries(d.res)) if (s.economy.stock[r as Res] < v!) return `${r} ${v}개 필요`;
  return null;
}
export function districtHours(s: GameState, id: DistrictId): number {
  return districtById(id).hours * Math.max(0.4, 1 - effSum(s, 'district') - originEff(s, 'district'));
}
export function buildDistrict(s: GameState, cityId: string, tile: string, id: DistrictId): GameState {
  if (canDistrict(s, cityId, tile, id)) return s;
  const d = districtById(id);
  const me = s.player.countryId;
  const stock = { ...s.economy.stock };
  for (const [r, v] of Object.entries(d.res)) stock[r as Res] -= v!;
  const ns: GameState = { ...s, economy: { ...s.economy, stock }, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - d.cost } } };
  return withCiv(ns, (c) => {
    const cc = (c.cities[cityId] ??= defaultCity(s, cityById(cityId)));
    cc.districts.push({ id, tile, doneMs: s.worldMs + districtHours(s, id) * H });
    clog(c, `${d.icon} ${cityById(cityId).name}에 ${d.name} 공사 시작(${Math.round(districtHours(s, id) * 10) / 10}시간)`);
  });
}
// ── 지도 칸 매장지 · 채굴장(자원 3안) ──

/** 채굴장 1곳이 실제 1시간에 캐는 양 */
export const MINE_PER_HOUR = 1;
export const MINE_COST = 1500;
export const MINE_RES: Partial<Record<Res, number>> = { 강철: 2 };
export const MINE_HOURS = 2;
const MINE_COUNT: Record<number, number> = { 2: 3, 3: 4, 4: 5 };
const FALLBACK_DEPOSITS: Res[] = ['강철', '구리', '석유', '알루미늄'];
const depositCache = new Map<string, Array<{ tile: string; res: Res }>>();
/** 도시 칸 위 매장지(정해진 규칙이라 늘 같음). 도시에서 나는 자원이 먼저, 없으면 흔한 자원 */
export function deposits(cityId: string): Array<{ tile: string; res: Res }> {
  const hit = depositCache.get(cityId);
  if (hit) return hit;
  const city = cityById(cityId);
  const n = MINE_COUNT[city.size] ?? 1;
  const own = Object.keys(CITY_RES[city.name] ?? {}) as Res[];
  const cand = cityTiles(cityId)
    .filter((t) => !t.center && !markAt(cityId, hexKey(t.q, t.r)) && hexDist0(t) >= 2)
    .map((t) => ({ t, h: hash(t.q * 7 + 3, t.r * 13 + 5) + (terrainOf(cityId, t.q, t.r) === '산' ? -0.3 : 0) + (terrainOf(cityId, t.q, t.r) === '바닷가' ? 0.4 : 0) }))
    .sort((a, b) => a.h - b.h)
    .slice(0, n);
  const out = cand.map(({ t }, i) => ({
    tile: hexKey(t.q, t.r),
    res: own[i] ?? FALLBACK_DEPOSITS[Math.floor(hash(t.q, t.r * 3) * FALLBACK_DEPOSITS.length)],
  }));
  depositCache.set(cityId, out);
  return out;
}
export function depositAt(cityId: string, tile: string): Res | null {
  return deposits(cityId).find((d) => d.tile === tile)?.res ?? null;
}
export function canMine(s: GameState, cityId: string, tile: string): string | null {
  if (s.world.owner[cityId] !== s.player.countryId) return '우리 도시가 아니에요';
  if (!depositAt(cityId, tile)) return '매장지가 아니에요';
  const cc = cityCiv(s, cityId);
  if ((cc.mines ?? []).some((m) => m.tile === tile)) return '이미 채굴장이 있어요';
  if (cc.districts.some((d) => d.tile === tile)) return '구역이 있는 칸이에요';
  if (s.nations[s.player.countryId].treasury < MINE_COST) return `나라 예산 ${MINE_COST.toLocaleString()} 필요`;
  for (const [r, v] of Object.entries(MINE_RES)) if (s.economy.stock[r as Res] < v!) return `${r} ${v}개 필요`;
  return null;
}
export function buildMine(s: GameState, cityId: string, tile: string): GameState {
  if (canMine(s, cityId, tile)) return s;
  const res = depositAt(cityId, tile)!;
  const me = s.player.countryId;
  const stock = { ...s.economy.stock };
  for (const [r, v] of Object.entries(MINE_RES)) stock[r as Res] -= v!;
  const ns: GameState = { ...s, economy: { ...s.economy, stock }, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - MINE_COST } } };
  return withCiv(ns, (c) => {
    const cc = (c.cities[cityId] ??= defaultCity(s, cityById(cityId)));
    cc.mines = [...(cc.mines ?? []), { tile, res, doneMs: s.worldMs + MINE_HOURS * H }];
    clog(c, `⛏️ ${cityById(cityId).name} ${res} 채굴장 공사 시작(${MINE_HOURS}시간)`);
  });
}
/** 내 채굴장이 실제 1시간에 캐는 자원(다 지은 것만) */
export function minePerHour(s: GameState): Partial<Record<Res, number>> {
  const me = s.player.countryId;
  const out: Partial<Record<Res, number>> = {};
  for (const city of CITIES) {
    if (s.world.owner[city.id] !== me) continue;
    const cc = civOf(s).cities[city.id];
    for (const m of cc?.mines ?? []) if (m.doneMs <= s.worldMs) out[m.res] = (out[m.res] ?? 0) + MINE_PER_HOUR * (homeOf(s.world, city.id) === me ? 1 : isPuppet(s.world, city.id) ? 0 : OCCUPIED_RES) * loyaltyMult(cc!.loyalty);
  }
  return out;
}
/** 가공 자원(복합소재·특수강·정밀부품)을 만들고 있는지. 없으면 켜짐 */
export function processOn(e: GameState['economy'], r: Res): boolean {
  if (r === '복합소재') return e.composite !== false;
  return e.process?.[r] !== false;
}
/** 가공 자원 하나: 다 지은 공업 구역 수 × 시간당(꺼 두면 0) */
export function processPerHour(s: GameState, r: Res): number {
  return processOn(s.economy, r) ? builtDistricts(s).filter((x) => x.d.id === 'industry').length * COMPOSITE_PER_INDUSTRY : 0;
}
/** 복합소재: 다 지은 공업 구역 수 × 시간당 */
export const compositePerHour = (s: GameState) => processPerHour(s, '복합소재');

/** 이웃 보너스 개수 */
export function adjCount(cityId: string, tile: string, id: DistrictId, cc: CityCiv): number {
  const [q, r] = parse(tile);
  const near = HEX_DIRS.map((d) => ({ q: q + d.q, r: r + d.r }));
  const distAt = (k: string) => cc.districts.find((x) => x.tile === k)?.id;
  const m = cityMap(cityId);
  const onLand = (h: { q: number; r: number }) => m.at.has(hexKey(h.q, h.r));
  const is = (h: { q: number; r: number }, ...ids: DistrictId[]) => ids.includes(distAt(hexKey(h.q, h.r)) as DistrictId);
  const sea = (h: { q: number; r: number }) => seaNear(cityId, h.q, h.r);
  switch (id) {
    case 'harbor':
      return near.filter(sea).length;
    case 'lab':
      return near.filter((h) => onLand(h) && ['산', '유적'].includes(terrainOf(cityId, h.q, h.r))).length;
    case 'industry':
      return near.filter((h) => onLand(h) && (distAt(hexKey(h.q, h.r)) === 'industry' || terrainOf(cityId, h.q, h.r) === '산')).length;
    case 'airfield':
      return near.filter((h) => distAt(hexKey(h.q, h.r)) === 'industry').length;
    case 'housing':
      return near.filter((h) => sea(h) || distAt(hexKey(h.q, h.r)) === 'housing').length;
    case 'adl':
      return near.filter((h) => is(h, 'lab', 'adl')).length;
    case 'shipyard':
      return near.filter((h) => sea(h) || is(h, 'industry')).length;
    case 'arms':
      return near.filter((h) => is(h, 'industry', 'arms')).length;
    case 'missile':
      return near.filter((h) => sea(h) || is(h, 'adl')).length;
    case 'drone':
      return near.filter((h) => is(h, 'lab', 'industry')).length;
    case 'cyber':
      return near.filter((h) => is(h, 'lab', 'adl')).length;
    case 'aero':
      return near.filter((h) => is(h, 'airfield', 'lab')).length;
  }
}
/** 다 지은 구역 목록(내 도시만) */
function builtDistricts(s: GameState): Array<{ city: string; d: DistrictState; cc: CityCiv }> {
  const me = s.player.countryId;
  const out: Array<{ city: string; d: DistrictState; cc: CityCiv }> = [];
  for (const [city, cc] of Object.entries(civOf(s).cities)) {
    if (s.world.owner[city] !== me) continue;
    for (const d of cc.districts) if (d.doneMs <= s.worldMs) out.push({ city, d, cc });
  }
  return out;
}
export function hasDistrict(s: GameState, id: DistrictId): boolean {
  return builtDistricts(s).some((x) => x.d.id === id);
}
/** 구역이 주는 모집 빠르기(해군 항만 · 공군 비행장) */
function districtBuild(s: GameState, dom: '육' | '해' | '공'): number {
  let v = 0;
  for (const { city, d, cc } of builtDistricts(s)) {
    if (dom === '해' && d.id === 'harbor') v += 0.05 + 0.02 * adjCount(city, d.tile, 'harbor', cc);
    if (dom === '공' && d.id === 'airfield') v += 0.05 + 0.02 * adjCount(city, d.tile, 'airfield', cc);
  }
  return Math.min(0.4, v);
}
function industryBonus(s: GameState): number {
  let v = 0;
  for (const { city, d, cc } of builtDistricts(s)) if (d.id === 'industry') v += 0.04 + 0.01 * adjCount(city, d.tile, 'industry', cc);
  return v;
}

/** 그 도시 민심 목표와 이유 */
/** 다른 파일이 도시 민심 이유 줄을 더함(생산 줄·일자리 chains.ts). 순환 import를 피하려고 등록 방식 */
type CityRowFn = (s: GameState, cityId: string) => Array<[string, number]>;
const cityRowFns: CityRowFn[] = [];
export function registerCityLoyaltyRows(fn: CityRowFn) {
  cityRowFns.push(fn);
}
export function loyaltyReasons(s: GameState, cityId: string): Array<[string, number]> {
  const c = cityById(cityId);
  const me = s.player.countryId;
  const cc = cityCiv(s, cityId);
  const ours = homeOf(s.world, cityId) === me;
  const rows: Array<[string, number]> = [[ours ? (c.home === me ? '우리 땅' : '🗺️ 편입한 우리 땅') : '점령지', ours ? 65 : 40]];
  let house = 0;
  for (const d of cc.districts) if (d.id === 'housing' && d.doneMs <= s.worldMs) house += 10 + 2 * adjCount(cityId, d.tile, 'housing', cc);
  if (house) rows.push(['🏘️ 주거 구역', house]);
  if (isHometown(c.name) && s.world.owner[cityId] === me) rows.push(['🏡 대장의 고향', HOMETOWN_LOYALTY]);
  const own = Math.round(cityOwnLoyalty(s, cityId) * 10) / 10;
  if (own) rows.push(['🏙️ 도시 특성·실제 시설', own]);
  const all = Math.round(cityEffTotal(s).loyaltyAll * 10) / 10;
  if (all) rows.push(['🌾 문화·생태 도시(전국)', all]);
  const eff = effSum(s, 'loyalty');
  if (eff) rows.push(['연구·카드', eff]);
  const peace = Math.min(12, 3 * activeAgreements(s).length);
  if (peace) rows.push(['평화 협정', peace]);
  let wars = 0;
  let tired = 0;
  for (const o of COUNTRIES) {
    if (o.id === me) continue;
    const p = s.world.pairs[pairKey(me, o.id)];
    if (p?.rel === '전쟁') {
      wars++;
      tired += p.weariness / 10;
    }
  }
  if (wars) rows.push([`전쟁 피로(${wars}곳)`, -Math.min(30, wars * 4 + tired)]);
  const lux = LUXURIES.filter((r) => (s.economy.stock[r] ?? 0) >= 1);
  if (lux.length) rows.push([`생활 자원 ${lux.map((r) => RES_ICON[r]).join('')}`, lux.length * LUXURY_LOYALTY]);
  if (BASIC_RES.some((r) => (s.economy.stock[r] ?? 0) < 1)) rows.push(['자원 부족', -5]);
  if (chaos(s)) rows.push(['체제 혼란', -10]);
  const sl = Math.round(splitLoyalty(s) * 10) / 10;
  if (sl) rows.push([`👥 사회 예산 ${splitOf(s).soc}%`, sl]);
  const ol = originEff(s, 'loyalty');
  if (ol) rows.push([`🎓 출신(${originOf(s)!.name})`, ol]);
  const cl = Math.round(cabLoyalty(s) * 10) / 10;
  if (cl) rows.push(['🏘️ 행안부·복지부', cl]);
  rows.push(...lawRows(s, 'loyalty'));
  for (const fn of cityRowFns) rows.push(...fn(s, cityId));
  return rows;
}
export function loyaltyTarget(s: GameState, cityId: string): number {
  return Math.max(0, Math.min(100, loyaltyReasons(s, cityId).reduce((a, [, v]) => a + v, 0)));
}
/** 민심이 낮으면 그 도시 생산이 줄어듦(아주 낮아도 도시는 잃지 않음) */
export function loyaltyMult(loyalty: number): number {
  return loyalty >= LOYALTY_OK ? 1 : 0.5 + loyalty / 100;
}
export function popCap(s: GameState, cityId: string): number {
  const cc = cityCiv(s, cityId);
  const house = cc.districts.filter((d) => d.id === 'housing' && d.doneMs <= s.worldMs).length;
  return Math.min(POP_MAX, cityById(cityId).size * 2 - 1 + house * 2);
}
/** 내 도시 전체: 민심 배율(수입 무게 평균) · 인구 수입 보너스 */
export function cityTotals(s: GameState): { mult: number; popBonus: number; pop: number; avgLoyalty: number } {
  const me = s.player.countryId;
  let w = 0;
  let m = 0;
  let pb = 0;
  let pop = 0;
  let loy = 0;
  for (const c of CITIES) {
    if (s.world.owner[c.id] !== me) continue;
    const cc = cityCiv(s, c.id);
    w += c.value;
    m += c.value * loyaltyMult(cc.loyalty);
    pb += c.value * (cc.pop - (c.size - 1)) * POP_BUDGET; // 처음 인구보다 자란 만큼
    pop += cc.pop;
    loy += c.value * cc.loyalty;
  }
  if (!w) return { mult: 1, popBonus: 0, pop: 0, avgLoyalty: 0 };
  return { mult: m / w, popBonus: pb / w, pop, avgLoyalty: loy / w };
}

// ── 실제 시설 · 도시 특성 · 군사 연구시설 → 내정(11/24 대장 요청 "관계를 재점검하여 내정에 영향") ──

const hexDist0 = (t: { q: number; r: number }) => (Math.abs(t.q) + Math.abs(t.r) + Math.abs(t.q + t.r)) / 2;
const markCache = new Map<string, Array<Landmark & { tile: string }>>();
/** 도시의 실제 시설(대한민국 도시): 실제 위치에서 가장 가까운 칸에 하나씩 */
export function cityMarks(cityId: string): Array<Landmark & { tile: string }> {
  const hit = markCache.get(cityId);
  if (hit) return hit;
  const info = KR_CITY_INFO[cityById(cityId).name];
  const m = cityMap(cityId);
  const out: Array<Landmark & { tile: string }> = [];
  if (info && m.geo) {
    const used = new Set(['0,0']);
    for (const lm of info.landmarks) {
      const p = m.geo(...lm.at);
      let best: CityTile | null = null;
      let bd = Infinity;
      for (const t of m.tiles) {
        const k = hexKey(t.q, t.r);
        if (used.has(k)) continue;
        const d = Math.hypot(t.x - p.x, t.y - p.y);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      if (!best) continue;
      const k = hexKey(best.q, best.r);
      used.add(k);
      out.push({ ...lm, tile: k });
    }
  }
  markCache.set(cityId, out);
  return out;
}
export function markAt(cityId: string, tile: string): (Landmark & { tile: string }) | null {
  return cityMarks(cityId).find((x) => x.tile === tile) ?? null;
}
/** 실제 시설의 지금 단계(올리는 중이면 아직 예전 단계) */
export function markLevel(s: GameState, cityId: string, id: string): number {
  const lm = cityMarks(cityId).find((x) => x.id === id);
  const st = civOf(s).cities[cityId]?.marks?.[id];
  if (!st) return lm?.lv ?? 0;
  return st.doneMs <= s.worldMs ? st.lv : st.lv - 1;
}
export const markUpCost = (lv: number) => ({ cost: 2500 * lv, res: { 강철: 2 * lv } as Partial<Record<Res, number>>, hours: 1.5 * lv });
/** 시설 하나의 다음 단계 값(고향 전용 시설은 빈 터부터 짓는 값) */
export function markCostOf(cityId: string, id: string, lv: number): { cost: number; res: Partial<Record<Res, number>>; hours: number } {
  const lm = cityMarks(cityId).find((x) => x.id === id);
  return lm?.home ? (homeBuildCost(lv) as { cost: number; res: Partial<Record<Res, number>>; hours: number }) : markUpCost(lv);
}
/** 시설 최고 단계 */
export const markMax = (cityId: string, id: string) => cityMarks(cityId).find((x) => x.id === id)?.home?.max ?? MARK_MAX;
export function canUpgradeMark(s: GameState, cityId: string, id: string): string | null {
  const lm = cityMarks(cityId).find((x) => x.id === id);
  if (!lm) return '없는 시설이에요';
  if (s.world.owner[cityId] !== s.player.countryId) return '우리 도시가 아니에요';
  const st = civOf(s).cities[cityId]?.marks?.[id];
  if (st && st.doneMs > s.worldMs) return '발전 공사 중이에요';
  const lv = markLevel(s, cityId, id);
  if (lv >= markMax(cityId, id)) return '가장 높은 단계예요';
  const c = markCostOf(cityId, id, lv);
  if (s.nations[s.player.countryId].treasury < c.cost) return `나라 예산 ${c.cost.toLocaleString()} 필요`;
  for (const [r, v] of Object.entries(c.res)) if ((s.economy.stock[r as Res] ?? 0) < v!) return `${r} ${v}개 필요`;
  return null;
}
export function upgradeMark(s: GameState, cityId: string, id: string): GameState {
  if (canUpgradeMark(s, cityId, id)) return s;
  const lv = markLevel(s, cityId, id);
  const c = markCostOf(cityId, id, lv);
  const me = s.player.countryId;
  const stock = { ...s.economy.stock };
  for (const [r, v] of Object.entries(c.res)) stock[r as Res] -= v!;
  const ns: GameState = { ...s, economy: { ...s.economy, stock }, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - c.cost } } };
  const name = cityMarks(cityId).find((x) => x.id === id)!.name;
  return withCiv(ns, (cv) => {
    const cc = (cv.cities[cityId] ??= defaultCity(s, cityById(cityId)));
    cc.marks = { ...(cc.marks ?? {}), [id]: { lv: lv + 1, doneMs: s.worldMs + c.hours * H } };
    clog(cv, `🏗️ ${cityById(cityId).name} ${name} ${lv === 0 ? '짓기' : `${lv + 1}단계 발전`} 공사 시작(${c.hours}시간)`);
  });
}

type EffSet = Required<Omit<CityEff, 'loyalty'>> & { pDom: Record<'육' | '해' | '공', number> };
const zeroEff = (): EffSet => ({ budget: 0, res: 0, research: 0, loyaltyAll: 0, army: 0, navy: 0, air: 0, power: 0, mission: 0, pDom: { 육: 0, 해: 0, 공: 0 } });
function addEff(t: EffSet, e: CityEff, k: number) {
  for (const key of ['budget', 'res', 'research', 'loyaltyAll', 'army', 'navy', 'air', 'power', 'mission'] as const) t[key] += (e[key] ?? 0) * k;
}
/** 도시 하나가 나라에 주는 힘: [도시 특성, 실제 시설, 군사 연구시설] (민심·점령 반영 전) */
export function cityParts(s: GameState, cityId: string): { trait: CityEff; marks: CityEff; mil: CityEff & { pDom?: Record<'육' | '해' | '공', number> } } {
  const city = cityById(cityId);
  const info = KR_CITY_INFO[city.name];
  const marks: Required<CityEff> = { budget: 0, res: 0, research: 0, loyalty: 0, loyaltyAll: 0, army: 0, navy: 0, air: 0, power: 0, mission: 0 };
  for (const lm of cityMarks(cityId)) {
    const lv = markLevel(s, cityId, lm.id);
    for (const [k, v] of Object.entries(MARK_KIND[lm.kind].per)) marks[k as keyof CityEff] += (v ?? 0) * lv * MARK_SCALE;
    if (lm.home) for (const [k, v] of Object.entries(lm.home.eff)) marks[k as keyof CityEff] += (v ?? 0) * lv;
  }
  const mil: CityEff & { pDom: Record<'육' | '해' | '공', number> } = { pDom: { 육: 0, 해: 0, 공: 0 } };
  const cc = civOf(s).cities[cityId];
  for (const d of cc?.districts ?? []) {
    if (d.doneMs > s.worldMs) continue;
    const def = districtById(d.id);
    if (!def.mil) continue;
    const adj = adjCount(cityId, d.tile, d.id, cc!);
    const e = def.mil;
    const add = (k: keyof CityEff, v: number) => (mil[k] = (mil[k] ?? 0) + v);
    if (e.research) add('research', e.research + (d.id === 'adl' ? 0.03 : d.id === 'drone' ? 0.02 : 0) * adj);
    if (e.army) add('army', e.army + (d.id === 'arms' ? 0.02 * adj : 0));
    if (e.navy) add('navy', e.navy + (d.id === 'shipyard' ? 0.02 * adj : 0));
    if (e.air) add('air', e.air + (d.id === 'aero' ? 0.02 * adj : 0));
    if (e.mission) add('mission', e.mission + (d.id === 'cyber' ? 0.01 * adj : 0));
    if (e.res) add('res', e.res);
    if (e.power) {
      const p = e.power + (d.id === 'missile' ? 0.005 * adj : 0);
      if (e.powerDom) mil.pDom[e.powerDom] += p;
      else add('power', p);
    }
  }
  return { trait: info?.trait.eff ?? {}, marks, mil };
}
/** 도시 하나가 실제로 주는 몫: 민심이 낮으면 줄고 점령지는 절반 */
export function cityShare(s: GameState, cityId: string): number {
  const c = cityById(cityId);
  return loyaltyMult(cityCiv(s, cityId).loyalty) * (homeOf(s.world, c.id) === s.player.countryId ? 1 : isPuppet(s.world, c.id) ? 0 : 0.5);
}
/** 계산 기억(같은 문명 상태·시각·땅 주인이면 다시 안 셈) */
const effMemo = new WeakMap<object, { ms: number; owner: object; me: string; v: EffSet }>();
/** 내 도시 전체가 나라에 주는 힘(상한 CITY_EFF_CAP) */
/** 고향 세 도시(익산·여수·순천)를 모두 가졌는지: 전라 고향 벨트 */
export function ownsHomeBelt(s: GameState): boolean {
  return HOMETOWNS.every((n) => {
    const c = CITIES.find((x) => x.name === n);
    return !!c && s.world.owner[c.id] === s.player.countryId;
  });
}
export function cityEffTotal(s: GameState): EffSet {
  const key = (s.civ ?? s) as object;
  const hit = effMemo.get(key);
  if (hit && hit.ms === s.worldMs && hit.owner === s.world.owner && hit.me === s.player.countryId) return hit.v;
  const v = cityEffCalc(s);
  effMemo.set(key, { ms: s.worldMs, owner: s.world.owner, me: s.player.countryId, v });
  return v;
}
function cityEffCalc(s: GameState): EffSet {
  const t = zeroEff();
  const me = s.player.countryId;
  for (const c of CITIES) {
    if (s.world.owner[c.id] !== me) continue;
    if (!KR_CITY_INFO[c.name] && !civOf(s).cities[c.id]?.districts.length) continue;
    const k = cityShare(s, c.id);
    const p = cityParts(s, c.id);
    addEff(t, p.trait, k);
    addEff(t, p.marks, k);
    addEff(t, p.mil, k);
    if (p.mil.pDom) for (const d of ['육', '해', '공'] as const) t.pDom[d] += p.mil.pDom[d] * k;
  }
  if (ownsHomeBelt(s)) addEff(t, HOME_BELT, 1);
  for (const key of Object.keys(CITY_EFF_CAP) as Array<keyof typeof CITY_EFF_CAP>) t[key] = Math.min(CITY_EFF_CAP[key], t[key]);
  for (const d of ['육', '해', '공'] as const) t.pDom[d] = Math.min(CITY_EFF_CAP.power, t.pDom[d]);
  t.loyaltyAll = Math.min(8, t.loyaltyAll);
  return t;
}
/** 그 도시만 받는 민심(도시 특성·실제 시설) */
function cityOwnLoyalty(s: GameState, cityId: string): number {
  const p = cityParts(s, cityId);
  return Math.min(15, (p.trait.loyalty ?? 0) + (p.marks.loyalty ?? 0));
}
/** 도시 인구(만 명): 대한민국은 실제 인구에서, 다른 나라는 크기로 어림. 게임 인구가 자란 만큼 늘어남 */
export function cityPeople(s: GameState, cityId: string): number {
  const c = cityById(cityId);
  const base = KR_CITY_INFO[c.name]?.pop ?? ({ 2: 90, 3: 260, 4: 800 } as Record<number, number>)[c.size] ?? 100;
  const grown = cityCiv(s, cityId).pop - (c.size - 1);
  return Math.round(base * (1 + 0.08 * grown));
}

/** 옛 저장(도시 칸이 세계 육각 지도 좌표였음): 새 도시 칸에 맞게 구역·채굴장 자리를 옮김. 못 옮긴 채굴장은 값을 돌려줌 */
export function migrateCityTiles(s: GameState): GameState {
  const c = s.civ;
  if (!c) return s;
  let refund = 0;
  let changed = false;
  const cities: Record<string, CityCiv> = {};
  for (const [id, cc0] of Object.entries(c.cities)) {
    if (!CITIES.some((x) => x.id === id)) continue;
    const m = cityMap(id);
    const cc: CityCiv = { ...cc0, districts: [...cc0.districts], mines: [...(cc0.mines ?? [])] };
    const used = new Set<string>();
    const ok = (k: string) => m.at.has(k) && !m.at.get(k)!.center && !markAt(id, k) && !used.has(k);
    const fits = (k: string, did: DistrictId) => {
      const t = m.at.get(k)!;
      const w = districtById(did).where;
      const ter = terrainOf(id, t.q, t.r);
      return w === '아무 칸' || (w === '바닷가 칸' ? ter === '바닷가' : w === '평지 칸' ? ter === '평지' : ter === '평지' || ter === '바닷가');
    };
    const deps = deposits(id);
    // 그대로 맞는 것 먼저 자리 잡기
    const keepD = cc.districts.map((d) => ok(d.tile) && fits(d.tile, d.id));
    cc.districts.forEach((d, i) => keepD[i] && used.add(d.tile));
    const keepM = cc.mines!.map((mm) => deps.some((x) => x.tile === mm.tile && x.res === mm.res) && !used.has(mm.tile));
    cc.mines!.forEach((mm, i) => keepM[i] && used.add(mm.tile));
    const byNear = [...m.tiles].sort((a, b) => hexDist0(a) - hexDist0(b) || a.r - b.r || a.q - b.q).map((t) => hexKey(t.q, t.r));
    const depTiles = new Set(deps.map((x) => x.tile));
    cc.districts = cc.districts.flatMap((d, i) => {
      if (keepD[i]) return [d];
      changed = true;
      const k = byNear.find((x) => ok(x) && !depTiles.has(x) && fits(x, d.id));
      if (!k) return [];
      used.add(k);
      return [{ ...d, tile: k }];
    });
    cc.mines = cc.mines!.flatMap((mm, i) => {
      if (keepM[i]) return [mm];
      changed = true;
      const dp = deps.find((x) => x.res === mm.res && !used.has(x.tile)) ?? deps.find((x) => !used.has(x.tile));
      if (!dp) {
        refund += MINE_COST;
        return [];
      }
      used.add(dp.tile);
      return [{ ...mm, tile: dp.tile, res: dp.res }];
    });
    cities[id] = cc;
  }
  if (!changed) return s;
  const me = s.player.countryId;
  const ns: GameState = { ...s, civ: { ...c, cities } };
  if (refund && ns.nations[me]) ns.nations = { ...ns.nations, [me]: { ...ns.nations[me], treasury: ns.nations[me].treasury + refund } };
  return ns;
}

// ── 기존 계산에 붙는 배율(나라 예산·자원·모집·전투력·임무) ──

const islandPort = (s: GameState) => myIslands(s).filter((id) => PIONEER_ISLANDS.find((p) => p.id === id)!.res === '항구').length * 0.03;
export function civBudgetMult(s: GameState): number {
  const t = cityTotals(s);
  return Math.max(0.3, (1 + effSum(s, 'budget') + instSum(s.world, s.player.countryId, 'bank') + t.popBonus + industryBonus(s) + islandPort(s) + cityEffTotal(s).budget) * t.mult * (chaos(s) ? 1 - GOV_CHAOS : 1));
}
export function civResMult(s: GameState): number {
  const t = cityTotals(s);
  return Math.max(0.3, (1 + effSum(s, 'res') + instSum(s.world, s.player.countryId, 'nuke') + industryBonus(s) + cityEffTotal(s).res) * t.mult * (chaos(s) ? 1 - GOV_CHAOS : 1)) * splitEco(s) * cabRes(s) * (1 + lawEff(s, 'res'));
}
/** 모집 빠르기 배율(시간을 이 값으로 나눔) */
export function civBuildSpeed(s: GameState, unit: string): number {
  const dom = domOf(unit);
  const ce = cityEffTotal(s);
  return Math.max(0.5, 1 + effDom(s, 'build', dom) + districtBuild(s, dom) + (dom === '해' ? ce.navy : dom === '공' ? ce.air : ce.army) + instSum(s.world, s.player.countryId, dom === '해' ? 'navy' : dom === '공' ? 'air' : 'army') + originEff(s, 'build') + (dom === '해' ? originEff(s, 'buildNavy') : dom === '공' ? originEff(s, 'buildAir') : 0)) * (chaos(s) ? 1 - GOV_CHAOS : 1) * splitBuild(s) * cabBuild(s) * (1 + lawEff(s, 'build'));
}
export function civPowerMult(s: GameState, unit: string): number {
  const ce = cityEffTotal(s);
  const dom = domOf(unit);
  // 체제·카드 전투력은 만들 때 굳히지 않고 policyPowerMult로 지금 가진 부대 모두에 씀(11-27)
  const fixed = domSum(civEffects(s), 'power', dom) - policyPower(s, dom);
  return Math.max(0.5, 1 + fixed + facBonus(s, '우주기지') + ce.power + ce.pDom[dom]);
}
export function civMission(s: GameState): number {
  return effSum(s, 'mission') + facBonus(s, '정보본부') + instSum(s.world, s.player.countryId, 'intel') + cityEffTotal(s).mission;
}

/** 병과가 열렸는지: 지도자 등급 + 연구 둘 다(11-22 결정). 등급은 economy가 먼저 봄 */
/** 특화 유닛도 바탕 병과와 같은 조건(11-23 결정). variant는 예전 호출과 맞추려고 남김 */
export function unitTechLock(s: GameState, unit: string, variant?: unknown): string | null {
  void variant;
  const t = techForUnit(unit);
  if (t && !hasTech(s, t.id)) return `${t.name} 연구 필요`;
  const dom = UNITS.find((u) => u.name === unit)?.domain;
  if (dom === '해' && !hasDistrict(s, 'harbor')) return '바닷가 도시에 항만 구역이 필요해요(사회 › 도시)';
  if (['공격헬기', '전투기', '폭격기', '스텔스 전투기', '조기경보기', '지상 공격기'].includes(unit) && !hasDistrict(s, 'airfield')) return '도시에 비행장 구역이 필요해요(사회 › 도시)';
  return null;
}

// ── 시간 흐름 ──

/** 연구 점수를 한 줄에 넣기: 단계·완료를 넘기며 쓰고, 고른 연구가 없으면 12시간치까지 모아 둠 */
function feedResearch(ns: GameState, c: CivState, line: 'mil' | 'soc', pts: number, rate: number): GameState {
  while (pts > 0) {
    const id = c.cur[line];
    if (!id) {
      c.bank[line] = Math.min(rate * 12, c.bank[line] + pts);
      break;
    }
    const t = techById(id)!;
    const need = techCost({ ...ns, civ: c }, t) - (c.progress[id] ?? 0);
    if (pts < need) {
      c.progress[id] = (c.progress[id] ?? 0) + pts;
      pts = 0;
    } else {
      pts -= need;
      const st = Math.min(TECH_STAGES - 1, c.stage?.[id] ?? 0) + 1;
      if (st >= TECH_STAGES) ns = finishTech({ ...ns, civ: c }, c, t);
      else {
        (c.stage ??= {})[id] = st;
        c.progress[id] = 0;
        clog(c, `${t.icon} ${t.name} ${st}/${TECH_STAGES}단계 끝`);
      }
    }
  }
  return ns;
}
/** 가속(11-24): 지금 하는 연구에 점수를 바로 넣음 */
export function addResearch(s: GameState, line: 'mil' | 'soc', pts: number): GameState {
  if (!(pts > 0)) return s;
  const c = cloneCiv(civOf(s));
  const ns = feedResearch(s, c, line, pts, researchRate(s));
  return { ...ns, civ: c };
}

/** ms만큼 쌓이는 것: 연구 · 민심 · 인구 · 섬 자원 · 자원 교환 협정 */
export function civAccrue(s: GameState, ms: number): GameState {
  if (!(ms > 0)) return s;
  const h = ms / H;
  const me = s.player.countryId;
  const c = cloneCiv(civOf(s));
  let ns: GameState = s;
  // 연구
  const rate = researchRate(s);
  for (const line of ['mil', 'soc'] as const) {
    const pts = rate * h + c.bank[line];
    c.bank[line] = 0;
    ns = feedResearch(ns, c, line, pts, rate);
  }
  // 도시: 민심이 목표로 다가가고, 좋으면 인구가 자람
  const tmp: GameState = { ...ns, civ: c };
  const growth = 1 + effSum(tmp, 'growth') + originEff(tmp, 'growth') + cabGrowth(tmp);
  for (const city of CITIES) {
    if (s.world.owner[city.id] !== me) continue;
    const cc = (c.cities[city.id] ??= defaultCity(s, city));
    const target = loyaltyTarget(tmp, city.id);
    cc.loyalty += (target - cc.loyalty) * (1 - Math.exp(-LOYALTY_SPEED * h));
    const house = cc.districts.filter((d) => d.id === 'housing' && d.doneMs <= s.worldMs).length;
    if (cc.loyalty >= 60 && cc.pop < popCap(tmp, city.id)) {
      cc.grow += (1 + house) * growth * h;
      const need = cc.pop * GROW_NEED_PER_POP;
      if (cc.grow >= need) {
        cc.grow -= need;
        cc.pop++;
        clog(c, `👪 ${city.name} 인구 ${cc.pop}단계`);
      }
    } else if (cc.loyalty < 30) cc.grow = Math.max(0, cc.grow - h);
  }
  // 섬 자원 · 자원 교환 협정
  const stock = { ...ns.economy.stock };
  let stockChanged = false;
  for (const id of myIslands(tmp)) {
    const p = PIONEER_ISLANDS.find((x) => x.id === id)!;
    if (p.res !== '항구') {
      stock[p.res] = (stock[p.res] ?? 0) + ISLAND_RES_PER_HOUR * h;
      stockChanged = true;
    }
  }
  // 채굴장(지도 칸 매장지) · 복합소재(공업 구역)
  for (const city of CITIES) {
    if (s.world.owner[city.id] !== me) continue;
    const cc = c.cities[city.id];
    for (const m of cc?.mines ?? []) {
      if (m.doneMs > s.worldMs) continue;
      stock[m.res] = (stock[m.res] ?? 0) + MINE_PER_HOUR * (homeOf(s.world, city.id) === me ? 1 : isPuppet(s.world, city.id) ? 0 : OCCUPIED_RES) * loyaltyMult(cc.loyalty) * h;
      stockChanged = true;
    }
  }
  const nInd = builtDistricts(tmp).filter((x) => x.d.id === 'industry').length;
  for (const pr of PROCESSED) {
    if (!nInd || !processOn(ns.economy, pr.res)) continue;
    let make = nInd * COMPOSITE_PER_INDUSTRY * h;
    for (const [r, v] of Object.entries(pr.input)) make = Math.min(make, Math.max(0, stock[r as Res] ?? 0) / v!);
    if (make > 0) {
      for (const [r, v] of Object.entries(pr.input)) stock[r as Res] -= v! * make;
      stock[pr.res] = (stock[pr.res] ?? 0) + make;
      stockChanged = true;
    }
  }
  for (const a of c.agreements) {
    if (a.kind !== 'swap' || a.untilMs <= s.worldMs) continue;
    const theirs = RESOURCES.find((r) => CITIES.some((ct) => s.world.owner[ct.id] === a.who && cityResHas(ct.name, r)));
    const mine = [...RESOURCES].sort((x, y) => stock[y] - stock[x])[0];
    if (!theirs || theirs === mine || stock[mine] < h) continue;
    stock[theirs] += h;
    stock[mine] -= h;
    stockChanged = true;
  }
  // 쌓인 호감 이유·불만은 천천히 줄어듦
  const fd = Math.exp(-FAVOR_DECAY_PER_DAY * (ms / DAY));
  const gd = Math.exp(-GRIEVANCE_DECAY_PER_DAY * (ms / DAY));
  for (const list of Object.values(c.notes)) for (const n of list) n.v *= fd;
  for (const k of Object.keys(c.notes)) c.notes[k] = c.notes[k].filter((n) => Math.abs(n.v) >= 0.5);
  for (const k of Object.keys(c.grievance)) {
    c.grievance[k] *= gd;
    if (c.grievance[k] < 0.5) delete c.grievance[k];
  }
  return { ...ns, civ: c, economy: stockChanged ? { ...ns.economy, stock } : ns.economy };
}
function cityResHas(name: string, r: Res): boolean {
  return (CITY_RES[name]?.[r] ?? 0) > 0;
}

/** AI 판단(실제 15분)마다: 분쟁 지역 영향력 · 회의 · 끝난 구역 · 협정 중 긴장 막기 */
export function civTick(s: GameState, pairsBefore: Record<string, { tension: number }>): GameState {
  const c = cloneCiv(civOf(s));
  const me = s.player.countryId;
  let ns: GameState = { ...s, civ: c };
  // 협정 중인 나라와는 긴장이 오르지 않음
  const pairs = { ...s.world.pairs };
  let changed = false;
  for (const a of c.agreements) {
    if (a.untilMs <= s.worldMs || (a.kind !== 'nonagg' && a.kind !== 'defense')) continue;
    const k = pairKey(me, a.who);
    const before = pairsBefore[k]?.tension;
    if (before !== undefined && pairs[k] && pairs[k].rel !== '전쟁' && pairs[k].tension > before) {
      pairs[k] = { ...pairs[k], tension: before };
      changed = true;
    }
  }
  if (changed) ns = { ...ns, world: { ...ns.world, pairs } };
  // AI 나라이 가까운 섬에 영향력을 쌓음
  const rng = new Rng((Math.floor(s.worldMs / 60e3) * 31 + s.world.seed) >>> 0);
  for (const x of COUNTRIES) {
    if (x.id === me || !isAlive(s.world, x.id)) continue;
    const cap = CITIES.find((ct) => ct.home === x.id && ct.capital)!;
    const near = [...PIONEER_ISLANDS].sort((a, b) => Math.hypot(a.x - cap.x, a.y - cap.y) - Math.hypot(b.x - cap.x, b.y - cap.y)).slice(0, 2);
    // 실제로 다투는 섬은 멀어도 챙김
    for (const p of PIONEER_ISLANDS) if (claimsIsland(p.id, x.id) && !near.includes(p)) near.push(p);
    const k = (c.aiGov[x.id] === 'assembly' ? 1.25 : 1) * (s.world.personalities[x.id] === '경제형' ? 1.2 : 1) * growReach(s.world, x.id);
    for (const p of near) if (rng.chance(0.6)) addInfluence(c, p.id, x.id, AI_INFLUENCE_PER_TICK * k * (claimsIsland(p.id, x.id) ? 1 + CLAIM_INFLUENCE : 1) * (1 + rng.next()));
  }
  // 남이 다투는 섬에서 우리가 1등이거나, 우리가 다투는 섬에서 남이 1등이면 그 나라와 긴장이 조금씩 오름
  {
    const p3 = { ...ns.world.pairs };
    let hot = false;
    for (const p of PIONEER_ISLANDS) {
      const lead = islandLeader({ ...ns, civ: c }, p.id).id;
      if (!lead) continue;
      for (const side of REAL_ISLANDS[p.id]?.sides ?? []) {
        if (side === lead || (side !== me && lead !== me)) continue;
        const other = side === me ? lead : side;
        const pk = pairKey(me, other);
        const pp = p3[pk];
        if (!pp || pp.rel === '전쟁' || pp.rel === '연합') continue;
        p3[pk] = { ...pp, tension: Math.min(99, pp.tension + CLAIM_TENSION) };
        hot = true;
      }
    }
    if (hot) ns = { ...ns, world: { ...ns.world, pairs: p3 } };
  }
  // 국제 회의
  if (c.council.on) {
    if (c.council.open && s.worldMs >= c.council.open.untilMs) ns = closeCouncil(ns, c);
    else if (!c.council.open && s.worldMs >= c.council.nextMs) openCouncil(ns, c);
  }
  // 체제가 다른 맞수와는 긴장이 조금씩 오름(같으면 내려감)
  if (c.gov) {
    const p2 = { ...ns.world.pairs };
    for (const x of COUNTRIES) {
      if (x.id === me) continue;
      const k = pairKey(me, x.id);
      const p = p2[k];
      if (!p || p.rel === '전쟁' || p.rel === '연합' || calmWith({ ...ns, civ: c }, x.id)) continue;
      const d = c.aiGov[x.id] === c.gov ? -0.05 : isRival(me, x.id) ? 0.05 : 0;
      if (d) p2[k] = { ...p, tension: Math.max(0, Math.min(99, p.tension + d)) };
    }
    ns = { ...ns, world: { ...ns.world, pairs: p2 } };
  }
  return districtNews({ ...ns, civ: c });
}

/** 다 지은 구역 소식 + 번뜩임 */
export function districtNews(s: GameState): GameState {
  const fresh: DistrictId[] = [];
  let ns = withCiv(s, (c) => {
    for (const cc of Object.values(c.cities))
      for (const d of cc.districts)
        if (d.doneMs <= s.worldMs && !d.told) {
          d.told = true;
          fresh.push(d.id);
          clog(c, `${districtById(d.id).icon} ${districtById(d.id).name} 완공`);
        }
  });
  if (!fresh.length) return s;
  for (const id of fresh) ns = eureka(ns, { kind: 'district', id });
  return ns;
}

// ── 시험 버튼 ──

/** 시험용: 진행 중인 연구 둘 다 바로 끝내기(없으면 고를 수 있는 첫 연구) */
export function debugFinishResearch(s: GameState): GameState {
  let ns = s;
  for (const line of ['mil', 'soc'] as const) {
    const c = civOf(ns);
    const id = c.cur[line] ?? TECHS.find((t) => t.line === line && !canResearch(ns, t.id))?.id;
    if (!id) continue;
    const c2 = cloneCiv(c);
    ns = finishTech({ ...ns, civ: c2 }, c2, techById(id)!);
    ns = { ...ns, civ: c2 };
  }
  return ns;
}
/** 시험용: 모든 연구 끝 */
export function debugAllResearch(s: GameState): GameState {
  return withCiv(s, (c) => {
    c.done = TECHS.map((t) => t.id);
    c.cur = { mil: null, soc: null };
    c.era = 4;
  });
}
/** 시험용: 짓는 중인 구역 바로 완공 */
export function debugFinishDistricts(s: GameState): GameState {
  return districtNews(
    withCiv(s, (c) => {
      for (const cc of Object.values(c.cities)) for (const d of cc.districts) d.doneMs = Math.min(d.doneMs, s.worldMs);
    }),
  );
}
/** 시험용: 회의를 바로 열기 */
export function debugCouncil(s: GameState): GameState {
  return withCiv(s, (c, ns) => {
    if (c.council.open) return closeCouncil(ns, c);
    openCouncil(ns, c);
  });
}

export { AGREES, GOVS, DISTRICTS, AGENDAS };

/** 도시 기본 생산 밖에서 실제 1시간에 들고 나는 자원: 분쟁 지역 · 채굴장 · 복합소재(재료는 −) */
export function extraResPerHour(s: GameState): Partial<Record<Res, number>> {
  const out: Partial<Record<Res, number>> = { ...minePerHour(s) };
  for (const id of myIslands(s)) {
    const p = PIONEER_ISLANDS.find((x) => x.id === id)!;
    if (p.res !== '항구') out[p.res] = (out[p.res] ?? 0) + ISLAND_RES_PER_HOUR;
  }
  for (const pr of PROCESSED) {
    const n = processPerHour(s, pr.res);
    if (n <= 0) continue;
    out[pr.res] = (out[pr.res] ?? 0) + n;
    for (const [r, v] of Object.entries(pr.input)) out[r as Res] = (out[r as Res] ?? 0) - v! * n;
  }
  return out;
}
