// 11-29 대장 결정 2번: 경제 위기 막기.
// 경보 5단계(정상·주의·경계·심각·위기) · 조기 경보 지표 8개(물가·집값·가계 빚·환율·외환 보유고·국채 금리·은행 건전성·무역 수지)
// 위기 6종(금융·집값·외환·나라 빚·물가 폭등·공급망)마다 압력 0~100. 100이면 그 위기가 터짐(3일).
// 조치 카드 18개로 미리 막고, 심각이면 비상경제회의(72시간 3단계), 터지면 IMF 지원(빨리 끝내는 대신 7일 긴축).
// 달성: 위기 없이 30일 · 경계→정상 되돌리기 · 터진 위기 2일 안에 끝내기.
import { registerDomRows } from './domestic';
import { atWar } from './codes';
import { postPower } from './cabinet';
import { addPresMod } from './approval';
import { pushReport } from './report';
import { goalsOf } from './goals';
import { polityOf, withPolity, type EconState } from './polity';
import { baseOf, neutralRate } from './econ';
import { pressureOf } from './pressure';
import { relationOf } from './world';
import { COUNTRIES } from '../data/world';
import { budgetPerDay, type GameState } from './state';

const H = 3600e3;
const DAY = 24 * H;

export type RiskKind = 'bank' | 'house' | 'fx' | 'debt' | 'cpi' | 'supply';
export const RISKS: Record<RiskKind, { icon: string; name: string; hit: string }> = {
  bank: { icon: '🏦', name: '금융위기', hit: '주가 −25% · 성장 −3 · 지지도 −5' },
  house: { icon: '🏚️', name: '집값 붕괴', hit: '집값 −20 · 가계 빚 부담 · 지지도 −3' },
  fx: { icon: '💱', name: '외환 위기', hit: '환율 폭등 · 나라 예산 −10% · 지지도 −4' },
  debt: { icon: '📜', name: '나라 빚 위기', hit: '국채가 안 팔림 · 나라 예산 −20%' },
  cpi: { icon: '🔥', name: '물가 폭등', hit: '물가 +5%p · 지지도 −6' },
  supply: { icon: '🚢', name: '공급망 위기', hit: '자원 생산 −30% · 성장 −1' },
};
export const RISK_IDS = Object.keys(RISKS) as RiskKind[];
export const STAGES = ['정상', '주의', '경계', '심각', '위기'] as const;
export const STAGE_AT = [0, 25, 45, 65, 100];
export const CRISIS_DAYS = 3;

export type Ind = 'debt' | 'fxRes' | 'bondY' | 'bank' | 'trade';
type FxKey = Ind | 'cpi' | 'house' | 'growth' | 'p_bank' | 'p_house' | 'p_fx' | 'p_debt' | 'p_cpi' | 'p_supply';
export interface RiskFx {
  k: FxKey;
  /** 시간당 */
  v: number;
  untilMs: number;
  why: string;
}
export interface Council {
  startMs: number;
  endMs: number;
  stage: 1 | 2 | 3 | 4;
  cause?: RiskKind;
  right?: boolean;
  plan?: 'tight' | 'boost' | 'reform';
  talk?: 'honest' | 'calm' | 'blame';
}
export interface RiskState {
  debt: number;
  fxRes: number;
  bondY: number;
  bank: number;
  trade: number;
  p: Record<RiskKind, number>;
  active: { kind: RiskKind; startMs: number; untilMs: number } | null;
  fx: RiskFx[];
  cool: Record<string, number>;
  /** 11-29 💎 조치 대기 없애기 오늘 횟수 */
  rush?: { day: number; n: number };
  /** 11-29 💰 긴급 재정 투입 오늘 횟수 */
  fund?: { day: number; n: number };
  council: Council | null;
  imfUntil: number;
  /** 위기 없이 지낸 시작 시각 */
  calmSince: number;
  /** 가장 높이 올라간 경보 단계(되돌리기 보상) */
  peak: number;
  hourMs: number;
  got: string[];
  log: string[];
}

const FX_BASE = 4000;
export const riskOf = (s: GameState): RiskState =>
  s.risk ?? { debt: 85, fxRes: FX_BASE, bondY: 0, bank: 80, trade: 10, p: { bank: 0, house: 0, fx: 0, debt: 0, cpi: 0, supply: 0 }, active: null, fx: [], cool: {}, council: null, imfUntil: 0, calmSince: s.worldMs, peak: 0, hourMs: s.worldMs, got: [], log: [] };
