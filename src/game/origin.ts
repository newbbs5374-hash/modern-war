// 11-30 2차 수정안 ⑥: 직업 36개(9계열 × 4). 새 직업 20개 가운데 8개는 승리로 열어요.
// 지도자 출신 16가지(11-23 대장 결정): 시작할 때 나라 다음에 고름. 스탯 합 72는 그대로, 높낮이만 바뀜.
// 출신마다: 스탯 · 시작 혜택 · 약점 · 지지도/신뢰도 출발점 · 잘 맞는 나라(★) · 전용 업적. 이 파일은 다른 게임 계산 파일을 부르지 않아요(순환 막기).
import type { StatId } from '../data/officers';
import type { GameState } from './state';

export type OriginId =
  | 'econ'
  | 'general'
  | 'scientist'
  | 'athlete'
  | 'diplomat'
  | 'spy'
  | 'lawyer'
  | 'chaebol'
  | 'broadcaster'
  | 'activist'
  | 'doctor'
  | 'mayor'
  | 'commando'
  | 'admiral'
  | 'commoner'
  | 'religious'
  // 11-30 새 직업 20
  | 'pilot' | 'prosecutor' | 'police' | 'fire' | 'banker' | 'union' | 'startup' | 'aidev' | 'hacker' | 'gamer'
  | 'astronaut' | 'architect' | 'journalist' | 'director' | 'singer' | 'writer' | 'teacher' | 'aide' | 'io' | 'chef';

/** 직업 9계열(성장 과정 2~4막이 계열마다 달라요) */
export type FamilyId = 'mil' | 'sec' | 'eco' | 'tech' | 'sci' | 'media' | 'law' | 'pub' | 'life';
export const FAMILIES: Array<{ id: FamilyId; icon: string; name: string; jobs: OriginId[]; /** 두 번째 경력으로 고르면 이 효과의 30% */ eff: Partial<Record<OriginEffKey, number>>; gain: string }> = [
  { id: 'mil', icon: '🎖️', name: '군', jobs: ['general', 'admiral', 'commando', 'pilot'], eff: { fieldDefense: 10, build: 0.1 }, gain: '안보 +3 · 모집 +3%' },
  { id: 'sec', icon: '🕵️', name: '정보·치안', jobs: ['spy', 'prosecutor', 'police', 'fire'], eff: { spy: 0.1, disaster: 0.15 }, gain: '첩보 +3%p · 재난 대응 +4.5%p' },
  { id: 'eco', icon: '💼', name: '경제', jobs: ['econ', 'chaebol', 'banker', 'union'], eff: { fieldEconomy: 10, budget: 0.03 }, gain: '경제 +3 · 나라 예산 +0.9%' },
  { id: 'tech', icon: '🚀', name: '기술·창업', jobs: ['startup', 'aidev', 'hacker', 'gamer'], eff: { research: 0.1, planSpeed: 0.1 }, gain: '연구 +3% · 계획 속도 +3%' },
  { id: 'sci', icon: '🔬', name: '과학·의료', jobs: ['scientist', 'doctor', 'astronaut', 'architect'], eff: { research: 0.1, growth: 0.1 }, gain: '연구 +3% · 인구 성장 +3%' },
  { id: 'media', icon: '🎙️', name: '언론·문화', jobs: ['broadcaster', 'journalist', 'director', 'singer'], eff: { speech: 0.2, culture: 0.1 }, gain: '연설 +6% · 문화 +3%' },
  { id: 'law', icon: '⚖️', name: '법·시민', jobs: ['lawyer', 'activist', 'writer', 'teacher'], eff: { law: 0.1, loyalty: 3 }, gain: '법안 +3%p · 민심 +0.9' },
  { id: 'pub', icon: '🏛️', name: '공직·외교', jobs: ['diplomat', 'mayor', 'aide', 'io'], eff: { favor: 10, district: 0.1 }, gain: '호감 +3 · 구역 짓기 −3%' },
  { id: 'life', icon: '🌾', name: '민생·신앙', jobs: ['commoner', 'athlete', 'religious', 'chef'], eff: { loyalty: 4, fieldPersonal: 8 }, gain: '민심 +1.2 · 개인 +2.4' },
];
export const familyOf = (id: OriginId | undefined | null): FamilyId => FAMILIES.find((f) => f.jobs.includes(id as OriginId))?.id ?? 'pub';
export const familyById = (id: FamilyId) => FAMILIES.find((f) => f.id === id)!;
/** 두 번째 경력이 주는 몫 */
export const SECOND_SHARE = 0.3;

