// 11-29 내정 확장(대장 결정): ★ 10개 + 분야마다 2개 더 = 20개. 분야마다 "🌟 큰 국정" 탭 하나에 4개씩 모음(탭이 늘지 않게).
//  🛡️ 국방  ★무기 도입 사업 · ★연합 대훈련 · 민방위·대피소 · 병역·예비군
//  🌐 외교  ★국제기구 수장 선거 · ★평화 중재 · 개발 원조(ODA) · 교민 보호·인질 협상
//  🏛️ 내정  ★사법부와 큰 판결 · ★지방 소멸·균형 발전 · 치안·범죄 단속 · 복지 설계
//  💰 경제  ★해외 공장 유치전 · ★에너지 비율 · 식량 안보 · 최저임금·노사 협상
//  🎭 문화  ★올림픽·월드컵·엑스포 유치전 · ★세계유산 등재 · 도시 축제 · 노벨상·국가 시상
// 효과는 모두 법과 같은 이름(LawKey)으로 내서(registerDomRows) 예산·자원·분야 점수·지지도에 바로 반영.
import { CITIES, cityById } from '../data/cities';
import { COUNTRIES, countryById } from '../data/world';
import { KR_CITY_INFO } from '../data/krCities';
import { ALL_STATS } from '../data/stats2';
import { domOf, payTreasury, registerDomRows, withDom, type Rows } from './domestic';
import type { LawKey } from './laws';
import { addFavorNote, favorOf, civOf } from './civ';
import { addCareer, cabinetOf, ministryPower, postPower, type Person } from './cabinet';
import { isAlive, pairKey, relationOf } from './world';
import { myCityIds } from './zones';
import { Rng } from './rng';
import { priceBase, type GameState } from './state';
import { pushReport } from './report';

const H = 3600e3;
const DAY = 24 * H;

export type BigField = 'defense' | 'diplo' | 'society' | 'economy' | 'culture';
export type BigId =
  | 'arms' | 'drill' | 'shelter' | 'service'
  | 'unvote' | 'mediate' | 'oda' | 'evac'
  | 'court' | 'region' | 'police' | 'welfare'
  | 'fab' | 'energy' | 'food' | 'wage'
  | 'games' | 'heritage' | 'festival' | 'nobel';
export interface BigDef {
  id: BigId;
  field: BigField;
  icon: string;
  name: string;
  star: boolean;
  text: string;
}
export const BIG: BigDef[] = [
  { id: 'arms', field: 'defense', icon: '🛩️', name: '무기 도입 사업', star: true, text: '차기 전투기·잠수함·전차·방공을 국산 개발 / 미국산 / 유럽 공동 중 골라 들여와요.' },
  { id: 'drill', field: 'defense', icon: '🤝', name: '연합 대훈련', star: true, text: '연합국과 72시간 큰 훈련. 안보가 크게 오르지만 사이 나쁜 나라는 도발로 봐요.' },
  { id: 'shelter', field: 'defense', icon: '🚨', name: '민방위·대피소', star: false, text: '대피소를 5단계까지 짓고 사이렌 훈련을 해요. 미사일·폭격 때 민심이 덜 떨어져요.' },
  { id: 'service', field: 'defense', icon: '🪖', name: '병역·예비군', star: false, text: '복무 기간(18·21·24개월)을 정하고, 급할 땐 예비군을 24시간 소집해요.' },
  { id: 'unvote', field: 'diplo', icon: '🇺🇳', name: '국제기구 수장 선거', star: true, text: '우리 인물을 UN 사무총장·IMF 총재·WHO 사무총장 후보로 내 표를 모아요.' },
  { id: 'mediate', field: 'diplo', icon: '🕊️', name: '평화 중재', star: true, text: '다른 두 나라의 전쟁에 끼어들어 휴전을 이끌어요. 성공하면 외교 영향력이 크게 올라요.' },
  { id: 'oda', field: 'diplo', icon: '🏫', name: '개발 원조(ODA)', star: false, text: '학교·병원·도로를 지어 주고 호감과 외교 점수를 얻어요.' },
  { id: 'evac', field: 'diplo', icon: '✈️', name: '교민 보호·인질 협상', star: false, text: '해외 교민 위기가 생기면 철수 작전·협상·특수작전 중 골라요.' },
  { id: 'court', field: 'society', icon: '⚖️', name: '사법부와 큰 판결', star: true, text: '대법관을 앉히고, 가끔 나오는 큰 판결에 수용·반발·설득으로 맞서요.' },
  { id: 'region', field: 'society', icon: '🏘️', name: '지방 소멸·균형 발전', star: true, text: '인구가 줄어드는 지방 도시에 공공기관 이전·청년 정착 지원을 해요.' },
  { id: 'police', field: 'society', icon: '🚓', name: '치안·범죄 단속', star: false, text: '범죄율이 오르면 사회·민심이 떨어져요. 단속 작전으로 낮춰요.' },
  { id: 'welfare', field: 'society', icon: '🏥', name: '복지 설계', star: false, text: '연금·건강보험·기본소득 중 방향을 골라요. 민심과 나라 살림이 갈려요.' },
  { id: 'fab', field: 'economy', icon: '🏭', name: '해외 공장 유치전', star: true, text: '세계 기업의 반도체·배터리 공장을 다른 나라와 입찰로 다퉈 우리 도시에 데려와요.' },
  { id: 'energy', field: 'economy', icon: '⚡', name: '에너지 비율', star: true, text: '원전·석탄가스·재생 비율을 정해요. 전기값·탄소 압박·수입 의존이 달라져요.' },
  { id: 'food', field: 'economy', icon: '🌾', name: '식량 안보', star: false, text: '곡물을 3단계까지 비축해 흉년·봉쇄에 대비해요.' },
  { id: 'wage', field: 'economy', icon: '💵', name: '최저임금·노사 협상', star: false, text: '7일마다 최저임금을 정해요. 노동계·재계가 줄다리기해요.' },
  { id: 'games', field: 'culture', icon: '🏟️', name: '올림픽·월드컵·엑스포 유치전', star: true, text: '표를 얻어 유치 → 경기장 공사 → 7일 대회(날마다 응원·메달).' },
  { id: 'heritage', field: 'culture', icon: '🏯', name: '세계유산 등재', star: true, text: '도시 유적·자연을 신청 → 72시간 심사 → 통과하면 관광·문화가 영구히 올라요.' },
  { id: 'festival', field: 'culture', icon: '🎆', name: '도시 축제', star: false, text: '도시마다 축제 하나. 열면 그 도시 민심·관광·문화 점수가 올라요.' },
  { id: 'nobel', field: 'culture', icon: '🏅', name: '노벨상·국가 시상', star: false, text: '과학자·작가 인물을 후보로 내 수상하면 명성·외교가 올라요.' },
];
export const bigById = (id: BigId) => BIG.find((b) => b.id === id)!;
export const bigOfField = (f: BigField) => BIG.filter((b) => b.field === f);

