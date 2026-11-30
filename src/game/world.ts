// 2단계: 세계가 스스로 움직이는 규칙(외교·긴장도·침공·점령). 화면과 떨어진 순수 계산.
// 실제 15분(게임 6시간)마다 한 번 "판단"한다. 같은 씨앗이면 결과가 늘 같다.

import { isArchRival } from '../data/archRivals';
import { CITIES, FRONT, cityById, homeValue } from '../data/cities';
import { LEADERS, PERSONALITIES, PERSONALITY_LIST, type Personality } from '../data/leaders';
import { COUNTRIES, countryById, startingRelation, type Relation } from '../data/world';
import {
  ALLY_DEFEND_SHARE,
  ALLY_JOIN_CHANCE,
  ALLY_JOIN_ME,
  ME_MAX_FRONTS,
  HOMELAND_DEFENSE,
  LAST_STAND_DEFENSE,
  LOSING_PEACE_MULT,
  PLAYER_HOME_DEFENSE,
  ATTACK_COMMIT,
  ATTACK_COST_PER_TROOP,
  CAPITAL_DEFENSE,
  CAPTURED_DEFENSE,
  CAPTURE_MARGIN,
  CITY_DEFENSE_MAX,
  CITY_DEFENSE_REGEN,
  OVERSEAS_ATTACK_RATE,
  REBEL_CHANCE,
  REBEL_FAITH_MULT,
  REVIVE_TROOPS,
  US_OVERSEAS,
  SIEGE_DAMAGE,
  DEFEND_COMMIT,
  EVENT_LOG_MAX,
  FAITH_EVENT_CHANCE,
  FAITH_EVENT_TENSION,
  INVADE_CHANCE,
  AI_WEAK_OCC,
  AI_WEAK_DEF,
  OCCUPIED_INCOME,
  CIVIL_INCOME,
  CIVIL_REBEL,
  PUPPET_INCOME,
  OCCUPIED_BUDGET,
  CIVIL_BUDGET,
  OVERSEAS_PENALTY,
  PLAYER_TARGET_BONUS,
  TENSION_DECAY,
  TENSION_FAITH,
  TENSION_MAX,
  TENSION_NEUTRAL,
  TENSION_OTHER_LEADER,
  TENSION_OTHER_NEIGHBOR,
  TRUCE_COOLDOWN,
  TENSION_TRUCE,
  TRUCE_BASE,
  TRUCE_START_TENSION,
  WEARINESS_SCALE,
  AI_QUALITY_SHARE,
  HEGEMON_FROM,
  HEGEMON_POWER,
  DEFEND_BOUNTY,
  SPOILS_PER_VALUE,
  SPOILS_TREASURY_SHARE,
  SPOILS_FOLLOWER_SHARE,
  SPOILS_CAPITAL_SHARE,
  SPOILS_FALL_SHARE,
  aiStrength,
  ACT_QUALITY_SHARE,
  actAi,
} from './balance';
import { Rng } from './rng';
import { noteCapture } from './territory';
import { FRONT_CITIES, NOW_CONFLICTS } from '../data/conflicts';
import { instDefense } from './institutions';
import type { NationState } from './state';
import { growFort, growOverseas, growQuality, growReach, growRegen, type AiGrow } from './aiGrowth';

export interface PairState {
  rel: Relation;
  /** 0~100. 휴전·중립에서 차면 전쟁 */
  tension: number;
  /** 전쟁 피로도. 높을수록 휴전하기 쉬움 */
  weariness: number;
}

export type EventKind = '외교' | '전투' | '점령' | '신앙' | '멸망' | '장교' | '성장';

export interface WorldEvent {
  /** 일어난 세계 시간(ms) */
  t: number;
  kind: EventKind;
  text: string;
  /** 내 나라가 얽힌 소식 */
  mine: boolean;
}

export interface WorldState {
  seed: number;
  /** 다음 판단 시각(세계 시간 ms) */
  nextTickMs: number;
  personalities: Record<string, Personality>;
  /** 나라 쌍("가|나", 글자 순) → 관계 */
  pairs: Record<string, PairState>;
  /** 도시 → 지금 주인 */
  owner: Record<string, string>;
  /** 도시 → 방어도(0~100). 0이 되면 점령 */
  defense: Record<string, number>;
  events: WorldEvent[];
  /** 점령한 도시 → 공격을 시작한 도시(땅 길목 색칠용, territory.ts). 옛 저장은 없음 */
  via?: Record<string, string>;
  /** 편입 중인 점령 도시(11-25, annex.ts). 옛 저장은 없음 */
  annex?: Record<string, AnnexCity>;
  /** 편입이 끝난 도시 → 새 주인 나라(이 나라 '우리 땅'으로 대접). 옛 저장은 없음 */
  annexed?: Record<string, string>;
  /** 도시 → 바로 앞 주인(해방할 수 있는지 보려고, 11-26). 옛 저장은 없음 */
  from?: Record<string, string>;
  /** AI 나라 성장 단계(11-26, aiGrowth.ts). 옛 저장은 없음 */
  grow?: Record<string, AiGrow>;
  /** 11-27 승전 강화로 받은 도시의 불안(반란 위험, unrest.ts). 옛 저장은 없음 */
  unrest?: Record<string, UnrestCity>;
  /** 11-27 승전 강화를 알려 준 전쟁 상대(전쟁이 끝나면 지움) */
  peaceHint?: Record<string, true>;
  /** 11-27 4막 구조: 지금 막(1~4)과 그 막이 시작된 시각. 옛 저장은 없음(3막처럼 대접) */
  /** 11-30 판 성격: 긴장이 오르는 속도 배수(game/playStyle.ts) */
  mood?: number;
  act?: number;
  actSinceMs?: number;
  /** 11-30 ⑦: 3막 가운데 앞쪽 「진영의 시대」인가(새 판만. 옛 저장은 없음 = 세계 대전) */
  bloc?: boolean;
  /** 가장 멀리 간 장(보상은 처음 닿았을 때만) */
  actMax?: number;
  /** 11-28 나라별 배치한 ICBM 수(strat.ts). 옛 저장은 없음(DEFAULT_ICBM) */
  icbm?: Record<string, number>;
  /** 11-30 판 크기: 이 판에서 빠진 나라(관망국). 지도에 회색으로만 남고 전쟁·외교·무역·계산에서 모두 빠짐. 없으면 전 세계 판 */
  out?: Record<string, true>;
}
/** 이 판에 함께하는 나라인가(관망국이 아닌가) */
export const inPlay = (w: Pick<WorldState, 'out'>, countryId: string) => !w.out?.[countryId];
/** 이 판에 함께하는 나라들 */
export const playNations = (w: Pick<WorldState, 'out'>) => (w.out ? COUNTRIES.filter((c) => !w.out![c.id]) : COUNTRIES);
let pfMemo: { out: WorldState['out']; list: typeof FRONT } | null = null;
/** 이 판의 거점(관망국 땅은 빼고). 승리 조건·영향력의 분모 */
export function playFront(w: Pick<WorldState, 'out'>): typeof FRONT {
  if (!w.out) return FRONT;
  if (pfMemo?.out !== w.out) pfMemo = { out: w.out, list: FRONT.filter((c) => !w.out![c.home]) };
  return pfMemo.list;
}

