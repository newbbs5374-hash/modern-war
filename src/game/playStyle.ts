// 11-30 2차 수정안 ③: 플레이 성향. 한 게임에 손잡이 세 개를 달아 서로 다른 취향을 모두 받는다.
//  ① 맡기는 범위(내정·전투·외교·인사 × 직접/결재/맡김)  ② 판 속도(느긋 0.7 · 보통 1 · 빠름 2)  ③ 판 성격(평화·균형·전쟁)
//  성향 4가지(전투형·속도형·내정형·균형형)는 이 손잡이를 미리 맞춰 둔 것일 뿐이고, 언제든 바꿀 수 있다.
import { MINISTRIES } from '../data/cabinet';
import { NEEDS } from '../data/needs';
import { appointMinister, canAppointMinister, canRecruit, cabinetOf, ministerOf, needPower, recruit, recruitCost } from './cabinet';
import { councilOf } from './council';
import { propOf } from './proposals';
import type { GameState } from './state';

export type Hand = 'direct' | 'approve' | 'delegate';
export type HandKey = 'dom' | 'war' | 'dip' | 'hr';
export type Pace = 0.7 | 1 | 2;
export type Mood = 'peace' | 'even' | 'war';
export type StyleId = 'battle' | 'speed' | 'domestic' | 'balanced';

export interface StyleState {
  /** 고른 성향. 손잡이를 직접 만졌으면 'custom' */
  id: StyleId | 'custom';
  hands: Record<HandKey, Hand>;
  pace: Pace;
  mood: Mood;
}

export const HANDS: Record<Hand, { icon: string; name: string }> = {
  direct: { icon: '🎮', name: '직접' },
  approve: { icon: '✍️', name: '결재' },
  delegate: { icon: '🤝', name: '맡김' },
};
export const HAND_KEYS: Array<{ key: HandKey; icon: string; name: string; text: Record<Hand, string> }> = [
  { key: 'dom', icon: '🏛️', name: '내정', text: { direct: '부처 일을 내가 하나씩 해요', approve: '장관 계획을 내가 승인해요', delegate: '자동 내정: 장관이 지침 안에서 알아서' } },
  { key: 'war', icon: '⚔️', name: '전투', text: { direct: '전투와 훈련을 내 손으로', approve: '싸울지 말지만 내가 정해요', delegate: '돌발 사건과 방어를 부관·장군에게' } },
  { key: 'dip', icon: '🌐', name: '외교', text: { direct: '회담과 협정을 내가 직접', approve: '외교부 건의를 내가 승인해요', delegate: '건의를 바로 받아들여요' } },
  { key: 'hr', icon: '👥', name: '인사', text: { direct: '사람을 내가 뽑고 앉혀요', approve: '추천을 보고 내가 정해요', delegate: '빈 장관 자리를 알아서 채워요' } },
];
export const PACES: Array<{ v: Pace; name: string; text: string }> = [
  { v: 0.7, name: '느긋', text: '기다리는 시간이 길고 천천히 가요' },
  { v: 1, name: '보통', text: '지금까지와 같아요' },
  { v: 2, name: '빠름 ×2', text: '기다림과 승리까지 걸리는 날이 절반' },
];
export const MOODS: Record<Mood, { icon: string; name: string; mult: number; text: string }> = {
  peace: { icon: '🕊️', name: '평화', mult: 0.7, text: '다른 나라가 싸움을 덜 걸어요' },
  even: { icon: '⚖️', name: '균형', mult: 1, text: '지금까지와 같아요' },
  war: { icon: '🔥', name: '전쟁', mult: 1.35, text: '긴장이 빨리 올라 전쟁이 잦아요' },
};

export const STYLES: Record<StyleId, { icon: string; name: string; tag: string; text: string; win: string; set: Omit<StyleState, 'id'> }> = {
  battle: {
    icon: '⚔️', name: '전투형', tag: '직접 조작', text: '전투와 훈련은 내 손으로. 나랏일은 장관에게.', win: '정복 · 연합',
    set: { hands: { dom: 'delegate', war: 'direct', dip: 'approve', hr: 'approve' }, pace: 1, mood: 'war' },
  },
  speed: {
    icon: '⏩', name: '속도형', tag: '자동 · 빠르게', text: '맡기고 결과만. 하루 한 장 보고로 쭉쭉.', win: '세계 영향력',
    set: { hands: { dom: 'delegate', war: 'delegate', dip: 'delegate', hr: 'delegate' }, pace: 2, mood: 'even' },
  },
  domestic: {
    icon: '🏛️', name: '내정형', tag: '나라 가꾸기', text: '도시와 경제, 사람을 직접 챙겨요. 전쟁은 덜.', win: '문화 · 과학 · 평화',
    set: { hands: { dom: 'approve', war: 'delegate', dip: 'direct', hr: 'direct' }, pace: 1, mood: 'peace' },
  },
  balanced: {
    icon: '🌿', name: '균형형', tag: '추천', text: '이것저것 다 하면서 천천히. 기한 압박 없음.', win: '아무거나',
    set: { hands: { dom: 'delegate', war: 'approve', dip: 'approve', hr: 'approve' }, pace: 0.7, mood: 'even' }, // 대장 결정: 새 판은 자동 내정을 켠 채 시작
  },
};
export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

