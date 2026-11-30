// 11-30 2차 수정안 ⑤: 직접 조작하는 콘텐츠 1차 12가지(★). 한 판 1~3분, 한 손으로.
//  원칙: 맡기면 90점, 결재는 100점, 직접 하면 최대 130점. 모든 놀이에 "맡기기"가 있고, 같은 놀이는 하루 3번까지만 큰 보상.
//  전투 B1 미사일 요격전 · B2 FPV 드론 돌격 · B3 잠수함 사냥 · B9 전선 그리기 · B11 도시 방어
//  훈련 T1 장애물 코스 · T2 낙하산 강하 · T4 저격   국정 G1 예산 블록 · G2 재난 지휘 · G8 인사 청문회(hiring.ts)   도전 C1 오늘의 도전
import type { MinistryId } from '../data/cabinet';
import { CITY_DEFENSE_MAX } from './balance';
import { statCap, type StatId } from '../data/officers';
import { cityCiv, civOf } from './civ';
import { councilOf } from './council';
import { goalsOf } from './goals';
import { gainStatExp, note } from './officer';
import { originEff } from './origin';
import { Rng } from './rng';
import { budgetPerDay, type GameState } from './state';
import { citiesOf } from './world';

export type PlayId = 'intercept' | 'fpv' | 'sonar' | 'front' | 'cityDef' | 'obstacle' | 'para' | 'sniper' | 'budget' | 'disaster';
export type PlayKind = '전투' | '훈련' | '국정';
export interface PlayDef {
  id: PlayId;
  code: string;
  kind: PlayKind;
  icon: string;
  name: string;
  how: string;
  /** 언제 실전에서 나오나 */
  when: string;
  /** 잘하면 받는 것(연습·도전 보상 설명) */
  gain: string;
  /** 맡길 때 점수의 바탕이 되는 지도자 스탯 */
  stat: StatId;
  /** 이 놀이로 직접 도울 수 있는 부처 계획 */
  mins?: MinistryId[];
  /** 몇 장부터 연습장에 열리나 */
  act: number;
}
export const PLAYS: PlayDef[] = [
  { id: 'intercept', code: 'B1', kind: '전투', icon: '🚀', name: '미사일 요격전', how: '떨어지는 미사일을 톡 눌러 요격탄을 쏴요', when: '내 도시가 미사일 공격을 받을 때', gain: '방어도 회복 · 포격 경험', stat: '포격', mins: ['mnd'], act: 2 },
  { id: 'fpv', code: 'B2', kind: '전투', icon: '🛸', name: 'FPV 드론 돌격', how: '끌어서 조종해 장애물을 피하고 표적에 닿아요', when: '대전투 전 사전 타격', gain: '국방비 · 전술 경험', stat: '전술', mins: ['mnd', 'nis'], act: 2 },
  { id: 'sonar', code: 'B3', kind: '전투', icon: '📡', name: '잠수함 사냥', how: '핑으로 좁히고 폭뢰를 떨어뜨려요', when: '해협 봉쇄 · 호송', gain: '나라 예산(통행료) · 정보 경험', stat: '정보', mins: ['mofs'], act: 3 },
  { id: 'front', code: 'B9', kind: '전투', icon: '🗺️', name: '전선 그리기', how: '손가락으로 길을 그려 적을 양쪽에서 감싸요', when: '대전투의 세 번째 방식', gain: '국방비 · 전술 경험', stat: '전술', mins: ['mnd'], act: 2 },
  { id: 'cityDef', code: 'B11', kind: '전투', icon: '🏙️', name: '도시 방어', how: '방공·전차·보병을 길목에 놓고 버텨요', when: '적 반격 · 수도 방어', gain: '방어도 회복 · 통솔 경험', stat: '통솔', mins: ['mnd', 'mois'], act: 1 },
  { id: 'obstacle', code: 'T1', kind: '훈련', icon: '🏃', name: '장애물 코스', how: '뛰기와 숙이기를 박자에 맞춰요', when: '체력 훈련', gain: '체력 경험', stat: '체력', act: 1 },
  { id: 'para', code: 'T2', kind: '훈련', icon: '🪂', name: '낙하산 강하', how: '바람을 보고 좌우로 끌어 착지점에 내려요', when: '잠입 훈련', gain: '은밀·체력 경험', stat: '은밀', act: 1 },
  { id: 'sniper', code: 'T4', kind: '훈련', icon: '🎯', name: '저격', how: '바람과 거리를 보정해 한 발씩 쏴요', when: '사격 훈련', gain: '사격 경험', stat: '사격', act: 1 },
  { id: 'budget', code: 'G1', kind: '국정', icon: '🧩', name: '예산 블록', how: '블록을 빈틈없이 끼워요', when: '기획재정부 계획 돕기', gain: '나라 예산 · 정치 경험', stat: '정치', mins: ['mof', 'moti', 'mss', 'molit', 'msit', 'moe'], act: 1 },
  { id: 'disaster', code: 'G2', kind: '국정', icon: '🚁', name: '재난 지휘', how: '헬기와 구조대를 급한 곳부터 보내요', when: '재난 사건', gain: '민심 · 군수 경험', stat: '군수', mins: ['mois', 'mohw', 'mcee', 'mafra', 'mfds'], act: 1 },
];
export const playById = (id: PlayId) => PLAYS.find((p) => p.id === id)!;

