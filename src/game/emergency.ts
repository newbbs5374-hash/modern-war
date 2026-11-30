// 11-30 2차 수정안 ①: 긴급 지원 12종. 위기를 넘기는 데만 쓰는 루비 지원.
//  - 양은 고정이 아니라 "하루 수입의 몇 시간치"(후반에도 쓸모 있게)
//  - 같은 지원은 하루 3번, 살 때마다 1.5배. 유엔 중재는 하루 1번·마지막 장 금지(대장 결정). 묶음은 주 1번
//  - 승리 조건·장을 넘는 조건은 살 수 없음
import { CITIES, cityById } from '../data/cities';
import { COUNTRIES, countryById } from '../data/world';
import { RESOURCES } from '../data/economy';
import { CITY_DEFENSE_MAX, actOf } from './balance';
import { approvalOf, bumpApproval } from './approval';
import { headhunt, vacantMinistry } from './cabinet';
import { cityCiv } from './civ';
import { riskLevel, swapLine } from './econRisk';
import { goalsOf } from './goals';
import { raidOf } from './missileWar';
import { budgetPerDay, troopsPerDay, type GameState } from './state';
import { isAlive, pairKey, relationOf } from './world';

const H = 3600e3;
const DAY = 24 * H;
export const EMG_DAILY_MAX = 3;
export const EMG_STEP = 1.5;
export const REPAIR_WINDOW_MS = 6 * H;
/** 긴급 추경·국방비 단계: 하루(실제 24시간) 수입의 6시간치 · 1일치 · 3일치 */
export const EMG_TIERS = [
  { hours: 6, label: '6시간치', price: 30 },
  { hours: 24, label: '1일치', price: 80 },
  { hours: 72, label: '3일치', price: 200 },
] as const;

export interface EmgState {
  day: number;
  /** 오늘 산 횟수(지원 id별) */
  n: Record<string, number>;
  /** 묶음을 산 주 */
  week?: number;
}
export const emgOf = (s: GameState): EmgState => {
  const day = Math.floor(s.worldMs / DAY);
  const e = s.emg;
  return e && e.day === day ? e : { day, n: {}, week: e?.week };
};
export const emgToday = (s: GameState, id: string) => emgOf(s).n[id] ?? 0;

const me = (s: GameState) => s.player.countryId;
const ruby = (s: GameState) => goalsOf(s).ruby;
const enemies = (s: GameState) => COUNTRIES.filter((c) => c.id !== me(s) && isAlive(s.world, c.id) && relationOf(s.world, me(s), c.id) === '전쟁');
const myCities = (s: GameState) => CITIES.filter((c) => s.world.owner[c.id] === me(s));
/** 하루 수입의 h시간치 */
export const incomeHours = (s: GameState, h: number) => Math.round(Math.max(1, budgetPerDay(s, me(s))) * h);

/** 민심이 가장 낮은 내 도시 3곳 */
export function lowCities(s: GameState): Array<{ id: string; name: string; loyalty: number }> {
  if (!s.civ) return [];
  return myCities(s)
    .map((c) => ({ id: c.id, name: c.name, loyalty: cityCiv(s, c.id).loyalty }))
    .sort((a, b) => a.loyalty - b.loyalty)
    .slice(0, 3);
}
/** 방공망을 올릴 도시: 공습이 오는 도시 → 방어가 가장 깎인 내 전선 도시 */
export function shieldCity(s: GameState): string | null {
  const r = raidOf(s).list.find((x) => s.world.owner[x.city] === me(s) && !x.net);
  if (r) return r.city;
  const weak = myCities(s)
    .filter((c) => c.front && (s.world.defense[c.id] ?? CITY_DEFENSE_MAX) < CITY_DEFENSE_MAX * 0.6)
    .sort((a, b) => (s.world.defense[a.id] ?? 0) - (s.world.defense[b.id] ?? 0))[0];
  return weak?.id ?? null;
}
const BASIC: ReadonlyArray<string> = ['강철', '석유', '알루미늄', '구리'];
const RARE: ReadonlyArray<string> = ['반도체', '희토류', '리튬', '갈륨'];
/** 모자란 자원(기본 100, 첨단 30 밑) → 채울 양 */
export function shortRes(s: GameState): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  const st = s.economy.stock as Record<string, number>;
  for (const r of BASIC) if ((RESOURCES as readonly string[]).includes(r) && (st[r] ?? 0) < 100) out.push([r, Math.ceil(100 - (st[r] ?? 0))]);
  for (const r of RARE) if ((RESOURCES as readonly string[]).includes(r) && (st[r] ?? 0) < 30) out.push([r, Math.ceil(30 - (st[r] ?? 0))]);
  return out;
}
/** 유엔 중재 상대: 싸우는 나라 가운데 병력이 가장 많은 나라 */
export const mediateTarget = (s: GameState) => enemies(s).sort((a, b) => (s.nations[b.id]?.troops ?? 0) - (s.nations[a.id]?.troops ?? 0))[0] ?? null;
const lastLoss = (s: GameState) => {
  const l = s.economy.lastLoss;
  return l && s.worldMs - l.atMs <= REPAIR_WINDOW_MS && Object.keys(l.units).length ? l : null;
};