/* ───────── 상태 ───────── */
export interface BigEff {
  key: LawKey;
  v: number;
  /** Infinity = 영구 */
  untilMs: number;
  why: string;
}
export interface BigRun {
  /** 무엇을 하는 중인지(내용마다 뜻이 다름) */
  kind: string;
  opt?: string;
  target?: string;
  pid?: number;
  endMs: number;
  stage?: number;
  /** 대회 응원 횟수·메달 */
  cheer?: number;
  medals?: number;
  cheerDay?: number;
}
export interface BigOffer {
  kind: string;
  text: string;
  target?: string;
  untilMs: number;
}
export interface BigState {
  effs: BigEff[];
  run: Partial<Record<BigId, BigRun>>;
  offer: Partial<Record<BigId, BigOffer>>;
  /** 단계·고른 값(대피소 단계, 복무 개월, 복지 방향, 에너지 안, 비축 단계, 범죄율 등) */
  lv: Partial<Record<string, number | string>>;
  /** 다시 할 수 있는 시각 */
  cool: Partial<Record<string, number>>;
  /** 끝낸 것 기록(무기 사업·기구·유산·공장 등) */
  done: Partial<Record<BigId, string[]>>;
  nextMs: Partial<Record<BigId, number>>;
  log: string[];
}
type DomWithBig = ReturnType<typeof domOf> & { big?: BigState };
export function bigOf(s: GameState): BigState {
  return (domOf(s) as DomWithBig).big ?? { effs: [], run: {}, offer: {}, lv: {}, cool: {}, done: {}, nextMs: {}, log: [] };
}
function withBig(s: GameState, f: (b: BigState) => void): GameState {
  const b = structuredClone(bigOf(s));
  f(b);
  b.effs = b.effs.filter((e) => e.untilMs > s.worldMs);
  return withDom(s, { big: b } as Partial<DomWithBig>);
}
const log = (b: BigState, text: string) => (b.log = [text, ...b.log].slice(0, 20));
const eff = (b: BigState, key: LawKey, v: number, untilMs: number, why: string) => {
  b.effs = [...b.effs.filter((e) => !(e.why === why && e.key === key)), { key, v, untilMs, why }];
};
const cost = (s: GameState, days: number) => Math.round(priceBase(s) * days);
function pay(s: GameState, days: number): GameState | null {
  return payTreasury(s, cost(s, days));
}
const cooled = (s: GameState, k: string) => (bigOf(s).cool[k] ?? 0) > s.worldMs;
const coolLeft = (s: GameState, k: string) => Math.max(0, (bigOf(s).cool[k] ?? 0) - s.worldMs);
export { coolLeft };
const rngOf = (s: GameState, salt: number) => new Rng(((s.world.seed ?? 1) * 2654435761 + Math.floor(s.worldMs / 60000) * 97 + salt) >>> 0 || 1);
const me = (s: GameState) => s.player.countryId;
const alive = (s: GameState) => COUNTRIES.filter((c) => c.id !== me(s) && isAlive(s.world, c.id));
const myPeople = (s: GameState) => cabinetOf(s).people.filter((p) => p.group === '내각');
const statOf = (p: Person, ...ids: Array<(typeof ALL_STATS)[number]>) => ids.reduce((a, id) => a + (p.stats[id] ?? 0), 0) / ids.length;

/** 효과 줄(법과 같은 이름) */
registerDomRows((s, key) => {
  const b = (domOf(s) as DomWithBig).big;
  if (!b) return [];
  const rows: Rows = [];
  for (const e of b.effs) if (e.key === key && e.untilMs > s.worldMs) rows.push([e.why, e.v]);
  // 치안: 범죄율이 높으면 사회·민심이 떨어짐
  const crime = Number(b.lv.crime ?? 30);
  if (key === 'society' && crime > 40) rows.push(['🚓 범죄율', -Math.round((crime - 40) / 10)]);
  if (key === 'loyalty' && crime > 60) rows.push(['🚓 범죄율', -Math.round((crime - 60) / 10)]);
  return rows;
});

/* ═════════ 🛡️ 국방 ═════════ */
export const ARMS_ITEMS = ['차기 전투기', '차기 잠수함', '차기 전차', '차기 방공망'] as const;
export const ARMS_OPTS = [
  { id: 'home', icon: '🏭', name: '국산 개발', days: 6, hours: 96, text: '오래 걸리지만 국방 +6 · 생산 +3% · 방산 수출 품목', eff: { defense: 6, build: 0.03 } as Partial<Record<LawKey, number>> },
  { id: 'us', icon: '🇺🇸', name: '미국산 구매', days: 8, hours: 24, text: '빠르지만 비쌈. 국방 +5 · 미국 호감 +10', eff: { defense: 5 } },
  { id: 'eu', icon: '🇪🇺', name: '유럽 공동 개발', days: 5, hours: 48, text: '국방 +4 · 연구 +2% · 프랑스·독일·영국 호감 +5', eff: { defense: 4, research: 0.02 } },
] as const;
export function armsNext(s: GameState): string | null {
  const done = bigOf(s).done.arms ?? [];
  return ARMS_ITEMS.find((x) => !done.includes(x)) ?? null;
}
export function canArms(s: GameState, opt: string): string | null {
  const o = ARMS_OPTS.find((x) => x.id === opt);
  if (!o) return '없는 방식';
  if (bigOf(s).run.arms) return '사업이 진행 중이에요';
  if (!armsNext(s)) return '네 사업을 모두 마쳤어요';
  if (s.nations[me(s)].treasury < cost(s, o.days)) return `나라 예산 ${cost(s, o.days).toLocaleString('ko-KR')} 필요`;
  return null;
}
export function startArms(s: GameState, opt: string): GameState {
  if (canArms(s, opt)) return s;
  const o = ARMS_OPTS.find((x) => x.id === opt)!;
  const paid = pay(s, o.days)!;
  const item = armsNext(s)!;
  const k = 1 + ministryPower(s, 'mnd') * 0.15;
  return withBig(paid, (b) => {
    b.run.arms = { kind: item, opt, endMs: s.worldMs + (o.hours / k) * H };
    log(b, `🛩️ ${item} ${o.name} 사업을 시작했어요.`);
  });
}
function finishArms(s: GameState, b: BigState, r: BigRun): GameState {
  const o = ARMS_OPTS.find((x) => x.id === r.opt)!;
  for (const [k, v] of Object.entries(o.eff)) eff(b, k as LawKey, v!, Infinity, `🛩️ ${r.kind}(${o.name})`);
  b.done.arms = [...(b.done.arms ?? []), r.kind];
  log(b, `🛩️ ${r.kind} 배치 완료! ${o.text}`);
  let ns = s;
  if (r.opt === 'us') ns = addFavorNote(ns, 'us', `${r.kind} 구매`, 10);
  if (r.opt === 'eu') for (const c of ['fr', 'de', 'uk']) ns = addFavorNote(ns, c, `${r.kind} 공동 개발`, 5);
  return pushReport(ns, { icon: '🛩️', text: `${r.kind}(${o.name})를 배치했습니다. ${o.text}` });
}

export const DRILL_HOURS = 72;
export const DRILL_COOL = 7 * DAY;
export const drillAllies = (s: GameState) => alive(s).filter((c) => relationOf(s.world, me(s), c.id) === '연합').map((c) => c.id);
export function canDrill(s: GameState, ally: string): string | null {
  if (!drillAllies(s).includes(ally)) return '연합국과만 해요';
  if (bigOf(s).run.drill) return '훈련 중이에요';
  if (cooled(s, 'drill')) return '훈련은 7일에 한 번';
  if (s.nations[me(s)].treasury < cost(s, 2)) return '나라 예산이 모자라요';
  return null;
}
export function startDrill(s: GameState, ally: string): GameState {
  if (canDrill(s, ally)) return s;
  const paid = pay(s, 2)!;
  let ns = withBig(paid, (b) => {
    b.run.drill = { kind: 'drill', target: ally, endMs: s.worldMs + DRILL_HOURS * H };
    b.cool.drill = s.worldMs + DRILL_COOL;
    eff(b, 'defense', 8, s.worldMs + DRILL_HOURS * H, `🤝 ${countryById(ally).name} 연합 대훈련`);
    eff(b, 'troop', 0.05, s.worldMs + DRILL_HOURS * H, `🤝 연합 대훈련`);
    log(b, `🤝 ${countryById(ally).name}와 연합 대훈련을 시작했어요(72시간).`);
  });
  // 사이 나쁜 나라(호감 −20 아래)는 도발로 봄: 긴장 +10
  const w = structuredClone(ns.world);
  for (const c of alive(s)) {
    const p = w.pairs[pairKey(me(s), c.id)];
    if (p && p.rel !== '전쟁' && favorOf(s, c.id) < -20) p.tension = Math.min(100, p.tension + 10);
  }
  ns = { ...ns, world: w };
  return addFavorNote(ns, ally, '연합 대훈련', 8);
}