/** 11-27 승전 강화로 받은 도시: 원래 나라 선동·내정 부실이면 반란이 날 수 있음 */
export interface UnrestCity {
  /** 원래 나라 */
  from: string;
  since: number;
  /** 민심 60 이상을 지키기 시작한 시각(7일 지키면 안정) */
  calmSince: number | null;
  /** 원래 나라 선동이 끝나는 시각 */
  inciteUntil?: number;
  /** 선동 막기(방첩)·주둔군·민심 달래기 효과 끝나는 시각 */
  guardUntil?: number;
  troopsUntil?: number;
  soothe?: number;
  sootheUntil?: number;
  /** 하루 판정을 마지막으로 한 시각 */
  dayMs: number;
  /** 시간 판정을 마지막으로 한 시각 */
  hourMs: number;
}

/** 편입 단계: 군정(점령 직후) → 민정(치안 확보 후) → 주민투표 → 편입 */
export interface AnnexCity {
  stage: '군정' | '민정';
  /** 지금 단계를 시작한 시각 */
  since: number;
  /** 민심 60 이상을 지키기 시작한 시각(아래로 내려가면 null) */
  okSince: number | null;
  /** 주민투표 결과가 나오는 시각(투표 중이 아니면 null) */
  voteAt: number | null;
  /** 투표에 떨어진 뒤 다시 열 수 있는 시각 */
  retryMs: number;
  /** 강화 조약으로 넘겨받은 도시(투표 없이 편입) */
  treaty?: boolean;
  /** 처분(11-26): 없으면 편입 길. 'puppet' = 꼭두각시 정부(공물 30%, 반란 없음, 자원·생산 없음) */
  mode?: 'puppet' | 'base' | 'zone';
  /** 전쟁 피해(%): 수입이 그만큼 줄고, 재건 임무·시간이 지나면 줄어듦 */
  damage?: number;
  /** 점령지 관리 임무(11-26): 잔당 소탕 효과 끝나는 시각 · 소탕 세기(별) · 선전 방송 찬성 보너스 · 임무별 다시 할 수 있는 시각 */
  sweepUntil?: number;
  sweepStars?: number;
  propaganda?: number;
  taskReady?: Record<string, number>;
  /** 구호품 민심 보너스와 끝나는 시각 */
  relief?: number;
  /** 11-28 장악도(0~100, 없으면 50) · 장악도를 마지막으로 셈한 시각 */
  ctl?: number;
  ctlMs?: number;
  reliefUntil?: number;
  /** 하루마다 하는 일(피해 회복·꼭두각시 이탈 판정)을 마지막으로 한 시각 */
  dayMs?: number;
}
/** 꼭두각시 정부를 세운 도시인가(내정 도시는 점령 도시를 따라감) */
/** 11-27 군사 기지 처분: 세금 20% · 반란 30% */
export const BASE_INCOME = 0.2;
export const BASE_REBEL = 0.3;
export const isPuppet = (w: WorldState, cityId: string) => w.annex?.[cityById(cityId).hub]?.mode === 'puppet';

