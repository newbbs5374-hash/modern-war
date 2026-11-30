// 11-29 대장 결정 4번(추천 안 B) + 추가 요청: "지도자가 되기까지" 성장 5막.
// 새 판 처음 3~5일(실제 시간) 동안 청년기 → 첫 경력 → 정계 입문 → 당 대표·장관 → 대선을 거쳐 취임.
// 막마다 미니게임 임무(출신마다 다른 경력 임무 6개 포함)로 지도자 스탯을 올림. 이 시기에 해 본 미니게임은 후반 콘텐츠에 다시 씀.
// 성장 과정 동안 세계 시계는 멈춤(catchUp이 prelude 시계만 움직임). 가속권·루비로 막 시간을 줄일 수 있음. 언제든 "바로 취임" 가능.
import type { StatId } from '../data/officers';
import type { GameState } from './state';
import type { OriginEffKey, OriginId } from './origin';
import { boostsOf, boostPrice, boostsAffordable, BOOST_MS } from './boost';
import { goalsOf } from './goals';
import { addPresMod } from './approval';
import { addBuddy } from './cabinet';
import type { PersonOrigin } from '../data/cabinet';

const BUDDY_OF: Record<Track, PersonOrigin> = { military: 'soldier', business: 'exec', press: 'journalist', law: 'prosecutor', science: 'professor', public: 'partisan' };

const H = 3600e3;

export type MiniId = 'math' | 'stock' | 'deal' | 'headline' | 'fact' | 'speech' | 'shoot' | 'memory' | 'law' | 'lab' | 'triage' | 'debate' | 'rally';
export const MINIS: Record<MiniId, { icon: string; name: string; how: string; stats: [StatId, StatId] }> = {
  math: { icon: '🧮', name: '암산 경주', how: '30초 동안 계산 문제를 빨리 풀어요', stats: ['군수', '정치'] },
  stock: { icon: '📈', name: '주식 타이밍', how: '오르내리는 주가에서 싸게 사고 비싸게 팔아요', stats: ['군수', '정보'] },
  deal: { icon: '🤝', name: '협상 테이블', how: '상대가 받아들일 선을 찾아 값을 불러요(4번)', stats: ['정치', '정보'] },
  headline: { icon: '📰', name: '특종 헤드라인', how: '기사 내용에 딱 맞는 제목을 골라요', stats: ['정보', '정치'] },
  fact: { icon: '✅', name: '팩트 체크', how: '말이 맞는지 틀린지 빨리 가려요', stats: ['정보', '은밀'] },
  speech: { icon: '🎤', name: '연설 리듬', how: '막대가 초록 칸에 올 때 눌러 박수를 받아요', stats: ['정치', '통솔'] },
  shoot: { icon: '🎯', name: '사격장', how: '20초 동안 나타나는 표적을 눌러요', stats: ['사격', '체력'] },
  memory: { icon: '🗺️', name: '작전 지도 암기', how: '켜진 칸 순서를 기억해 똑같이 눌러요', stats: ['전술', '정보'] },
  law: { icon: '⚖️', name: '법안 퍼즐', how: '사건에 맞는 법 조항을 골라요', stats: ['정치', '전술'] },
  lab: { icon: '🧪', name: '실험실 조합', how: '색 4개 비밀 조합을 6번 안에 맞혀요', stats: ['정보', '포격'] },
  triage: { icon: '🩺', name: '진료·민원 분류', how: '급한 순서대로 빨리 나눠요', stats: ['체력', '통솔'] },
  debate: { icon: '🗣️', name: '토론 반박', how: '상대 주장에 맞는 반박 카드를 내요', stats: ['정치', '전술'] },
  rally: { icon: '🚩', name: '유세 동선', how: '정해진 시간 안에 표가 많은 동네를 골라 돌아요', stats: ['통솔', '정치'] },
};
export const MINI_IDS = Object.keys(MINIS) as MiniId[];