export const SHELTER_MAX = 5;
export function canShelter(s: GameState): string | null {
  const lv = Number(bigOf(s).lv.shelter ?? 0);
  if (lv >= SHELTER_MAX) return '다 지었어요';
  if (bigOf(s).run.shelter) return '공사 중';
  if (s.nations[me(s)].treasury < cost(s, 1 + lv)) return '나라 예산이 모자라요';
  return null;
}
export function buildShelter(s: GameState): GameState {
  if (canShelter(s)) return s;
  const lv = Number(bigOf(s).lv.shelter ?? 0);
  const paid = pay(s, 1 + lv)!;
  return withBig(paid, (b) => {
    b.run.shelter = { kind: 'shelter', stage: lv + 1, endMs: s.worldMs + (6 + 6 * lv) * H };
    log(b, `🚨 대피소 ${lv + 1}단계 공사를 시작했어요.`);
  });
}
/** 대피소 단계만큼 폭격·미사일 때 민심 하락을 줄임(0~0.5) */
export const shelterCut = (s: GameState) => Number(bigOf(s).lv.shelter ?? 0) * 0.1;

export const SERVICE = [
  { m: 18, text: '징병 그대로 · 경제 그대로', troop: 0, economy: 0, approval: 0 },
  { m: 21, text: '징병 +6% · 경제 −2 · 지지도 −1', troop: 0.06, economy: -2, approval: -1 },
  { m: 24, text: '징병 +12% · 경제 −4 · 지지도 −3', troop: 0.12, economy: -4, approval: -3 },
];
export function setService(s: GameState, months: number): GameState {
  const d = SERVICE.find((x) => x.m === months);
  if (!d || cooled(s, 'service') || Number(bigOf(s).lv.service ?? 18) === months) return s;
  return withBig(s, (b) => {
    b.lv.service = months;
    b.cool.service = s.worldMs + DAY;
    eff(b, 'troop', d.troop, Infinity, '🪖 복무 기간');
    eff(b, 'economy', d.economy, Infinity, '🪖 복무 기간');
    eff(b, 'approval', d.approval, Infinity, '🪖 복무 기간');
    log(b, `🪖 복무 기간을 ${months}개월로 정했어요.`);
  });
}
export function callReserve(s: GameState): GameState {
  if (cooled(s, 'reserve')) return s;
  return withBig(s, (b) => {
    b.cool.reserve = s.worldMs + 3 * DAY;
    eff(b, 'troop', 0.15, s.worldMs + DAY, '🪖 예비군 소집');
    eff(b, 'economy', -5, s.worldMs + DAY, '🪖 예비군 소집');
    log(b, '🪖 예비군을 24시간 소집했어요(징병 +15% · 경제 −5).');
  });
}

/* ═════════ 🌐 외교 ═════════ */
export const ORGS = [
  { id: 'un', icon: '🇺🇳', name: 'UN 사무총장', text: '외교 +6 · 모든 나라 호감 +5', eff: { diplo: 6, favor: 5 } as Partial<Record<LawKey, number>> },
  { id: 'imf', icon: '🏦', name: 'IMF 총재', text: '나라 예산 +3% · 경제 +3', eff: { budget: 0.03, economy: 3 } },
  { id: 'who', icon: '🩺', name: 'WHO 사무총장', text: '사회 +4 · 모든 도시 민심 +2', eff: { society: 4, loyalty: 2 } },
] as const;
export const unCandidates = (s: GameState) => myPeople(s).filter((p) => !p.seat && !p.post).sort((a, b) => statOf(b, '외교', '언변') - statOf(a, '외교', '언변')).slice(0, 4);
export function unChance(s: GameState, pid: number): number {
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!p) return 0;
  const friends = alive(s).filter((c) => favorOf(s, c.id) >= 10).length / Math.max(1, alive(s).length);
  return Math.max(0.1, Math.min(0.9, 0.15 + friends * 0.5 + (statOf(p, '외교', '언변') - 10) * 0.02 + ministryPower(s, 'mofa') * 0.05));
}
export function canRunOrg(s: GameState, org: string, pid: number): string | null {
  if (!ORGS.some((o) => o.id === org)) return '없는 기구';
  if ((bigOf(s).done.unvote ?? []).includes(org)) return '이미 우리 사람이 수장이에요';
  if (bigOf(s).run.unvote) return '선거 운동 중';
  if (cooled(s, `unvote-${org}`)) return '떨어진 뒤 3일은 다시 못 나가요';
  if (!unCandidates(s).some((p) => p.id === pid)) return '자리 없는 내 사람만 후보가 돼요';
  if (s.nations[me(s)].treasury < cost(s, 3)) return '나라 예산이 모자라요';
  return null;
}
export function runOrg(s: GameState, org: string, pid: number): GameState {
  if (canRunOrg(s, org, pid)) return s;
  const paid = pay(s, 3)!;
  return withBig(paid, (b) => {
    b.run.unvote = { kind: org, pid, endMs: s.worldMs + 72 * H, opt: String(unChance(s, pid)) };
    log(b, `🇺🇳 ${ORGS.find((o) => o.id === org)!.name} 선거 운동을 시작했어요(72시간).`);
  });
}
function finishOrg(s: GameState, b: BigState, r: BigRun): GameState {
  const o = ORGS.find((x) => x.id === r.kind)!;
  const p = cabinetOf(s).people.find((x) => x.id === r.pid);
  const ok = rngOf(s, 11).chance(unChance(s, r.pid ?? -1) || Number(r.opt ?? 0.3));
  if (!ok || !p) {
    b.cool[`unvote-${o.id}`] = s.worldMs + 3 * DAY;
    log(b, `🇺🇳 ${o.name} 선거에서 떨어졌어요.`);
    return pushReport(s, { icon: '🇺🇳', text: `${p?.name ?? '우리 후보'} 님이 ${o.name} 선거에서 아쉽게 떨어졌습니다.` });
  }
  for (const [k, v] of Object.entries(o.eff)) eff(b, k as LawKey, v!, Infinity, `${o.icon} ${o.name} ${p.name}`);
  b.done.unvote = [...(b.done.unvote ?? []), o.id];
  log(b, `${o.icon} ${p.name} 님이 ${o.name}에 당선됐어요! ${o.text}`);
  const c = structuredClone(cabinetOf(s));
  const q = c.people.find((x) => x.id === p.id)!;
  q.title = o.name;
  q.group = '외국';
  addCareer(q, `${o.icon} ${o.name} 당선(해외 파견)`, s.worldMs);
  return pushReport({ ...s, cabinet: c }, { icon: o.icon, text: `${p.name} 님이 ${o.name}에 당선됐습니다! ${o.text}` });
}