/** 그 도시를 '우리 땅'으로 여기는 나라: 편입했으면 편입한 나라, 아니면 처음 나라 */
export function homeOf(w: WorldState, cityId: string): string {
  return w.annexed?.[cityId] ?? cityById(cityId).home;
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function newWorld(seed: number, randomLeaders: boolean, firstTickMs: number, out?: Record<string, true>): WorldState {
  const rng = new Rng(seed);
  const personalities: Record<string, Personality> = {};
  for (const c of COUNTRIES) {
    personalities[c.id] = randomLeaders ? rng.pick(PERSONALITY_LIST) : LEADERS[c.id].personality;
  }
  const pairs: Record<string, PairState> = {};
  for (const a of COUNTRIES) {
    for (const b of COUNTRIES) {
      if (a.id >= b.id) continue;
      // 11-30 관망국과는 아무 사이도 아님(늘 중립·긴장 0)
      const rel = out?.[a.id] || out?.[b.id] ? '중립' : startingRelation(a.id, b.id);
      if (out?.[a.id] || out?.[b.id]) {
        pairs[pairKey(a.id, b.id)] = { rel, tension: 0, weariness: 0 };
        continue;
      }
      pairs[pairKey(a.id, b.id)] = {
        rel,
        // 새 세계관: 모두 평화로 시작. 맞수 사이만 긴장 20~35에서 시작
        tension: rel === '중립' ? (isRival(a.id, b.id) ? Math.round(rng.range(20, 35)) : 5) : 0,
        weariness: 0,
      };
    }
  }
  const owner: Record<string, string> = {};
  const defense: Record<string, number> = {};
  for (const c of CITIES) {
    owner[c.id] = c.home;
    defense[c.id] = CITY_DEFENSE_MAX;
  }
  return { seed: rng.seed, nextTickMs: firstTickMs, personalities, pairs, owner, defense, events: [], ...(out ? { out } : {}) };
}

/**
 * 지금 세계 정세로 바꾸기(11-24): 러시아-우크라이나 전쟁, 이스라엘-이란·한반도 휴전, 국경·패권 긴장.
 * 새 판 시작 때 한 번만 써요. 소식 목록에도 남겨요.
 */
export function applyNowConflicts(w: WorldState, player: string): WorldState {
  for (const c of NOW_CONFLICTS) {
    const p = w.pairs[pairKey(c.a, c.b)];
    if (!p || !inPlay(w, c.a) || !inPlay(w, c.b)) continue;
    p.rel = c.rel;
    p.tension = c.tension;
    p.weariness = c.weariness;
  }
  for (const [name, d] of Object.entries(FRONT_CITIES)) {
    const city = CITIES.find((x) => x.name === name);
    if (city && inPlay(w, city.home)) w.defense[city.id] = Math.min(w.defense[city.id], d);
  }
  for (const c of [...NOW_CONFLICTS].reverse()) {
    if (!inPlay(w, c.a) || !inPlay(w, c.b)) continue;
    w.events.unshift({ t: 0, kind: '외교', text: `${c.icon} ${c.name}: ${c.text}`, mine: c.a === player || c.b === player });
  }
  return w;
}

export function relationOf(w: WorldState, a: string, b: string): Relation {
  if (a === b) return '연합';
  return w.pairs[pairKey(a, b)]?.rel ?? '중립';
}

export function citiesOf(w: WorldState, countryId: string): string[] {
  return CITIES.filter((c) => w.owner[c.id] === countryId).map((c) => c.id);
}
/** 나라가 가진 점령 도시(전쟁 목표가 되는 거점)만 */
export function frontOf(w: WorldState, countryId: string): string[] {
  return FRONT.filter((c) => w.owner[c.id] === countryId).map((c) => c.id);
}

/**
 * 내정 도시는 자기 점령 도시(hub) 주인을 따라감(11-25). 편입도 함께.
 * 주인이 바뀐 곳은 noteCapture로 땅·편입 기록을 맞춤. 바뀐 도시 id 목록을 돌려줌.
 */
export function syncFollowers(w: WorldState): string[] {
  const changed: string[] = [];
  let annexed = w.annexed;
  for (const c of CITIES) {
    if (c.front) continue;
    const o = w.owner[c.hub];
    if (o && w.owner[c.id] !== o) {
      noteCapture(w, c.id, o);
      w.owner[c.id] = o;
      w.defense[c.id] = w.defense[c.hub] ?? CITY_DEFENSE_MAX;
      changed.push(c.id);
      annexed = w.annexed;
    }
    const hubAnnex = annexed?.[c.hub];
    if (hubAnnex && hubAnnex === w.owner[c.id] && annexed?.[c.id] !== hubAnnex) annexed = { ...(annexed ?? {}), [c.id]: hubAnnex };
  }
  if (annexed !== w.annexed) w.annexed = annexed;
  return changed;
}

export function isAlive(w: WorldState, countryId: string): boolean {
  // 11-30 판 크기: 관망국은 처음부터 없는 나라로 대접
  if (w.out && w.out[countryId]) return false;
  // 자주 불림: 수도를 가졌으면 바로 참. 내정 도시는 점령 도시 주인을 따라가므로 점령 도시만 봐도 됨
  if (w.owner[`${countryId}-0`] === countryId) return true;
  return FRONT.some((c) => w.owner[c.id] === countryId);
}

/** 도시 소유에 따른 수입 배율(처음 그대로면 1, 남의 도시는 절반만).
 *  budget=true면 나라 예산용(11-27 점령 도시 세금 군정 60%·민정 85%), 아니면 병력·자원용 */
export function incomeShare(w: WorldState, countryId: string, budget = false): number {
  // 11-29 도시 886곳: 여러 나라를 한꺼번에 셈하는 곳(shareBatch 안)에서는 모든 나라 몫을 한 번에 계산해 둠
  if (batchDepth > 0) {
    const slot = budget ? 1 : 0;
    let m = batchMemo[slot];
    if (!m || m.owner !== w.owner || m.annex !== w.annex || m.annexed !== w.annexed) {
      m = { owner: w.owner, annex: w.annex, annexed: w.annexed, res: allShares(w, budget) };
      batchMemo[slot] = m;
    }
    return m.res.get(countryId) ?? 0;
  }
  return allShares(w, budget, countryId).get(countryId) ?? 0;
}
let batchDepth = 0;
const batchMemo: Array<{ owner: unknown; annex: unknown; annexed: unknown; res: Map<string, number> } | undefined> = [];
/** 이 안에서는 도시 주인이 바뀌지 않는다고 보고 incomeShare를 한 번만 계산(나라 36개 × 도시 886곳 반복을 피함) */
export function shareBatch<T>(fn: () => T): T {
  batchDepth++;
  try {
    return fn();
  } finally {
    if (--batchDepth === 0) batchMemo.length = 0;
  }
}
function allShares(w: WorldState, budget: boolean, only?: string): Map<string, number> {
  const v = new Map<string, number>();
  for (const c of CITIES) {
    const o = w.owner[c.id];
    if (!o || (only && o !== only)) continue;
    const home = w.annexed?.[c.id] ?? c.home;
    if (home === o) {
      v.set(o, (v.get(o) ?? 0) + c.value);
      continue;
    }
    const a = w.annex?.[c.hub];
    const k = a?.mode === 'puppet' ? PUPPET_INCOME : a?.mode === 'base' ? BASE_INCOME : a?.mode === 'zone' ? 1 : a?.stage === '민정' ? (budget ? CIVIL_BUDGET : CIVIL_INCOME) : budget ? OCCUPIED_BUDGET : OCCUPIED_INCOME;
    // 11-28 장악도가 낮으면 세금이 덜 들어옴(0 → 60%, 100 → 100%)
    const ctl = a && !a.mode ? 0.6 + 0.4 * ((a.ctl ?? 50) / 100) : 1;
    v.set(o, (v.get(o) ?? 0) + c.value * k * ctl * (1 - Math.min(90, a?.damage ?? 0) / 100));
  }
  for (const [id, x] of v) v.set(id, x / homeValue(id));
  return v;
}

/**
 * 11-27 내가 도시를 차지했을 때 전리품(주인을 바꾼 바로 뒤, 내정 도시가 따라오기 전에 부름).
 *  도시 값어치 × SPOILS_PER_VALUE + 따라오는 내정 도시 값어치 × 절반 + 빼앗긴 나라 금고 몫
 *  (보통 6%, 수도 25%, 그 나라가 망하면 30%). take = 그 나라 금고에서 빠지는 돈
 */
export function spoilsOf(w: WorldState, cityId: string, prev: string, prevTreasury: number): { loot: number; take: number; note: string } {
  const city = cityById(cityId);
  const followers = CITIES.filter((c) => !c.front && c.hub === cityId && c.id !== cityId && w.owner[c.id] === prev);
  const fv = followers.reduce((a, c) => a + c.value, 0);
  const fell = !!prev && !isAlive(w, prev);
  const share = fell ? SPOILS_FALL_SHARE : city.capital ? SPOILS_CAPITAL_SHARE : SPOILS_TREASURY_SHARE;
  const take = Math.max(0, prevTreasury) * share;
  const loot = Math.round(city.value * SPOILS_PER_VALUE + fv * SPOILS_PER_VALUE * SPOILS_FOLLOWER_SHARE + take);
  const bits = [followers.length ? `주변 ${followers.length}곳` : '', fell ? '🏳️ 남은 국고 접수' : city.capital ? '🏛️ 국고 접수' : ''].filter(Boolean);
  return { loot, take, note: bits.length ? ` (${bits.join(' · ')})` : '' };
}

/** 처음 도시의 반 넘게 잃었는가 */
export function isLosing(w: WorldState, id: string): boolean {
  const home = FRONT.filter((c) => c.home === id);
  const kept = home.filter((c) => w.owner[c.id] === id).length;
  return kept * 2 < home.length;
}

/** 숙적 사이 판단마다 더 오르는 긴장(× 지도자 성향) */
export const TENSION_ARCH = 0.15;

const pInfo = (w: WorldState, id: string) => PERSONALITIES[w.personalities[id]];

/** 두 나라 신앙이 부딪히는가(빛의 언약 ↔ 성검 교단, 또는 같은 북극성 정교끼리 정통 다툼) */
/** 11-27 새 나라 18개 맞수(대륙 패권·국경·자원 다툼) */
const NEW_RIVALS = new Set(
  [
    ['eg', 'et'], ['ng', 'za'], ['dz', 'fr'], ['eg', 'dz'], ['br', 'ar'], ['co', 've'], ['ar', 'cl'], ['us', 've'], ['ar', 'uk'],
    ['au', 'cn'], ['ca', 'ru'], ['mx', 'us'], ['fr', 'it'], ['es', 'uk'], ['gr', 'tr'], ['fi', 'ru'], ['br', 've'], ['za', 'et'],
  ].map((p) => p.sort().join('-')),
);
function faithClash(a: string, b: string): boolean {
  const fa = countryById(a).faith;
  const fb = countryById(b).faith;
  if ((fa === 'covenant' && fb === 'blade') || (fa === 'blade' && fb === 'covenant')) return true;
  return fa === 'polaris' && fb === 'polaris';
}

/** 맞수 사이: 태평양 연합 ↔ 대륙 협약, 러시아 ↔ 유럽 연합, 중국 ↔ 인도(항로 다툼), 신앙 충돌 */
export function isRival(a: string, b: string): boolean {
  const ba = countryById(a).bloc;
  const bb = countryById(b).bloc;
  const pair = [ba, bb].sort().join('-');
  if (pair === 'continental-pacific') return true;
  if ((a === 'ru' && bb === 'europe') || (b === 'ru' && ba === 'europe')) return true;
  const ab = [a, b].sort().join('-');
  if (ab === 'cn-in') return true;
  if (ab === 'cn-tw' || ab === 'in-pk' || ab === 'ir-sa') return true; // 11-26 새 나라 맞수
  if (NEW_RIVALS.has(ab)) return true; // 11-27 새 나라 18개 맞수
  if (isArchRival(a, b)) return true; // 11-26 나라마다 정한 숙적(data/archRivals.ts)
  return faithClash(a, b);
}

export function sameBloc(a: string, b: string): boolean {
  const ba = countryById(a).bloc;
  return ba !== 'independent' && ba === countryById(b).bloc;
}

interface Ctx {
  w: WorldState;
  nations: Record<string, NationState>;
  rng: Rng;
  t: number;
  player: string;
  playerDefense: number;
  /** 내가 점령한 도시 지키기: 반란 확률 배율 · 방어 배율 */
  playerHold: { rebel: number; defense: number };
  /** 파병 부대가 지켜 주는 나라(도시 방어 배율) */
  deployHelp: Record<string, number>;
  /** 11-27 AI 나라 체제 효과(전투력·바다 건너 공격·지킬 때) */
  govEff: Record<string, AiGovEff>;
}
/** AI 나라 체제 효과(비율, 0이면 없음) */
export interface AiGovEff {
  power?: number;
  overseas?: number;
  defense?: number;
}

function log(ctx: Ctx, kind: EventKind, text: string, ...who: string[]) {
  ctx.w.events.unshift({ t: ctx.t, kind, text, mine: who.includes(ctx.player) });
  if (ctx.w.events.length > EVENT_LOG_MAX) ctx.w.events.length = EVENT_LOG_MAX;
}

const nm = (id: string) => countryById(id).name;

/** 받침에 맞는 조사(이/가, 을/를, 과/와, 은/는) */
function hasBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}
export const ga = (w: string) => w + (hasBatchim(w) ? '이' : '가');
export const eul = (w: string) => w + (hasBatchim(w) ? '을' : '를');
export const gwa = (w: string) => w + (hasBatchim(w) ? '과' : '와');