const addTreasury = (s: GameState, v: number): GameState => ({ ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], treasury: s.nations[me(s)].treasury + v } } });
const addDef = (s: GameState, v: number): GameState => ({ ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], def: (s.nations[me(s)].def ?? 0) + v } } });
function relief(s: GameState): GameState {
  if (!s.civ) return s;
  const cities = { ...s.civ.cities };
  for (const c of lowCities(s)) {
    const cur = cityCiv(s, c.id);
    cities[c.id] = { ...cur, loyalty: Math.min(100, cur.loyalty + 20) };
  }
  return { ...s, civ: { ...s.civ, cities } };
}
function repair(s: GameState): GameState {
  const l = lastLoss(s);
  if (!l) return s;
  const army = { ...s.economy.army };
  for (const [k, n] of Object.entries(l.units)) army[k] = (army[k] ?? 0) + n;
  return { ...s, economy: { ...s.economy, army, lastLoss: undefined } };
}

export interface EmgItem {
  id: string;
  icon: string;
  name: string;
  /** 단계가 있는 지원(추경·국방비) */
  tiers?: typeof EMG_TIERS;
  /** 기본 값(💎). 단계가 있으면 tiers의 값 */
  price: number;
  /** 효과 설명(지금 숫자로) */
  text: (s: GameState, tier?: number) => string;
  /** 쓸 수 있는 때 설명 */
  when: string;
  /** 지금 못 쓰는 까닭(쓸 수 있으면 null). 루비·횟수는 따로 봄 */
  why: (s: GameState) => string | null;
  /** 지금 급해 보이면 한 줄(맨 위로 올림) */
  urgent?: (s: GameState) => string | null;
  /** 하루 한도(기본 3) */
  daily?: number;
  /** 주 1번 */
  weekly?: boolean;
  give: (s: GameState, tier?: number) => GameState;
}

