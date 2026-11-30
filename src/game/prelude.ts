// 11-30 2차 수정안 ⑥: 성장 7막(전부 하기 23일 · 요약 진행 1일 · 바로 취임). 2~4막은 직업 9계열마다 달라요.
// 11-29 대장 결정 4번(추천 안 B) + 추가 요청: "지도자가 되기까지" 성장 5막.
// 새 판 처음 3~5일(실제 시간) 동안 청년기 → 첫 경력 → 정계 입문 → 당 대표·장관 → 대선을 거쳐 취임.
// 막마다 미니게임 임무(출신마다 다른 경력 임무 6개 포함)로 지도자 스탯을 올림. 이 시기에 해 본 미니게임은 후반 콘텐츠에 다시 씀.
// 성장 과정 동안 세계 시계는 멈춤(catchUp이 prelude 시계만 움직임). 가속권·루비로 막 시간을 줄일 수 있음. 언제든 "바로 취임" 가능.
import type { StatId } from '../data/officers';
import type { GameState } from './state';
import { familyOf, type FamilyId, type OriginEffKey, type OriginId } from './origin';
import { playById, type PlayId } from './plays';
import type { MinistryId } from '../data/cabinet';
import { boostsOf, boostPrice, boostsAffordable, BOOST_MS } from './boost';
import { goalsOf } from './goals';
import { addPresMod } from './approval';
import { addBuddy } from './cabinet';
import { CITY_DEFENSE_MAX } from './balance';
import { cityCiv, civOf } from './civ';
import { citiesOf, playNations } from './world';
import type { PersonOrigin } from '../data/cabinet';


const H = 3600e3;