/** 내 나라가 지금 싸우는 나라 수 */
export function playerFronts(w: WorldState, player: string): number {
  return COUNTRIES.filter((c) => c.id !== player && isAlive(w, c.id) && relationOf(w, player, c.id) === '전쟁').length;
}

function startWar(ctx: Ctx, attacker: string, defender: string, why: string) {
  // 11-27 1장(취임 100일): 내 나라는 전쟁에 휘말리지 않음(나라를 키우는 때)
  if (ctx.w.act === 1 && (attacker === ctx.player || defender === ctx.player)) {
    ctx.w.pairs[pairKey(attacker, defender)].tension = 0;
    return;
  }
  const p = ctx.w.pairs[pairKey(attacker, defender)];
  p.rel = '전쟁';
  p.tension = 0;
  p.weariness = 0;
  log(ctx, '외교', `${ga(nm(attacker))} ${nm(defender)}에 선전포고했어요. (${why})`, attacker, defender);
  // 연합국이 끌려 들어옴
  for (const [side, enemy] of [
    [defender, attacker],
    [attacker, defender],
  ]) {
    for (const ally of COUNTRIES.map((c) => c.id)) {
      if (ally === side || ally === enemy || !isAlive(ctx.w, ally)) continue;
      if (ctx.w.act === 1 && (ally === ctx.player || enemy === ctx.player)) continue;
      if (relationOf(ctx.w, ally, side) !== '연합') continue;
      if (enemy === ctx.player && playerFronts(ctx.w, ctx.player) >= ME_MAX_FRONTS) continue; // 11-27 한꺼번에 몰려오지 않게
      const q = ctx.w.pairs[pairKey(ally, enemy)];
      if (q.rel !== '중립') continue;
      if (!ctx.rng.chance(ally === ctx.player ? ALLY_JOIN_ME : ALLY_JOIN_CHANCE)) continue;
      q.rel = '전쟁';
      q.tension = 0;
      q.weariness = 0;
      log(ctx, '외교', `${ga(nm(ally))} 연합국 ${eul(nm(side))} 도와 ${gwa(nm(enemy))} 전쟁에 들어갔어요.`, ally, enemy, side);
    }
  }
}