export function warPairs(s: GameState): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const ids = alive(s).map((c) => c.id);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (relationOf(s.world, ids[i], ids[j]) === '전쟁') out.push([ids[i], ids[j]]);
  return out;
}
export function mediateChance(s: GameState, a: string, b: string): number {
  return Math.max(0.1, Math.min(0.85, 0.3 + ministryPower(s, 'mofa') * 0.1 + (favorOf(s, a) + favorOf(s, b)) / 400 + postPower(s, 'natsec' as never) * 0.05));
}
export function canMediate(s: GameState, a: string, b: string): string | null {
  if (relationOf(s.world, a, b) !== '전쟁') return '전쟁 중인 두 나라만';
  if (a === me(s) || b === me(s)) return '우리 전쟁은 중재할 수 없어요';
  if (bigOf(s).run.mediate) return '중재 중';
  if (cooled(s, 'mediate')) return '중재는 3일에 한 번';
  if (s.nations[me(s)].treasury < cost(s, 1.5)) return '나라 예산이 모자라요';
  return null;
}
export function startMediate(s: GameState, a: string, b: string): GameState {
  if (canMediate(s, a, b)) return s;
  const paid = pay(s, 1.5)!;
  return withBig(paid, (x) => {
    x.run.mediate = { kind: 'mediate', target: `${a}|${b}`, endMs: s.worldMs + 48 * H, opt: String(mediateChance(s, a, b)) };
    x.cool.mediate = s.worldMs + 3 * DAY;
    log(x, `🕊️ ${countryById(a).name}–${countryById(b).name} 평화 중재를 시작했어요(48시간).`);
  });
}
function finishMediate(s: GameState, b: BigState, r: BigRun): GameState {
  const [x, y] = r.target!.split('|');
  if (relationOf(s.world, x, y) !== '전쟁') {
    log(b, '🕊️ 중재하는 사이 두 나라가 스스로 싸움을 멈췄어요.');
    return s;
  }
  const ok = rngOf(s, 23).chance(Number(r.opt ?? 0.3));
  if (!ok) {
    log(b, `🕊️ ${countryById(x).name}–${countryById(y).name} 중재가 깨졌어요.`);
    return addFavorNote(addFavorNote(s, x, '중재 실패', -5), y, '중재 실패', -5);
  }
  const w = structuredClone(s.world);
  const p = w.pairs[pairKey(x, y)];
  p.rel = '휴전';
  p.tension = 0;
  p.weariness = 0;
  eff(b, 'diplo', 8, s.worldMs + 7 * DAY, `🕊️ ${countryById(x).name}–${countryById(y).name} 휴전 중재`);
  eff(b, 'approval', 3, s.worldMs + 3 * DAY, '🕊️ 평화 중재');
  b.done.mediate = [...(b.done.mediate ?? []), r.target!];
  log(b, `🕊️ ${countryById(x).name}–${countryById(y).name} 휴전을 이끌었어요! 외교 +8(7일) · 지지도 +3`);
  let ns: GameState = { ...s, world: w };
  ns = addFavorNote(addFavorNote(ns, x, '평화 중재', 12), y, '평화 중재', 12);
  return pushReport(ns, { icon: '🕊️', text: `${countryById(x).name}과 ${countryById(y).name}의 휴전을 이끌어 냈습니다.` });
}

export const ODA_OPTS = [
  { id: 'school', icon: '🏫', name: '학교', text: '호감 +15 · 외교 +2(7일)' },
  { id: 'clinic', icon: '🏥', name: '병원', text: '호감 +18 · 외교 +1(7일)' },
  { id: 'road', icon: '🛣️', name: '도로', text: '호감 +12 · 자원 +1%(7일)' },
] as const;
export function canOda(s: GameState, to: string, opt: string): string | null {
  if (!ODA_OPTS.some((o) => o.id === opt)) return '없는 사업';
  if (!alive(s).some((c) => c.id === to) || relationOf(s.world, me(s), to) === '전쟁') return '전쟁 중이 아닌 나라만';
  if (bigOf(s).run.oda) return '원조 사업 중';
  if (s.nations[me(s)].treasury < cost(s, 2)) return '나라 예산이 모자라요';
  return null;
}
export function startOda(s: GameState, to: string, opt: string): GameState {
  if (canOda(s, to, opt)) return s;
  const paid = pay(s, 2)!;
  return withBig(paid, (b) => {
    b.run.oda = { kind: opt, target: to, endMs: s.worldMs + 48 * H };
    log(b, `🏫 ${countryById(to).name}에 ${ODA_OPTS.find((o) => o.id === opt)!.name} 원조를 시작했어요(48시간).`);
  });
}
function finishOda(s: GameState, b: BigState, r: BigRun): GameState {
  const o = ODA_OPTS.find((x) => x.id === r.kind)!;
  const fav = o.id === 'clinic' ? 18 : o.id === 'school' ? 15 : 12;
  if (o.id === 'road') eff(b, 'res', 0.01, s.worldMs + 7 * DAY, `🛣️ ${countryById(r.target!).name} 도로 원조`);
  else eff(b, 'diplo', o.id === 'school' ? 2 : 1, s.worldMs + 7 * DAY, `${o.icon} ${countryById(r.target!).name} ${o.name} 원조`);
  b.done.oda = [...(b.done.oda ?? []), r.target!];
  log(b, `${o.icon} ${countryById(r.target!).name} ${o.name}을 다 지었어요. ${o.text}`);
  return addFavorNote(s, r.target!, `${o.name} 원조`, fav);
}

export const EVAC_OPTS = [
  { id: 'lift', icon: '✈️', name: '철수 작전', text: '예산 1일치 · 안전하게 데려옴(지지도 +2)' },
  { id: 'talk', icon: '🤝', name: '협상', text: '정보 20 · 60%면 지지도 +4, 아니면 −4' },
  { id: 'ops', icon: '🪂', name: '특수작전', text: '50%면 지지도 +6 · 안보 +3, 아니면 지지도 −8' },
] as const;
export function answerEvac(s: GameState, opt: string): GameState {
  const o = bigOf(s).offer.evac;
  if (!o || o.untilMs < s.worldMs) return s;
  let ns = s;
  if (opt === 'lift') {
    const p = pay(s, 1);
    if (!p) return s;
    ns = p;
  }
  if (opt === 'talk') {
    if (s.officer.intel < 20) return s;
    ns = { ...s, officer: { ...s.officer, intel: s.officer.intel - 20 } };
  }
  const r = rngOf(s, 31).next();
  const ok = opt === 'lift' || (opt === 'talk' ? r < 0.6 + ministryPower(s, 'mofa') * 0.05 : r < 0.5 + ministryPower(s, 'nis') * 0.05);
  const v = opt === 'lift' ? 2 : opt === 'talk' ? (ok ? 4 : -4) : ok ? 6 : -8;
  return withBig(ns, (b) => {
    delete b.offer.evac;
    eff(b, 'approval', v, s.worldMs + 2 * DAY, `✈️ 교민 ${opt === 'lift' ? '철수' : opt === 'talk' ? '협상' : '구출 작전'}`);
    if (opt === 'ops' && ok) eff(b, 'defense', 3, s.worldMs + 2 * DAY, '🪂 인질 구출');
    log(b, `✈️ ${o.text.split('.')[0]} → ${EVAC_OPTS.find((x) => x.id === opt)!.name} ${ok ? '성공' : '실패'} (지지도 ${v > 0 ? '+' : ''}${v})`);
  });
}