export const EMERGENCY: EmgItem[] = [
  {
    id: 'budget', icon: '💰', name: '긴급 추경', tiers: EMG_TIERS, price: 30, when: '언제나',
    text: (s, t = 0) => `나라 예산 +${incomeHours(s, EMG_TIERS[t].hours).toLocaleString('ko-KR')} (하루 수입의 ${EMG_TIERS[t].label})`,
    why: () => null,
    give: (s, t = 0) => addTreasury(s, incomeHours(s, EMG_TIERS[t].hours)),
  },
  {
    id: 'def', icon: '🛡️', name: '긴급 국방비', tiers: EMG_TIERS, price: 30, when: '언제나',
    text: (s, t = 0) => `국방비 +${incomeHours(s, EMG_TIERS[t].hours).toLocaleString('ko-KR')} (하루 수입의 ${EMG_TIERS[t].label})`,
    why: () => null,
    give: (s, t = 0) => addDef(s, incomeHours(s, EMG_TIERS[t].hours)),
  },
  {
    id: 'reserve', icon: '📯', name: '예비군 동원령', price: 60, when: '전쟁 중',
    text: (s) => `병력 +${Math.round(troopsPerDay(s, me(s)) * 48).toLocaleString('ko-KR')}명 (모병 2일치)`,
    why: (s) => (enemies(s).length ? null : '전쟁 중에만 쓸 수 있어요'),
    urgent: (s) => (enemies(s).length >= 2 ? `${enemies(s).length}개 나라와 전쟁 중` : null),
    give: (s) => ({ ...s, nations: { ...s.nations, [me(s)]: { ...s.nations[me(s)], troops: s.nations[me(s)].troops + troopsPerDay(s, me(s)) * 48 } } }),
  },
  {
    id: 'shield', icon: '🚀', name: '긴급 방공망', price: 50, when: '공습이 오거나 방어가 깎인 도시가 있을 때',
    text: (s) => {
      const c = shieldCity(s);
      return c ? `${cityById(c).name}: 방어 +40, 오는 공습에 요격망 켬` : '도시 한 곳 방어 +40, 오는 공습에 요격망 켬';
    },
    why: (s) => (shieldCity(s) ? null : '공격받는 도시가 없어요'),
    urgent: (s) => {
      const c = shieldCity(s);
      return c ? `${cityById(c).name}이(가) 위험해요` : null;
    },
    give: (s) => {
      const c = shieldCity(s);
      if (!c) return s;
      const rs = raidOf(s);
      return {
        ...s,
        world: { ...s.world, defense: { ...s.world.defense, [c]: Math.min(CITY_DEFENSE_MAX, (s.world.defense[c] ?? CITY_DEFENSE_MAX) + 40) } },
        ...(s.raid ? { raid: { ...rs, list: rs.list.map((x) => (x.city === c ? { ...x, net: true } : x)) } } : {}),
      };
    },
  },
  {
    id: 'supply', icon: '📦', name: '긴급 보급', price: 20, when: '자원이 모자랄 때',
    text: (s) => {
      const l = shortRes(s);
      return l.length ? `모자란 만큼 채움: ${l.map(([r, n]) => `${r} +${n}`).join(' · ')}` : '모자란 자원을 모자란 만큼만 채움';
    },
    why: (s) => (shortRes(s).length ? null : '모자란 자원이 없어요'),
    give: (s) => {
      const stock = { ...s.economy.stock } as Record<string, number>;
      for (const [r, n] of shortRes(s)) stock[r] = (stock[r] ?? 0) + n;
      return { ...s, economy: { ...s.economy, stock: stock as typeof s.economy.stock } };
    },
  },
  {
    id: 'relief', icon: '🧺', name: '긴급 구호', price: 40, when: '민심 35 아래 도시가 있을 때',
    text: (s) => {
      const l = lowCities(s);
      return l.length ? `민심 +20: ${l.map((c) => `${c.name}(${Math.round(c.loyalty)})`).join(' · ')}` : '민심이 가장 낮은 도시 3곳 +20';
    },
    why: (s) => ((lowCities(s)[0]?.loyalty ?? 100) < 35 ? null : '민심이 35 아래인 도시가 없어요'),
    urgent: (s) => {
      const c = lowCities(s)[0];
      return c && c.loyalty < 35 ? `${c.name} 민심 ${Math.round(c.loyalty)}` : null;
    },
    give: relief,
  },
  {
    id: 'swap', icon: '💱', name: '통화 스와프', price: 80, when: '경제 경보 "경계" 이상',
    text: () => '경제 경보 한 단계 내림(모든 위험 압력 −20)',
    why: (s) => (!s.polity ? '경제 상황판이 아직 준비 중이에요' : riskLevel(s).stage >= 2 ? null : '경보가 "경계"보다 낮아요'),
    urgent: (s) => (s.polity && riskLevel(s).stage >= 3 ? '경제 경보가 심각해요' : null),
    give: swapLine,
  },
  {
    id: 'mediate', icon: '🕊️', name: '유엔 긴급 중재', price: 120, daily: 1, when: '전쟁 중, 하루 1번, 마지막 장에서는 금지',
    text: (s) => {
      const t = mediateTarget(s);
      return t ? `${t.name}와(과) 휴전(긴장 30에서 다시 시작)` : '싸우는 나라 하나와 휴전';
    },
    why: (s) => (actOf(s.world) >= 4 && s.world.act ? '마지막 장에서는 유엔이 나서지 않아요' : mediateTarget(s) ? null : '전쟁 중에만 쓸 수 있어요'),
    give: (s) => {
      const t = mediateTarget(s);
      if (!t) return s;
      const k = pairKey(me(s), t.id);
      const ev = { t: s.worldMs, kind: '외교' as const, text: `🕊️ 유엔 긴급 중재로 ${countryById(me(s)).name}와(과) ${t.name}이(가) 휴전했어요.`, mine: true };
      return { ...s, world: { ...s.world, pairs: { ...s.world.pairs, [k]: { ...s.world.pairs[k], rel: '휴전', tension: 30, weariness: 0 } }, events: [ev as (typeof s.world.events)[number], ...s.world.events].slice(0, 200) } };
    },
  },
  {
    id: 'headhunt', icon: '🧳', name: '헤드헌팅', price: 60, when: '빈 장관 자리가 있을 때',
    text: (s) => {
      const m = vacantMinistry(s);
      return m ? `${m.name} 자리에 맞는 🔵 우수 이상 후보 3명` : '빈 장관 자리에 맞는 🔵 우수 이상 후보 3명';
    },
    why: (s) => (vacantMinistry(s) ? null : '빈 장관 자리가 없어요'),
    give: headhunt,
  },
  {
    id: 'repair', icon: '🔧', name: '긴급 수리', price: 50, when: '부대를 잃은 뒤 6시간 안',
    text: (s) => {
      const l = lastLoss(s);
      return l ? `되살림: ${Object.entries(l.units).map(([k, n]) => `${k} ${n}`).join(' · ')}` : '방금 전투에서 잃은 부대를 바로 되살림';
    },
    why: (s) => (lastLoss(s) ? null : '6시간 안에 잃은 부대가 없어요'),
    urgent: (s) => (lastLoss(s) ? '방금 부대를 잃었어요' : null),
    give: repair,
  },
  {
    id: 'speech', icon: '🎙️', name: '대국민 특별 담화', price: 70, when: '지지도 40 아래',
    text: () => '지지도 +8',
    why: (s) => (!s.pres ? '아직 지지도가 없어요' : approvalOf(s) < 40 ? null : '지지도가 40 아래일 때만 써요'),
    urgent: (s) => (s.pres && approvalOf(s) < 30 ? `지지도 ${Math.round(approvalOf(s))}` : null),
    give: (s) => bumpApproval(s, 8),
  },
  {
    id: 'pack', icon: '🧰', name: '위기 대응 묶음', price: 150, weekly: true, when: '주 1번 (따로 사면 170)',
    text: (s) => `추경 1일치(+${incomeHours(s, 24).toLocaleString('ko-KR')}) + 긴급 구호 + 긴급 수리`,
    why: () => null,
    give: (s) => repair(relief(addTreasury(s, incomeHours(s, 24)))),
  },
];
export const emgById = (id: string) => EMERGENCY.find((x) => x.id === id)!;