export interface Mission {
  id: string;
  act: 1 | 2 | 3 | 4 | 5;
  icon: string;
  name: string;
  text: string;
  game: MiniId;
  /** 어려움 0~2 */
  lv: number;
}
export type Track = 'military' | 'business' | 'press' | 'law' | 'science' | 'public';
export const TRACKS: Record<Track, { icon: string; name: string }> = {
  military: { icon: '🎖️', name: '군 복무' },
  business: { icon: '💼', name: '기업 경영' },
  press: { icon: '🎙️', name: '언론' },
  law: { icon: '⚖️', name: '법조' },
  science: { icon: '🔬', name: '연구·의료' },
  public: { icon: '🏛️', name: '공직·현장' },
};
export const trackOf = (o: OriginId | undefined): Track => {
  switch (o) {
    case 'general':
    case 'commando':
    case 'admiral':
    case 'spy':
      return 'military';
    case 'econ':
    case 'chaebol':
      return 'business';
    case 'broadcaster':
    case 'activist':
      return 'press';
    case 'lawyer':
      return 'law';
    case 'scientist':
    case 'doctor':
      return 'science';
    default:
      return 'public';
  }
};
const m = (act: Mission['act'], id: string, icon: string, name: string, text: string, game: MiniId, lv = 0): Mission => ({ id, act, icon, name, text, game, lv });
export const CAREER: Record<Track, Mission[]> = {
  military: [
    m(2, 'mil-shoot', '🎯', '사격 검정', '사격 특급을 따야 부대에서 인정받아요', 'shoot'),
    m(2, 'mil-map', '🗺️', '작전 지도 암기', '야간 침투로를 외워 소대를 이끌어요', 'memory'),
    m(2, 'mil-cmd', '📣', '소대 지휘 구령', '박자에 맞춰 구령을 붙여요', 'speech'),
    m(2, 'mil-code', '🔐', '적 암호 풀기', '잡은 무전 암호를 맞혀요', 'lab', 1),
    m(2, 'mil-medic', '🚑', '부상병 후송', '누구부터 헬기에 태울지 정해요', 'triage'),
    m(2, 'mil-report', '📋', '훈련 결과 보고', '보고서의 틀린 숫자를 가려내요', 'fact'),
  ],
  business: [
    m(2, 'biz-export', '🚢', '첫 수출 계약', '해외 바이어와 단가를 맞춰요', 'deal'),
    m(2, 'biz-stock', '📈', '주가 방어', '흔들리는 회사 주식을 지켜요', 'stock'),
    m(2, 'biz-audit', '🧾', '회계 감사', '장부 숫자를 빨리 맞춰요', 'math', 1),
    m(2, 'biz-union', '🤝', '노조 교섭', '임금 협상을 타결해요', 'deal', 1),
    m(2, 'biz-launch', '🎤', '신제품 발표', '무대에서 발표를 성공시켜요', 'speech'),
    m(2, 'biz-mna', '🏢', '인수 합병', '경쟁사 주식을 싸게 모아요', 'stock', 1),
  ],
  press: [
    m(2, 'pr-scoop', '📰', '특종 헤드라인', '오늘의 1면 제목을 뽑아요', 'headline'),
    m(2, 'pr-fact', '✅', '팩트 체크', '정치인 발언을 검증해요', 'fact'),
    m(2, 'pr-live', '🗣️', '생방송 인터뷰', '장관의 말꼬리를 잡아요', 'debate'),
    m(2, 'pr-rating', '🧮', '시청률 계산', '광고 단가를 빨리 계산해요', 'math'),
    m(2, 'pr-under', '🕵️', '잠입 취재', '비리 현장 동선을 외워요', 'memory', 1),
    m(2, 'pr-anchor', '🎙️', '앵커 멘트', '프롬프터 박자에 맞춰 읽어요', 'speech', 1),
  ],
  law: [
    m(2, 'law-case', '⚖️', '사건 판례 찾기', '맞는 법 조항을 골라요', 'law'),
    m(2, 'law-contract', '📄', '계약서 검토', '독소 조항을 찾아요', 'law', 1),
    m(2, 'law-court', '🗣️', '법정 변론', '검사 주장에 반박해요', 'debate'),
    m(2, 'law-evid', '🗺️', '증거 기억', '사건 현장 순서를 외워요', 'memory'),
    m(2, 'law-witness', '✅', '증언 검증', '거짓 증언을 가려내요', 'fact', 1),
    m(2, 'law-settle', '🤝', '합의 협상', '합의금을 맞춰요', 'deal'),
  ],
  science: [
    m(2, 'sci-lab', '🧪', '신물질 실험', '시약 조합을 맞혀요', 'lab'),
    m(2, 'sci-er', '🩺', '응급실 당직', '환자를 급한 순서로 나눠요', 'triage'),
    m(2, 'sci-grant', '🤝', '연구비 협상', '연구비를 따내요', 'deal'),
    m(2, 'sci-talk', '🎤', '학회 발표', '세계 학회에서 발표해요', 'speech'),
    m(2, 'sci-data', '✅', '데이터 검증', '조작된 데이터를 찾아요', 'fact'),
    m(2, 'sci-lab2', '🔬', '백신 개발', '더 어려운 조합을 맞혀요', 'lab', 2),
  ],
  public: [
    m(2, 'pub-civil', '📨', '민원 처리', '급한 민원부터 나눠요', 'triage'),
    m(2, 'pub-budget', '🧮', '예산 계산', '마을 예산을 맞춰요', 'math'),
    m(2, 'pub-deal', '🤝', '이웃 도시와 협상', '상수도 요금을 맞춰요', 'deal'),
    m(2, 'pub-town', '🎤', '주민 설명회', '주민 앞에서 설명해요', 'speech'),
    m(2, 'pub-press', '🗣️', '기자 질문', '날카로운 질문에 답해요', 'debate'),
    m(2, 'pub-map', '🗺️', '재난 대피로', '대피로를 외워 안내해요', 'memory'),
  ],
};
export type School = 'academy' | 'elite' | 'local' | 'abroad';
export const SCHOOLS: Record<School, { icon: string; name: string; text: string; stats: Partial<Record<StatId, number>>; club: Mission }> = {
  academy: { icon: '🎖️', name: '사관학교', text: '체력·통솔·전술 +2', stats: { 체력: 2, 통솔: 2, 전술: 2 }, club: m(1, 'club', '🎯', '사격 동아리', '교내 사격 대회', 'shoot') },
  elite: { icon: '🏛️', name: '명문대', text: '정치·정보 +2 · 군수 +1', stats: { 정치: 2, 정보: 2, 군수: 1 }, club: m(1, 'club', '🗣️', '토론 동아리', '전국 대학 토론 대회', 'debate') },
  local: { icon: '🏫', name: '지방대', text: '통솔·체력 +2 · 정치 +1', stats: { 통솔: 2, 체력: 2, 정치: 1 }, club: m(1, 'club', '🩺', '봉사 동아리', '재난 봉사 현장', 'triage') },
  abroad: { icon: '✈️', name: '해외 유학', text: '정보 +2 · 정치 +2 · 은밀 +1', stats: { 정보: 2, 정치: 2, 은밀: 1 }, club: m(1, 'club', '🤝', '국제 모의 UN', '대표단 협상', 'deal') },
};
export const ACT1: Mission[] = [m(1, 'exam', '🧮', '입학시험', '수학 시험부터 통과해요', 'math')];
export const ACT3: Mission[] = [
  m(3, 'rally1', '🚩', '시장 유세', '전통 시장을 돌며 손을 잡아요', 'rally'),
  m(3, 'rally2', '🚩', '대학가 유세', '청년 표를 모아요', 'rally', 1),
  m(3, 'rally3', '🚩', '산업 단지 유세', '퇴근길 노동자를 만나요', 'rally', 2),
  m(3, 'tv', '📺', 'TV 토론', '라이벌과 생방송 토론', 'debate', 1),
];
export const ACT4: Mission[] = [m(4, 'bill', '⚖️', '첫 법안 통과', '당 대표로서 법안을 다듬어요', 'law', 1), m(4, 'presser', '📰', '위기 브리핑', '사고 소식을 정확히 알려요', 'headline', 1)];
export const ACT5: Mission[] = [m(5, 'final', '🎤', '마지막 유세 연설', '광장에서 마지막 연설', 'speech', 2)];