/* ───────── 숫자 ───────── */
/** 같은 놀이는 하루(실제 24시간) 이만큼만 큰 보상 */
export const PLAY_DAILY = 3;
/** 연습 보상: 스탯 경험치(점수 100점 기준) · 그 뒤는 10% */
export const PLAY_EXP = 60;
/** 직접 도운 계획의 효과: 점수 100점에 +30% */
export const HELP_MAX = 0.3;
/** 맡기기 점수: 55 + 스탯 몫 30(상한 85) */
export const DELEGATE_BASE = 55;
export const DELEGATE_STAT = 30;
/** 오늘의 도전: 한 판 60점 넘기면 💎, 세 판 모두 넘기면 덤 */
export const DAILY_PASS = 60;
export const DAILY_RUBY = 8;
export const DAILY_ALL = { ruby: 16, boosts: 2 };
/** 별: 60 · 80 · 95점 */
export const starsOf = (score: number) => (score >= 95 ? 3 : score >= 80 ? 2 : score >= 60 ? 1 : 0);

const DAY = 24 * 3600e3;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

export interface PlaysState {
  /** 실제 날짜 번호(worldMs / 24h)와 그날 놀이별 횟수 */
  day: number;
  n: Partial<Record<PlayId, number>>;
  best: Partial<Record<PlayId, number>>;
  total: number;
  /** 오늘의 도전: 그날 3판과 통과 여부 */
  daily: { day: number; ids: PlayId[]; done: boolean[]; all: boolean };
}
export const dayOf = (s: GameState) => Math.floor(s.worldMs / DAY);
/** 오늘의 도전 3판: 날짜와 판 씨앗으로 정함(전투·훈련·국정에서 하나씩) */
export function dailyPick(seed: number, day: number): PlayId[] {
  const rng = new Rng(((seed ^ 0xda11) + day * 7919) >>> 0);
  return (['전투', '훈련', '국정'] as PlayKind[]).map((k) => rng.pick(PLAYS.filter((p) => p.kind === k)).id);
}
export function playsOf(s: GameState): PlaysState {
  const day = dayOf(s);
  const p = s.plays ?? { day, n: {}, best: {}, total: 0, daily: { day: -1, ids: [], done: [], all: false } };
  const n = p.day === day ? p.n : {};
  const daily = p.daily.day === day ? p.daily : { day, ids: dailyPick(s.world.seed, day), done: [false, false, false], all: false };
  return p.day === day && p.daily === daily ? p : { ...p, day, n, daily };
}
/** 오늘 큰 보상이 남은 횟수 */
export const playLeft = (s: GameState, id: PlayId) => Math.max(0, PLAY_DAILY - (playsOf(s).n[id] ?? 0));
export const playOpen = (s: GameState, id: PlayId) => s.world.act == null || (s.world.act ?? 1) >= playById(id).act;
/** 맡기기 점수(55~85): 관련 스탯이 상한에 가까울수록 높음. 직접 하면 100점까지 */
export function delegateScore(s: GameState, id: PlayId): number {
  const d = playById(id);
  const cap = statCap(s.player.rankIndex);
  return Math.round(DELEGATE_BASE + DELEGATE_STAT * clamp((s.officer.stats[d.stat] ?? 0) / Math.max(1, cap), 0, 1));
}
/** 프로게이머 출신: 직접 조작 보상 +15%(⑥에서 직업이 들어오면 켜짐) */
export const playBonus = (s: GameState) => 1 + originEff(s, 'play');