const withRisk = (s: GameState, f: (r: RiskState) => void): GameState => {
  const r = structuredClone(riskOf(s));
  f(r);
  return { ...s, risk: r };
};
/** 11-29 지금 터져 있는 경제 위기(경보판 위기 또는 경기 과열로 터진 금융위기·집값 폭락) 중 늦게 끝나는 것 */
export function crisisNow(s: GameState): { kind: RiskKind; untilMs: number } | null {
  const a = s.risk?.active;
  const e = s.polity?.econ.crisis;
  const live = (u?: number) => (u ?? 0) > s.worldMs;
  const x = a && live(a.untilMs) ? { kind: a.kind, untilMs: a.untilMs } : null;
  const y = e && live(e.untilMs) ? { kind: e.kind as RiskKind, untilMs: e.untilMs } : null;
  if (x && y) return x.untilMs >= y.untilMs ? x : y;
  return x ?? y;
}
/** 터진 위기를 ms만큼 줄임(둘 다). 다 줄이면 바로 끝남(다음 판단 때 정리) */
export function shortenCrisis(s: GameState, ms: number): GameState {
  let ns = s;
  const a = ns.risk?.active;
  if (a) ns = { ...ns, risk: { ...ns.risk!, active: { ...a, untilMs: Math.max(ns.worldMs, a.untilMs - ms) } } };
  const e = ns.polity?.econ.crisis;
  if (e && e.untilMs > ns.worldMs) {
    const until = Math.max(ns.worldMs, e.untilMs - ms);
    // 다 줄였으면 바로 끝(경기 과열 게이지도 다시 0부터)
    ns = withPolity(ns, { econ: { ...polityOf(ns).econ, crisis: until <= ns.worldMs ? null : { ...e, untilMs: until } } });
  }
  return ns;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const r1 = (v: number) => Math.round(v * 10) / 10;
const fxSum = (r: RiskState, s: GameState, k: FxKey) => r.fx.filter((f) => f.k === k && f.untilMs > s.worldMs).reduce((a, f) => a + f.v, 0);

/** 지금 경보 단계(0~4)와 가장 높은 압력 */
export function riskLevel(s: GameState): { stage: number; top: RiskKind; v: number } {
  const r = riskOf(s);
  if (r.active) return { stage: 4, top: r.active.kind, v: 100 };
  let top: RiskKind = 'bank';
  for (const k of RISK_IDS) if (r.p[k] > r.p[top]) top = k;
  const v = r.p[top];
  const stage = v >= STAGE_AT[3] ? 3 : v >= STAGE_AT[2] ? 2 : v >= STAGE_AT[1] ? 1 : 0;
  return { stage, top, v };
}
/** 지금 속도면 다음 단계까지 남은 시간(시간) */
export function hoursToNext(s: GameState): number | null {
  const r = riskOf(s);
  const { stage, top } = riskLevel(s);
  if (stage >= 3 && !r.active) {
    const rate = trendOf(s)[top];
    return rate > 0 ? (100 - r.p[top]) / rate : null;
  }
  if (stage >= 4) return null;
  const rate = trendOf(s)[top];
  return rate > 0 ? (STAGE_AT[stage + 1] - r.p[top]) / rate : null;
}

/** 지표가 가리키는 압력(목표). 지금 압력은 이쪽으로 시간당 움직임 */
export function targets(s: GameState): Record<RiskKind, number> {
  const r = riskOf(s);
  const e = polityOf(s).econ;
  const b = baseOf(s);
  const add = (k: RiskKind) => fxSum(r, s, `p_${k}` as FxKey);
  return {
    bank: clamp((80 - r.bank) * 2.2 + Math.max(0, r.debt - 100) * 1.2 + add('bank'), 0, 130),
    house: clamp(Math.max(0, e.house - 12) * 2.4 + Math.max(0, r.debt - 95) * 1.5 + add('house'), 0, 130),
    fx: clamp(Math.max(0, e.fx - 116) * 3 + Math.max(0, FX_BASE * 0.6 - r.fxRes) / 20 + add('fx'), 0, 130),
    debt: clamp(Math.max(0, r.bondY - e.rate - 1) * 28 + add('debt'), 0, 130),
    cpi: clamp(Math.max(0, e.cpi - b.cpi - 2.5) * 10 + add('cpi'), 0, 130),
    supply: clamp(Math.max(0, -r.trade) * 1.2 + (atWar(s) ? 5 : 0) + add('supply'), 0, 130),
  };
}
/** 압력이 시간당 오르는 속도(+면 나빠짐) */
export function trendOf(s: GameState): Record<RiskKind, number> {
  const r = riskOf(s);
  const t = targets(s);
  const out = {} as Record<RiskKind, number>;
  for (const k of RISK_IDS) out[k] = r1((t[k] - r.p[k]) * 0.08);
  return out;
}

/* ───────── 조치 카드 18개 ───────── */
export interface RiskAct {
  id: string;
  icon: string;
  name: string;
  /** 주로 막는 위기 */
  for: RiskKind[];
  /** 하루 수입 × days */
  days: number;
  cool: number;
  text: string;
  /** 비상경제회의·조건 */
  need?: 'ally' | 'oil' | 'crisis';
}
export const ACTS: RiskAct[] = [
  { id: 'loan', icon: '🏠', name: '대출 조이기', for: ['house', 'bank'], days: 0, cool: 24, text: '집값·가계 빚 ↓ 48시간 · 성장 조금 ↓' },
  { id: 'rate', icon: '⬆️', name: '긴급 금리 인상', for: ['cpi', 'fx'], days: 0, cool: 24, text: '기준금리 +0.5%p 바로 · 물가·환율 ↓ · 주가 ↓' },
  { id: 'swap', icon: '🤝', name: '통화 스와프', for: ['fx'], days: 0.2, cool: 72, text: '연합국과 · 외환 보유고 +800 · 환율 ↓', need: 'ally' },
  { id: 'oil', icon: '🛢️', name: '비축유 풀기', for: ['cpi', 'supply'], days: 0, cool: 48, text: '석유 20개 · 물가 −0.6%p · 공급망 ↓', need: 'oil' },
  { id: 'check', icon: '🧪', name: '은행 점검', for: ['bank'], days: 0.3, cool: 24, text: '은행 건전성 +15(6시간에 걸쳐)' },
  { id: 'cut', icon: '✂️', name: '예산 줄이기', for: ['debt'], days: 0, cool: 72, text: '국채 금리 −0.6 · 나라 예산 −5% 72시간 · 지지도 −2' },
  { id: 'deposit', icon: '🛡️', name: '예금자 보호', for: ['bank'], days: 0.5, cool: 48, text: '은행 건전성 +10 · 금융위기 압력 −15' },
  { id: 'public', icon: '🏘️', name: '공공 주택', for: ['house'], days: 1, cool: 72, text: '집값 72시간 동안 내려감 · 민심 조금 ↑' },
  { id: 'holdtax', icon: '🧾', name: '보유세 올리기', for: ['house', 'debt'], days: 0, cool: 72, text: '집값 ↓ · 나라 예산 +3% 72시간 · 지지도 −2' },
  { id: 'export', icon: '📦', name: '수출 지원', for: ['fx', 'supply'], days: 0.8, cool: 72, text: '무역 수지 +15 72시간' },
  { id: 'reserve', icon: '💵', name: '외환 비축', for: ['fx'], days: 1.5, cool: 48, text: '외환 보유고 +400' },
  { id: 'bondcut', icon: '📜', name: '국채 발행 줄이기', for: ['debt'], days: 0, cool: 48, text: '국채 금리 −0.4 · 성장 −0.2' },
  { id: 'taxup', icon: '💼', name: '임시 세금', for: ['debt'], days: 0, cool: 96, text: '국채 금리 −0.3 · 나라 예산 +5% 72시간 · 지지도 −2' },
  { id: 'tariff', icon: '🛃', name: '관세 낮추기', for: ['cpi'], days: 0, cool: 48, text: '물가 −0.4%p · 무역 수지 −5' },
  { id: 'price', icon: '🏷️', name: '가격 단속', for: ['cpi'], days: 0.1, cool: 24, text: '물가 −0.3%p · 지지도 +1' },
  { id: 'stock', icon: '📦', name: '자원 비축', for: ['supply'], days: 1, cool: 72, text: '공급망 압력 −20 72시간' },
  { id: 'route', icon: '🧭', name: '무역로 나누기', for: ['supply', 'fx'], days: 1, cool: 96, text: '무역 수지 +8 · 공급망 압력 −15 96시간' },
  { id: 'local', icon: '🏭', name: '국산화 사업', for: ['supply'], days: 3, cool: 168, text: '공급망 압력 −30 7일' },
  // ── 11-29 대장 추가 요청: 위기가 터진 뒤 회복 조치(터진 위기를 빨리 끝냄) ──
  { id: 'bailout', icon: '🏦', name: '은행 구제', for: ['bank'], days: 2, cool: 48, text: '은행 건전성 +25 · 금융위기 24시간 단축', need: 'crisis' },
  { id: 'buyhouse', icon: '🏚️', name: '미분양 매입', for: ['house'], days: 1.5, cool: 48, text: '집값 +8 · 가계 빚 −5 · 집값 붕괴 24시간 단축', need: 'crisis' },
  { id: 'fxsell', icon: '💱', name: '외환 시장 개입', for: ['fx'], days: 0, cool: 24, text: '외환 보유고 −600 · 환율 −6 · 외환 위기 24시간 단축', need: 'crisis' },
  { id: 'debtswap', icon: '📜', name: '국채 만기 연장', for: ['debt'], days: 1, cool: 48, text: '국채 금리 −1 · 나라 빚 위기 24시간 단축', need: 'crisis' },
  { id: 'voucher', icon: '🎟️', name: '생활비 상품권', for: ['cpi'], days: 1.5, cool: 48, text: '물가 −1%p · 지지도 +3 · 물가 폭등 18시간 단축', need: 'crisis' },
  { id: 'airlift', icon: '✈️', name: '긴급 수입', for: ['supply'], days: 1, cool: 48, text: '공급망 압력 −30 · 공급망 위기 24시간 단축', need: 'crisis' },
  { id: 'jobs', icon: '👷', name: '공공 일자리', for: ['bank', 'house', 'fx', 'debt', 'cpi', 'supply'], days: 2, cool: 72, text: '성장 +0.3 · 지지도 +2 · 위기 12시간 단축', need: 'crisis' },
  { id: 'stimulus', icon: '💸', name: '경기 부양 패키지', for: ['bank', 'house', 'fx', 'debt', 'cpi', 'supply'], days: 3, cool: 96, text: '성장 +0.5 · 주가 +80 · 국채 금리 +0.3 · 위기 24시간 단축', need: 'crisis' },
  { id: 'confid', icon: '📺', name: '신뢰 회복 캠페인', for: ['bank', 'house', 'fx', 'debt', 'cpi', 'supply'], days: 0.2, cool: 24, text: '위기 압력 모두 −5 · 지지도 +1 · 위기 6시간 단축', need: 'crisis' },
  { id: 'rebound', icon: '🌱', name: '회복 가속', for: ['bank', 'house', 'fx', 'debt', 'cpi', 'supply'], days: 1, cool: 72, text: '위기 압력 모두 −8 · 성장 +0.3(72시간에 걸쳐)' },
];
/** 회복 조치가 줄이는 위기 시간(시간) */
const SHORTEN: Record<string, number> = { bailout: 24, buyhouse: 24, fxsell: 24, debtswap: 24, voucher: 18, airlift: 24, jobs: 12, stimulus: 24, confid: 6 };
export const actById = (id: string) => ACTS.find((a) => a.id === id)!;
const income = (s: GameState) => Math.max(1, budgetPerDay(s, s.player.countryId));
export const actCost = (s: GameState, a: RiskAct) => Math.round(income(s) * a.days);
/** 경제부총리·중앙은행 총재·금융위원장 능력: 효과 배율 */
export const skillMult = (s: GameState) => 1 + 0.2 * Math.min(2, postPower(s, 'bok'));
export const hasAlly = (s: GameState) => COUNTRIES.some((c) => c.id !== s.player.countryId && relationOf(s.world, s.player.countryId, c.id) === '연합');

export function canAct(s: GameState, id: string): string | null {
  const a = actById(id);
  if (!a) return '없는 조치예요';
  const r = riskOf(s);
  if ((r.cool[id] ?? 0) > s.worldMs) return '다시 쓰려면 기다려야 해요';
  if (a.need === 'ally' && !hasAlly(s)) return '연합국이 있어야 해요';
  if (a.need === 'oil' && (s.economy.stock.석유 ?? 0) < 20) return '석유 20개 필요';
  if (a.need === 'crisis') {
    const c = crisisNow(s);
    if (!c) return '위기가 터졌을 때 쓰는 회복 조치예요';
    if (!a.for.includes(c.kind)) return `${a.for.map((k) => RISKS[k].name).join('·')} 때 써요`;
  }
  if (id === 'fxsell' && r.fxRes < 800) return '외환 보유고가 모자라요';
  if (s.nations[s.player.countryId].treasury < actCost(s, a)) return '나라 예산이 모자라요';
  return null;
}
function nudgeEcon(s: GameState, patch: Partial<Record<'cpi' | 'house' | 'growth' | 'rate' | 'fx' | 'stock', number>>): GameState {
  const e = { ...polityOf(s).econ } as EconState;
  for (const [k, v] of Object.entries(patch)) (e as unknown as Record<string, number>)[k] = r1(((e as unknown as Record<string, number>)[k] ?? 0) + v!);
  e.rate = clamp(e.rate, 0.5, Math.max(8, neutralRate(s) * 2));
  return withPolity(s, { econ: e });
}
/** 11-29 고과금 밸런스: 💎로 조치 대기 없애기(하루 3번, 25 → 38 → 56) */
export const RUSH_MAX = 3;
export const rushPrice = (n: number) => Math.round(25 * Math.pow(1.5, n));
export const rushToday = (s: GameState) => {
  const r = riskOf(s).rush;
  return r && r.day === Math.floor(s.worldMs / (24 * 3600e3)) ? r.n : 0;
};
export function canRush(s: GameState, id: string): string | null {
  if ((riskOf(s).cool[id] ?? 0) <= s.worldMs) return '기다릴 필요가 없어요';
  const n = rushToday(s);
  if (n >= RUSH_MAX) return `오늘 ${RUSH_MAX}번 다 했어요`;
  if ((s.goals?.ruby ?? 0) < rushPrice(n)) return `루비 ${rushPrice(n)} 필요`;
  return null;
}
export function rushAct(s: GameState, id: string): GameState {
  if (canRush(s, id)) return s;
  const n = rushToday(s);
  const g = goalsOf(s);
  const r = riskOf(s);
  const cool = { ...r.cool };
  delete cool[id];
  return { ...s, goals: { ...g, ruby: g.ruby - rushPrice(n) }, risk: { ...r, cool, rush: { day: Math.floor(s.worldMs / (24 * 3600e3)), n: n + 1 } } };
}
export function doAct(s: GameState, id: string): GameState {
  if (canAct(s, id)) return s;
  const a = actById(id);
  const m = skillMult(s);
  const me = s.player.countryId;
  let ns: GameState = { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - actCost(s, a) } } };
  const fx: RiskFx[] = [];
  const until = (h: number) => ns.worldMs + h * H;
  const why = `${a.icon} ${a.name}`;
  let r = structuredClone(riskOf(ns));
  switch (id) {
    case 'loan':
      fx.push({ k: 'house', v: -0.25 * m, untilMs: until(48), why }, { k: 'debt', v: -0.2 * m, untilMs: until(48), why }, { k: 'growth', v: -0.01, untilMs: until(48), why });
      break;
    case 'rate':
      ns = nudgeEcon(ns, { rate: 0.5, cpi: -0.3 * m, fx: -2 * m, stock: -60 });
      break;
    case 'swap':
      r.fxRes += 800 * m;
      ns = nudgeEcon(ns, { fx: -3 * m });
      break;
    case 'oil':
      ns = { ...ns, economy: { ...ns.economy, stock: { ...ns.economy.stock, 석유: ns.economy.stock.석유 - 20 } } };
      ns = nudgeEcon(ns, { cpi: -0.6 * m });
      fx.push({ k: 'p_supply', v: -10, untilMs: until(48), why });
      break;
    case 'check':
      fx.push({ k: 'bank', v: 2.5 * m, untilMs: until(6), why });
      break;
    case 'cut':
      r.bondY -= 0.6 * m;
      fx.push({ k: 'p_debt', v: -10, untilMs: until(72), why });
      ns = addPresMod(ns, why, -2, 48);
      break;
    case 'deposit':
      r.bank += 10 * m;
      r.p.bank = Math.max(0, r.p.bank - 15 * m);
      break;
    case 'public':
      fx.push({ k: 'house', v: -0.3 * m, untilMs: until(72), why });
      break;
    case 'holdtax':
      fx.push({ k: 'house', v: -0.2 * m, untilMs: until(72), why });
      ns = addPresMod(ns, why, -2, 48);
      break;
    case 'export':
      fx.push({ k: 'trade', v: 15, untilMs: until(72), why });
      break;
    case 'reserve':
      r.fxRes += 400 * m;
      break;
    case 'bondcut':
      r.bondY -= 0.4 * m;
      ns = nudgeEcon(ns, { growth: -0.2 });
      break;
    case 'taxup':
      r.bondY -= 0.3 * m;
      ns = addPresMod(ns, why, -2, 48);
      break;
    case 'tariff':
      ns = nudgeEcon(ns, { cpi: -0.4 * m });
      r.trade -= 5;
      break;
    case 'price':
      ns = nudgeEcon(ns, { cpi: -0.3 * m });
      ns = addPresMod(ns, why, 1, 24);
      break;
    case 'stock':
      fx.push({ k: 'p_supply', v: -20 * m, untilMs: until(72), why });
      break;
    case 'route':
      fx.push({ k: 'trade', v: 8, untilMs: until(96), why }, { k: 'p_supply', v: -15 * m, untilMs: until(96), why });
      break;
    case 'local':
      fx.push({ k: 'p_supply', v: -30 * m, untilMs: until(168), why });
      break;
    case 'bailout':
      r.bank = Math.min(100, r.bank + 25 * m);
      break;
    case 'buyhouse':
      ns = nudgeEcon(ns, { house: 8 * m });
      r.debt -= 5 * m;
      break;
    case 'fxsell':
      r.fxRes -= 600;
      ns = nudgeEcon(ns, { fx: -6 * m });
      break;
    case 'debtswap':
      r.bondY -= 1 * m;
      break;
    case 'voucher':
      ns = nudgeEcon(ns, { cpi: -1 * m });
      ns = addPresMod(ns, why, 3, 48);
      break;
    case 'airlift':
      r.p.supply = Math.max(0, r.p.supply - 30 * m);
      break;
    case 'jobs':
      ns = nudgeEcon(ns, { growth: 0.3 * m });
      ns = addPresMod(ns, why, 2, 48);
      break;
    case 'stimulus':
      ns = nudgeEcon(ns, { growth: 0.5 * m, stock: 80 * m });
      r.bondY += 0.3;
      break;
    case 'confid':
      for (const k of RISK_IDS) r.p[k] = Math.max(0, r.p[k] - 5 * m);
      ns = addPresMod(ns, why, 1, 24);
      break;
    case 'rebound':
      for (const k of RISK_IDS) r.p[k] = Math.max(0, r.p[k] - 8 * m);
      fx.push({ k: 'growth', v: 0.3 / 72, untilMs: until(72), why });
      break;
  }
  // 위 nudge·addPresMod가 risk를 건드리지 않으므로 r을 그대로 씀
  r = { ...r, fx: [...r.fx.filter((f) => f.untilMs > ns.worldMs), ...fx], cool: { ...r.cool, [id]: ns.worldMs + a.cool * H }, log: [`${why}`, ...r.log].slice(0, 30) };
  ns = { ...ns, risk: r };
  if (SHORTEN[id]) ns = shortenCrisis(ns, SHORTEN[id] * m * H);
  return ns;
}
/** 예산 효과(예산 줄이기 −5%, 보유세·임시 세금 +3·5%) */
const budgetActs = (s: GameState) => {
  const r = riskOf(s);
  let v = 0;
  const live = (id: string, h: number) => (r.cool[id] ?? 0) - actById(id).cool * H + h * H > s.worldMs;
  if (live('cut', 72)) v -= 0.05;
  if (live('holdtax', 72)) v += 0.03;
  if (live('taxup', 72)) v += 0.05;
  return v;
};