/* ═════════ 🏛️ 내정 ═════════ */
export const justiceOf = (s: GameState): Person | null => {
  const id = Number(bigOf(s).lv.justice ?? -1);
  return cabinetOf(s).people.find((p) => p.id === id && p.group === '내각') ?? null;
};
export const justiceCands = (s: GameState) => myPeople(s).filter((p) => !p.seat && !p.post).sort((a, b) => statOf(b, '법률', '청렴') - statOf(a, '법률', '청렴')).slice(0, 4);
export function setJustice(s: GameState, pid: number): GameState {
  if (!justiceCands(s).some((p) => p.id === pid)) return s;
  const p = cabinetOf(s).people.find((x) => x.id === pid)!;
  const c = structuredClone(cabinetOf(s));
  const q = c.people.find((x) => x.id === pid)!;
  q.title = '대법관';
  addCareer(q, '⚖️ 대법관 임명', s.worldMs);
  return withBig({ ...s, cabinet: c }, (b) => {
    b.lv.justice = pid;
    eff(b, 'trust', 2, Infinity, `⚖️ 대법관 ${p.name}`);
    log(b, `⚖️ ${p.name}을(를) 대법관으로 임명했어요(신뢰도 +2).`);
  });
}
const RULINGS = ['징병제 일부 위헌 판단', '언론 규제법 효력 정지', '대형 사업 환경영향평가 무효', '세금 감면 특례 위헌', '지방 이전 특별법 심판'];
export const COURT_OPTS = [
  { id: 'accept', icon: '✅', name: '판결 수용', text: '신뢰도 +3 · 사회 −2(3일)' },
  { id: 'fight', icon: '😤', name: '반발', text: '지지도 −3 · 신뢰도 −5(3일)' },
  { id: 'persuade', icon: '🗣️', name: '여야 설득해 새 법', text: '예산 1일치 · 사회 +2 · 지지도 +1(3일)' },
] as const;
export function answerCourt(s: GameState, opt: string): GameState {
  const o = bigOf(s).offer.court;
  if (!o || o.untilMs < s.worldMs) return s;
  let ns = s;
  if (opt === 'persuade') {
    const p = pay(s, 1);
    if (!p) return s;
    ns = p;
  }
  const until = s.worldMs + 3 * DAY;
  return withBig(ns, (b) => {
    delete b.offer.court;
    if (opt === 'accept') {
      eff(b, 'trust', 3, until, '⚖️ 판결 수용');
      eff(b, 'society', -2, until, '⚖️ 판결 수용');
    } else if (opt === 'fight') {
      eff(b, 'approval', -3, until, '⚖️ 판결 반발');
      eff(b, 'trust', -5, until, '⚖️ 판결 반발');
    } else {
      eff(b, 'society', 2, until, '⚖️ 새 법');
      eff(b, 'approval', 1, until, '⚖️ 새 법');
    }
    log(b, `⚖️ ${o.text} → ${COURT_OPTS.find((x) => x.id === opt)!.name}`);
  });
}

/** 지방 소멸 위험 도시: 내 지방 도시 중 인구가 처음보다 늘지 않은 곳(최대 4곳) */
export function fadingCities(s: GameState): string[] {
  const civ = civOf(s);
  const mine = new Set(myCityIds(s));
  return CITIES.filter((c) => mine.has(c.id) && c.home === me(s) && c.tier === 'local')
    .filter((c) => (civ.cities[c.id]?.pop ?? c.size - 1) <= c.size - 1 && (bigOf(s).cool[`region-${c.id}`] ?? 0) <= s.worldMs)
    .slice(0, 4)
    .map((c) => c.id);
}
export const REGION_OPTS = [
  { id: 'agency', icon: '🏢', name: '공공기관 이전', days: 3, text: '인구 +1 · 민심 +10 · 사회 +1(영구)' },
  { id: 'youth', icon: '🧑‍🌾', name: '청년 정착 지원', days: 1.5, text: '인구 +1 · 민심 +5' },
] as const;
export function reviveCity(s: GameState, cityId: string, opt: string): GameState {
  const o = REGION_OPTS.find((x) => x.id === opt);
  if (!o || !fadingCities(s).includes(cityId)) return s;
  const paid = pay(s, o.days);
  if (!paid) return s;
  const civ = structuredClone(civOf(paid));
  const c = cityById(cityId);
  const cc = (civ.cities[cityId] ??= { loyalty: 70, pop: c.size - 1, grow: 0, districts: [] });
  cc.pop = Math.min(10, cc.pop + 1);
  cc.loyalty = Math.min(100, cc.loyalty + (opt === 'agency' ? 10 : 5));
  return withBig({ ...paid, civ }, (b) => {
    b.cool[`region-${cityId}`] = s.worldMs + 3 * DAY;
    if (opt === 'agency') eff(b, 'society', 1, Infinity, `🏢 ${c.name} 공공기관 이전`);
    b.done.region = [...(b.done.region ?? []), cityId];
    log(b, `${o.icon} ${c.name}에 ${o.name}! ${o.text}`);
  });
}

export const crimeOf = (s: GameState) => Number(bigOf(s).lv.crime ?? 30);
export const POLICE_OPTS = [
  { id: 'sweep', icon: '🚓', name: '집중 단속', days: 1, cut: 25, text: '범죄율 −25 · 지지도 +1(1일)' },
  { id: 'drug', icon: '💊', name: '마약 조직 소탕', days: 1.5, cut: 35, text: '범죄율 −35 · 사회 +2(3일)' },
] as const;
export function doPolice(s: GameState, opt: string): GameState {
  const o = POLICE_OPTS.find((x) => x.id === opt);
  if (!o || cooled(s, 'police')) return s;
  const paid = pay(s, o.days);
  if (!paid) return s;
  return withBig(paid, (b) => {
    b.lv.crime = Math.max(0, crimeOf(s) - o.cut * (1 + ministryPower(s, 'mois') * 0.1));
    b.cool.police = s.worldMs + 12 * H;
    if (opt === 'sweep') eff(b, 'approval', 1, s.worldMs + DAY, '🚓 집중 단속');
    else eff(b, 'society', 2, s.worldMs + 3 * DAY, '💊 마약 조직 소탕');
    log(b, `${o.icon} ${o.name}! ${o.text}`);
  });
}

export const WELFARE = [
  { id: 'now', icon: '📋', name: '지금 그대로', text: '변화 없음', eff: {} as Partial<Record<LawKey, number>> },
  { id: 'pension', icon: '👴', name: '연금 강화', text: '사회 +3 · 지지도 +1 · 나라 예산 −2%', eff: { society: 3, approval: 1, budget: -0.02 } },
  { id: 'health', icon: '🏥', name: '건강보험 확대', text: '모든 도시 민심 +3 · 나라 예산 −2%', eff: { loyalty: 3, budget: -0.02 } },
  { id: 'basic', icon: '💳', name: '기본소득 실험', text: '지지도 +3 · 경제 +1 · 나라 예산 −4%', eff: { approval: 3, economy: 1, budget: -0.04 } },
];
export function setWelfare(s: GameState, id: string): GameState {
  const w = WELFARE.find((x) => x.id === id);
  if (!w || cooled(s, 'welfare') || (bigOf(s).lv.welfare ?? 'now') === id) return s;
  return withBig(s, (b) => {
    b.effs = b.effs.filter((e) => e.why !== '🏥 복지 설계');
    for (const [k, v] of Object.entries(w.eff)) eff(b, k as LawKey, v!, Infinity, '🏥 복지 설계');
    b.lv.welfare = id;
    b.cool.welfare = s.worldMs + 2 * DAY;
    log(b, `${w.icon} 복지 방향: ${w.name}(${w.text})`);
  });
}

/* ═════════ 💰 경제 ═════════ */
const FIRMS = ['세계 1위 반도체 기업', '배터리 대기업', '디스플레이 기업', '전기차 기업', 'AI 데이터센터'];
export const FAB_BIDS = [
  { id: 'low', icon: '🪙', name: '보조금 적게', days: 1, p: 0.25 },
  { id: 'mid', icon: '💰', name: '보조금 보통', days: 3, p: 0.5 },
  { id: 'high', icon: '💎', name: '보조금 많이', days: 6, p: 0.8 },
] as const;
export const fabChance = (s: GameState, bid: string) => Math.min(0.95, (FAB_BIDS.find((x) => x.id === bid)?.p ?? 0) + ministryPower(s, 'moti') * 0.05 + ministryPower(s, 'mss') * 0.03);
export function bidFab(s: GameState, bid: string, cityId: string): GameState {
  const o = bigOf(s).offer.fab;
  const d = FAB_BIDS.find((x) => x.id === bid);
  if (!o || o.untilMs < s.worldMs || !d || !myCityIds(s).includes(cityId)) return s;
  const paid = pay(s, d.days);
  if (!paid) return s;
  const ok = rngOf(s, 41).chance(fabChance(s, bid));
  const city = cityById(cityId);
  let ns = withBig(paid, (b) => {
    delete b.offer.fab;
    if (!ok) {
      log(b, `🏭 ${o.text} 유치전에서 졌어요(다른 나라로 갔어요).`);
      return;
    }
    eff(b, 'res', 0.02, Infinity, `🏭 ${city.name} ${o.text} 공장`);
    eff(b, 'budget', 0.015, Infinity, `🏭 ${city.name} ${o.text} 공장`);
    b.done.fab = [...(b.done.fab ?? []), `${city.name} ${o.text}`];
    log(b, `🏭 ${o.text} 공장을 ${city.name}에 유치했어요! 자원 +2% · 예산 +1.5%(영구)`);
  });
  if (ok) {
    const civ = structuredClone(civOf(ns));
    const cc = (civ.cities[cityId] ??= { loyalty: 70, pop: city.size - 1, grow: 0, districts: [] });
    cc.loyalty = Math.min(100, cc.loyalty + 5);
    ns = pushReport({ ...ns, civ }, { icon: '🏭', text: `${o.text} 공장이 ${city.name}에 들어섭니다.` });
  }
  return ns;
}