const me = (s: GameState) => s.player.countryId;
const addMoney = (s: GameState, v: number, def = false): GameState => {
  const n = s.nations[me(s)];
  return { ...s, nations: { ...s.nations, [me(s)]: def ? { ...n, def: (n.def ?? 0) + v } : { ...n, treasury: n.treasury + v } } };
};
const addExp = (s: GameState, stats: StatId[], exp: number): { state: GameState; up: number } => {
  const o = structuredClone(s.officer);
  let up = 0;
  for (const id of stats) up += gainStatExp(o, id, exp / stats.length, statCap(s.player.rankIndex));
  return { state: { ...s, officer: o }, up };
};

/** 놀이마다 큰 보상(k = 점수/100 × 덤 배율) */
function reward(s: GameState, id: PlayId, k: number): { state: GameState; text: string } {
  const hour = Math.max(50, budgetPerDay(s, me(s)));
  const exp = (stats: StatId[]) => {
    const r = addExp(s, stats, PLAY_EXP * k);
    return { state: r.state, text: `${stats.join('·')} 경험 +${Math.round(PLAY_EXP * k)}${r.up ? ` (스탯 +${r.up})` : ''}` };
  };
  switch (id) {
    case 'obstacle':
      return exp(['체력']);
    case 'para':
      return exp(['은밀', '체력']);
    case 'sniper':
      return exp(['사격']);
    case 'intercept':
    case 'cityDef': {
      // 가장 약한 내 도시의 방어도를 회복
      const mine = citiesOf(s.world, me(s));
      const weak = mine.sort((a, b) => (s.world.defense[a] ?? 0) - (s.world.defense[b] ?? 0))[0];
      const v = Math.round(12 * k);
      const e = addExp(s, [id === 'intercept' ? '포격' : '통솔'], PLAY_EXP * 0.5 * k);
      if (!weak) return { state: e.state, text: '경험 +' };
      const world = { ...e.state.world, defense: { ...e.state.world.defense, [weak]: Math.min(CITY_DEFENSE_MAX, (s.world.defense[weak] ?? 0) + v) } };
      return { state: { ...e.state, world }, text: `가장 약한 도시 방어도 +${v} · ${id === 'intercept' ? '포격' : '통솔'} 경험 +${Math.round(PLAY_EXP * 0.5 * k)}` };
    }
    case 'fpv':
    case 'front': {
      const v = Math.round(hour * 1.5 * k);
      const e = addExp(s, ['전술'], PLAY_EXP * 0.5 * k);
      return { state: addMoney(e.state, v, true), text: `국방비 +${v.toLocaleString('ko-KR')} · 전술 경험 +${Math.round(PLAY_EXP * 0.5 * k)}` };
    }
    case 'sonar': {
      const v = Math.round(hour * 1.5 * k);
      const e = addExp(s, ['정보'], PLAY_EXP * 0.5 * k);
      return { state: addMoney(e.state, v), text: `나라 예산 +${v.toLocaleString('ko-KR')} · 정보 경험 +${Math.round(PLAY_EXP * 0.5 * k)}` };
    }
    case 'budget': {
      const v = Math.round(hour * 2 * k);
      const e = addExp(s, ['정치'], PLAY_EXP * 0.5 * k);
      return { state: addMoney(e.state, v), text: `나라 예산 +${v.toLocaleString('ko-KR')} · 정치 경험 +${Math.round(PLAY_EXP * 0.5 * k)}` };
    }
    case 'disaster': {
      const civ = structuredClone(civOf(s));
      const low = citiesOf(s.world, me(s))
        .map((c) => ({ c, l: cityCiv(s, c).loyalty }))
        .sort((a, b) => a.l - b.l)
        .slice(0, 3);
      const v = Math.round(4 * k);
      for (const x of low) civ.cities[x.c] = { ...cityCiv(s, x.c), loyalty: Math.min(100, x.l + v) };
      const e = addExp({ ...s, civ }, ['군수'], PLAY_EXP * 0.5 * k);
      return { state: e.state, text: `민심 낮은 도시 ${low.length}곳 +${v} · 군수 경험 +${Math.round(PLAY_EXP * 0.5 * k)}` };
    }
  }
}