/** 지금 값(💎): 기본 값 × 1.5^(오늘 산 횟수) */
export function emgPrice(s: GameState, id: string, tier = 0): number {
  const it = emgById(id);
  const base = it.tiers ? it.tiers[tier].price : it.price;
  return Math.round(base * Math.pow(EMG_STEP, emgToday(s, id)));
}
export function canEmg(s: GameState, id: string, tier = 0): string | null {
  const it = emgById(id);
  if (s.ending) return '판이 끝났어요';
  const w = it.why(s);
  if (w) return w;
  if (it.weekly && emgOf(s).week === Math.floor(s.worldMs / (7 * DAY))) return '이번 주에는 이미 샀어요';
  const max = it.daily ?? EMG_DAILY_MAX;
  if (emgToday(s, id) >= max) return `오늘은 ${max}번 다 썼어요`;
  const p = emgPrice(s, id, tier);
  if (ruby(s) < p) return `루비 💎${p}이(가) 필요해요`;
  return null;
}
export function buyEmg(s: GameState, id: string, tier = 0): GameState {
  if (canEmg(s, id, tier)) return s;
  const it = emgById(id);
  const p = emgPrice(s, id, tier);
  const e = emgOf(s);
  const g = goalsOf(s);
  const paid: GameState = { ...s, goals: { ...g, ruby: g.ruby - p }, emg: { day: e.day, n: { ...e.n, [id]: (e.n[id] ?? 0) + 1 }, week: it.weekly ? Math.floor(s.worldMs / (7 * DAY)) : e.week } };
  return it.give(paid, tier);
}
/** 지금 급해 보이는 지원(쓸 수 있는 것만) */
export function urgentEmg(s: GameState): Array<{ it: EmgItem; note: string }> {
  const out: Array<{ it: EmgItem; note: string }> = [];
  for (const it of EMERGENCY) {
    const note = it.urgent?.(s);
    if (note && !it.why(s)) out.push({ it, note });
  }
  return out;
}