/* ───────── 11-29 💰 긴급 재정 투입(나라 예산으로 빠르게 회복) ───────── */
/** 하루 수입의 몇 일치를 쏟아붓나 */
export const FUND_DAYS = [1, 2, 4, 8] as const;
/** 같은 날 다시 쓰면 1.5배씩 비싸짐 */
export const fundToday = (s: GameState) => {
  const f = riskOf(s).fund;
  return f && f.day === Math.floor(s.worldMs / DAY) ? f.n : 0;
};
export const fundCost = (s: GameState, days: number) => Math.round(income(s) * days * Math.pow(1.5, fundToday(s)));
/** 효과 미리 보기: 위기 중이면 줄어드는 시간, 아니면 줄어드는 압력 */
export function fundEffect(s: GameState, days: number): { hours: number; top: number; rest: number } {
  const m = skillMult(s);
  if (crisisNow(s)) return { hours: Math.round(days * 12 * m), top: 0, rest: 0 };
  return { hours: 0, top: Math.round(days * 8 * m), rest: Math.round(days * 3 * m) };
}
export function canFund(s: GameState, days: number): string | null {
  if (!s.polity) return '경제 상황판이 아직 준비 중이에요';
  const lv = riskLevel(s);
  if (!crisisNow(s) && lv.v < 10) return '지금은 쏟아부을 만큼 위험하지 않아요';
  if (fundToday(s) >= 3) return '오늘은 3번까지만 투입할 수 있어요(국회 승인)';
  const cost = fundCost(s, days);
  if (s.nations[s.player.countryId].treasury < cost) return `나라 예산 ${cost.toLocaleString('ko-KR')} 필요`;
  return null;
}
export function fund(s: GameState, days: number): GameState {
  if (canFund(s, days)) return s;
  const me = s.player.countryId;
  const cost = fundCost(s, days);
  const eff = fundEffect(s, days);
  const top = riskLevel(s).top;
  let ns: GameState = { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - cost } } };
  // 경제 숫자도 제자리로 끌어옴(물가·환율·집값·주가)
  const e = polityOf(ns).econ;
  const b = baseOf(ns);
  const pull = Math.min(0.6, 0.08 * days);
  ns = nudgeEcon(ns, { cpi: (b.cpi - e.cpi) * pull, fx: (100 - e.fx) * pull, house: (0 - e.house) * pull * (e.house < 0 ? 1 : 0.5), stock: Math.max(0, 2500 - e.stock) * pull * 0.5 });
  if (eff.hours) ns = shortenCrisis(ns, eff.hours * H);
  ns = withRisk(ns, (r) => {
    if (!eff.hours) for (const k of RISK_IDS) r.p[k] = Math.max(0, r.p[k] - (k === top ? eff.top : eff.rest));
    r.bank = Math.min(100, r.bank + days * 2);
    r.fund = { day: Math.floor(s.worldMs / DAY), n: fundToday(s) + 1 };
    r.log.unshift(`💰 긴급 재정 ${cost.toLocaleString('ko-KR')} 투입 · ${eff.hours ? `위기 ${eff.hours}시간 단축` : `${RISKS[top].name} 압력 −${eff.top}`}`);
  });
  // 큰 돈을 풀면 나라 빚이 조금 늘어남
  if (days >= 4) ns = withRisk(ns, (r) => (r.bondY += 0.05 * days));
  return ns;
}