/** 출신 효과 종류(값은 배율 덤 또는 점수 덤) */
export type OriginEffKey =
  | 'fieldPersonal'
  | 'fieldDefense'
  | 'fieldDiplo'
  | 'fieldSociety'
  | 'fieldEconomy'
  | 'build' // 모든 모집 속도 +
  | 'buildNavy' // 해군 모집 속도 +
  | 'research' // 연구 속도 +(시간당 점수)
  | 'favor' // 모든 나라 호감 +
  | 'favorFaith' // 같은 신앙 +, 다른 신앙 −(값의 1/3)
  | 'loyalty' // 모든 도시 민심 +
  | 'growth' // 인구 성장 +
  | 'district' // 구역 짓기 시간 −
  | 'spy' // 첩보 성공률 +
  | 'mission' // 임무 성공률 +
  | 'train' // 훈련 경험치 +
  | 'taxSoft' // 세금 높음의 지지도 손해를 줄임(몫)
  | 'speech' // 연설·기자회견 효과 +(몫)
  | 'law' // 법안 통과 +(몫)
  | 'hearing' // 인사청문회 통과 +(몫, 음수면 불리)
  | 'luxury' // 생활 자원 생산 +
  // 11-30 새 직업
  | 'buildAir' // 공군 모집 속도 +
  | 'resource' // 모든 자원 생산 +
  | 'facility' // 시설 올리는 값 −
  | 'planSpeed' // 장관 계획 속도 +
  | 'autoSafe' // 장관 계획 사고 −(몫)
  | 'play' // 직접 조작 보상 +
  | 'culture' // 문화 점수 +
  | 'tour' // 관광 수입 +
  | 'budget' // 나라 예산 +
  | 'disaster' // 재난 대응 성공 +(%p)
  | 'claim' // 전쟁 명분 쌓기 +
  | 'talent'; // 인재 후보가 우수로 나올 확률 +(%p)

export interface Origin {
  id: OriginId;
  icon: string;
  name: string;
  line: string;
  stats: Partial<Record<StatId, number>>;
  perk: string;
  weak: string;
  /** 동료(인물 단계에서 함께 오는 사람) */
  buddy: string;
  eff: Partial<Record<OriginEffKey, number>>;
  startApproval: number;
  startTrust: number;
  /** 시작 금고 배율 */
  treasury?: number;
  /** 시작 명성 · 정보 점수 */
  fame?: number;
  intel?: number;
  /** 시작 연구 점수(군사·사회 각각, 시간) */
  bank?: number;
  /** 잘 맞는 나라(★ 덤: 출신 혜택 효과 +50%) */
  fit: string[];
  /** 옛 동료로 오는 인물의 출신(없으면 직업과 같음) */
  buddyAs?: string;
  /** 11-30 새 직업 */
  fresh?: boolean;
  /** 전용 놀이(직업 카드에 보여 줌) */
  play?: string;
  /** 잠금(처음엔 닫힘) · 여는 조건 설명 */
  lock?: { text: string; test: (h: HallLike[]) => boolean };
}
export interface HallLike {
  kind: string;
}