export const ENERGY = [
  { id: 'mix', icon: '⚖️', name: '균형', text: '변화 없음', eff: {} as Partial<Record<LawKey, number>> },
  { id: 'nuke', icon: '☢️', name: '원전 중심', text: '자원 +3% · 경제 +2 · 지지도 −1', eff: { res: 0.03, economy: 2, approval: -1 } },
  { id: 'fossil', icon: '🛢️', name: '석탄·가스', text: '나라 예산 +2% · 외교 −2(탄소 압박) · 수입 의존', eff: { budget: 0.02, diplo: -2 } },
  { id: 'green', icon: '🌱', name: '재생 확대', text: '외교 +3 · 사회 +1 · 자원 −1%', eff: { diplo: 3, society: 1, res: -0.01 } },
];
export function setEnergy(s: GameState, id: string): GameState {
  const e = ENERGY.find((x) => x.id === id);
  if (!e || cooled(s, 'energy') || (bigOf(s).lv.energy ?? 'mix') === id) return s;
  return withBig(s, (b) => {
    b.effs = b.effs.filter((x) => x.why !== '⚡ 에너지 비율');
    for (const [k, v] of Object.entries(e.eff)) eff(b, k as LawKey, v!, Infinity, '⚡ 에너지 비율');
    b.lv.energy = id;
    b.cool.energy = s.worldMs + 2 * DAY;
    log(b, `${e.icon} 에너지 비율: ${e.name}(${e.text})`);
  });
}

export const FOOD_MAX = 3;
export function stockFood(s: GameState): GameState {
  const lv = Number(bigOf(s).lv.food ?? 0);
  if (lv >= FOOD_MAX) return s;
  const paid = pay(s, 1.5 * (lv + 1));
  if (!paid) return s;
  return withBig(paid, (b) => {
    b.lv.food = lv + 1;
    eff(b, 'society', lv + 1, Infinity, '🌾 식량 비축');
    eff(b, 'loyalty', lv + 1, Infinity, '🌾 식량 비축');
    log(b, `🌾 식량 비축 ${lv + 1}단계(사회 +${lv + 1} · 민심 +${lv + 1}).`);
  });
}

export const WAGE = [
  { id: 'freeze', icon: '🧊', name: '동결', text: '재계 만족 +8 · 노동계 −10 · 경제 +2 · 사회 −2', labor: -10, biz: 8, economy: 2, society: -2 },
  { id: 'small', icon: '📈', name: '소폭 인상(+3%)', text: '노동계 +4 · 재계 −2 · 사회 +1', labor: 4, biz: -2, economy: 0, society: 1 },
  { id: 'big', icon: '🚀', name: '대폭 인상(+8%)', text: '노동계 +10 · 재계 −10 · 경제 −3 · 사회 +3 · 지지도 +1', labor: 10, biz: -10, economy: -3, society: 3 },
] as const;
export function setWage(s: GameState, id: string): GameState {
  const w = WAGE.find((x) => x.id === id);
  if (!w || cooled(s, 'wage')) return s;
  const until = s.worldMs + 7 * DAY;
  const d = domOf(s);
  const mods = [...d.groups.mods.filter((m) => m.untilMs > s.worldMs), { g: 'labor', v: w.labor, untilMs: until, why: `💵 최저임금 ${w.name}` }, { g: 'biz', v: w.biz, untilMs: until, why: `💵 최저임금 ${w.name}` }];
  const ns = withDom(s, { groups: { ...d.groups, mods } });
  return withBig(ns, (b) => {
    b.cool.wage = until;
    b.lv.wage = id;
    eff(b, 'economy', w.economy, until, '💵 최저임금');
    eff(b, 'society', w.society, until, '💵 최저임금');
    if (id === 'big') eff(b, 'approval', 1, until, '💵 최저임금');
    log(b, `${w.icon} 최저임금 ${w.name}: ${w.text}`);
  });
}

/* ═════════ 🎭 문화 ═════════ */
export const GAMES = [
  { id: 'olympic', icon: '🏅', name: '올림픽', days: 5 },
  { id: 'worldcup', icon: '⚽', name: '월드컵', days: 4 },
  { id: 'expo', icon: '🎡', name: '엑스포', days: 3 },
] as const;
export const gamesChance = (s: GameState) => {
  const avg = alive(s).reduce((a, c) => a + favorOf(s, c.id), 0) / Math.max(1, alive(s).length);
  return Math.max(0.15, Math.min(0.9, 0.35 + avg / 150 + ministryPower(s, 'mcst') * 0.08));
};
export function canGames(s: GameState, id: string, cityId: string): string | null {
  const g = GAMES.find((x) => x.id === id);
  if (!g) return '없는 대회';
  if (bigOf(s).run.games) return '유치·대회가 진행 중';
  if (cooled(s, 'games')) return '다음 유치전은 조금 뒤에';
  if (!myCityIds(s).includes(cityId)) return '우리 도시에서만';
  if (s.nations[me(s)].treasury < cost(s, g.days)) return '나라 예산이 모자라요';
  return null;
}
/** 1단계: 72시간 표 얻기 → 2단계: 96시간 경기장 공사 → 3단계: 7일 대회(하루 한 번 응원) */
export function startGames(s: GameState, id: string, cityId: string): GameState {
  if (canGames(s, id, cityId)) return s;
  const g = GAMES.find((x) => x.id === id)!;
  const paid = pay(s, g.days)!;
  return withBig(paid, (b) => {
    b.run.games = { kind: id, target: cityId, stage: 1, endMs: s.worldMs + 72 * H, opt: String(gamesChance(s)), cheer: 0, medals: 0 };
    log(b, `${g.icon} ${cityById(cityId).name} ${g.name} 유치전을 시작했어요(72시간 표 얻기).`);
  });
}
export function cheerGames(s: GameState): GameState {
  const r = bigOf(s).run.games;
  const day = Math.floor(s.worldMs / DAY);
  if (!r || r.stage !== 3 || r.cheerDay === day) return s;
  const won = 1 + Math.floor(rngOf(s, 53).next() * 4);
  return withBig(s, (b) => {
    const x = b.run.games!;
    x.cheer = (x.cheer ?? 0) + 1;
    x.medals = (x.medals ?? 0) + won;
    x.cheerDay = day;
    eff(b, 'approval', 1, s.worldMs + DAY, '📣 대회 응원');
    log(b, `📣 응원! 메달 ${won}개(모두 ${x.medals}개)`);
  });
}
function stepGames(s: GameState, b: BigState, r: BigRun): GameState {
  const g = GAMES.find((x) => x.id === r.kind)!;
  const city = cityById(r.target!);
  if (r.stage === 1) {
    if (!rngOf(s, 61).chance(Number(r.opt ?? 0.3))) {
      b.cool.games = s.worldMs + 4 * DAY;
      log(b, `${g.icon} ${g.name} 유치에 실패했어요.`);
      return pushReport(s, { icon: g.icon, text: `${city.name} ${g.name} 유치에 아쉽게 실패했습니다.` });
    }
    b.run.games = { ...r, stage: 2, endMs: s.worldMs + 96 * H };
    log(b, `${g.icon} ${g.name} 유치 성공! ${city.name}에 경기장을 짓기 시작했어요(96시간).`);
    return pushReport(s, { icon: g.icon, text: `${city.name} ${g.name} 유치에 성공했습니다!` });
  }
  if (r.stage === 2) {
    b.run.games = { ...r, stage: 3, endMs: s.worldMs + 7 * DAY };
    log(b, `${g.icon} ${city.name} ${g.name} 개막! 7일 동안 날마다 응원하세요.`);
    return s;
  }
  // 대회 끝
  const medals = r.medals ?? 0;
  b.cool.games = s.worldMs + 10 * DAY;
  eff(b, 'approval', 2 + Math.min(4, Math.floor(medals / 5)), s.worldMs + 5 * DAY, `${g.icon} ${g.name} 성공`);
  eff(b, 'favor', 3, Infinity, `${g.icon} ${city.name} ${g.name} 개최`);
  eff(b, 'economy', 2, Infinity, `${g.icon} ${city.name} ${g.name} 관광`);
  b.done.games = [...(b.done.games ?? []), `${city.name} ${g.name}`];
  log(b, `${g.icon} ${g.name}이 끝났어요. 메달 ${medals}개 · 모든 나라 호감 +3 · 경제 +2(영구)`);
  const cu = s.culture ? { ...s.culture, points: s.culture.points + 100 + medals * 20 } : s.culture;
  return pushReport({ ...s, culture: cu }, { icon: g.icon, text: `${city.name} ${g.name}을 마쳤습니다. 메달 ${medals}개!` });
}