/* ───────── 비상경제회의 ───────── */
export function canCouncil(s: GameState): string | null {
  const r = riskOf(s);
  if (r.council && r.council.endMs > s.worldMs) return '회의 중이에요';
  if (riskLevel(s).stage < 3) return '경보가 심각일 때 열 수 있어요';
  return null;
}
export function openCouncil(s: GameState): GameState {
  if (canCouncil(s)) return s;
  return withRisk(s, (r) => {
    r.council = { startMs: s.worldMs, endMs: s.worldMs + 72 * H, stage: 1 };
    r.log.unshift('🚨 비상경제회의를 열었어요');
  });
}
/** 1단계: 원인 고르기(맞으면 대책 효과 1.5배) */
export function councilCause(s: GameState, k: RiskKind): GameState {
  const c = riskOf(s).council;
  if (!c || c.stage !== 1) return s;
  const right = riskLevel(s).top === k;
  return withRisk(s, (r) => {
    r.council = { ...c, stage: 2, cause: k, right };
    r.log.unshift(right ? `🎯 원인을 정확히 짚었어요: ${RISKS[k].name}` : `🤔 원인을 ${RISKS[k].name}(으)로 봤지만 빗나갔어요`);
  });
}
export const PLANS = {
  tight: { icon: '🧊', name: '긴축', text: '나라 빚·물가·외환 압력 크게 ↓ · 지지도 −3', hit: ['debt', 'cpi', 'fx'] as RiskKind[] },
  boost: { icon: '🔥', name: '부양', text: '금융·집값·공급망 압력 크게 ↓ · 물가 조금 ↑', hit: ['bank', 'house', 'supply'] as RiskKind[] },
  reform: { icon: '🧩', name: '구조 개혁', text: '모든 압력 조금씩 ↓ 72시간', hit: RISK_IDS },
};
export function councilPlan(s: GameState, p: keyof typeof PLANS): GameState {
  const c = riskOf(s).council;
  if (!c || c.stage !== 2) return s;
  const mult = (c.right ? 1.5 : 1) * skillMult(s);
  const big = p === 'reform' ? 12 : 30;
  let ns = withRisk(s, (r) => {
    for (const k of PLANS[p].hit) r.fx.push({ k: `p_${k}` as FxKey, v: -big * mult, untilMs: s.worldMs + 72 * H, why: `🚨 회의 대책: ${PLANS[p].name}` });
    for (const k of PLANS[p].hit) r.p[k] = Math.max(0, r.p[k] - (p === 'reform' ? 8 : 15) * mult);
    r.council = { ...c, stage: 3, plan: p };
  });
  if (p === 'tight') ns = addPresMod(ns, '🧊 긴축 대책', -3, 72);
  if (p === 'boost') ns = nudgeEcon(ns, { cpi: 0.4 });
  return ns;
}
export const TALKS = {
  honest: { icon: '🙇', name: '솔직하게 털어놓기', text: '지지도 +3 (70%) · 아니면 −1' },
  calm: { icon: '😌', name: '안심시키기', text: '지지도 +1 · 시장 진정(주가 +)' },
  blame: { icon: '👉', name: '전 정부 탓하기', text: '지지도 +2 (40%) · 아니면 −3' },
};
export function councilTalk(s: GameState, t: keyof typeof TALKS): GameState {
  const c = riskOf(s).council;
  if (!c || c.stage !== 3) return s;
  const roll = ((s.world.seed * 31 + Math.floor(s.worldMs / 60e3)) % 100) / 100;
  let ns = s;
  if (t === 'honest') ns = addPresMod(ns, '🙇 대국민 담화', roll < 0.7 ? 3 : -1, 72);
  if (t === 'calm') ns = nudgeEcon(addPresMod(ns, '😌 대국민 담화', 1, 48), { stock: 120 });
  if (t === 'blame') ns = addPresMod(ns, '👉 대국민 담화', roll < 0.4 ? 2 : -3, 72);
  return withRisk(ns, (r) => {
    r.council = { ...c, stage: 4, talk: t };
    r.log.unshift(`🎙️ 대국민 담화: ${TALKS[t].name}`);
  });
}