/**
 * AI 판단 밖에서 바로 선전포고(11-26: 분쟁 지역·자원 전쟁, 연합 배신). 연합국이 끌려 들어오는 규칙도 같음.
 * w의 관계·소식·씨앗을 바꿈.
 */
export function declareWar(w: WorldState, t: number, player: string, attacker: string, defender: string, why: string): void {
  const p = w.pairs[pairKey(attacker, defender)];
  if (!p || p.rel === '전쟁' || !isAlive(w, attacker) || !isAlive(w, defender)) return;
  const ctx: Ctx = { w, nations: {}, rng: new Rng(w.seed), t, player, playerDefense: 1, playerHold: { rebel: 1, defense: 1 }, deployHelp: {}, govEff: {} };
  startWar(ctx, attacker, defender, why);
  w.seed = ctx.rng.seed;
}

function diplomacy(ctx: Ctx) {
  const { w, rng } = ctx;
  for (const [key, p] of Object.entries(w.pairs)) {
    const [a, b] = key.split('|');
    if (!isAlive(w, a) || !isAlive(w, b)) continue;
    const pa = pInfo(w, a);
    const pb = pInfo(w, b);
    const mult = (pa.tension + pb.tension) / 2;
    if (p.rel === '전쟁') {
      p.weariness += 1;
      const peace = ((pa.peace + pb.peace) / 2) * (isLosing(w, a) || isLosing(w, b) ? LOSING_PEACE_MULT : 1);
      if (rng.chance(TRUCE_BASE * peace * (1 + p.weariness / WEARINESS_SCALE))) {
        p.rel = '휴전';
        p.tension = TRUCE_START_TENSION;
        p.weariness = 0;
        log(ctx, '외교', `${gwa(nm(a))} ${ga(nm(b))} 휴전했어요.`, a, b);
      }
      continue;
    }
    if (p.rel === '연합') continue;
    let rise: number;
    if (sameBloc(a, b)) rise = -TENSION_DECAY;
    else if (isRival(a, b)) {
      rise = (p.rel === '휴전' ? TENSION_TRUCE : TENSION_NEUTRAL) * mult;
      if (faithClash(a, b)) rise += TENSION_FAITH;
      if (isArchRival(a, b)) rise += TENSION_ARCH * mult;
    } else {
      const neighbor = countryById(a).continent === countryById(b).continent;
      rise = (mult - 1) * TENSION_OTHER_LEADER + (neighbor ? TENSION_OTHER_NEIGHBOR : -TENSION_OTHER_NEIGHBOR);
      if (p.rel === '휴전') rise -= TRUCE_COOLDOWN;
    }
    // 11-30 판 성격(평화 0.7 · 균형 1 · 전쟁 1.35): 긴장이 오르는 속도만 바꿈
    if (rise > 0) rise *= w.mood ?? 1;
    p.tension = Math.max(0, p.tension + rise * rng.range(0.5, 1.5));
    if (p.rel === '휴전' && p.tension === 0 && !isRival(a, b)) {
      p.rel = '중립';
      log(ctx, '외교', `${gwa(nm(a))} ${nm(b)} 사이 긴장이 풀려 평화를 되찾았어요.`, a, b);
      continue;
    }
    if (p.tension >= TENSION_MAX) {
      // 더 공격적인 쪽이 먼저 친다
      const [att, def] = pa.aggression >= pb.aggression ? [a, b] : [b, a];
      // 11-28 내 나라 ICBM 억지력: 상대가 물러설 수 있음
      if (def === ctx.player && !rng.chance(deterMul(w, def, att))) {
        p.tension = TENSION_MAX * 0.7;
        log(ctx, '외교', `${ga(nm(att))} ${nm(def)}의 ICBM이 두려워 전쟁 직전에 물러섰어요.`, att, def);
        continue;
      }
      startWar(ctx, att, def, p.rel === '휴전' ? '휴전이 깨짐' : '긴장이 한계에 다다름');
    }
  }
  // 신앙 사건: "고대 성지"를 두고 빛의 언약 ↔ 성검 교단
  if (rng.chance(FAITH_EVENT_CHANCE)) {
    const covenant = COUNTRIES.filter((c) => c.faith === 'covenant' && isAlive(w, c.id));
    const blade = COUNTRIES.filter((c) => c.faith === 'blade' && isAlive(w, c.id));
    if (covenant.length && blade.length) {
      const a = rng.pick(covenant).id;
      const b = rng.pick(blade).id;
      const what = rng.pick(['성지 충돌', '순례자 공격', '신앙 지도자 선동']);
      const p = w.pairs[pairKey(a, b)];
      if (p.rel !== '전쟁') p.tension = Math.min(TENSION_MAX - 1, p.tension + FAITH_EVENT_TENSION);
      log(ctx, '신앙', `고대 성지에서 ${what}! ${gwa(nm(a))} ${nm(b)} 사이 긴장이 크게 올랐어요.`, a, b);
    }
  }
}