export const ACTS = [
  { n: 1, icon: '🎒', name: '청년기', hours: 12, need: 2 },
  { n: 2, icon: '💼', name: '첫 경력', hours: 24, need: 3 },
  { n: 3, icon: '🏛️', name: '정계 입문', hours: 24, need: 3 },
  { n: 4, icon: '📣', name: '당 대표·장관', hours: 24, need: 2 },
  { n: 5, icon: '🗳️', name: '대선', hours: 12, need: 0 },
] as const;

/** 당 대표 시절 위기 대응(고르면 특성 후보가 바뀜) */
export const CRISIS4 = [
  { id: 'quake', text: '지진으로 다리가 무너졌어요. 당 대표로서 어떻게 할까요?', opts: [
    { id: 'go', label: '현장으로 바로 가요', eff: { loyalty: 2 } as Partial<Record<OriginEffKey, number>>, note: '민심 +2' },
    { id: 'law', label: '재난 특별법을 밀어붙여요', eff: { law: 0.05 }, note: '법안 통과 +5%p' },
    { id: 'fund', label: '기업들에게 성금을 모아요', eff: { fieldEconomy: 3 }, note: '경제 +3' },
  ] },
];
/** 특성 8개(4장 중 2장 고름) */
export const TRAITS: Array<{ id: string; icon: string; name: string; text: string; eff: Partial<Record<OriginEffKey, number>> }> = [
  { id: 'iron', icon: '🛡️', name: '철의 의지', text: '안보 +5 · 모집 +5%', eff: { fieldDefense: 5, build: 0.05 } },
  { id: 'numbers', icon: '📊', name: '숫자에 밝음', text: '경제 +5 · 세금 불만 −10%', eff: { fieldEconomy: 5, taxSoft: 0.1 } },
  { id: 'charm', icon: '✨', name: '타고난 매력', text: '연설 효과 +15% · 개인 +5', eff: { speech: 0.15, fieldPersonal: 5 } },
  { id: 'bridge', icon: '🌉', name: '다리 놓는 사람', text: '모든 나라 호감 +5 · 외교 +3', eff: { favor: 5, fieldDiplo: 3 } },
  { id: 'builder', icon: '🏗️', name: '건설왕', text: '구역 짓기 −10% · 인구 성장 +5%', eff: { district: 0.1, growth: 0.05 } },
  { id: 'scholar', icon: '📚', name: '학구파', text: '연구 +8%', eff: { research: 0.08 } },
  { id: 'shadow', icon: '🕶️', name: '그림자 인맥', text: '첩보 +5%p · 임무 +3%p', eff: { spy: 0.05, mission: 0.03 } },
  { id: 'people', icon: '🫂', name: '서민의 벗', text: '모든 도시 민심 +3', eff: { loyalty: 3 } },
];
/** 대선 공약 8개(3개 고름) */
export const PLEDGES: Array<{ id: string; icon: string; name: string; text: string; eff: Partial<Record<OriginEffKey, number>>; approval: number }> = [
  { id: 'defense', icon: '🪖', name: '강한 안보', text: '안보 +4 · 지지도 +1', eff: { fieldDefense: 4 }, approval: 1 },
  { id: 'economy', icon: '💹', name: '경제 살리기', text: '경제 +4 · 지지도 +2', eff: { fieldEconomy: 4 }, approval: 2 },
  { id: 'welfare', icon: '🏥', name: '복지 확대', text: '민심 +2 · 지지도 +3', eff: { loyalty: 2 }, approval: 3 },
  { id: 'peace', icon: '🕊️', name: '평화 외교', text: '호감 +4 · 외교 +2', eff: { favor: 4, fieldDiplo: 2 }, approval: 1 },
  { id: 'science', icon: '🚀', name: '과학 강국', text: '연구 +5%', eff: { research: 0.05 }, approval: 1 },
  { id: 'region', icon: '🏘️', name: '지방 균형', text: '구역 −5% · 사회 +3', eff: { district: 0.05, fieldSociety: 3 }, approval: 2 },
  { id: 'clean', icon: '🧼', name: '깨끗한 정치', text: '법안 +5%p · 청문회 +5%p', eff: { law: 0.05, hearing: 0.05 }, approval: 2 },
  { id: 'youth', icon: '🎓', name: '청년 일자리', text: '인구 성장 +5% · 지지도 +2', eff: { growth: 0.05 }, approval: 2 },
];

