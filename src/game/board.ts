// 11-30 2차 수정안 ④: 판 크기 고르기. 새 판을 만들 때 함께 플레이할 나라를 골라 줄인다.
//  빠진 나라는 지도에 회색 "관망국"으로 남는다(world.out). 전쟁·외교·무역 상대가 아니고 계산도 하지 않는다.
//  판을 시작한 뒤에는 나라를 더하거나 뺄 수 없다.
import { COUNTRIES, countryById } from '../data/world';
import { CITY_LONLAT } from '../data/realmap';
import { REGIONS, regionOf } from '../data/regions';

export type BoardKind = 'region' | 'powers' | 'two' | 'world' | 'custom';
export interface BoardPick {
  kind: BoardKind;
  /** 대륙 판: 바깥 강대국 넣기 */
  outside?: boolean;
  /** 두 대륙 판: 둘째 대륙 */
  second?: string;
  /** 직접 고르기: 켠 나라 */
  ids?: string[];
}
/** 최소 나라 수: 이보다 적으면 진영·안보리·대리전이 성립하지 않음 */
export const BOARD_MIN = 6;
/** 직접 고르기에서 꼭 들어가는 이웃 수 */
export const BOARD_NEAR = 2;
/** 강대국 판에 들어가는 나라(내 나라가 없으면 내 나라를 더해 12) */
export const POWERS = ['us', 'cn', 'ru', 'jp', 'de', 'uk', 'fr', 'in', 'kr', 'tr', 'br'];
/** 바깥 강대국 후보(내 대륙 밖에서 센 순서로 최대 3곳) */
const OUTSIDE = ['us', 'ru', 'cn'];
/** 판 크기에서 쓰는 대륙 묶음: 중동과 아프리카는 한 판 */
const GROUP: Record<string, string> = { mideast: 'mea', africa: 'mea', oceania: 'asia' };
export const boardGroupOf = (id: string) => GROUP[regionOf(id)] ?? regionOf(id);
export const BOARD_GROUPS: Array<{ id: string; name: string; icon: string }> = [
  { id: 'asia', name: '아시아', icon: '🌏' },
  { id: 'europe', name: '유럽', icon: '🌍' },
  { id: 'americas', name: '아메리카', icon: '🌎' },
  { id: 'mea', name: '중동·아프리카', icon: '🕌' },
];
export const groupName = (gid: string) => BOARD_GROUPS.find((g) => g.id === gid)?.name ?? REGIONS.find((r) => r.id === gid)?.name ?? '세계';
const ALL = COUNTRIES.map((c) => c.id);
const inGroup = (gid: string) => ALL.filter((id) => boardGroupOf(id) === gid);

export const BOARDS: Record<BoardKind, { icon: string; name: string; text: string; weeks: string; light: number }> = {
  region: { icon: '🌏', name: '대륙 판', text: '내 대륙 나라끼리. 가장 가볍고 빨라요.', weeks: '취임 뒤 약 3~4주', light: 4 },
  powers: { icon: '⭐', name: '강대국 판', text: '대륙마다 센 나라만 12곳.', weeks: '취임 뒤 약 4주', light: 4 },
  two: { icon: '🌍', name: '두 대륙 판', text: '내 대륙과 고른 대륙 하나.', weeks: '취임 뒤 약 5~6주', light: 3 },
  world: { icon: '🌐', name: '전 세계 판', text: '36개국 모두. 지금까지와 같아요.', weeks: '취임 뒤 약 7주', light: 1 },
  custom: { icon: '✏️', name: '직접 고르기', text: '나라를 하나씩 켜고 꺼요(6곳 이상).', weeks: '고른 만큼', light: 2 },
};
export const BOARD_KINDS = Object.keys(BOARDS) as BoardKind[];

/** 수도끼리 거리(도) */
function capDist(a: string, b: string): number {
  const [x1, y1] = CITY_LONLAT[countryById(a).cities[0]];
  const [x2, y2] = CITY_LONLAT[countryById(b).cities[0]];
  const dx = Math.min(Math.abs(x1 - x2), 360 - Math.abs(x1 - x2)) * Math.cos((((y1 + y2) / 2) * Math.PI) / 180);
  return Math.hypot(dx, y1 - y2);
}
const nearest = (me: string, pool = ALL) => pool.filter((id) => id !== me).sort((a, b) => capDist(me, a) - capDist(me, b));
/** 직접 고르기에서 끌 수 없는 나라: 내 나라와 가까운 이웃 2곳 */
export const boardLocked = (me: string) => [me, ...nearest(me).slice(0, BOARD_NEAR)];
/** 대륙 판에 넣을 수 있는 바깥 강대국 */
export const outsidePowers = (me: string) => OUTSIDE.filter((id) => id !== me && boardGroupOf(id) !== boardGroupOf(me));

/** 고른 판에 함께하는 나라(내 나라 포함, COUNTRIES 순서). 모자라면 가까운 나라로 6곳까지 채움 */
export function boardNations(me: string, pick: BoardPick): string[] {
  let set: Set<string>;
  const g = boardGroupOf(me);
  switch (pick.kind) {
    case 'region':
      set = new Set([...inGroup(g), ...(pick.outside ? outsidePowers(me) : [])]);
      break;
    case 'two':
      set = new Set([...inGroup(g), ...inGroup(pick.second && pick.second !== g ? pick.second : (BOARD_GROUPS.find((x) => x.id !== g)?.id ?? g))]);
      break;
    case 'powers':
      set = new Set(POWERS);
      break;
    case 'custom':
      set = new Set([...(pick.ids ?? []).filter((id) => ALL.includes(id)), ...boardLocked(me)]);
      break;
    default:
      return ALL;
  }
  set.add(me);
  for (const id of nearest(me)) {
    if (set.size >= BOARD_MIN) break;
    set.add(id);
  }
  return ALL.filter((id) => set.has(id));
}
/** 관망국(빠진 나라) 표. 전 세계 판이면 undefined */
export function boardOut(me: string, pick: BoardPick | undefined): Record<string, true> | undefined {
  if (!pick || pick.kind === 'world') return undefined;
  const on = new Set(boardNations(me, pick));
  const out: Record<string, true> = {};
  for (const id of ALL) if (!on.has(id)) out[id] = true;
  return Object.keys(out).length ? out : undefined;
}
/** 명예의 전당·설정에 적는 한 줄 이름(예: "아시아 판 11개국") */
export function boardLabel(me: string, pick: BoardPick | undefined): string {
  if (!pick || pick.kind === 'world') return '전 세계 판 36개국';
  const n = boardNations(me, pick).length;
  if (pick.kind === 'region') return `${groupName(boardGroupOf(me))} 판 ${n}개국`;
  if (pick.kind === 'two') return `두 대륙 판 ${n}개국`;
  return `${BOARDS[pick.kind].name} ${n}개국`;
}