/** 11-26 새 나라 특수 능력: 자기 땅 방어 때 힘 배율 */
export const HOME_GUARD: Record<string, number> = { tw: 1.25, pl: 1.15, ph: 1.2, et: 1.25, ar: 1.15, cl: 1.2, ca: 1.2, it: 1.1, gr: 1.2 };
/** 11-28 ICBM: 실제 핵보유국이 처음 가진 수(내 나라는 전략군 사령부에서 늘림) */
export const DEFAULT_ICBM: Record<string, number> = { us: 5, ru: 5, cn: 4, uk: 2, fr: 2, in: 2, pk: 1, kp: 1, il: 1 };
export const ICBM_MAX = 5;
export const icbmOf = (w: WorldState, id: string) => (w.icbm ?? DEFAULT_ICBM)[id] ?? 0;
/** ICBM 억지력: 상대가 ICBM이 없으면 한 기당 8%씩(최대 40%) 덜 덤빔. 서로 있으면 10%만 */
export function deterMul(w: WorldState, def: string, att: string): number {
  const d = icbmOf(w, def);
  if (!d) return 1;
  return icbmOf(w, att) ? 0.9 : Math.max(0.6, 1 - 0.08 * d);
}

/** 11-26 파키스탄 핵 억지: 다른 나라가 이 나라에 침공을 걸 확률 배율 */
export const DETERRENCE: Record<string, number> = { pk: 0.7, fr: 0.75 };

function power(ctx: Ctx, country: string, troops: number, defending: boolean, overseas: boolean): number {
  const c = countryById(country);
  // 11-26 난이도: 한국을 뺀 AI 나라는 병사 한 명의 힘도 조금 셈(미국 > 중국 > 러시아)
  // 11-27 4막: 막이 오를수록 AI 나라 병사가 세짐
  const actQ = country === ctx.player ? 1 : 1 + (actAi(ctx.w) - 1) * ACT_QUALITY_SHARE;
  const quality = (1 + (aiStrength(country, ctx.player) - 1) * AI_QUALITY_SHARE) * growQuality(ctx.w, country) * actQ;
  const ge = ctx.govEff[country];
  let pw = troops * (0.5 + c.military / 100) * quality * (1 + (ge?.power ?? 0)) * ctx.rng.range(0.75, 1.25);
  if (defending) {
    if (country === 'ru') pw *= 1.25; // 혹한 요새
    if (country === 'ua') pw *= 1.2; // 국토 방위 의지
    pw *= HOME_GUARD[country] ?? 1; // 11-26 새 나라: 호저 전략·동쪽 방패·섬 7천 개
    pw *= growFort(ctx.w, country); // 11-26 AI 성장: 요새
    pw *= 1 + (ge?.defense ?? 0); // 11-27 체제
  } else if (overseas) {
    const pen = country === 'us' ? US_OVERSEAS : OVERSEAS_PENALTY;
    pw *= Math.min(1, (pen + (1 - pen) * growOverseas(ctx.w, country)) * (1 + (ge?.overseas ?? 0))); // 11-26 AI 성장: 세력이 크면 바다 건너도 덜 약해짐 · 11-27 해군 통치
  }
  return pw;
}