/* ───────── IMF ───────── */
export function canImf(s: GameState): string | null {
  const r = riskOf(s);
  if (!crisisNow(s)) return '위기가 터졌을 때만 요청할 수 있어요';
  if (r.imfUntil > s.worldMs) return '이미 IMF 지원을 받고 있어요';
  return null;
}
export function askImf(s: GameState): GameState {
  if (canImf(s)) return s;
  let ns = withRisk(s, (r) => {
    r.imfUntil = s.worldMs + 7 * DAY;
    r.fxRes += 1500;
    r.log.unshift('🏛️ IMF 지원을 받았어요. 7일 동안 긴축(나라 예산 −15%)');
  });
  ns = shortenCrisis(ns, 999 * DAY);
  ns = addPresMod(ns, '🏛️ IMF 구제 금융', -3, 7 * 24);
  return ns;
}

/* ───────── 시간 흐름 ───────── */
function startCrisis(s: GameState, k: RiskKind): GameState {
  let ns = withRisk(s, (r) => {
    r.active = { kind: k, startMs: s.worldMs, untilMs: s.worldMs + CRISIS_DAYS * DAY };
    r.p[k] = 60;
    r.calmSince = s.worldMs;
    r.log.unshift(`💥 ${RISKS[k].name}이(가) 터졌어요!`);
  });
  // 원래 경제 상황판(econ.ts) 위기도 같이(금융·집값)
  const e = polityOf(ns).econ;
  if ((k === 'bank' || k === 'house') && !e.crisis) ns = withPolity(ns, { econ: { ...e, crisis: { kind: k, untilMs: ns.worldMs + 2 * DAY }, stock: Math.round(e.stock * 0.75), house: k === 'house' ? r1(e.house - 20) : e.house } });
  if (k === 'cpi') ns = nudgeEcon(ns, { cpi: 5 });
  if (k === 'fx') ns = nudgeEcon(ns, { fx: 15 });
  return pushReport(ns, { icon: RISKS[k].icon, text: `${RISKS[k].name}이(가) 터졌습니다! ${RISKS[k].hit}. 경제 > 경제 위기에서 대책을 세우세요.` });
}
function award(s: GameState, key: string, ruby: number, boosts: number, text: string): GameState {
  if (riskOf(s).got.includes(key) && key !== 'fast') return s;
  let ns = withRisk(s, (r) => (r.got = [...r.got, key]));
  const g = goalsOf(ns);
  ns = { ...ns, goals: { ...g, ruby: g.ruby + ruby }, officer: { ...ns.officer, boosts: (ns.officer.boosts ?? 0) + boosts } };
  return pushReport(ns, { icon: '🏅', text: `${text} 💎${ruby}${boosts ? ` 🎫${boosts}` : ''}` });
}