export const ORIGINS: Origin[] = [
  { id: 'econ', icon: '💼', name: '경제관료', line: '숫자로 나라를 살려 온 재정 전문가', stats: { 군수: 6, 정치: 4, 체력: -3, 사격: -3, 포격: -4 }, perk: '경제 지수 +10 · 세금 불만 −20%', weak: '군부 신뢰 −10', buddy: '기재부 장관 후보', eff: { fieldEconomy: 10, taxSoft: 0.2 }, startApproval: 50, startTrust: 40, fit: ['kr', 'jp', 'de'] },
  { id: 'general', icon: '⭐', name: '군 장성', line: '전선에서 별을 단 야전 지휘관', stats: { 통솔: 6, 전술: 4, 포격: 2, 정치: -5, 정보: -3, 은밀: -4 }, perk: '안보 +10 · 모집 +10%', weak: '외교 위상 −5 · 야당 견제', buddy: '장군 후보', eff: { fieldDefense: 10, build: 0.1, fieldDiplo: -5 }, startApproval: 50, startTrust: 50, fit: ['us', 'kp', 'tr'] },
  { id: 'scientist', icon: '🔬', name: '과학자', line: '연구실에서 나라의 미래를 설계한 학자', stats: { 정보: 6, 전술: 3, 체력: -4, 사격: -3, 통솔: -2 }, perk: '연구 속도 +15% · 첫 연구 점수 3시간치', weak: '지지도 출발 −5', buddy: '과기부 장관 후보', eff: { research: 0.15 }, startApproval: 45, startTrust: 50, bank: 3, fit: ['jp', 'de', 'il'] },
  { id: 'athlete', icon: '🏅', name: '운동선수', line: '금메달로 국민 영웅이 된 스타', stats: { 체력: 8, 사격: 3, 정치: -4, 군수: -4, 정보: -3 }, perk: '지지도 +12 · 높은 명성으로 시작', weak: '신뢰도 −10', buddy: '인기 많은 부관', eff: { fieldPersonal: 10 }, startApproval: 62, startTrust: 40, fame: 40, fit: ['kr', 'us', 'ua'] },
  { id: 'diplomat', icon: '🌐', name: '외교관', line: '세계 수도를 누빈 노련한 협상가', stats: { 정치: 5, 정보: 3, 체력: -3, 사격: -3, 포격: -2 }, perk: '모든 나라 호감 +10', weak: '안보 −5', buddy: '외교부 장관 후보', eff: { favor: 10, fieldDefense: -5 }, startApproval: 50, startTrust: 50, fit: ['uk', 'in', 'tr'] },
  { id: 'spy', icon: '🕵️', name: '정보요원', line: '그림자 속에서 나라를 지킨 요원', stats: { 은밀: 6, 정보: 5, 정치: -5, 통솔: -3, 체력: -3 }, perk: '첩보 성공 +10%p · 정보 점수 넉넉히', weak: '지지도 −5(어두운 과거)', buddy: '국정원장 후보', eff: { spy: 0.1 }, startApproval: 45, startTrust: 50, intel: 300, fit: ['il', 'ru', 'ir'], lock: { text: '연합 승리 1번', test: (h) => h.some((x) => x.kind === '연합 승리') } },
  { id: 'lawyer', icon: '⚖️', name: '인권 변호사', line: '약자의 편에서 싸워 온 법률가', stats: { 정치: 6, 정보: 2, 사격: -3, 포격: -3, 체력: -2 }, perk: '법안 통과 +10%p · 청문회 유리', weak: '군부 신뢰 −10', buddy: '법무 차관', eff: { law: 0.1, hearing: 0.1 }, startApproval: 52, startTrust: 40, fit: ['kr', 'uk', 'in'] },
  { id: 'chaebol', icon: '🏢', name: '재벌 2세', line: '대기업을 물려받은 재계의 후계자', stats: { 군수: 5, 정치: 3, 통솔: -3, 체력: -2, 은밀: -3 }, perk: '시작 금고 +50% · 재계 신뢰', weak: '지지도 −8', buddy: '재벌 회장 1명', eff: { fieldEconomy: 5 }, startApproval: 42, startTrust: 55, treasury: 1.5, fit: ['kr', 'jp', 'us'], lock: { text: '아무 승리 1번', test: (h) => h.length >= 1 } },
  { id: 'broadcaster', icon: '🎙️', name: '방송인', line: '말 한마디로 여론을 움직이는 진행자', stats: { 정치: 5, 정보: 3, 포격: -3, 군수: -3, 전술: -2 }, perk: '연설·기자회견 효과 +30%', weak: '신뢰도 −5', buddy: '문화홍보처장 후보', eff: { speech: 0.3, fieldPersonal: 5 }, startApproval: 55, startTrust: 45, fame: 20, fit: ['us', 'uk', 'ua'], lock: { text: '승리 2번', test: (h) => h.length >= 2 } },
  { id: 'activist', icon: '✊', name: '시민운동가', line: '광장에서 시민과 함께 걸어 온 운동가', stats: { 통솔: 4, 정치: 4, 포격: -3, 군수: -3, 사격: -2 }, perk: '모든 도시 민심 +5 · 파업을 쉽게 풂', weak: '재계 신뢰 −10', buddy: '시민단체 대표', eff: { loyalty: 5 }, startApproval: 55, startTrust: 40, fit: ['kr', 'ua', 'in'] },
  { id: 'doctor', icon: '🩺', name: '의사', line: '병원과 재난 현장을 지켜 온 의사', stats: { 체력: 3, 정보: 3, 군수: 2, 사격: -3, 포격: -3, 은밀: -2 }, perk: '인구 성장 +15% · 민심 +2', weak: '안보 −5', buddy: '복지부 장관 후보', eff: { growth: 0.15, loyalty: 2, fieldDefense: -5 }, startApproval: 52, startTrust: 50, fit: ['de', 'jp', 'in'] },
  { id: 'mayor', icon: '🏙️', name: '지방 시장', line: '도시를 키워 낸 살림꾼 시장', stats: { 군수: 3, 통솔: 3, 정치: 3, 사격: -3, 은밀: -3, 포격: -3 }, perk: '도시 구역 짓기 15% 빠름', weak: '외교 위상 −5', buddy: '행안부 장관 후보', eff: { district: 0.15, fieldDiplo: -5, fieldSociety: 3 }, startApproval: 52, startTrust: 50, fit: ['kr', 'cn', 'tr'] },
  { id: 'commando', icon: '🪂', name: '특수부대원', line: '적진 깊숙이 뛰어든 특수전 요원', stats: { 은밀: 5, 사격: 5, 체력: 2, 정치: -5, 군수: -4, 정보: -3 }, perk: '훈련 경험치 +20% · 임무 성공 +5%p', weak: '신뢰도 −8', buddy: '특수부대 출신 부관', eff: { train: 0.2, mission: 0.05 }, startApproval: 50, startTrust: 42, fit: ['il', 'us', 'ru'], lock: { text: '정복 승리 1번', test: (h) => h.some((x) => x.kind === '정복 승리') } },
  { id: 'admiral', icon: '🚢', name: '해군 제독', line: '대양 함대를 이끈 바다의 지휘관', stats: { 전술: 5, 포격: 4, 체력: -3, 은밀: -3, 정치: -3 }, perk: '해군 모집 +20% · 안보 +5', weak: '육군 쪽 불만(신뢰 −5)', buddy: '해군 참모총장 후보', eff: { buildNavy: 0.2, fieldDefense: 5 }, startApproval: 50, startTrust: 45, fit: ['uk', 'jp', 'us'], lock: { text: '승리 3번', test: (h) => h.length >= 3 } },
  { id: 'commoner', icon: '🌾', name: '서민(농부·어부)', line: '논밭과 바다에서 올라온 보통 사람', stats: { 체력: 4, 통솔: 3, 정보: -3, 포격: -2, 군수: -2 }, perk: '지지도 +10 · 생활 자원 생산 +', weak: '정계 인맥 없음(청문회 불리)', buddy: '고향 친구 부관', eff: { luxury: 0.25, hearing: -0.1, fieldPersonal: 5 }, startApproval: 60, startTrust: 45, fit: ['in', 'cn', 'ir'] },
  { id: 'religious', icon: '🙏', name: '종교인', line: '신앙 공동체가 믿고 따르는 지도자', stats: { 정치: 4, 통솔: 4, 사격: -3, 포격: -3, 전술: -2 }, perk: '같은 신앙 나라 호감 +15', weak: '다른 신앙 나라 호감 −5', buddy: '종교계 원로', eff: { favorFaith: 15, loyalty: 2 }, startApproval: 52, startTrust: 50, fit: ['ir', 'il', 'tr'], lock: { text: '평화 승리 1번', test: (h) => h.some((x) => x.kind === '평화 승리') } },
  // ── 11-30 새 직업 20 ──
  { id: 'pilot', fresh: true, icon: '✈️', name: '전투기 조종사', line: '하늘에서 나라를 지킨 에이스', stats: { 사격: 5, 전술: 4, 체력: 2, 정치: -5, 군수: -3, 은밀: -3 }, perk: '공군 모집 +20% · 안보 +5', weak: '법안 통과 −5%p', buddy: '공군 참모총장 후보', buddyAs: 'general', play: '낙하산 강하', eff: { buildAir: 0.2, fieldDefense: 5, law: -0.05 }, startApproval: 52, startTrust: 48, fit: ['us', 'il', 'fr'], lock: { text: '정복 승리 1번', test: (h) => h.some((x) => x.kind === '정복 승리') } },
  { id: 'prosecutor', fresh: true, icon: '🔎', name: '검사', line: '권력의 비리를 파헤쳐 온 칼잡이', stats: { 정보: 5, 정치: 4, 체력: -3, 포격: -3, 군수: -3 }, perk: '신뢰도 +8 · 청문회 유리', weak: '지지도 −5', buddy: '법무부 장관 후보', buddyAs: 'prosecutor', play: '팩트 체크', eff: { hearing: 0.12, law: 0.04 }, startApproval: 45, startTrust: 58, fit: ['kr', 'it', 'br'] },
  { id: 'police', fresh: true, icon: '🚓', name: '경찰청장', line: '거리의 질서를 지켜 온 치안 책임자', stats: { 통솔: 4, 체력: 3, 정보: 2, 정치: -3, 포격: -3, 군수: -3 }, perk: '모든 도시 민심 +3 · 사회 +5', weak: '언론 신뢰 −5(지지도 −3)', buddy: '행안부 장관 후보', buddyAs: 'mayor', play: '도시 방어', eff: { loyalty: 3, fieldSociety: 5 }, startApproval: 47, startTrust: 50, fit: ['jp', 'tw', 'tr'] },
  { id: 'fire', fresh: true, icon: '🚒', name: '소방대장', line: '불길 속으로 먼저 들어간 현장 지휘관', stats: { 체력: 6, 통솔: 4, 정치: -4, 정보: -3, 포격: -3 }, perk: '재난 대응 성공 +15%p · 민심 +2', weak: '외교 위상 −5', buddy: '소방청장 후보', buddyAs: 'mayor', play: '재난 지휘', eff: { disaster: 0.15, loyalty: 2, fieldDiplo: -5 }, startApproval: 56, startTrust: 50, fit: ['jp', 'au', 'tr'] },
  { id: 'banker', fresh: true, icon: '🏦', name: '은행가', line: '돈의 흐름을 읽어 온 금융인', stats: { 군수: 5, 정보: 4, 체력: -3, 사격: -3, 통솔: -3 }, perk: '시작 금고 +25% · 경제 +6', weak: '지지도 −6', buddy: '금융위원장 후보', buddyAs: 'econ', play: '주식 타이밍', eff: { fieldEconomy: 6, taxSoft: 0.1 }, startApproval: 44, startTrust: 52, treasury: 1.25, fit: ['uk', 'tw', 'de'], lock: { text: '세계 영향력 승리 1번', test: (h) => h.some((x) => x.kind === '세계 영향력 승리') } },
  { id: 'union', fresh: true, icon: '🛠️', name: '노조 위원장', line: '일터의 목소리를 모아 온 협상가', stats: { 통솔: 5, 정치: 3, 체력: 2, 정보: -3, 포격: -3, 은밀: -4 }, perk: '모든 자원 생산 +5% · 민심 +2', weak: '재계 신뢰 −10', buddy: '노동부 장관 후보', buddyAs: 'activist', play: '협상 테이블', eff: { resource: 0.05, loyalty: 2 }, startApproval: 54, startTrust: 40, fit: ['de', 'br', 'za'] },
  { id: 'startup', fresh: true, icon: '🚀', name: '스타트업 창업가', line: '차고에서 시작해 세계로 나간 창업가', stats: { 정보: 4, 군수: 4, 정치: -2, 체력: -2, 포격: -4 }, perk: '연구 +8% · 시설 올리는 값 −8%', weak: '청문회 불리', buddy: '중기부 장관 후보', buddyAs: 'exec', play: '예산 블록', eff: { research: 0.08, facility: 0.08, hearing: -0.1 }, startApproval: 52, startTrust: 46, fit: ['us', 'il', 'kr'] },
  { id: 'aidev', fresh: true, icon: '🤖', name: 'AI 개발자', line: '일을 기계에게 맡길 줄 아는 사람', stats: { 정보: 6, 전술: 3, 체력: -4, 통솔: -3, 사격: -2 }, perk: '장관 계획 속도 +10% · 계획 사고 −30%', weak: '군부 신뢰 −5', buddy: '과기부 장관 후보', buddyAs: 'scientist', play: '실험실 조합', eff: { planSpeed: 0.1, autoSafe: 0.3 }, startApproval: 50, startTrust: 45, fit: ['us', 'cn', 'kr'] },
  { id: 'hacker', fresh: true, icon: '💻', name: '화이트 해커', line: '뚫는 법을 알아서 막을 줄 아는 보안 전문가', stats: { 정보: 6, 은밀: 4, 체력: -3, 통솔: -4, 정치: -3 }, perk: '첩보·사이버 성공 +12%p', weak: '지지도 −5', buddy: '사이버 사령관 후보', buddyAs: 'spy', play: '작전 지도 암기', eff: { spy: 0.12 }, startApproval: 45, startTrust: 50, intel: 150, fit: ['il', 'ru', 'kp'], lock: { text: '연합 승리 1번', test: (h) => h.some((x) => x.kind === '연합 승리') } },
  { id: 'gamer', fresh: true, icon: '🎮', name: '프로게이머', line: '손끝 하나로 세계 정상에 선 선수', stats: { 전술: 5, 사격: 3, 정보: 2, 정치: -4, 군수: -3, 통솔: -3 }, perk: '직접 조작 보상 +15% · 명성으로 시작', weak: '신뢰도 −10', buddy: 'e스포츠 감독 출신 부관', buddyAs: 'athlete', play: '미사일 요격전', eff: { play: 0.15 }, startApproval: 54, startTrust: 40, fame: 25, fit: ['kr', 'cn', 'fi'], lock: { text: '승리 2번', test: (h) => h.length >= 2 } },
  { id: 'astronaut', fresh: true, icon: '🧑‍🚀', name: '우주비행사', line: '지구를 밖에서 바라본 탐험가', stats: { 체력: 4, 정보: 4, 전술: 2, 정치: -5, 군수: -2, 은밀: -3 }, perk: '연구 +10% · 명성 30', weak: '정치 스탯 낮음', buddy: '우주청장 후보', buddyAs: 'scientist', play: '저격', eff: { research: 0.1 }, startApproval: 55, startTrust: 50, fame: 30, fit: ['us', 'ru', 'in'], lock: { text: '과학 승리 1번', test: (h) => h.some((x) => x.kind === '과학 승리') } },
  { id: 'architect', fresh: true, icon: '🏗️', name: '건축가', line: '도시의 얼굴을 그려 온 설계자', stats: { 군수: 4, 정보: 3, 전술: 2, 사격: -3, 은밀: -3, 통솔: -3 }, perk: '구역 짓기 −10% · 인구 성장 +5%', weak: '안보 −5', buddy: '국토부 장관 후보', buddyAs: 'mayor', play: '예산 블록', eff: { district: 0.1, growth: 0.05, fieldDefense: -5 }, startApproval: 50, startTrust: 50, fit: ['sa', 'cn', 'es'] },
  { id: 'journalist', fresh: true, icon: '📰', name: '탐사 기자', line: '숨은 진실을 끝까지 쫓은 기자', stats: { 정보: 6, 은밀: 3, 포격: -3, 군수: -3, 통솔: -3 }, perk: '정보 점수 넉넉히 · 연설 +10%', weak: '재계·군부 신뢰 −5', buddy: '대변인 후보', buddyAs: 'journalist', play: '특종 헤드라인', eff: { speech: 0.1, spy: 0.03 }, startApproval: 52, startTrust: 45, intel: 300, fit: ['us', 'uk', 'ph'] },
  { id: 'director', fresh: true, icon: '🎬', name: '영화감독', line: '이야기로 세계를 사로잡은 연출가', stats: { 정치: 4, 통솔: 3, 정보: 2, 사격: -3, 포격: -3, 군수: -3 }, perk: '문화 점수 +15%', weak: '경제 지수 −5', buddy: '문체부 장관 후보', buddyAs: 'broadcaster', play: '연설 리듬', eff: { culture: 0.15, fieldEconomy: -5 }, startApproval: 54, startTrust: 46, fame: 20, fit: ['kr', 'fr', 'in'], lock: { text: '문화 승리 1번', test: (h) => h.some((x) => x.kind === '문화 승리') } },
  { id: 'singer', fresh: true, icon: '🎤', name: '가수', line: '노래 한 곡으로 온 나라를 울린 스타', stats: { 정치: 4, 체력: 3, 통솔: 2, 정보: -3, 군수: -3, 포격: -3 }, perk: '지지도 +10 · 관광 수입 +10%', weak: '신뢰도 −10', buddy: '인기 많은 대변인', buddyAs: 'broadcaster', play: '연설 리듬', eff: { tour: 0.1, fieldPersonal: 5 }, startApproval: 60, startTrust: 40, fame: 30, fit: ['kr', 'uk', 'br'], lock: { text: '아무 승리 1번', test: (h) => h.length >= 1 } },
  { id: 'writer', fresh: true, icon: '📚', name: '작가·역사학자', line: '글로 시대를 기록해 온 지식인', stats: { 정치: 5, 정보: 4, 체력: -3, 사격: -3, 포격: -3 }, perk: '연설 +15% · 전쟁 명분 쌓기 +10%', weak: '모집 −5%', buddy: '연설 비서관', buddyAs: 'professor', play: '토론 반박', eff: { speech: 0.15, claim: 0.1, build: -0.05 }, startApproval: 50, startTrust: 50, fit: ['fr', 'ru', 'eg'] },
  { id: 'teacher', fresh: true, icon: '🍎', name: '교사', line: '교실에서 다음 세대를 길러 온 선생님', stats: { 통솔: 4, 정치: 3, 정보: 2, 사격: -3, 포격: -3, 은밀: -3 }, perk: '인재 후보 우수 +10%p · 훈련 경험치 +10%', weak: '안보 −5', buddy: '교육부 장관 후보', buddyAs: 'professor', play: '작전 지도 암기', eff: { talent: 0.1, train: 0.1, fieldDefense: -5 }, startApproval: 54, startTrust: 50, fit: ['kr', 'fi', 'pl'] },
  { id: 'aide', fresh: true, icon: '🗂️', name: '국회 보좌관', line: '의원 뒤에서 법을 만들어 온 실무자', stats: { 정치: 6, 군수: 2, 정보: 2, 체력: -3, 사격: -3, 포격: -4 }, perk: '법안 통과 +8%p · 청문회 +5%p', weak: '지지도 −4', buddy: '정무수석 후보', buddyAs: 'partisan', play: '법안 퍼즐', eff: { law: 0.08, hearing: 0.05 }, startApproval: 46, startTrust: 50, fit: ['us', 'jp', 'it'] },
  { id: 'io', fresh: true, icon: '🕊️', name: '국제기구 직원', line: '분쟁 지역을 누빈 평화 일꾼', stats: { 정치: 4, 정보: 3, 통솔: 2, 사격: -3, 포격: -3, 군수: -3 }, perk: '모든 나라 호감 +6 · 외교 +5', weak: '청문회 불리', buddy: '유엔 대사 후보', buddyAs: 'diplomat', play: '협상 테이블', eff: { favor: 6, fieldDiplo: 5, hearing: -0.1 }, startApproval: 50, startTrust: 50, fit: ['fi', 'gr', 'ca'], lock: { text: '평화 승리 1번', test: (h) => h.some((x) => x.kind === '평화 승리') } },
  { id: 'chef', fresh: true, icon: '🍳', name: '셰프·자영업자', line: '골목 가게에서 민심을 읽어 온 사장님', stats: { 군수: 4, 체력: 3, 통솔: 2, 정보: -3, 포격: -3, 전술: -3 }, perk: '모든 도시 민심 +3 · 나라 예산 +3%', weak: '외교 위상 −5', buddy: '소상공인 대표', buddyAs: 'commoner', play: '진료·민원 분류', eff: { loyalty: 3, budget: 0.03, fieldDiplo: -5 }, startApproval: 56, startTrust: 46, fit: ['it', 'ph', 'mx'] },
];