export interface PreludeState {
  /** 지금 막(6 = 끝) */
  act: number;
  /** 성장 과정 시계(실제 시간, 세계 시계와 따로) */
  nowMs: number;
  actEndMs: number;
  track: Track;
  school?: School;
  /** 임무 → 가장 좋은 점수 */
  best: Record<string, number>;
  /** 임무 → 해 본 횟수 */
  tries: Record<string, number>;
  gain: Partial<Record<StatId, number>>;
  crisis?: string;
  traitOffer?: string[];
  traits: string[];
  pledges: string[];
  vote?: number;
  rival: string;
  buddies: string[];
  mentor: string;
  done: boolean;
  skipped?: boolean;
  /** 11-30 두 번째 경력(4막에서 고른 다른 계열) · 받는 몫(전부 1, 요약 0.8) */
  second?: import('./origin').FamilyId;
  share?: number;
  /** 특성·공약 효과(origin.ts originEff가 더함) */
  eff: Partial<Record<OriginEffKey, number>>;
  boosted: number;
  log: string[];
}

const FIRST = ['민준', '서연', '도윤', '하은', '지호', '수아', '현우', '지민', '태윤', '예린', '승민', '유나', '준혁', '다은', '시우', '채원'];
const LAST = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황'];
const nameAt = (seed: number, i: number) => LAST[(seed * 7 + i * 13) % LAST.length] + FIRST[(seed * 11 + i * 5) % FIRST.length];

