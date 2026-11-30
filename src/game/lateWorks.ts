// 11-30 2차 수정안 ①: 후반 큰 사업 6개. 금고에 쌓인 돈을 "하고 싶을 때" 크게 쓰는 곳.
//  - 3장부터 열림. 한 번에 하루 수입의 1~3일치, 같은 사업은 할 때마다 1.5배
//  - 돈이 민심·영향력·부대·연구로 돌아옴
import { COUNTRIES } from '../data/world';
import { CITIES } from '../data/cities';
import { actOf } from './balance';
import { bumpApproval } from './approval';
import { addFavorNote, addResearch, cityCiv, researchRate } from './civ';
import { cultureOf, culturePerHour } from './culture';
import { addPressure } from './econRisk';
import { budgetPerDay, type GameState } from './state';
import { isAlive, relationOf } from './world';

export const LATE_STEP = 1.5;
export const LATE_FROM_ACT = 3;
/** 대륙 철도로 얻는 예산 보너스(한 번에 +1%, 최대 5번) */
export const RAIL_BUDGET = 0.01;
export const RAIL_MAX = 5;

export interface LateState {
  /** 사업별로 한 횟수 */
  n: Record<string, number>;
  log: string[];
}
export const lateOf = (s: GameState): LateState => s.late ?? { n: {}, log: [] };
const me = (s: GameState) => s.player.countryId;
const income24 = (s: GameState) => Math.max(1, budgetPerDay(s, me(s))) * 24;
const others = (s: GameState) => COUNTRIES.filter((c) => c.id !== me(s) && isAlive(s.world, c.id));

export interface LateWork {
  id: string;
  icon: string;
  name: string;
  /** 하루 수입의 며칠치 */
  days: number;
  text: string;
  /** 돌아오는 것(한 줄) */
  gain: string;
  give: (s: GameState, cost: number) => GameState;
}
export const LATE_WORKS: LateWork[] = [
  {
    id: 'aid', icon: '🤲', name: '해외 재건 원조', days: 1, text: '전쟁으로 무너진 나라들을 도와요.', gain: '전쟁 중이 아닌 모든 나라 호감 +8',
    give: (s) => others(s).filter((c) => relationOf(s.world, me(s), c.id) !== '전쟁').reduce((a, c) => addFavorNote(a, c.id, '해외 재건 원조', 8), s),
  },
  {
    id: 'expo', icon: '🎡', name: '세계 박람회', days: 2, text: '온 세계를 우리나라로 불러 모아요.', gain: '문화 점수 +24시간치, 지지도 +3',
    give: (s) => {
      const c = cultureOf(s);
      const v = Math.round(culturePerHour(s, c) * 24);
      return bumpApproval({ ...s, culture: { ...c, points: c.points + v, total: c.total + v } }, 3);
    },
  },
  {
    id: 'arms', icon: '🏭', name: '방산 대량 발주', days: 2, text: '나라 예산으로 무기를 한꺼번에 주문해요.', gain: '쓴 돈의 1.3배가 국방비로',
    give: (s, cost) => ({ ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], def: (s.nations[me(s)].def ?? 0) + Math.round(cost * 1.3) } } }),
  },
  {
    id: 'loan', icon: '🤝', name: '동맹국 차관', days: 1, text: '동맹국에 돈을 빌려줘 묶어 둬요.', gain: '연합 나라 호감 +20(연합이 없으면 가장 친한 3곳 +12)',
    give: (s) => {
      const allies = others(s).filter((c) => relationOf(s.world, me(s), c.id) === '연합');
      if (allies.length) return allies.reduce((a, c) => addFavorNote(a, c.id, '동맹국 차관', 20), s);
      return others(s).filter((c) => relationOf(s.world, me(s), c.id) !== '전쟁').slice(0, 3).reduce((a, c) => addFavorNote(a, c.id, '차관', 12), s);
    },
  },
  {
    id: 'lab', icon: '🔬', name: '국가 연구 단지', days: 3, text: '연구에 돈을 쏟아부어요.', gain: '군사·사회 연구 +18시간치씩',
    give: (s) => addResearch(addResearch(s, 'mil', researchRate(s) * 18), 'soc', researchRate(s) * 18),
  },
  {
    id: 'rail', icon: '🚄', name: '대륙 철도', days: 3, text: '가진 땅을 철도로 이어요.', gain: `모든 내 도시 민심 +5, 나라 예산 +1% (최대 ${RAIL_MAX}번)`,
    give: (s) => {
      if (!s.civ) return s;
      const cities = { ...s.civ.cities };
      for (const c of CITIES) if (s.world.owner[c.id] === me(s)) {
        const cur = cityCiv(s, c.id);
        cities[c.id] = { ...cur, loyalty: Math.min(100, cur.loyalty + 5) };
      }
      return { ...s, civ: { ...s.civ, cities } };
    },
  },
];
export const lateById = (id: string) => LATE_WORKS.find((x) => x.id === id)!;
export const lateCount = (s: GameState, id: string) => lateOf(s).n[id] ?? 0;
export const lateCost = (s: GameState, id: string) => Math.round(income24(s) * lateById(id).days * Math.pow(LATE_STEP, lateCount(s, id)));
/** 대륙 철도 예산 배수(state.ts budgetPerDay가 같은 값을 곱함) */
export const railMult = (s: GameState) => 1 + RAIL_BUDGET * Math.min(RAIL_MAX, s.late?.n.rail ?? 0);

export function canLate(s: GameState, id: string): string | null {
  if (s.ending) return '판이 끝났어요';
  if (s.world.act && actOf(s.world) < LATE_FROM_ACT) return `${LATE_FROM_ACT}장부터 열려요`;
  if (id === 'rail' && lateCount(s, id) >= RAIL_MAX) return `대륙 철도는 ${RAIL_MAX}번까지예요`;
  const cost = lateCost(s, id);
  if (s.nations[me(s)].treasury < cost) return `나라 예산 ${cost.toLocaleString('ko-KR')} 필요`;
  return null;
}
export function doLate(s: GameState, id: string): GameState {
  if (canLate(s, id)) return s;
  const w = lateById(id);
  const cost = lateCost(s, id);
  const l = lateOf(s);
  let ns: GameState = { ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], treasury: s.nations[me(s)].treasury - cost } } };
  ns = w.give(ns, cost);
  // 돈을 한꺼번에 많이 풀면 물가 압력이 조금 오름(3일치 사업 +4, 2일치 +3, 1일치 +2)
  ns = addPressure(ns, 'cpi', 1 + w.days);
  return { ...ns, late: { n: { ...l.n, [id]: (l.n[id] ?? 0) + 1 }, log: [`${w.icon} ${w.name}: 나라 예산 ${cost.toLocaleString('ko-KR')} 사용 · ${w.gain}`, ...l.log].slice(0, 20) } };
}