/** 옛 저장(성향 없음): 지금까지와 같게 — 보통 속도·균형, 맡기는 범위는 지금 켜 둔 대로 */
export const styleOf = (s: GameState): StyleState =>
  s.style ?? { id: 'custom', hands: { dom: councilOf(s).auto ? 'delegate' : 'approve', war: s.orders?.crisisToAide ? 'delegate' : 'direct', dip: 'approve', hr: 'direct' }, pace: 1, mood: 'even' };
export const handOf = (s: GameState, k: HandKey): Hand => styleOf(s).hands[k];

/** 손잡이를 나라에 반영: 자동 내정 · 미리 명령 · 건의 자동 승인 · 긴장 배수 */
function sync(s: GameState, st: StyleState): GameState {
  const c = councilOf(s);
  const modes = st.hands.dom === 'direct' ? Object.fromEntries(MINISTRIES.map((m) => [m.id, 'direct' as const])) : st.hands.dom === 'approve' && Object.values(c.modes).every((m) => m === 'direct') ? {} : c.modes;
  const auto = st.hands.dom === 'delegate';
  const o = s.orders ?? { autoSalary: false, autoImport: false, defendFirst: false, crisisToAide: false, log: [] };
  return {
    ...s,
    style: st,
    council: { ...c, auto, modes },
    // 건의(장군·부관·청장) 자동 승인: 내정이나 외교를 맡겼을 때
    props: { ...propOf(s), autoAll: auto || st.hands.dip === 'delegate' },
    orders: { ...o, crisisToAide: st.hands.war === 'delegate' ? true : st.hands.war === 'direct' ? false : o.crisisToAide, autoSalary: st.hands.dom === 'delegate' ? true : o.autoSalary } as GameState['orders'],
    world: { ...s.world, mood: MOODS[st.mood].mult },
  };
}
/** 성향 고르기 */
export const applyStyle = (s: GameState, id: StyleId): GameState => sync(s, { id, ...structuredClone(STYLES[id].set) });
/** 새 게임: 성향을 고르고 속도·성격만 따로 바꿨을 때(바꾸지 않았으면 성향 이름 그대로) */
export function startStyle(s: GameState, id: StyleId, pace?: Pace, mood?: Mood): GameState {
  const set = structuredClone(STYLES[id].set);
  const same = (pace ?? set.pace) === set.pace && (mood ?? set.mood) === set.mood;
  return sync(s, { ...set, id: same ? id : 'custom', pace: pace ?? set.pace, mood: mood ?? set.mood });
}
export const setHand = (s: GameState, k: HandKey, h: Hand): GameState => sync(s, { ...styleOf(s), id: 'custom', hands: { ...styleOf(s).hands, [k]: h } });
export const setPace = (s: GameState, pace: Pace): GameState => sync(s, { ...styleOf(s), id: 'custom', pace });
export const setMood = (s: GameState, mood: Mood): GameState => sync(s, { ...styleOf(s), id: 'custom', mood });

/** 인사 맡김: 15분마다 빈 장관 자리 하나를 가장 잘 맞는 사람으로 채움(없으면 인재 명단에서 영입, 나라 예산의 20%까지만) */
export function styleTick(s: GameState): GameState {
  if (!s.style || s.style.hands.hr !== 'delegate' || !s.cabinet || s.ending) return s;
  const c = cabinetOf(s);
  if (c.hearing) return s;
  const vacant = MINISTRIES.filter((m) => !ministerOf(c, m.id));
  if (!vacant.length) return s;
  const fit = (pid: number, min: (typeof MINISTRIES)[number]) => needPower(c.people.find((p) => p.id === pid)!, NEEDS[min.id], min.spec);
  // 1) 이미 영입한 사람 가운데
  const free = c.people.filter((p) => p.group === '내각' && !p.seat && !p.post && !canAppointMinister(s, p.id, vacant[0].id));
  let best: { pid: number; min: (typeof MINISTRIES)[number]; v: number } | null = null;
  for (const m of vacant) for (const p of free) {
    const v = fit(p.id, m);
    if (!best || v > best.v) best = { pid: p.id, min: m, v };
  }
  if (best) return appointMinister(s, best.pid, best.min.id);
  // 2) 인재 명단에서 한 명 영입(다음 차례에 앉힘)
  const cap = (s.nations[s.player.countryId]?.treasury ?? 0) * 0.2;
  const pool = c.people.filter((p) => p.group === '인재' && !canRecruit(s, p.id) && recruitCost(s, p) <= cap);
  let pick: { pid: number; v: number } | null = null;
  for (const p of pool) {
    const v = Math.max(...vacant.map((m) => fit(p.id, m)));
    if (!pick || v > pick.v) pick = { pid: p.id, v };
  }
  return pick ? recruit(s, pick.pid) : s;
}