export function riskTick(s: GameState): GameState {
  if (!s.polity) return s;
  let r = riskOf(s);
  if (s.risk && s.worldMs - r.hourMs < H) return s;
  const hours = Math.min(24, Math.max(1, Math.floor((s.worldMs - r.hourMs) / H)));
  let ns: GameState = s;
  const e = polityOf(ns).econ;
  const tariffs = pressureOf(ns).tariffs.filter((t) => t.to === ns.player.countryId && t.untilMs > ns.worldMs).length;
  r = structuredClone(r);
  r.hourMs = s.worldMs;
  for (let i = 0; i < hours; i++) {
    // 지표 움직임
    const ease = (neutralRate(ns) - e.rate) / Math.max(1, neutralRate(ns) * 0.35);
    const debtT = 85 + ease * 8 + Math.max(0, e.house) * 0.35;
    r.debt = r1(r.debt + (debtT - r.debt) * 0.03 + fxSum(r, ns, 'debt'));
    const tradeT = 15 - (atWar(ns) ? 8 : 0) - tariffs * 6 - Math.max(0, e.fx - 118) * 0.4;
    r.trade = r1(r.trade + (tradeT - r.trade) * 0.08 + fxSum(r, ns, 'trade') * 0.08);
    r.fxRes = Math.round(clamp(r.fxRes + r.trade * 0.6 + (FX_BASE - r.fxRes) * 0.02, 200, 20000));
    const bondT = e.rate + 0.6 + Math.max(0, r.debt - 100) * 0.03 + (r.active ? 1 : 0) + (r.imfUntil > ns.worldMs ? -0.5 : 0);
    r.bondY = r1(r.bondY + (bondT - r.bondY) * 0.05);
    const bankT = 82 - Math.max(0, e.house - 20) * 0.9 - Math.max(0, 2500 - e.stock) / 60 - Math.max(0, r.debt - 105) * 0.5;
    r.bank = r1(clamp(r.bank + (bankT - r.bank) * 0.05 + fxSum(r, ns, 'bank'), 0, 100));
    // 집값·물가·성장 조치 효과는 원래 경제 숫자에 바로
    const dh = fxSum(r, ns, 'house'), dg = fxSum(r, ns, 'growth');
    if (dh || dg) ns = nudgeEcon(ns, { house: dh, growth: dg });
    // 압력
    const t = targets({ ...ns, risk: r });
    // 새 판 처음 4일은 위기가 터지지 않음(심각까지만)
    const cap = ns.worldMs < 4 * DAY ? 80 : 100;
    for (const k of RISK_IDS) r.p[k] = r1(clamp(r.p[k] + (t[k] - r.p[k]) * 0.08, 0, cap));
  }
  r.fx = r.fx.filter((f) => f.untilMs > ns.worldMs);
  ns = { ...ns, risk: r };
  // 위기 끝
  if (r.active && r.active.untilMs <= ns.worldMs) {
    const fast = ns.worldMs - r.active.startMs <= 2 * DAY;
    const kind = r.active.kind;
    ns = withRisk(ns, (x) => {
      x.active = null;
      x.calmSince = ns.worldMs;
      x.log.unshift(`📈 ${RISKS[kind].name}이(가) 끝났어요`);
    });
    if (fast) ns = award(ns, `fast`, 30, 3, `🏅 위기의 지도자: ${RISKS[kind].name}을(를) 2일 안에 끝냈어요!`);
  }
  // 위기 시작
  const lv = riskLevel(ns);
  if (!riskOf(ns).active && lv.v >= 100) ns = startCrisis(ns, lv.top);
  // 달성: 경계 이상 → 정상으로 되돌리기
  const lv2 = riskLevel(ns);
  const rr = riskOf(ns);
  if (lv2.stage >= 2 && lv2.stage > rr.peak) ns = withRisk(ns, (x) => (x.peak = lv2.stage));
  if (lv2.stage === 0 && riskOf(ns).peak >= 2) {
    ns = withRisk(ns, (x) => (x.peak = 0));
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby + 10 }, officer: { ...ns.officer, boosts: (ns.officer.boosts ?? 0) + 5 } };
    ns = pushReport(ns, { icon: '📉', text: '경제 경보를 경계에서 정상으로 되돌렸습니다. 💎10 🎫5' });
  }
  // 달성: 위기 없이 30일
  if (!riskOf(ns).active && ns.worldMs - riskOf(ns).calmSince >= 30 * DAY) {
    ns = withRisk(ns, (x) => (x.calmSince = ns.worldMs));
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby + 60 }, risk: { ...riskOf(ns), got: [...riskOf(ns).got, `calm30-${Math.floor(ns.worldMs / DAY)}`] } };
    ns = pushReport(ns, { icon: '🏅', text: '경제 위기 없이 30일을 지냈습니다. 경제 영향력 +20 · 💎60' });
  }
  // 경계 이상이 되면 한 번 부관 보고
  if (lv2.stage >= 2 && !riskOf(ns).active && (rr.cool.warn ?? 0) <= ns.worldMs) {
    ns = withRisk(ns, (x) => (x.cool.warn = ns.worldMs + DAY));
    ns = pushReport(ns, { icon: '📉', text: `경제부총리 보고: 경제 경보가 ${STAGES[lv2.stage]}입니다. ${RISKS[lv2.top].name} 압력 ${Math.round(lv2.v)}. 경제 > 경제 위기에서 조치하세요.` });
  }
  return ns;
}