/** 세계유산 후보: 내 도시의 문화·자연 시설(한국 도시는 실제 시설, 다른 나라는 도시 이름) */
export function heritageCands(s: GameState): Array<{ key: string; name: string; city: string }> {
  const done = new Set(bigOf(s).done.heritage ?? []);
  const out: Array<{ key: string; name: string; city: string }> = [];
  for (const id of myCityIds(s)) {
    const c = cityById(id);
    const info = KR_CITY_INFO[c.name];
    if (info) for (const m of info.landmarks) if ((m.kind === 'culture' || m.kind === 'nature' || m.kind === 'tourism') && !done.has(m.id)) out.push({ key: m.id, name: m.name, city: c.name });
    if (!info && c.home !== 'kr' && !done.has(`h-${id}`) && (c.capital || c.tier !== 'local')) out.push({ key: `h-${id}`, name: `${c.name} 옛 시가지`, city: c.name });
  }
  return out.slice(0, 12);
}
export function canHeritage(s: GameState, key: string): string | null {
  if (!heritageCands(s).some((x) => x.key === key)) return '신청할 수 없는 곳';
  if (bigOf(s).run.heritage) return '심사 중';
  if (s.nations[me(s)].treasury < cost(s, 2)) return '나라 예산이 모자라요';
  return null;
}
export function applyHeritage(s: GameState, key: string): GameState {
  if (canHeritage(s, key)) return s;
  const h = heritageCands(s).find((x) => x.key === key)!;
  const paid = pay(s, 2)!;
  return withBig(paid, (b) => {
    b.run.heritage = { kind: key, target: `${h.city} ${h.name}`, endMs: s.worldMs + 72 * H };
    log(b, `🏯 ${h.city} ${h.name} 세계유산 신청(72시간 심사).`);
  });
}
function finishHeritage(s: GameState, b: BigState, r: BigRun): GameState {
  const ok = rngOf(s, 71).chance(0.7 + ministryPower(s, 'mcst') * 0.05);
  if (!ok) {
    log(b, `🏯 ${r.target} 등재가 보류됐어요(다시 신청할 수 있어요).`);
    return s;
  }
  b.done.heritage = [...(b.done.heritage ?? []), r.kind];
  eff(b, 'approval', 1, Infinity, `🏯 세계유산 ${r.target}`);
  eff(b, 'favor', 1, Infinity, `🏯 세계유산 ${r.target}`);
  log(b, `🏯 ${r.target} 세계유산 등재! 지지도 +1 · 호감 +1 · 문화 💠200`);
  const cu = s.culture ? { ...s.culture, points: s.culture.points + 200 } : s.culture;
  return pushReport({ ...s, culture: cu }, { icon: '🏯', text: `${r.target}이(가) 세계유산에 올랐습니다.` });
}

/** 실제 축제(한국 도시), 나머지는 도시 이름 축제 */
const FESTIVALS: Record<string, string> = {
  서울: '서울 빛초롱 축제', 부산: '부산 불꽃축제', 대구: '치맥 페스티벌', 광주: '광주 비엔날레', 대전: '사이언스 페스티벌', 전주: '전주 국제영화제', 강릉: '강릉 단오제', 제주: '들불축제', 여수: '여수 밤바다 불꽃축제', 순천: '순천만 정원 축제', 익산: '서동 축제', 인천: '펜타포트 록 페스티벌', 울산: '울산 고래축제',
  수원: '수원 화성 문화제', 고양: '고양 국제꽃박람회', 춘천: '춘천 마임축제', 진주: '진주 남강 유등축제', 안동: '안동 국제탈춤페스티벌', 보령: '보령 머드축제', 경주: '신라 문화제', 김해: '가야 문화축제', 포항: '포항 국제불빛축제', 속초: '설악 문화제', 목포: '목포 항구축제', 서귀포: '서귀포 칠십리 축제', 창원: '진해 군항제', 세종: '세종 축제', 파주: '파주 개성 인삼축제', 군산: '군산 시간여행 축제', 천안: '천안 흥타령 춤축제', 청주: '청주 공예 비엔날레', 원주: '원주 다이내믹 댄싱카니발', 충주: '충주 세계무술축제', 서산: '서산 해미읍성 축제', 거제: '거제 바다로 세계로', 구미: '구미 라면축제', 평택: '평택 호이 축제', 화성: '화성 뱃놀이 축제', 용인: '용인 시민의 날 축제', 성남: '성남 페스티벌',
};
export const festivalOf = (cityId: string) => FESTIVALS[cityById(cityId).name] ?? `${cityById(cityId).name} 축제`;
export function canFestival(s: GameState, cityId: string): string | null {
  if (!myCityIds(s).includes(cityId)) return '우리 도시에서만';
  if (cooled(s, `fest-${cityId}`)) return '그 도시 축제는 5일에 한 번';
  if (s.nations[me(s)].treasury < cost(s, 1)) return '나라 예산이 모자라요';
  return null;
}
export function holdFestival(s: GameState, cityId: string): GameState {
  if (canFestival(s, cityId)) return s;
  const paid = pay(s, 1)!;
  const civ = structuredClone(civOf(paid));
  const c = cityById(cityId);
  const cc = (civ.cities[cityId] ??= { loyalty: 70, pop: c.size - 1, grow: 0, districts: [] });
  cc.loyalty = Math.min(100, cc.loyalty + 8);
  const cu = paid.culture ? { ...paid.culture, points: paid.culture.points + 50 } : paid.culture;
  return withBig({ ...paid, civ, culture: cu }, (b) => {
    b.cool[`fest-${cityId}`] = s.worldMs + 5 * DAY;
    eff(b, 'approval', 1, s.worldMs + DAY, `🎆 ${festivalOf(cityId)}`);
    b.done.festival = [...new Set([...(b.done.festival ?? []), cityId])];
    log(b, `🎆 ${festivalOf(cityId)}! ${c.name} 민심 +8 · 문화 💠50 · 지지도 +1(1일)`);
  });
}