export const preludeOf = (s: GameState): PreludeState | null => s.prelude ?? null;
export const inPrelude = (s: GameState) => !!s.prelude && !s.prelude.done;

export function startPrelude(s: GameState, now: number): GameState {
  const seed = s.world.seed % 997;
  const p: PreludeState = {
    act: 1,
    nowMs: now,
    actEndMs: now + ACTS[0].hours * H,
    track: trackOf(s.player.origin),
    best: {},
    tries: {},
    gain: {},
    traits: [],
    pledges: [],
    rival: nameAt(seed, 9),
    buddies: [nameAt(seed, 1), nameAt(seed, 2), nameAt(seed, 3)],
    mentor: nameAt(seed, 4),
    done: false,
    eff: {},
    boosted: 0,
    log: ['🌱 지도자가 되기까지의 이야기가 시작됐어요'],
  };
  return { ...s, prelude: p };
}

/** 이 막의 임무 */
export function missionsOf(p: PreludeState, act = p.act): Mission[] {
  if (act === 1) return [...ACT1, ...(p.school ? [SCHOOLS[p.school].club] : [])];
  if (act === 2) return CAREER[p.track];
  if (act === 3) return ACT3;
  if (act === 4) return ACT4;
  if (act === 5) return ACT5;
  return [];
}
export const doneCount = (p: PreludeState, act = p.act) => missionsOf(p, act).filter((x) => (p.best[x.id] ?? -1) >= 0).length;
/** 이 막에서 꼭 할 것이 남았나 */
export function actNeed(p: PreludeState): string | null {
  const a = ACTS[p.act - 1];
  if (!a) return null;
  if (p.act === 1 && !p.school) return '학교를 고르세요';
  if (doneCount(p) < a.need) return `임무 ${a.need}개를 해야 해요(${doneCount(p)}/${a.need})`;
  if (p.act === 4 && !p.crisis) return '위기 대응을 고르세요';
  if (p.act === 4 && p.traits.length < 2) return '특성 2개를 고르세요';
  if (p.act === 5 && p.pledges.length < 3) return '공약 3개를 고르세요';
  return null;
}
export const timeLeftMs = (p: PreludeState) => Math.max(0, p.actEndMs - p.nowMs);