export const originById = (id: string | undefined | null): Origin | null => ORIGINS.find((o) => o.id === id) ?? null;
export const originOf = (s: GameState): Origin | null => originById(s.player.origin);

/** 11-30: 나라마다 잘 맞는 직업이 3개 이상 되게 채움(직업 fit 목록에 더함) */
const FIT_MORE: Record<string, OriginId[]> = {
  kp: ['commando'], tw: ['startup'], pl: ['general', 'aide'], ph: ['singer'], pk: ['general', 'religious', 'doctor'], sa: ['religious', 'chaebol'], eg: ['religious', 'diplomat'],
  ng: ['commoner', 'union', 'singer'], za: ['lawyer', 'activist'], et: ['athlete', 'commoner', 'io'], dz: ['general', 'union', 'writer'], ar: ['athlete', 'econ', 'chef'],
  co: ['police', 'journalist', 'commoner'], ve: ['general', 'union', 'singer'], cl: ['econ', 'writer', 'astronaut'], au: ['athlete', 'doctor'], ca: ['doctor', 'teacher'],
  mx: ['police', 'director'], es: ['chef', 'athlete'], gr: ['admiral', 'writer'],
};
/** 이 나라와 잘 맞는 출신인지(★) */
export const originFits = (o: Origin, countryId: string) => o.fit.includes(countryId) || !!FIT_MORE[countryId]?.includes(o.id);