export const NOBEL = [
  { id: 'sci', icon: '🔬', name: '과학상', stat: ['과학', '정보'] as const },
  { id: 'lit', icon: '📚', name: '문학상', stat: ['언변', '매력'] as const },
  { id: 'peace', icon: '🕊️', name: '평화상', stat: ['외교', '청렴'] as const },
];
export const nobelCands = (s: GameState, kind: string) => {
  const n = NOBEL.find((x) => x.id === kind);
  if (!n) return [];
  return myPeople(s).sort((a, b) => statOf(b, ...n.stat) - statOf(a, ...n.stat)).slice(0, 3);
};
export function nobelChance(s: GameState, pid: number, kind: string): number {
  const n = NOBEL.find((x) => x.id === kind);
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!n || !p) return 0;
  return Math.max(0.05, Math.min(0.8, (statOf(p, ...n.stat) - 8) * 0.03 + (kind === 'peace' ? (bigOf(s).done.mediate?.length ?? 0) * 0.1 : 0)));
}
export function canNobel(s: GameState): string | null {
  if (cooled(s, 'nobel')) return '시상은 10일에 한 번';
  if (s.nations[me(s)].treasury < cost(s, 1)) return '나라 예산이 모자라요';
  return null;
}
export function nominate(s: GameState, pid: number, kind: string): GameState {
  if (canNobel(s) || !nobelCands(s, kind).some((p) => p.id === pid)) return s;
  const n = NOBEL.find((x) => x.id === kind)!;
  const paid = pay(s, 1)!;
  const ok = rngOf(s, 81).chance(nobelChance(s, pid, kind));
  const c = structuredClone(cabinetOf(paid));
  const p = c.people.find((x) => x.id === pid)!;
  if (ok) {
    p.loyalty = Math.min(100, p.loyalty + 15);
    p.xp = (p.xp ?? 0) + 50;
    addCareer(p, `${n.icon} ${n.name} 수상`, s.worldMs);
  }
  return withBig({ ...paid, cabinet: c }, (b) => {
    b.cool.nobel = s.worldMs + 10 * DAY;
    if (ok) {
      eff(b, 'approval', 3, s.worldMs + 3 * DAY, `${n.icon} ${p.name} ${n.name}`);
      eff(b, 'diplo', 2, Infinity, `${n.icon} ${p.name} ${n.name}`);
      b.done.nobel = [...(b.done.nobel ?? []), `${p.name} ${n.name}`];
      log(b, `${n.icon} ${p.name} 님이 ${n.name}을 받았어요! 지지도 +3(3일) · 외교 +2(영구)`);
    } else log(b, `${n.icon} ${p.name} 님은 이번 ${n.name} 후보에 그쳤어요.`);
  });
}

/* ═════════ 시간 흐름: 끝난 일 마무리 · 사건(교민·판결·공장 유치) · 범죄율 ═════════ */
const OFFER_GAP: Partial<Record<BigId, [number, number]>> = { evac: [36, 60], court: [48, 80], fab: [40, 64] };
export function bigTick(s: GameState): GameState {
  const b0 = bigOf(s);
  const due = s.worldMs - Number(b0.lv.crimeMs ?? -Infinity) >= H || Object.values(b0.run).some((r) => r && r.endMs <= s.worldMs) || Object.entries(OFFER_GAP).some(([k]) => (b0.nextMs[k as BigId] ?? 0) <= s.worldMs) || b0.effs.some((e) => e.untilMs <= s.worldMs);
  if (!due) return s;
  let ns = s;
  const b = structuredClone(b0);
  const rng = rngOf(s, 99);
  for (const id of Object.keys(b.run) as BigId[]) {
    const r = b.run[id];
    if (!r || r.endMs > s.worldMs) continue;
    delete b.run[id];
    if (id === 'arms') ns = finishArms(ns, b, r);
    else if (id === 'drill') log(b, `🤝 ${countryById(r.target!).name}와 연합 대훈련을 마쳤어요.`);
    else if (id === 'shelter') {
      b.lv.shelter = r.stage!;
      eff(b, 'society', r.stage!, Infinity, '🚨 대피소');
      eff(b, 'loyalty', Math.ceil(r.stage! / 2), Infinity, '🚨 대피소');
      log(b, `🚨 대피소 ${r.stage}단계 완공(사회 +${r.stage} · 폭격 때 민심 하락 −${r.stage! * 10}%).`);
    } else if (id === 'unvote') ns = finishOrg(ns, b, r);
    else if (id === 'mediate') ns = finishMediate(ns, b, r);
    else if (id === 'oda') ns = finishOda(ns, b, r);
    else if (id === 'games') ns = stepGames(ns, b, r);
    else if (id === 'heritage') ns = finishHeritage(ns, b, r);
  }
  // 사건
  const war = alive(s).some((c) => relationOf(s.world, me(s), c.id) === '전쟁');
  for (const [k, gap] of Object.entries(OFFER_GAP) as Array<[BigId, [number, number]]>) {
    if ((b.nextMs[k] ?? s.worldMs + gap[0] * H * 0.5) > s.worldMs) {
      b.nextMs[k] ??= s.worldMs + gap[0] * H * 0.5;
      continue;
    }
    b.nextMs[k] = s.worldMs + (gap[0] + rng.next() * (gap[1] - gap[0])) * H * (k === 'evac' && war ? 0.5 : 1);
    if (k === 'evac') {
      const where = rng.pick(alive(s)).name;
      b.offer.evac = { kind: 'evac', text: rng.chance(0.5) ? `${where}에서 내전이 번져 교민 수백 명이 고립됐어요.` : `${where}에서 우리 국민이 납치됐어요.`, untilMs: s.worldMs + 24 * H };
    }
    if (k === 'court') b.offer.court = { kind: 'court', text: `대법원 「${rng.pick(RULINGS)}」${justiceOf(s) ? ' (우리 대법관이 있어 판결이 부드러움)' : ''}`, untilMs: s.worldMs + 24 * H };
    if (k === 'fab') b.offer.fab = { kind: 'fab', text: rng.pick(FIRMS), untilMs: s.worldMs + 24 * H };
  }
  // 놓친 사건: 판결은 저절로 수용, 교민은 지지도 −3
  if (b.offer.evac && b.offer.evac.untilMs <= s.worldMs) {
    eff(b, 'approval', -3, s.worldMs + DAY, '✈️ 교민 위기 방치');
    log(b, '✈️ 교민 위기에 답하지 못했어요(지지도 −3).');
    delete b.offer.evac;
  }
  if (b.offer.court && b.offer.court.untilMs <= s.worldMs) {
    eff(b, 'trust', 1, s.worldMs + 3 * DAY, '⚖️ 판결 수용');
    delete b.offer.court;
  }
  if (b.offer.fab && b.offer.fab.untilMs <= s.worldMs) delete b.offer.fab;
  // 범죄율: 민심·지지도가 낮으면 서서히 오름(시간당 약 0.4), 높으면 내려감
  const lastCrime = Number(b.lv.crimeMs ?? s.worldMs);
  const hrs = Math.max(0, (s.worldMs - lastCrime) / H);
  if (hrs >= 1) {
    const up = s.officer.trust < 50 ? 0.5 : 0.25;
    b.lv.crime = Math.max(0, Math.min(100, Number(b.lv.crime ?? 30) + up * hrs * (justiceOf(s) ? 0.8 : 1)));
    b.lv.crimeMs = s.worldMs;
  } else b.lv.crimeMs ??= s.worldMs;
  b.effs = b.effs.filter((e) => e.untilMs > s.worldMs);
  return withDom(ns, { big: b } as Partial<DomWithBig>);
}

/** 분야별 할 일 표시(배지) */
export function bigBadge(s: GameState, f: BigField): number | null {
  const b = bigOf(s);
  let n = 0;
  for (const d of bigOfField(f)) if (b.offer[d.id] && b.offer[d.id]!.untilMs > s.worldMs) n++;
  if (f === 'culture' && b.run.games?.stage === 3 && b.run.games.cheerDay !== Math.floor(s.worldMs / DAY)) n++;
  return n || null;
}