/** 경제 영향력 덤: 위기 없이 30일마다 +20(최대 60) */
export function riskInfluence(s: GameState): number {
  const n = riskOf(s).got.filter((g) => g.startsWith('calm30')).length;
  return Math.min(60, n * 20);
}

registerDomRows((s, key) => {
  if (!s.risk) return [];
  const r = riskOf(s);
  const out: Array<[string, number]> = [];
  const k = r.active && r.active.untilMs > s.worldMs ? r.active.kind : undefined;
  if (key === 'approval') {
    if (k === 'fx') out.push(['💱 외환 위기', -4]);
    if (k === 'cpi') out.push(['🔥 물가 폭등', -6]);
    if (k === 'house') out.push(['🏚️ 집값 붕괴', -3]);
  }
  if (key === 'budget') {
    if (k === 'fx') out.push(['💱 외환 위기', -0.1]);
    if (k === 'debt') out.push(['📜 나라 빚 위기', -0.2]);
    if (r.imfUntil > s.worldMs) out.push(['🏛️ IMF 긴축', -0.15]);
    const bv = budgetActs(s);
    if (bv) out.push(['🧾 위기 대응 재정', bv]);
  }
  if (key === 'res' && k === 'supply') out.push(['🚢 공급망 위기', -0.3]);
  if (key === 'economy' && k) out.push([`${RISKS[k].icon} ${RISKS[k].name}`, -6]);
  return out;
});

/** 11-30 긴급 지원 💱 통화 스와프: 모든 위험 압력 −20(경보 한 단계쯤), 외환 보유 조금 회복 */
export function swapLine(s: GameState): GameState {
  return withRisk(s, (r) => {
    for (const k of RISK_IDS) r.p[k] = Math.max(0, r.p[k] - 20);
    r.fxRes = Math.min(100, r.fxRes + 10);
    r.log.unshift('💱 통화 스와프를 맺어 경보를 한 단계 내렸어요');
  });
}

/** 11-30 돈을 한꺼번에 풀 때(후반 큰 사업·국부 펀드 큰 인출) 위험 압력을 조금 올림 */
export function addPressure(s: GameState, k: RiskKind, v: number): GameState {
  if (!s.polity) return s;
  return withRisk(s, (r) => {
    r.p[k] = Math.max(0, Math.min(100, r.p[k] + v));
  });
}