/** 점수 → 스탯 덤 */
export function gainOf(score: number): [number, number] {
  if (score >= 90) return [3, 1];
  if (score >= 70) return [2, 1];
  if (score >= 40) return [1, 0];
  return [0, 0];
}
/** 한 임무에서 얻을 수 있는 최대 덤까지만(다시 하면 더 좋은 점수의 차이만큼) */
export function recordMission(s: GameState, id: string, score: number): GameState {
  const p = s.prelude;
  if (!p || p.done) return s;
  const mis = missionsOf(p).find((x) => x.id === id);
  if (!mis) return s;
  const sc = Math.max(0, Math.min(100, Math.round(score)));
  const old = p.best[id] ?? -1;
  const [a0, b0] = old >= 0 ? gainOf(old) : [0, 0];
  const [a1, b1] = gainOf(Math.max(old, sc));
  const [s1, s2] = MINIS[mis.game].stats;
  const gain = { ...p.gain };
  if (a1 > a0) gain[s1] = (gain[s1] ?? 0) + (a1 - a0);
  if (b1 > b0) gain[s2] = (gain[s2] ?? 0) + (b1 - b0);
  const best = { ...p.best, [id]: Math.max(old, sc) };
  const tries = { ...p.tries, [id]: (p.tries[id] ?? 0) + 1 };
  const log = [`${mis.icon} ${mis.name} ${sc}점${a1 > a0 ? ` · ${s1} +${a1 - a0}` : ''}${b1 > b0 ? ` · ${s2} +${b1 - b0}` : ''}`, ...p.log].slice(0, 30);
  return { ...s, prelude: { ...p, best, tries, gain, log } };
}
export function pickSchool(s: GameState, sc: School): GameState {
  const p = s.prelude;
  if (!p || p.act !== 1 || p.school) return s;
  const gain = { ...p.gain };
  for (const [k, v] of Object.entries(SCHOOLS[sc].stats)) gain[k as StatId] = (gain[k as StatId] ?? 0) + v!;
  return { ...s, prelude: { ...p, school: sc, gain, log: [`${SCHOOLS[sc].icon} ${SCHOOLS[sc].name}에 들어갔어요`, ...p.log] } };
}
export function pickCrisis(s: GameState, opt: string): GameState {
  const p = s.prelude;
  if (!p || p.act !== 4 || p.crisis) return s;
  const o = CRISIS4[0].opts.find((x) => x.id === opt);
  if (!o) return s;
  const eff = addEff(p.eff, o.eff);
  // 특성 후보 4장: 고른 길과 스탯에 맞춰
  const seed = (s.world.seed + opt.length) % TRAITS.length;
  const offer = [0, 2, 4, 6].map((i) => TRAITS[(seed + i) % TRAITS.length].id);
  return { ...s, prelude: { ...p, crisis: opt, eff, traitOffer: offer, log: [`🆘 ${o.label}`, ...p.log] } };
}
const addEff = (a: Partial<Record<OriginEffKey, number>>, b: Partial<Record<OriginEffKey, number>>) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k as OriginEffKey] = (out[k as OriginEffKey] ?? 0) + v!;
  return out;
};
export function toggleTrait(s: GameState, id: string): GameState {
  const p = s.prelude;
  if (!p || p.act !== 4 || !p.traitOffer?.includes(id)) return s;
  const traits = p.traits.includes(id) ? p.traits.filter((x) => x !== id) : p.traits.length < 2 ? [...p.traits, id] : p.traits;
  return { ...s, prelude: { ...p, traits } };
}
export function togglePledge(s: GameState, id: string): GameState {
  const p = s.prelude;
  if (!p || p.act !== 5) return s;
  const pledges = p.pledges.includes(id) ? p.pledges.filter((x) => x !== id) : p.pledges.length < 3 ? [...p.pledges, id] : p.pledges;
  return { ...s, prelude: { ...p, pledges } };
}
/** 3막 득표율(유세 3번 + TV 토론) */
export function voteOf(p: PreludeState): number {
  const r = ['rally1', 'rally2', 'rally3'].map((k) => p.best[k] ?? 0);
  const tv = p.best.tv ?? 0;
  return Math.round(38 + (r[0] + r[1] + r[2]) * 0.06 + tv * 0.08);
}