export interface PlayResult { state: GameState; score: number; stars: number; text: string; big: boolean; daily: string | null }
/**
 * 놀이 한 판 끝(연습장·오늘의 도전). score는 0~100. how: 직접 하면 그대로, 맡기면 delegateScore.
 * 하루 3번까지 큰 보상, 그 뒤는 10%.
 */
export function finishPlay(s0: GameState, id: PlayId, rawScore: number, how: '직접' | '맡김' = '직접'): PlayResult {
  const score = clamp(Math.round(how === '맡김' ? Math.min(rawScore, delegateScore(s0, id)) : rawScore));
  const p0 = playsOf(s0);
  const used = p0.n[id] ?? 0;
  const big = used < PLAY_DAILY;
  const k = (score / 100) * (big ? 1 : 0.1) * (how === '직접' ? playBonus(s0) : 1);
  const r = reward(s0, id, k);
  let s = r.state;
  const p: PlaysState = { ...p0, n: { ...p0.n, [id]: used + 1 }, best: { ...p0.best, [id]: Math.max(p0.best[id] ?? 0, score) }, total: p0.total + 1, daily: { ...p0.daily, done: [...p0.daily.done] } };
  // 오늘의 도전
  let daily: string | null = null;
  const di = p.daily.ids.findIndex((x, i) => x === id && !p.daily.done[i]);
  if (di >= 0 && how === '직접' && score >= DAILY_PASS) {
    p.daily.done[di] = true;
    let ruby = DAILY_RUBY;
    let boosts = 0;
    if (p.daily.done.every(Boolean) && !p.daily.all) {
      p.daily.all = true;
      ruby += DAILY_ALL.ruby;
      boosts = DAILY_ALL.boosts;
    }
    const g = goalsOf(s);
    s = { ...s, goals: { ...g, ruby: g.ruby + ruby }, officer: { ...s.officer, boosts: (s.officer.boosts ?? 0) + boosts } };
    daily = `🏅 오늘의 도전 ${p.daily.done.filter(Boolean).length}/3 · 💎 +${ruby}${boosts ? ` · 🎫 +${boosts}` : ''}`;
  }
  s = { ...s, plays: p };
  const d = playById(id);
  const text = `${d.icon} ${d.name} ${score}점${how === '맡김' ? '(맡김)' : ''} · ${r.text}${big ? '' : ' (오늘 큰 보상은 다 받았어요)'}`;
  s = { ...s, world: { ...s.world, events: [...s.world.events] } };
  note(s, text + (daily ? ` · ${daily}` : ''));
  return { state: s, score, stars: starsOf(score), text: r.text, big, daily };
}

/* ───────── 국무회의 계획 직접 돕기 ───────── */
/** 이 부처 계획을 도울 때 하는 놀이 */
export function playForMinistry(min: MinistryId): PlayId {
  return PLAYS.find((p) => p.mins?.includes(min))?.id ?? 'budget';
}
/** 진행 중인 계획을 직접 돕기: 점수만큼 그 계획 효과 +(최대 +30%). 계획 하나에 한 번 */
export function helpPlan(s: GameState, planId: number, rawScore: number): { state: GameState; pct: number } {
  const c = councilOf(s);
  const p = c.plans.find((x) => x.id === planId);
  if (!p || p.st !== 'run' || p.help != null) return { state: s, pct: 0 };
  const help = Math.round(HELP_MAX * clamp(rawScore) * playBonus(s)) / 100;
  const pct = Math.round(help * 100);
  const ns: GameState = { ...s, council: { ...c, plans: c.plans.map((x) => (x.id === planId ? { ...x, help } : x)) }, world: { ...s.world, events: [...s.world.events] } };
  note(ns, `🎮 ${p.whoName} ${p.role}의 계획을 직접 도왔어요. 이 계획의 효과 +${pct}%`);
  return { state: ns, pct };
}

/** 탭 배지: 오늘의 도전에서 아직 안 한 판 수 */
export const playsBadge = (s: GameState) => {
  const p = playsOf(s);
  return p.daily.done.filter((x) => !x).length;
};