/** 바다를 건너야 하는가(같은 지역이거나 튀르키예의 해협이면 아님) */
function isOverseas(from: string, cityHome: string): boolean {
  const a = countryById(from).continent;
  const b = countryById(cityHome).continent;
  if (a === b) return false;
  const strait = new Set(['eurona', 'sahar']);
  return !(from === 'tr' && strait.has(b));
}

function invasions(ctx: Ctx) {
  const { w, rng, nations } = ctx;
  for (const att of COUNTRIES.map((c) => c.id)) {
    if (!isAlive(w, att)) continue;
    if (att === ctx.player && w.act === 1) continue; // 11-27 1막: 내 나라 군은 먼저 치지 않음
    const agg = pInfo(w, att).aggression * growReach(w, att);
    const enemies = COUNTRIES.map((c) => c.id).filter(
      (b) => b !== att && isAlive(w, b) && relationOf(w, att, b) === '전쟁',
    );
    for (const def of enemies) {
      // 11-27 밸런스(패권 견제): 내 나라가 세계를 많이 차지할수록 나와 싸우는 나라들이 더 자주·더 세게 쳐들어옴
      const hegemon = def === ctx.player ? 1 + HEGEMON_POWER * Math.max(0, frontOf(w, def).length / FRONT.length - HEGEMON_FROM) / (1 - HEGEMON_FROM) : 1;
      const bonus = (def === ctx.player ? PLAYER_TARGET_BONUS : 1) * (DETERRENCE[def] ?? 1) * hegemon * (def === ctx.player ? deterMul(w, def, att) : 1);
      if (!rng.chance(INVADE_CHANCE * agg * bonus)) continue;
      // 11-28: 수도는 원래 주인만 가짐(함락 불가)
      const targets = frontOf(w, def).filter((id) => !(cityById(id).capital && att !== homeOf(w, id)));
      if (!targets.length) continue;
      // 가까운 도시(같은 대륙)를 먼저, 수도는 마지막에, 원래 내 도시였던 곳(되찾기)을 더 노림
      const target = rng.weighted(targets, (id) => {
        const c = cityById(id);
        return (
          (c.capital && targets.length > 1 ? 0.3 : 1) *
          (c.home === att ? 3 : 1) *
          (isOverseas(att, c.home) ? OVERSEAS_ATTACK_RATE : 1) *
          // 11-28 AI 강화: 내 나라를 칠 땐 점령지·방어도 낮은 곳을 노림
          (def === ctx.player ? (c.home !== def ? AI_WEAK_OCC : 1) * (1 + AI_WEAK_DEF * Math.max(0, 1 - w.defense[id] / CITY_DEFENSE_MAX)) : 1)
        );
      });
      if (!target) continue;
      const na = nations[att];
      const nd = nations[def];
      // 전선이 많으면 병력이 나뉨
      const commit = (na.troops * ATTACK_COMMIT) / Math.sqrt(enemies.length);
      const cost = commit * ATTACK_COST_PER_TROOP;
      if (commit < 1000 || na.treasury < cost) continue;
      na.treasury -= cost;
      const city = cityById(target);
      const overseas = isOverseas(att, city.home);
      const garrison = nd.troops * DEFEND_COMMIT;
      // 연합국 가운데 공격국과 전쟁 중인 나라가 함께 지킴
      let allyHelp = 0;
      for (const ally of COUNTRIES.map((c) => c.id)) {
        if (ally === def || ally === att || !isAlive(w, ally)) continue;
        if (relationOf(w, ally, def) === '연합' && relationOf(w, ally, att) === '전쟁') {
          allyHelp += nations[ally].troops * DEFEND_COMMIT * ALLY_DEFEND_SHARE;
        }
      }
      const ap = power(ctx, att, commit, false, overseas) * hegemon;
      let dp = power(ctx, def, garrison + allyHelp, true, false);
      if (city.capital) dp *= CAPITAL_DEFENSE;
      dp *= instDefense(city.name) * (ctx.deployHelp[def] ?? 1);
      if (homeOf(w, target) === def) dp *= HOMELAND_DEFENSE;
      if (targets.length === 1) dp *= LAST_STAND_DEFENSE;
      if (def === ctx.player && homeOf(w, target) === def) dp *= PLAYER_HOME_DEFENSE * ctx.playerDefense;
      // 내가 만든 부대가 지켜 줌(내 땅 · 점령지 모두)
      if (def === ctx.player) dp *= ctx.playerHold.defense;
      const ratio = ap / Math.max(1, dp);
      na.troops = Math.max(0, na.troops - commit * 0.2 * Math.min(2, 1 / ratio));
      nd.troops = Math.max(0, nd.troops - garrison * 0.12 * Math.min(2, ratio));
      const p = w.pairs[pairKey(att, def)];
      p.weariness += 1;
      const prevOwner = w.owner[target];
      const won = ap > dp * CAPTURE_MARGIN;
      if (won) w.defense[target] -= SIEGE_DAMAGE * Math.min(2, ratio);
      // 11-26: 내 나라가 막아 내면 버리고 간 장비를 노획(나라 예산)
      if (!won && def === ctx.player) {
        const bounty = Math.round(commit * DEFEND_BOUNTY);
        nd.treasury += bounty;
        log(ctx, '전투', `${ga(nm(att))} ${eul(city.name)} 쳤지만 막아 냈어요! 🛡️ 노획 나라 예산 +${bounty.toLocaleString('ko-KR')}`, att, def);
      }
      if (won && w.defense[target] <= 0) {
        noteCapture(w, target, att);
        w.owner[target] = att;
        if (att === ctx.player) {
          // 11-26: 내 나라 군이 차지하면 전리품(11-27 따라오는 내정 도시·수도 국고·멸망 국고까지)
          const sp = spoilsOf(w, target, def, nd.treasury);
          nd.treasury = Math.max(0, nd.treasury - sp.take);
          na.treasury += sp.loot;
          log(ctx, '점령', `💰 ${city.name} 전리품 나라 예산 +${sp.loot.toLocaleString('ko-KR')}${sp.note}`, att, def);
        }
        w.defense[target] = CAPTURED_DEFENSE;
        p.weariness += 4;
        const verb = city.home === att ? '되찾았어요' : '점령했어요';
        log(ctx, '점령', `${ga(nm(att))} ${nm(prevOwner)}의 ${eul(city.name)} ${verb}.`, att, def);
        if (!isAlive(w, def)) log(ctx, '멸망', `${nm(def)}의 마지막 도시가 무너졌어요.`, def, att);
      } else if (att === ctx.player || (def === ctx.player && won)) {
        const left = Math.max(0, Math.round(w.defense[target]));
        log(
          ctx,
          '전투',
          won
            ? `${ga(nm(att))} ${nm(def)}의 ${eul(city.name)} 몰아붙였어요. 방어도 ${left} 남음.`
            : `${ga(nm(att))} ${nm(def)}의 ${eul(city.name)} 공격했지만 막혔어요.`,
          att,
          def,
        );
      }
    }
  }
}