/** 다음 막으로(시간이 다 되고 할 일을 다 했을 때) */
export function canNextAct(p: PreludeState): string | null {
  if (p.done) return '이미 취임했어요';
  const need = actNeed(p);
  if (need) return need;
  if (timeLeftMs(p) > 0) return '이 막의 시간이 아직 남았어요(가속 가능)';
  return null;
}
export function nextAct(s: GameState): GameState {
  const p = s.prelude;
  if (!p || canNextAct(p)) return s;
  if (p.act >= 5) return finishPrelude(s);
  const n = p.act + 1;
  let log = p.log;
  let eff = p.eff;
  let vote = p.vote;
  if (p.act === 3) {
    vote = voteOf(p);
    log = [vote >= 50 ? `🗳️ 국회의원 당선! 득표 ${vote}%` : `🗳️ 득표 ${vote}% · 비례대표로 겨우 국회에 들어갔어요`, ...log];
  }
  if (p.act === 4) for (const t of p.traits) eff = addEff(eff, TRAITS.find((x) => x.id === t)!.eff);
  log = [`${ACTS[n - 1].icon} ${n}막 ${ACTS[n - 1].name}`, ...log].slice(0, 30);
  return { ...s, prelude: { ...p, act: n, actEndMs: p.nowMs + ACTS[n - 1].hours * H, eff, vote, log } };
}

/** 가속: 가속권(없으면 루비)으로 이 막 시간을 줄임 */
export function boostNeed(p: PreludeState) {
  return Math.ceil(timeLeftMs(p) / BOOST_MS);
}
export function boostPrelude(s: GameState, n: number): GameState {
  const p = s.prelude;
  if (!p || p.done) return s;
  const k = Math.min(n, boostNeed(p), boostsAffordable(s));
  if (k <= 0) return s;
  const pay = boostPrice(s, k);
  let ns: GameState = { ...s, officer: { ...s.officer, boosts: boostsOf(s) - pay.boosts } };
  if (pay.ruby) {
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby - pay.ruby } };
  }
  const cut = Math.min(timeLeftMs(p), k * BOOST_MS);
  return { ...ns, prelude: { ...p, actEndMs: p.actEndMs - cut, boosted: p.boosted + k } };
}

/** 취임: 얻은 것 모두 넣기 */
export function finishPrelude(s: GameState, skipped = false): GameState {
  const p = s.prelude;
  if (!p || p.done) return s;
  const stats = { ...s.officer.stats };
  for (const [k, v] of Object.entries(p.gain)) stats[k as StatId] = (stats[k as StatId] ?? 8) + v!;
  let eff = p.eff;
  let approval = 0;
  if (!skipped) for (const id of p.pledges) {
    const pl = PLEDGES.find((x) => x.id === id)!;
    eff = addEff(eff, pl.eff);
    approval += pl.approval;
  }
  if (!skipped && p.vote != null) approval += Math.max(0, Math.min(6, Math.round((p.vote - 45) / 2)));
  if (!skipped) approval += Math.round((p.best.final ?? 0) / 25);
  let ns: GameState = { ...s, officer: { ...s.officer, stats }, prelude: { ...p, eff, done: true, skipped, log: ['🎖️ 취임!', ...p.log] } };
  if (!skipped) {
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby + 150 }, officer: { ...ns.officer, boosts: (ns.officer.boosts ?? 0) + 20 } };
    // 성장 과정에서 만난 동료 2명이 함께 옴(경력 동료 + 학교 동기)
    ns = addBuddy(ns, BUDDY_OF[p.track], null);
    ns = addBuddy({ ...ns, cabinet: ns.cabinet ? { ...ns.cabinet, seed: (ns.cabinet.seed * 31 + 7) >>> 0 } : ns.cabinet }, p.school === 'academy' ? 'soldier' : p.school === 'abroad' ? 'diplomat' : 'professor', null);
    if (approval > 0) ns = addPresMod(ns, '🗳️ 대선 승리의 기세', approval, 24 * 7);
  }
  return ns;
}

/** 성장 과정 동안 세계 시계는 멈추고 이 시계만 감 */
export function preludeClock(s: GameState, dt: number): GameState {
  const p = s.prelude!;
  return { ...s, prelude: { ...p, nowMs: p.nowMs + dt } };
}
/** 얻은 스탯 합 */
export const gainTotal = (p: PreludeState) => Object.values(p.gain).reduce((a, v) => a + (v ?? 0), 0);