/** 출신 효과 값(잘 맞는 나라면 1.5배) */
export function originEff(s: GameState, k: OriginEffKey): number {
  const o = originOf(s);
  const v = o?.eff[k] ?? 0;
  const p = s.prelude;
  const second = p?.done && p.second ? (familyById(p.second).eff[k] ?? 0) * SECOND_SHARE * (p.share ?? 1) : 0;
  const pre = (p?.done ? (p.eff[k] ?? 0) : 0) + second;
  if (!v) return pre;
  return (originFits(o!, s.player.countryId) && v > 0 ? v * 1.5 : v) + pre;
}

/** 출신 잠금: 명예의 전당(승리 기록)으로 판단 */
export function originOpen(o: Origin, hall: HallLike[]): boolean {
  return !o.lock || o.lock.test(hall);
}

/** 출신 스탯: 모두 8에서 시작해 더하고 빼기(합 72 그대로, 최소 3) */
export function originStats(o: Origin, base: number): Partial<Record<StatId, number>> {
  return Object.fromEntries(Object.entries(o.stats).map(([k, v]) => [k, Math.max(3, base + (v ?? 0))])) as Partial<Record<StatId, number>>;
}

/** 새 게임에 출신을 입힘(스탯·지지도·신뢰도·금고·명성·연구 점수) */
export function applyOrigin(s: GameState, id: OriginId): GameState {
  const o = originById(id);
  if (!o) return s;
  const stats = { ...s.officer.stats };
  for (const [k, v] of Object.entries(o.stats)) stats[k as StatId] = Math.max(3, (stats[k as StatId] ?? 8) + (v ?? 0));
  const me = s.player.countryId;
  const nations = { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury * (o.treasury ?? 1), def: (s.nations[me].def ?? 0) * (o.treasury ?? 1) } };
  const civ = s.civ && o.bank ? { ...s.civ, bank: { mil: s.civ.bank.mil + o.bank, soc: s.civ.bank.soc + o.bank } } : s.civ;
  return {
    ...s,
    player: { ...s.player, origin: id },
    nations,
    civ,
    officer: { ...s.officer, stats, trust: o.startTrust, fame: s.officer.fame + (o.fame ?? 0), intel: s.officer.intel + (o.intel ?? 0) },
    pres: { approval: o.startApproval, impeachMs: null, hist: [], mods: [] },
  };
}