/** 점령지 반란: 원래 주인에게 돌아감(망한 나라는 되살아남) */
function rebellions(ctx: Ctx) {
  const { w, rng, nations } = ctx;
  for (const c of CITIES) {
    if (!c.front) continue;
    const occ = w.owner[c.id];
    if (occ === homeOf(w, c.id)) continue;
    const faithDiff = countryById(occ).faith !== countryById(c.home).faith;
    const an = w.annex?.[c.id];
    if (occ === ctx.player && an?.mode === 'puppet') continue; // 꼭두각시 정부는 반란 대신 이탈(annex.ts)
    const modeK = occ === ctx.player && an?.mode === 'base' ? BASE_REBEL : 1; // 11-27 군사 기지는 반란이 드묾
    const sweep = an?.sweepUntil && an.sweepUntil > ctx.t ? 1 - 0.25 * (an.sweepStars ?? 1) : 1;
    const hold = occ === ctx.player ? ctx.playerHold.rebel * (an?.mode ? modeK : an?.stage === '민정' ? CIVIL_REBEL : 1) * sweep : 1;
    if (!rng.chance(REBEL_CHANCE * (faithDiff ? REBEL_FAITH_MULT : 1) * hold)) continue;
    const revived = !isAlive(w, c.home);
    noteCapture(w, c.id, c.home);
    w.owner[c.id] = c.home;
    w.defense[c.id] = CAPTURED_DEFENSE;
    if (revived) nations[c.home].troops = Math.max(nations[c.home].troops, REVIVE_TROOPS);
    log(
      ctx,
      '점령',
      revived
        ? `${c.name}에서 반란! ${ga(nm(c.home))} 되살아났어요.`
        : `${c.name}에서 반란! ${nm(occ)}의 점령이 끝나고 ${nm(c.home)} 땅으로 돌아갔어요.`,
      occ,
      c.home,
    );
  }
}

/** 도시 방어도가 조금씩 회복 */
function regen(w: WorldState) {
  for (const c of CITIES) w.defense[c.id] = Math.min(CITY_DEFENSE_MAX, w.defense[c.id] + CITY_DEFENSE_REGEN * growRegen(w, w.owner[c.id]));
}

/** AI 판단 한 번(실제 15분마다). w와 nations를 바꾼다 */
export function aiTick(
  w: WorldState,
  nations: Record<string, NationState>,
  t: number,
  player: string,
  /** 내 나라 도시 방어 추가 배율(장군) */
  playerDefense = 1,
  playerHold: { rebel: number; defense: number } = { rebel: 1, defense: 1 },
  deployHelp: Record<string, number> = {},
  /** 11-27 AI 나라 체제 효과 */
  govEff: Record<string, AiGovEff> = {},
): void {
  const ctx: Ctx = { w, nations, rng: new Rng(w.seed), t, player, playerDefense, playerHold, deployHelp, govEff };
  diplomacy(ctx);
  invasions(ctx);
  rebellions(ctx);
  syncFollowers(w);
  regen(w);
  w.seed = ctx.rng.seed;
}

export function cloneWorld(w: WorldState): WorldState {
  const pairs: Record<string, PairState> = {};
  for (const [k, p] of Object.entries(w.pairs)) pairs[k] = { ...p };
  return { ...w, personalities: { ...w.personalities }, pairs, owner: { ...w.owner }, defense: { ...w.defense }, events: [...w.events] };
}