export type MiniId = 'plan' | 'math' | 'stock' | 'deal' | 'headline' | 'fact' | 'speech' | 'shoot' | 'memory' | 'law' | 'lab' | 'triage' | 'debate' | 'rally';
export const MINIS: Record<MiniId, { icon: string; name: string; how: string; stats: [StatId, StatId] }> = {
  plan: { icon: '📝', name: '3일 계획 쓰기', how: '한도 안에서 값진 일을 골라 대통령께 올려요', stats: ['군수', '정치'] },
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

export type GameId = MiniId | PlayId;
/** 직접 조작 놀이(plays.ts)를 임무로 쓸 때 오르는 스탯 */
export const PLAY_STATS: Record<PlayId, [StatId, StatId]> = {
  intercept: ['포격', '전술'], fpv: ['전술', '사격'], sonar: ['정보', '전술'], front: ['전술', '통솔'], cityDef: ['통솔', '전술'],
  obstacle: ['체력', '통솔'], para: ['은밀', '체력'], sniper: ['사격', '은밀'], budget: ['군수', '정치'], disaster: ['통솔', '군수'],
};
export const isPlay = (g: GameId): g is PlayId => g in PLAY_STATS;
/** 임무 놀이의 이름·방법·오르는 스탯 */
export function gameInfo(g: GameId): { icon: string; name: string; how: string; stats: [StatId, StatId] } {
  if (isPlay(g)) {
    const d = playById(g);
    return { icon: d.icon, name: d.name, how: d.how, stats: PLAY_STATS[g] };
  }
  return MINIS[g];
}

export interface Mission {
  id: string;
  act: number;
  icon: string;
  name: string;
  text: string;
  game: GameId;
  /** 어려움 0~2 */
  lv: number;
  /** 그 막의 큰 사건(꼭 해야 다음 막으로) */
  big?: boolean;
}
/** 경력 계열 = 직업 9계열(origin.ts FAMILIES) */
export type Track = FamilyId;
export const trackOf = (o: OriginId | undefined): Track => familyOf(o);
const m = (act: number, id: string, icon: string, name: string, text: string, game: GameId, lv = 0): Mission => ({ id, act, icon, name, text, game, lv });
const big = (act: number, id: string, icon: string, name: string, text: string, game: GameId, lv = 2): Mission => ({ id, act, icon, name, text, game, lv, big: true });

/** 계열마다: 2~4막 자리 이름 · 2막 임무 7개 + 승진 시험 · 3막 큰 사건 · 4막 전국적 사건 · 직업 특기 3개 · 부하로 오는 인물 출신 */
export interface TrackDef {
  icon: string;
  name: string;
  ladder: [string, string, string];
  career: Mission[];
  event3: Mission;
  event4: Mission;
  skills: Array<{ id: string; icon: string; name: string; text: string; eff: Partial<Record<OriginEffKey, number>> }>;
  crew: PersonOrigin[];
}
export const TRACKS: Record<Track, TrackDef> = {
  mil: {
    icon: '🎖️', name: '군', ladder: ['소위', '중대장', '대대장·장성'],
    career: [
      m(2, 'mil-shoot', '🎯', '사격 검정', '사격 특급을 따야 부대에서 인정받아요', 'sniper'),
      m(2, 'mil-course', '🏃', '유격 훈련', '장애물 코스를 시간 안에 돌파해요', 'obstacle'),
      m(2, 'mil-map', '🗺️', '작전 지도 암기', '야간 침투로를 외워 소대를 이끌어요', 'memory'),
      m(2, 'mil-cmd', '📣', '소대 지휘 구령', '박자에 맞춰 구령을 붙여요', 'speech'),
      m(2, 'mil-para', '🪂', '공수 기본 강하', '바람을 읽고 착지점에 내려요', 'para'),
      m(2, 'mil-medic', '🚑', '부상병 후송', '누구부터 헬기에 태울지 정해요', 'triage'),
      m(2, 'mil-code', '🔐', '적 암호 풀기', '잡은 무전 암호를 맞혀요', 'lab', 1),
      big(2, 'promo', '⭐', '첫 승진 시험: 소대 전술 평가', '소대를 움직여 적을 감싸요', 'front', 1),
    ],
    event3: big(3, 'event3', '🔥', '국경 교전', '중대 셋으로 고지를 지켜요', 'cityDef'),
    event4: big(4, 'event4', '🚀', '국경 미사일 도발', '온 나라가 지켜보는 가운데 요격을 지휘해요', 'intercept'),
    skills: [
      { id: 'drill', icon: '🪖', name: '훈련 교관', text: '훈련 경험치 +10%', eff: { train: 0.1 } },
      { id: 'raise', icon: '📯', name: '동원 전문가', text: '모집 +6%', eff: { build: 0.06 } },
      { id: 'guard', icon: '🛡️', name: '방어 전술가', text: '안보 +5', eff: { fieldDefense: 5 } },
    ],
    crew: ['soldier', 'general', 'commando', 'admiral', 'soldier'],
  },
  sec: {
    icon: '🕵️', name: '정보·치안', ladder: ['수사관', '팀장', '청장·국장'],
    career: [
      m(2, 'sec-evid', '🧩', '증거 잇기', '사건 현장의 순서를 외워 맞춰요', 'memory'),
      m(2, 'sec-wire', '🎧', '도청 분석', '말이 맞는지 틀린지 가려요', 'fact'),
      m(2, 'sec-chase', '🏃', '도주범 추격', '담을 넘고 숙이며 쫓아가요', 'obstacle'),
      m(2, 'sec-code', '🔐', '암호 해독', '비밀 조합을 맞혀요', 'lab'),
      m(2, 'sec-ask', '🗣️', '피의자 신문', '거짓 진술을 반박해요', 'debate'),
      m(2, 'sec-range', '🎯', '사격 평가', '바람을 읽고 한 발씩 쏴요', 'sniper'),
      m(2, 'sec-fire', '🚒', '화재 현장 지휘', '급한 곳부터 구조대를 보내요', 'disaster'),
      big(2, 'promo', '⭐', '첫 승진 시험: 수사 보고', '보고서의 틀린 곳을 모두 찾아요', 'fact', 2),
    ],
    event3: big(3, 'event3', '💣', '테러 예고', '시간 안에 범인의 동선을 찾아요', 'memory'),
    event4: big(4, 'event4', '🕳️', '권력형 비리 수사', '온 나라가 지켜보는 수사를 지휘해요', 'debate'),
    skills: [
      { id: 'tail', icon: '🕶️', name: '미행의 달인', text: '첩보 +5%p', eff: { spy: 0.05 } },
      { id: 'rescue', icon: '🚨', name: '현장 지휘', text: '재난 대응 +8%p', eff: { disaster: 0.08 } },
      { id: 'clean', icon: '🧼', name: '청렴 수사', text: '청문회 +6%p', eff: { hearing: 0.06 } },
    ],
    crew: ['prosecutor', 'spy', 'soldier', 'lawyer', 'mayor'],
  },
  eco: {
    icon: '💼', name: '경제', ladder: ['사무관·사원', '과장·팀장', '국장·임원'],
    career: [
      m(2, 'biz-export', '🚢', '첫 수출 계약', '해외 바이어와 단가를 맞춰요', 'deal'),
      m(2, 'biz-stock', '📈', '주가 방어', '흔들리는 회사 주식을 지켜요', 'stock'),
      m(2, 'biz-audit', '🧾', '회계 감사', '장부 숫자를 빨리 맞춰요', 'math', 1),
      m(2, 'biz-union', '🤝', '노조 교섭', '임금 협상을 타결해요', 'deal', 1),
      m(2, 'biz-launch', '🎤', '신제품 발표', '무대에서 발표를 성공시켜요', 'speech'),
      m(2, 'biz-mna', '🏢', '인수 합병', '경쟁사 주식을 싸게 모아요', 'stock', 1),
      m(2, 'biz-budget', '🧩', '부서 예산 짜기', '블록을 빈틈없이 끼워요', 'budget'),
      big(2, 'promo', '⭐', '첫 승진 시험: 예산안 심사', '어려운 예산 블록을 맞춰요', 'budget', 1),
    ],
    event3: big(3, 'event3', '📉', '회사 부도 위기', '72시간 안에 주가를 지켜 내요', 'stock'),
    event4: big(4, 'event4', '💱', '환율 방어전', '나라 경제가 걸린 협상을 이끌어요', 'deal'),
    skills: [
      { id: 'tax', icon: '🧾', name: '세제 전문가', text: '세금 불만 −10%', eff: { taxSoft: 0.1 } },
      { id: 'grow', icon: '💹', name: '성장 설계자', text: '경제 +5', eff: { fieldEconomy: 5 } },
      { id: 'save', icon: '🏦', name: '재정 지킴이', text: '나라 예산 +1.5%', eff: { budget: 0.015 } },
    ],
    crew: ['econ', 'exec', 'chaebol', 'professor', 'econ'],
  },
  tech: {
    icon: '🚀', name: '기술·창업', ladder: ['개발자', '창업가', '유니콘 대표'],
    career: [
      m(2, 'tech-wire', '🔌', '회로 잇기', '비밀 조합을 찾아 회로를 이어요', 'lab'),
      m(2, 'tech-bug', '🐞', '버그 찾기', '틀린 코드를 가려내요', 'fact'),
      m(2, 'tech-pitch', '🎤', '투자 발표', '투자자 앞에서 발표해요', 'speech'),
      m(2, 'tech-fund', '🤝', '투자 유치', '기업 가치를 협상해요', 'deal'),
      m(2, 'tech-wall', '🧱', '방화벽 지키기', '쏟아지는 공격을 막아요', 'intercept'),
      m(2, 'tech-drone', '🛸', '드론 시연', '시제품 드론을 직접 몰아요', 'fpv'),
      m(2, 'tech-math', '🧮', '알고리즘 대회', '빠르게 계산해요', 'math', 1),
      big(2, 'promo', '⭐', '첫 승진 시험: 출시 전날', '마지막 오류 조합을 찾아요', 'lab', 1),
    ],
    event3: big(3, 'event3', '💻', '서버 해킹 사고', '뚫린 길목을 외워 막아요', 'memory'),
    event4: big(4, 'event4', '🦄', '세계 무대 발표', '온 세계가 보는 발표를 해요', 'speech'),
    skills: [
      { id: 'lab', icon: '🔬', name: '연구광', text: '연구 +5%', eff: { research: 0.05 } },
      { id: 'auto', icon: '⚙️', name: '자동화 장인', text: '장관 계획 속도 +5%', eff: { planSpeed: 0.05 } },
      { id: 'hand', icon: '🎮', name: '빠른 손', text: '직접 조작 보상 +8%', eff: { play: 0.08 } },
    ],
    crew: ['scientist', 'exec', 'professor', 'spy', 'scientist'],
  },
  sci: {
    icon: '🔬', name: '과학·의료', ladder: ['연구원·전공의', '책임자', '원장·소장'],
    career: [
      m(2, 'sci-lab', '🧪', '신물질 실험', '시약 조합을 맞혀요', 'lab'),
      m(2, 'sci-er', '🩺', '응급실 당직', '환자를 급한 순서로 나눠요', 'triage'),
      m(2, 'sci-grant', '🤝', '연구비 협상', '연구비를 따내요', 'deal'),
      m(2, 'sci-talk', '🎤', '학회 발표', '세계 학회에서 발표해요', 'speech'),
      m(2, 'sci-data', '✅', '데이터 검증', '조작된 데이터를 찾아요', 'fact'),
      m(2, 'sci-site', '🚁', '재난 현장 의료', '급한 곳부터 구조대를 보내요', 'disaster'),
      m(2, 'sci-plan', '🧩', '연구소 설계', '빈틈없이 공간을 채워요', 'budget'),
      big(2, 'promo', '⭐', '첫 승진 시험: 백신 개발', '더 어려운 조합을 맞혀요', 'lab', 2),
    ],
    event3: big(3, 'event3', '🦠', '감염병 확산', '병상과 구조대를 급한 곳부터 보내요', 'disaster'),
    event4: big(4, 'event4', '🏅', '세계가 주목한 발견', '생방송 토론에서 연구를 지켜 내요', 'debate'),
    skills: [
      { id: 'lab', icon: '🔬', name: '실험의 달인', text: '연구 +5%', eff: { research: 0.05 } },
      { id: 'care', icon: '🩺', name: '공중 보건', text: '인구 성장 +6%', eff: { growth: 0.06 } },
      { id: 'safe', icon: '🚑', name: '응급 체계', text: '재난 대응 +8%p', eff: { disaster: 0.08 } },
    ],
    crew: ['professor', 'doctor', 'scientist', 'doctor', 'professor'],
  },
  media: {
    icon: '🎙️', name: '언론·문화', ladder: ['신입', '간판', '국민 스타'],
    career: [
      m(2, 'pr-scoop', '📰', '특종 헤드라인', '오늘의 1면 제목을 뽑아요', 'headline'),
      m(2, 'pr-fact', '✅', '팩트 체크', '정치인 발언을 검증해요', 'fact'),
      m(2, 'pr-live', '🗣️', '생방송 인터뷰', '장관의 말꼬리를 잡아요', 'debate'),
      m(2, 'pr-rating', '🧮', '시청률 계산', '광고 단가를 빨리 계산해요', 'math'),
      m(2, 'pr-under', '🕵️', '잠입 취재', '비리 현장 동선을 외워요', 'memory', 1),
      m(2, 'pr-anchor', '🎙️', '앵커 멘트', '프롬프터 박자에 맞춰 읽어요', 'speech', 1),
      m(2, 'pr-drone', '🛸', '드론 촬영', '장애물을 피해 명장면을 찍어요', 'fpv'),
      big(2, 'promo', '⭐', '첫 승진 시험: 1면 경쟁', '가장 어려운 제목을 뽑아요', 'headline', 1),
    ],
    event3: big(3, 'event3', '🗞️', '권력형 비리 특종', '압력을 뚫고 1면을 지켜 내요', 'headline'),
    event4: big(4, 'event4', '🌟', '전 국민이 본 무대', '박자를 놓치지 않고 무대를 끝내요', 'speech'),
    skills: [
      { id: 'voice', icon: '🎤', name: '타고난 목소리', text: '연설 효과 +10%', eff: { speech: 0.1 } },
      { id: 'hit', icon: '🎬', name: '흥행 감각', text: '문화 점수 +6%', eff: { culture: 0.06 } },
      { id: 'fan', icon: '✨', name: '팬덤', text: '개인 +5', eff: { fieldPersonal: 5 } },
    ],
    crew: ['journalist', 'broadcaster', 'journalist', 'activist', 'broadcaster'],
  },
  law: {
    icon: '⚖️', name: '법·시민', ladder: ['새내기', '대표 변호사·단체 대표', '전국 인사'],
    career: [
      m(2, 'law-case', '⚖️', '사건 판례 찾기', '맞는 법 조항을 골라요', 'law'),
      m(2, 'law-contract', '📄', '계약서 검토', '독소 조항을 찾아요', 'law', 1),
      m(2, 'law-court', '🗣️', '법정 변론', '검사 주장에 반박해요', 'debate'),
      m(2, 'law-evid', '🗺️', '증거 기억', '사건 현장 순서를 외워요', 'memory'),
      m(2, 'law-witness', '✅', '증언 검증', '거짓 증언을 가려내요', 'fact', 1),
      m(2, 'law-settle', '🤝', '합의 협상', '합의금을 맞춰요', 'deal'),
      m(2, 'law-square', '🎤', '광장 연설', '시민 앞에서 연설해요', 'speech'),
      big(2, 'promo', '⭐', '첫 승진 시험: 첫 단독 변론', '날카로운 반박을 이어 가요', 'debate', 1),
    ],
    event3: big(3, 'event3', '🏛️', '큰 재판: 판결의 날', '온 나라가 지켜보는 재판에서 이겨요', 'law'),
    event4: big(4, 'event4', '📣', '전국 생중계 토론', '생방송 토론에서 여론을 얻어요', 'debate'),
    skills: [
      { id: 'bill', icon: '📜', name: '입법 전문가', text: '법안 통과 +5%p', eff: { law: 0.05 } },
      { id: 'square', icon: '✊', name: '광장의 신뢰', text: '모든 도시 민심 +2', eff: { loyalty: 2 } },
      { id: 'pen', icon: '🖋️', name: '명문장', text: '연설 효과 +10%', eff: { speech: 0.1 } },
    ],
    crew: ['lawyer', 'prosecutor', 'activist', 'professor', 'lawyer'],
  },
  pub: {
    icon: '🏛️', name: '공직·외교', ladder: ['서기관', '과장·영사', '대사·시장'],
    career: [
      m(2, 'pub-civil', '📨', '민원 처리', '급한 민원부터 나눠요', 'triage'),
      m(2, 'pub-budget', '🧮', '예산 계산', '마을 예산을 맞춰요', 'math'),
      m(2, 'pub-deal', '🤝', '이웃 도시와 협상', '상수도 요금을 맞춰요', 'deal'),
      m(2, 'pub-town', '🎤', '주민 설명회', '주민 앞에서 설명해요', 'speech'),
      m(2, 'pub-press', '🗣️', '기자 질문', '날카로운 질문에 답해요', 'debate'),
      m(2, 'pub-map', '🗺️', '재난 대피로', '대피로를 외워 안내해요', 'memory'),
      m(2, 'pub-block', '🧩', '청사 예산 배정', '블록을 빈틈없이 끼워요', 'budget'),
      big(2, 'promo', '⭐', '첫 승진 시험: 국제 회의 실무', '까다로운 협상을 타결해요', 'deal', 1),
    ],
    event3: big(3, 'event3', '🛫', '교민 철수 작전', '위험 지역의 교민을 급한 곳부터 구해요', 'disaster'),
    event4: big(4, 'event4', '🌐', '정상회담 막후 협상', '세계가 지켜보는 협상을 이끌어요', 'deal'),
    skills: [
      { id: 'net', icon: '🌉', name: '외교 인맥', text: '모든 나라 호감 +4', eff: { favor: 4 } },
      { id: 'city', icon: '🏗️', name: '도시 행정', text: '구역 짓기 −6%', eff: { district: 0.06 } },
      { id: 'rule', icon: '🗂️', name: '국회 실무', text: '법안 통과 +4%p', eff: { law: 0.04 } },
    ],
    crew: ['diplomat', 'mayor', 'partisan', 'econ', 'diplomat'],
  },
  life: {
    icon: '🌾', name: '민생·신앙', ladder: ['일꾼', '조합장·주장', '전국 대표'],
    career: [
      m(2, 'life-order', '🍳', '주문 몰아치기', '밀려드는 주문을 급한 순서로 나눠요', 'triage'),
      m(2, 'life-market', '🧮', '시장 셈', '거스름돈을 빨리 계산해요', 'math'),
      m(2, 'life-price', '🤝', '도매상 흥정', '값을 깎아요', 'deal'),
      m(2, 'life-run', '🏃', '새벽 훈련', '장애물 코스를 돌아요', 'obstacle'),
      m(2, 'life-talk', '🎤', '마을 모임 인사말', '박자에 맞춰 말해요', 'speech'),
      m(2, 'life-help', '🚁', '마을 구조 봉사', '급한 곳부터 도와요', 'disaster'),
      m(2, 'life-coop', '🧩', '조합 살림', '빈틈없이 살림을 짜요', 'budget'),
      big(2, 'promo', '⭐', '첫 승진 시험: 조합장 선거', '동네를 돌며 표를 모아요', 'rally', 1),
    ],
    event3: big(3, 'event3', '🌀', '태풍과 마을 지키기', '태풍 속에서 마을을 지켜 내요', 'disaster'),
    event4: big(4, 'event4', '🏅', '온 나라가 응원한 날', '큰 무대에서 실력을 보여 줘요', 'obstacle'),
    skills: [
      { id: 'heart', icon: '🫂', name: '서민의 마음', text: '모든 도시 민심 +2', eff: { loyalty: 2 } },
      { id: 'farm', icon: '🌾', name: '살림꾼', text: '모든 자원 생산 +3%', eff: { resource: 0.03 } },
      { id: 'pray', icon: '🙏', name: '화해의 말', text: '모든 나라 호감 +3 · 개인 +3', eff: { favor: 3, fieldPersonal: 3 } },
    ],
    crew: ['commoner', 'athlete', 'religious', 'activist', 'commoner'],
  },
};

export type School = 'academy' | 'elite' | 'local' | 'abroad';
export const SCHOOLS: Record<School, { icon: string; name: string; text: string; stats: Partial<Record<StatId, number>>; club: Mission }> = {
  academy: { icon: '🎖️', name: '사관학교', text: '체력·통솔·전술 +2', stats: { 체력: 2, 통솔: 2, 전술: 2 }, club: m(1, 'club', '🎯', '사격 동아리', '교내 사격 대회', 'shoot') },
  elite: { icon: '🏛️', name: '명문대', text: '정치·정보 +2 · 군수 +1', stats: { 정치: 2, 정보: 2, 군수: 1 }, club: m(1, 'club', '🗣️', '토론 동아리', '전국 대학 토론 대회', 'debate') },
  local: { icon: '🏫', name: '지방대', text: '통솔·체력 +2 · 정치 +1', stats: { 통솔: 2, 체력: 2, 정치: 1 }, club: m(1, 'club', '🩺', '봉사 동아리', '재난 봉사 현장', 'triage') },
  abroad: { icon: '✈️', name: '해외 유학', text: '정보 +2 · 정치 +2 · 은밀 +1', stats: { 정보: 2, 정치: 2, 은밀: 1 }, club: m(1, 'club', '🤝', '국제 모의 UN', '대표단 협상', 'deal') },
};
/** 1막 청년기: 기초 놀이 4가지 */
export const ACT1: Mission[] = [m(1, 'exam', '🧮', '입학시험', '수학 시험부터 통과해요', 'math'), m(1, 'fit', '🏃', '체력장', '장애물 코스를 돌아요', 'obstacle'), big(1, 'career', '🧭', '진로 적성 검사', '순서를 기억하는 힘을 재요', 'memory', 0)];
/** 3막 현장 책임자: 팀 일 4개 + 계열 큰 사건 */
export const ACT3: Mission[] = [
  m(3, 'team1', '📋', '일 나눠 주기', '급한 일부터 부하에게 나눠 줘요', 'triage', 1),
  m(3, 'team2', '🗣️', '팀 회의', '반대 의견을 설득해요', 'debate'),
  m(3, 'team3', '🗺️', '현장 점검', '점검할 곳의 순서를 외워요', 'memory', 1),
  m(3, 'team4', '🧮', '성과 보고', '팀 실적을 빨리 계산해요', 'math', 1),
];
/** 4막 이름을 알리다: 언론·강연·봉사 + 전국적 사건 */
export const ACT4: Mission[] = [
  m(4, 'talk', '📺', '첫 방송 인터뷰', '날카로운 질문에 답해요', 'debate', 1),
  m(4, 'lecture', '🎤', '전국 순회 강연', '강연장을 박수로 채워요', 'speech', 1),
  m(4, 'serve', '🚁', '재난 현장 봉사', '급한 곳부터 도와요', 'disaster'),
];
/** 5막 정계 입문: 고향 도시 가꾸기 + 첫 선거 */
export const ACT5: Mission[] = [
  m(5, 'zone', '🏗️', '구역 짓기', '도시 예산을 빈틈없이 배정해요', 'budget', 1),
  m(5, 'civil', '📨', '민원의 날', '급한 민원부터 풀어요', 'triage', 1),
  m(5, 'audit', '🧮', '시 예산 심의', '숫자를 빨리 맞춰요', 'math', 1),
  m(5, 'rally1', '🚩', '시장 유세', '전통 시장을 돌며 손을 잡아요', 'rally'),
  big(5, 'vote1', '🗳️', '첫 선거', '마지막 날, 표가 많은 동네를 골라 돌아요', 'rally', 2),
];
/** 6막 장관·당 대표: 3일 계획 올리기 + 파벌 + 당내 경선 */
export const ACT6: Mission[] = [
  m(6, 'plan1', '📝', '첫 3일 계획', '한도 안에서 할 일을 골라 대통령께 올려요', 'plan'),
  m(6, 'plan2', '📝', '두 번째 계획', '대통령 성향을 읽고 계획을 짜요', 'plan', 1),
  m(6, 'faction', '🤝', '파벌 설득', '당내 파벌과 조건을 맞춰요', 'deal', 1),
  m(6, 'presser', '📰', '위기 브리핑', '사고 소식을 정확히 알려요', 'headline', 1),
  big(6, 'primary', '🏟️', '당내 경선', '전당대회 연설로 대의원을 사로잡아요', 'speech', 2),
];
/** 7막 대선: 전국 유세 + TV 토론 3번 */
export const ACT7: Mission[] = [
  m(7, 'tour', '🚩', '전국 유세', '시간 안에 표가 많은 곳을 돌아요', 'rally', 2),
  m(7, 'tv1', '📺', 'TV 토론 1차', '맞수의 첫 공격을 받아쳐요', 'debate'),
  m(7, 'tv2', '📺', 'TV 토론 2차', '경제 공약을 두고 맞붙어요', 'debate', 1),
  big(7, 'tv3', '📺', 'TV 토론 3차', '마지막 토론, 한 표가 아쉬워요', 'debate', 2),
];

export type PreMode = 'full' | 'brief';
/** 막: 걸리는 시간(전부 하기 23일 · 요약 진행 1일) · 다음 막에 필요한 임무 수(큰 사건 포함) */
export const ACTS = [
  { n: 1, icon: '🎒', name: '청년기', verb: '배운다', hours: 48, brief: 3, need: 3 },
  { n: 2, icon: '💼', name: '첫 직장', verb: '이끈다', hours: 72, brief: 3, need: 5 },
  { n: 3, icon: '🧑‍🤝‍🧑', name: '현장 책임자', verb: '책임진다', hours: 96, brief: 4, need: 3 },
  { n: 4, icon: '📣', name: '이름을 알리다', verb: '알린다', hours: 72, brief: 3, need: 3 },
  { n: 5, icon: '🏙️', name: '정계 입문', verb: '다스린다', hours: 96, brief: 4, need: 4 },
  { n: 6, icon: '🏛️', name: '장관·당 대표', verb: '계획한다', hours: 96, brief: 4, need: 4 },
  { n: 7, icon: '🗳️', name: '대선', verb: '겨룬다', hours: 72, brief: 3, need: 3 },
] as const;
export const LAST_ACT = ACTS.length;
/** 요약 진행이 받는 몫(한 번 끝까지 해 본 계열은 100%) */
export const BRIEF_SHARE = 0.8;
/** 막 하나를 마칠 때 보상(전부 하기) */
export const ACT_REWARD = { ruby: 20, boosts: 3 };

/** 4막 스캔들(한 번은 꼭 와요) */
export const SCANDAL4 = {
  text: '이름이 알려지자 옛 일을 캐는 기사가 나왔어요. 어떻게 할까요?',
  opts: [
    { id: 'open', label: '모두 밝히고 사과해요', eff: { hearing: 0.05 } as Partial<Record<OriginEffKey, number>>, fame: -5, note: '청문회 +5%p · 명성 −5' },
    { id: 'fight', label: '사실이 아니라고 맞서요', eff: { speech: 0.05 }, fame: 5, note: '연설 +5% · 명성 +5' },
    { id: 'work', label: '말없이 일로 보여 줘요', eff: { fieldPersonal: 3 }, fame: 0, note: '개인 +3' },
  ],
};
/** 5막: 시장이 될지 국회의원이 될지 */
export const ROLES5 = [
  { id: 'mayor', icon: '🏙️', name: '시장', text: '구역 짓기 −5%', eff: { district: 0.05 } as Partial<Record<OriginEffKey, number>> },
  { id: 'mp', icon: '🏛️', name: '국회의원', text: '법안 통과 +4%p', eff: { law: 0.04 } },
] as const;
/** 고향 도시가 받는 덤(취임할 때) */
export const HOME_BONUS = { loyalty: 10, defense: 10 };
/** 6막: 맡을 부처(취임 뒤 그 부처 능력 +5%) */
export const MINISTRY6: MinistryId[] = ['mof', 'mnd', 'mofa', 'mois', 'msit', 'mcst'];
export const MINISTRY_BONUS = 0.05;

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

export interface CrewMember { name: string; origin: PersonOrigin; role: string; trust: number }
export interface PreludeState {
  /** 지금 막(8 = 끝) */
  act: number;
  /** 전부 하기 · 요약 진행 */
  mode?: PreMode;
  /** 받는 몫(전부 1 · 요약 0.8 · 해 본 계열의 요약 1) */
  share?: number;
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
  /** 2막 직업 특기 */
  skill?: string;
  /** 3막 부하 후보 5명과 뽑은 3명(후보 번호) */
  crewPool: CrewMember[];
  crew: number[];
  /** 4막 스캔들 대응 · 두 번째 경력 */
  scandal?: string;
  second?: FamilyId;
  /** 5막 시장·국회의원 · 고향 도시 */
  role?: string;
  home?: string;
  /** 6막 맡은 부처 · 위기 대응 · 특성 */
  ministry?: MinistryId;
  crisis?: string;
  traitOffer?: string[];
  traits: string[];
  /** 7막 공약 · 득표 */
  pledges: string[];
  vote?: number;
  /** 대선 최종 득표(개표의 밤) */
  finalVote?: number;
  fame: number;
  rival: string;
  buddies: string[];
  mentor: string;
  done: boolean;
  skipped?: boolean;
  /** 특기·특성·공약 효과(origin.ts originEff가 더함) */
  eff: Partial<Record<OriginEffKey, number>>;
  boosted: number;
  log: string[];
}

const FIRST = ['민준', '서연', '도윤', '하은', '지호', '수아', '현우', '지민', '태윤', '예린', '승민', '유나', '준혁', '다은', '시우', '채원'];
const LAST = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황'];
const nameAt = (seed: number, i: number) => LAST[(seed * 7 + i * 13) % LAST.length] + FIRST[(seed * 11 + i * 5) % FIRST.length];
const CREW_ROLE = ['실무', '기획', '현장', '분석', '살림'];

export const preludeOf = (s: GameState): PreludeState | null => s.prelude ?? null;
export const inPrelude = (s: GameState) => !!s.prelude && !s.prelude.done;
const hoursOf = (p: Pick<PreludeState, 'mode'>, act: number) => (p.mode === 'brief' ? ACTS[act - 1].brief : ACTS[act - 1].hours);

/** veteran: 이 계열을 한 번 끝까지 해 본 적이 있으면 요약 진행도 100% */
export function startPrelude(s: GameState, now: number, mode: PreMode = 'full', veteran = false): GameState {
  const seed = s.world.seed % 997;
  const track = trackOf(s.player.origin);
  const p: PreludeState = {
    act: 1,
    mode,
    share: mode === 'brief' && !veteran ? BRIEF_SHARE : 1,
    nowMs: now,
    actEndMs: now + hoursOf({ mode }, 1) * H,
    track,
    best: {},
    tries: {},
    gain: {},
    crewPool: TRACKS[track].crew.map((origin, i) => ({ name: nameAt(seed, 20 + i), origin, role: CREW_ROLE[i], trust: 40 + ((seed * (i + 3)) % 25) })),
    crew: [],
    traits: [],
    pledges: [],
    fame: 0,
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

/** 이 막의 임무 전체(전부 하기 기준) */
export function fullMissions(p: Pick<PreludeState, 'track' | 'school'>, act: number): Mission[] {
  const tr = TRACKS[p.track];
  switch (act) {
    case 1:
      return [...ACT1, ...(p.school ? [SCHOOLS[p.school].club] : [])];
    case 2:
      return tr.career;
    case 3:
      return [...ACT3, tr.event3];
    case 4:
      return [...ACT4, tr.event4];
    case 5:
      return ACT5;
    case 6:
      return ACT6;
    case 7:
      return ACT7;
    default:
      return [];
  }
}
/** 이 막에서 지금 할 수 있는 임무(요약 진행은 큰 사건 하나만) */
export function missionsOf(p: PreludeState, act = p.act): Mission[] {
  const all = fullMissions(p, act);
  return p.mode === 'brief' ? all.filter((x) => x.big) : all;
}
export const doneCount = (p: PreludeState, act = p.act) => missionsOf(p, act).filter((x) => (p.best[x.id] ?? -1) >= 0).length;
const needOf = (p: PreludeState, act = p.act) => (p.mode === 'brief' ? 1 : ACTS[act - 1].need);
/** 이 막에서 꼭 할 것이 남았나 */
export function actNeed(p: PreludeState): string | null {
  const a = ACTS[p.act - 1];
  if (!a) return null;
  if (p.act === 1 && !p.school) return '학교를 고르세요';
  if (p.act === 2 && !p.skill) return '직업 특기를 고르세요';
  if (p.act === 3 && p.crew.length < 3) return `부하 3명을 뽑으세요(${p.crew.length}/3)`;
  if (p.act === 4 && !p.scandal) return '스캔들 대응을 고르세요';
  if (p.act === 4 && !p.second) return '두 번째 경력을 고르세요';
  if (p.act === 5 && !p.role) return '시장과 국회의원 가운데 고르세요';
  if (p.act === 5 && !p.home) return '고향 도시를 고르세요';
  if (p.act === 6 && !p.ministry) return '맡을 부처를 고르세요';
  if (p.act === 6 && !p.crisis) return '위기 대응을 고르세요';
  if (p.act === 6 && p.traits.length < 2) return '특성 2개를 고르세요';
  if (p.act === 7 && p.pledges.length < 3) return '공약 3개를 고르세요';
  const bigM = missionsOf(p).find((x) => x.big);
  if (bigM && (p.best[bigM.id] ?? -1) < 0) return `큰 사건 「${bigM.name}」을(를) 치러야 해요`;
  if (doneCount(p) < needOf(p)) return `임무 ${needOf(p)}개를 해야 해요(${doneCount(p)}/${needOf(p)})`;
  return null;
}
export const timeLeftMs = (p: PreludeState) => Math.max(0, p.actEndMs - p.nowMs);

/** 점수 → 스탯 덤(보통 임무 · 큰 사건) */
export function gainOf(score: number, isBig = false): [number, number] {
  if (isBig) return score >= 90 ? [3, 1] : score >= 70 ? [2, 1] : score >= 40 ? [1, 0] : [0, 0];
  return score >= 90 ? [1, 1] : score >= 60 ? [1, 0] : [0, 0];
}
/** 지금까지의 최고 점수로 얻은 스탯(학교 + 임무). 요약 진행은 큰 사건 점수를 그 막 임무 전체에 적용하고 몫을 곱함 */
export function gainsOf(p: PreludeState): Partial<Record<StatId, number>> {
  const raw: Partial<Record<StatId, number>> = {};
  const add = (k: StatId, v: number) => v && (raw[k] = (raw[k] ?? 0) + v);
  for (let act = 1; act <= LAST_ACT; act++) {
    const all = fullMissions(p, act);
    const bigM = all.find((x) => x.big);
    for (const mi of all) {
      const sc = p.mode === 'brief' ? (bigM ? (p.best[bigM.id] ?? -1) : -1) : (p.best[mi.id] ?? -1);
      if (sc < 0) continue;
      const [a, b] = gainOf(sc, mi.big);
      const [s1, s2] = gameInfo(mi.game).stats;
      add(s1, a);
      add(s2, b);
    }
  }
  const share = p.share ?? 1;
  const out: Partial<Record<StatId, number>> = {};
  for (const [k, v] of Object.entries(raw)) if (Math.round(v! * share)) out[k as StatId] = Math.round(v! * share);
  if (p.school) for (const [k, v] of Object.entries(SCHOOLS[p.school].stats)) out[k as StatId] = (out[k as StatId] ?? 0) + v!;
  return out;
}
const withGain = (p: PreludeState): PreludeState => ({ ...p, gain: gainsOf(p) });
/** 임무 한 판 기록(다시 하면 더 좋은 점수만 남음). 3막부터는 뽑은 부하의 믿음도 조금 오름 */
export function recordMission(s: GameState, id: string, score: number): GameState {
  const p = s.prelude;
  if (!p || p.done) return s;
  const mis = missionsOf(p).find((x) => x.id === id);
  if (!mis) return s;
  const sc = Math.max(0, Math.min(100, Math.round(score)));
  const old = p.best[id] ?? -1;
  const best = { ...p.best, [id]: Math.max(old, sc) };
  const tries = { ...p.tries, [id]: (p.tries[id] ?? 0) + 1 };
  const crewPool = p.act === 3 && sc >= 60 ? p.crewPool.map((c, i) => (p.crew.includes(i) ? { ...c, trust: Math.min(100, c.trust + (mis.big ? 8 : 4)) } : c)) : p.crewPool;
  const np = withGain({ ...p, best, tries, crewPool });
  const diff = Object.entries(np.gain)
    .map(([k, v]) => [k, v! - (p.gain[k as StatId] ?? 0)] as const)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k} +${v}`)
    .join(' · ');
  const log = [`${mis.icon} ${mis.name} ${sc}점${diff ? ` · ${diff}` : ''}`, ...p.log].slice(0, 40);
  return { ...s, prelude: { ...np, log } };
}
/** 3막부터: 임무를 부하에게 맡김(믿음이 높을수록 점수가 높음, 최대 85점) */
export function delegateMission(s: GameState, id: string): { state: GameState; score: number } {
  const p = s.prelude;
  if (!p || p.act < 3 || p.crew.length < 3) return { state: s, score: 0 };
  const trust = p.crew.reduce((a, i) => a + p.crewPool[i].trust, 0) / p.crew.length;
  const score = Math.round(Math.min(85, 45 + trust * 0.45));
  return { state: recordMission(s, id, score), score };
}
const addEff = (a: Partial<Record<OriginEffKey, number>>, b: Partial<Record<OriginEffKey, number>>) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k as OriginEffKey] = (out[k as OriginEffKey] ?? 0) + v!;
  return out;
};
const pre = (s: GameState, act: number, f: (p: PreludeState) => PreludeState | null): GameState => {
  const p = s.prelude;
  if (!p || p.done || p.act !== act) return s;
  const np = f(p);
  return np ? { ...s, prelude: np } : s;
};
export const pickSchool = (s: GameState, sc: School) => pre(s, 1, (p) => (p.school ? null : withGain({ ...p, school: sc, log: [`${SCHOOLS[sc].icon} ${SCHOOLS[sc].name}에 들어갔어요`, ...p.log] })));
export const pickSkill = (s: GameState, id: string) =>
  pre(s, 2, (p) => {
    const sk = TRACKS[p.track].skills.find((x) => x.id === id);
    return !sk || p.skill ? null : { ...p, skill: id, eff: addEff(p.eff, sk.eff), log: [`${sk.icon} 직업 특기: ${sk.name}`, ...p.log] };
  });
export const toggleCrew = (s: GameState, i: number) =>
  pre(s, 3, (p) => (!p.crewPool[i] ? null : { ...p, crew: p.crew.includes(i) ? p.crew.filter((x) => x !== i) : p.crew.length < 3 ? [...p.crew, i] : p.crew }));
export const pickScandal = (s: GameState, id: string) =>
  pre(s, 4, (p) => {
    const o = SCANDAL4.opts.find((x) => x.id === id);
    return !o || p.scandal ? null : { ...p, scandal: id, eff: addEff(p.eff, o.eff), fame: p.fame + o.fame, log: [`📰 스캔들: ${o.label}`, ...p.log] };
  });
export const pickSecond = (s: GameState, f: FamilyId) => pre(s, 4, (p) => (f === p.track ? null : { ...p, second: f }));
export const pickRole = (s: GameState, id: string) =>
  pre(s, 5, (p) => {
    const r = ROLES5.find((x) => x.id === id);
    return !r || p.role ? null : { ...p, role: id, eff: addEff(p.eff, r.eff), log: [`${r.icon} ${r.name}에 도전해요`, ...p.log] };
  });
/** 고향 도시 후보: 내 나라 도시(수도 포함) 앞에서 6곳 */
export const homeChoices = (s: GameState) => citiesOf(s.world, s.player.countryId).slice(0, 6);
export const pickHome = (s: GameState, city: string) => pre(s, 5, (p) => (homeChoices(s).includes(city) ? { ...p, home: city } : null));
export const pickMinistry = (s: GameState, id: MinistryId) => pre(s, 6, (p) => (MINISTRY6.includes(id) ? { ...p, ministry: id } : null));
export function pickCrisis(s: GameState, opt: string): GameState {
  return pre(s, 6, (p) => {
    const o = CRISIS4[0].opts.find((x) => x.id === opt);
    if (!o || p.crisis) return null;
    // 특성 후보 4장: 고른 길에 맞춰
    const seed = (s.world.seed + opt.length) % TRAITS.length;
    const offer = [0, 2, 4, 6].map((i) => TRAITS[(seed + i) % TRAITS.length].id);
    return { ...p, crisis: opt, eff: addEff(p.eff, o.eff), traitOffer: offer, log: [`🆘 ${o.label}`, ...p.log] };
  });
}
export const toggleTrait = (s: GameState, id: string) =>
  pre(s, 6, (p) => (!p.traitOffer?.includes(id) ? null : { ...p, traits: p.traits.includes(id) ? p.traits.filter((x) => x !== id) : p.traits.length < 2 ? [...p.traits, id] : p.traits }));
export const togglePledge = (s: GameState, id: string) =>
  pre(s, 7, (p) => ({ ...p, pledges: p.pledges.includes(id) ? p.pledges.filter((x) => x !== id) : p.pledges.length < 3 ? [...p.pledges, id] : p.pledges }));
const sc0 = (p: PreludeState, k: string) => p.best[k] ?? 0;
/** 5막 첫 선거 득표율 */
export function voteOf(p: PreludeState): number {
  if (p.mode === 'brief') return Math.round(40 + sc0(p, 'vote1') * 0.2);
  return Math.round(38 + sc0(p, 'rally1') * 0.06 + sc0(p, 'vote1') * 0.1 + (sc0(p, 'zone') + sc0(p, 'civil') + sc0(p, 'audit')) * 0.02);
}
/** 7막 대선 득표율(개표의 밤): 유세 + 토론 3번 + 명성 + 첫 선거 */
export function finalVoteOf(p: PreludeState): number {
  const base = p.mode === 'brief' ? 42 + sc0(p, 'tv3') * 0.14 : 40 + sc0(p, 'tour') * 0.04 + (sc0(p, 'tv1') + sc0(p, 'tv2') + sc0(p, 'tv3')) * 0.035;
  return Math.round(Math.min(68, base + Math.min(3, p.fame / 20) + Math.max(0, ((p.vote ?? 50) - 50) / 10)) * 10) / 10;
}

/** 다음 막으로(시간이 다 되고 할 일을 다 했을 때) */
export function canNextAct(p: PreludeState): string | null {
  if (p.done) return '이미 취임했어요';
  const need = actNeed(p);
  if (need) return need;
  if (timeLeftMs(p) > 0) return '이 막의 시간이 아직 남았어요(가속 가능)';
  return null;
}
/** 막이 바뀔 때 들려주는 세계 소식(세계 시계는 멈춰 있지만 누가 센지 알고 취임하게) */
function worldNews(s: GameState, act: number): string {
  const me = s.player.countryId;
  const top = playNations(s.world)
    .filter((c) => c.id !== me)
    .sort((a, b) => b.budget - a.budget);
  const c = top[(act + s.world.seed) % Math.max(1, Math.min(5, top.length))];
  if (!c) return '🌍 세계는 조용해요';
  const lines = ['이(가) 군비를 크게 늘렸대요', '이(가) 이웃 나라와 국경에서 맞서고 있대요', '이(가) 새 동맹을 찾고 있대요', '의 지도자가 강한 연설을 했대요', '이(가) 바닷길을 넓히고 있대요', '이(가) 우리나라를 눈여겨본대요'];
  return `🌍 세계 소식: ${c.name}${lines[(act + s.world.seed) % lines.length]}`;
}
export function nextAct(s: GameState): GameState {
  const p = s.prelude;
  if (!p || canNextAct(p)) return s;
  let ns = s;
  if (p.mode !== 'brief') {
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby + ACT_REWARD.ruby }, officer: { ...ns.officer, boosts: (ns.officer.boosts ?? 0) + ACT_REWARD.boosts } };
  }
  if (p.act >= LAST_ACT) return finishPrelude({ ...ns, prelude: { ...p, finalVote: finalVoteOf(p) } });
  const n = p.act + 1;
  let log = p.log;
  let eff = p.eff;
  let vote = p.vote;
  let fame = p.fame;
  const tr = TRACKS[p.track];
  if (p.act === 2) log = [`⭐ ${tr.ladder[1]}(으)로 승진! 입사 동기 ${p.rival}이(가) 경쟁자로 떠올랐어요`, ...log];
  if (p.act === 3) log = [`⭐ ${tr.ladder[2]} 자리에 올랐어요. 부하 3명이 끝까지 함께하기로 했어요`, ...log];
  if (p.act === 4) {
    fame += Math.round(missionsOf(p).reduce((a, x) => a + (p.best[x.id] ?? 0), 0) / 10);
    log = [`📣 온 나라가 이름을 알아요(명성 +${fame - p.fame})`, ...log];
  }
  if (p.act === 5) {
    vote = voteOf(p);
    const r = ROLES5.find((x) => x.id === p.role)!;
    log = [vote >= 50 ? `🗳️ ${r.name} 당선! 득표 ${vote}%` : `🗳️ 득표 ${vote}% · 재검표 끝에 겨우 당선됐어요`, ...log];
  }
  if (p.act === 6) {
    for (const t of p.traits) eff = addEff(eff, TRAITS.find((x) => x.id === t)!.eff);
    log = [`🏟️ 당 대선 후보로 뽑혔어요. 맞수는 ${p.rival}`, ...log];
  }
  log = [`${ACTS[n - 1].icon} ${n}막 ${ACTS[n - 1].name}`, worldNews(s, n), ...log].slice(0, 40);
  return { ...ns, prelude: { ...p, act: n, actEndMs: p.nowMs + hoursOf(p, n) * H, eff, vote, fame, log } };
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

/** 취임: 얻은 것 모두 넣기. skipped = 바로 취임(지금까지 오른 스탯만) */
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
  const fv = p.finalVote ?? finalVoteOf(p);
  if (!skipped) approval += Math.max(0, Math.min(8, Math.round((fv - 46) / 2)));
  let ns: GameState = { ...s, officer: { ...s.officer, stats, fame: s.officer.fame + (skipped ? 0 : p.fame) }, prelude: { ...p, eff, done: true, skipped, second: skipped ? undefined : p.second, log: ['🎖️ 취임!', ...p.log] } };
  if (!skipped) {
    const g = goalsOf(ns);
    ns = { ...ns, goals: { ...g, ruby: g.ruby + 150 }, officer: { ...ns.officer, boosts: (ns.officer.boosts ?? 0) + 20 } };
    // 3막에서 뽑은 부하 3명 + 학교 동기 1명이 인재 명단에 함께 옴
    for (const i of p.crew) {
      ns = addBuddy({ ...ns, cabinet: ns.cabinet ? { ...ns.cabinet, seed: (ns.cabinet.seed * 31 + 7 + i) >>> 0 } : ns.cabinet }, p.crewPool[i].origin, null, p.crewPool[i].name, p.crewPool[i].trust);
    }
    ns = addBuddy({ ...ns, cabinet: ns.cabinet ? { ...ns.cabinet, seed: (ns.cabinet.seed * 31 + 7) >>> 0 } : ns.cabinet }, p.school === 'academy' ? 'soldier' : p.school === 'abroad' ? 'diplomat' : 'professor', null);
    // 5막 고향 도시
    if (p.home && ns.world.owner[p.home] === ns.player.countryId) {
      const civ = structuredClone(civOf(ns));
      const cc = cityCiv(ns, p.home);
      civ.cities[p.home] = { ...cc, loyalty: Math.min(100, cc.loyalty + HOME_BONUS.loyalty) };
      ns = { ...ns, civ, world: { ...ns.world, defense: { ...ns.world.defense, [p.home]: Math.min(CITY_DEFENSE_MAX, (ns.world.defense[p.home] ?? 0) + HOME_BONUS.defense) } } };
    }
    // 7막 맞수가 야당 대표가 됨
    const ri = ns.officer.rivals.findIndex((r, i) => (r.role ?? (['야당 대표', '군부 실력자', '재벌'] as const)[i % 3]) === '야당 대표');
    if (ri >= 0) ns = { ...ns, officer: { ...ns.officer, rivals: ns.officer.rivals.map((r, i) => (i === ri ? { ...r, name: p.rival } : r)) } };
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
