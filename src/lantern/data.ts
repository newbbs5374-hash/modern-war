// 등불 원정대 — 숫자 모음(균형은 여기만 고치면 됨)

export type HeroId = 'knight' | 'mage' | 'rogue' | 'barbarian';
export type EnemyId = 'minion' | 'rogue' | 'warrior' | 'mage' | 'archer' | 'boss';

export interface HeroDef {
  id: HeroId;
  name: string;
  role: string;
  desc: string;
  hp: number;
  atk: number;
  rate: number; // 기본 공격 간격(초)
  speed: number;
  melee: boolean;
  range: number; // 근접: 베기 거리, 원거리: 사거리
  arc: number; // 근접 베기 각도(라디안)
  s1: { name: string; desc: string; cd: number };
  s2: { name: string; desc: string; cd: number };
  locked?: string; // 아직 못 고름(이유)
}

export const HEROES: Record<HeroId, HeroDef> = {
  knight: {
    id: 'knight', name: '기사', role: '튼튼한 근접', desc: '주변을 한 바퀴 베며 무리 속으로 뛰어들어요.',
    hp: 160, atk: 18, rate: 0.42, speed: 5.8, melee: true, range: 2.9, arc: Math.PI * 2,
    s1: { name: '회전 베기', desc: '주변 모두를 두 바퀴 베어요', cd: 6 },
    s2: { name: '방패 돌진', desc: '앞으로 돌진해 부딪힌 적을 기절시켜요', cd: 8 },
  },
  mage: {
    id: 'mage', name: '마법사', role: '멀리서 강하게', desc: '주변 적 3마리에게 동시에 마법 화살을 쏴요.',
    hp: 125, atk: 17, rate: 0.45, speed: 5.9, melee: false, range: 12, arc: Math.PI * 2,
    s1: { name: '화염 폭발', desc: '가장 가까운 적 자리에 큰 폭발', cd: 6 },
    s2: { name: '서리 고리', desc: '주변을 얼려 느리게 만들어요', cd: 9 },
  },
  rogue: {
    id: 'rogue', name: '도적', role: '빠른 치명타', desc: '2단계에서 열려요.',
    hp: 110, atk: 16, rate: 0.3, speed: 6.2, melee: true, range: 2.0, arc: 1.6,
    s1: { name: '그림자 베기', desc: '', cd: 6 }, s2: { name: '연막', desc: '', cd: 9 }, locked: '2단계에서 열려요',
  },
  barbarian: {
    id: 'barbarian', name: '야만전사', role: '맞을수록 강해짐', desc: '2단계에서 열려요.',
    hp: 170, atk: 22, rate: 0.55, speed: 5.2, melee: true, range: 2.5, arc: 2.6,
    s1: { name: '대지 강타', desc: '', cd: 7 }, s2: { name: '분노', desc: '', cd: 12 }, locked: '2단계에서 열려요',
  },
};

export interface EnemyDef {
  id: EnemyId;
  name: string;
  hp: number;
  dmg: number;
  speed: number;
  range: number; // 공격 시작 거리
  windup: number; // 예고 시간(이 동안 피하면 됨)
  cd: number;
  r: number; // 몸 반지름
  shards: number;
  ranged?: boolean;
  keep?: number; // 원거리: 이 거리 유지
  shot?: number; // 투사체 속도
  shape: 'circle' | 'cone' | 'line';
  area: number; // 원/부채꼴 반지름, 직선 길이
  arc?: number;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  minion: { id: 'minion', name: '해골 병사', hp: 24, dmg: 9, speed: 3.3, range: 1.9, windup: 0.6, cd: 1.5, r: 0.6, shards: 1, shape: 'cone', area: 2.4, arc: 1.7 },
  rogue: { id: 'rogue', name: '해골 자객', hp: 20, dmg: 8, speed: 4.8, range: 2.0, windup: 0.45, cd: 1.2, r: 0.55, shards: 1, shape: 'cone', area: 2.3, arc: 1.4 },
  warrior: { id: 'warrior', name: '해골 전사', hp: 60, dmg: 16, speed: 2.7, range: 2.4, windup: 0.85, cd: 2.0, r: 0.75, shards: 3, shape: 'cone', area: 3.0, arc: 2.2 },
  mage: { id: 'mage', name: '해골 마법사', hp: 26, dmg: 11, speed: 3.0, range: 9, windup: 0.75, cd: 2.5, r: 0.6, shards: 2, ranged: true, keep: 7, shot: 8.5, shape: 'circle', area: 0 },
  archer: { id: 'archer', name: '해골 궁수', hp: 22, dmg: 10, speed: 3.0, range: 11, windup: 0.9, cd: 2.7, r: 0.6, shards: 2, ranged: true, keep: 8, shot: 15, shape: 'line', area: 13 },
  boss: { id: 'boss', name: '해골 기사왕', hp: 1500, dmg: 26, speed: 2.9, range: 3.4, windup: 1.0, cd: 1.9, r: 1.5, shards: 40, shape: 'circle', area: 4.0 },
};

export const FLOORS = 5;
/** 층마다 웨이브 구성(적 이름 목록). 버전 2: 맵이 커져서 적이 훨씬 많음 */
export function wavesFor(floor: number, rnd: () => number): EnemyId[][] {
  const pick = (pool: EnemyId[], n: number) => Array.from({ length: n }, () => pool[Math.floor(rnd() * pool.length)]);
  switch (floor) {
    case 1: return [pick(['minion'], 10), pick(['minion', 'minion', 'rogue'], 14), pick(['minion', 'rogue'], 16)];
    case 2: return [pick(['minion', 'rogue'], 14), pick(['minion', 'archer', 'rogue'], 18), pick(['minion', 'archer', 'rogue', 'minion'], 22)];
    case 3: return [pick(['minion', 'warrior', 'archer', 'minion'], 16), pick(['rogue', 'mage', 'minion', 'minion'], 20), pick(['warrior', 'mage', 'archer', 'minion', 'rogue'], 24)];
    case 4: return [pick(['warrior', 'rogue', 'mage', 'minion'], 20), pick(['archer', 'mage', 'minion', 'warrior', 'rogue'], 24), pick(['warrior', 'warrior', 'rogue', 'mage', 'archer', 'minion'], 28)];
    default: return [['boss']];
  }
}
/** 한꺼번에 살아 있을 수 있는 적 수(휴대폰 성능) */
export const MAX_ALIVE = 30;
export const FLOOR_NAME = ['', '무너진 입구', '촛불 회랑', '해골 창고', '저주받은 예배당', '기사왕의 방'];

export interface Blessing {
  id: string;
  name: string;
  desc: string;
  rare?: boolean;
}
export const BLESSINGS: Blessing[] = [
  { id: 'atk', name: '날 선 등불', desc: '공격력 +20%' },
  { id: 'rate', name: '바람의 손', desc: '공격 속도 +18%' },
  { id: 'hp', name: '굳센 심장', desc: '최대 체력 +25%, 체력 모두 회복' },
  { id: 'leech', name: '피의 맹세', desc: '준 피해의 4% 회복' },
  { id: 'crit', name: '매의 눈', desc: '치명타 확률 +12%' },
  { id: 'dodge', name: '그림자 걸음', desc: '회피 대기 -30%' },
  { id: 'cdr', name: '빠른 기도', desc: '스킬 대기 -22%' },
  { id: 'speed', name: '가벼운 발', desc: '이동 속도 +12%' },
  { id: 'boom', name: '불씨 폭발', desc: '적을 쓰러뜨리면 작은 폭발', rare: true },
  { id: 'reach', name: '긴 그림자', desc: '공격 범위 +25%' },
  { id: 'thorn', name: '가시 갑옷', desc: '맞으면 때린 적에게 피해를 돌려줘요' },
  { id: 'shard', name: '빛 모으기', desc: '빛 조각 +20%', rare: true },
  { id: 'perfect', name: '찰나의 빛', desc: '완벽 회피 뒤 2초간 공격력 2배', rare: true },
];

export interface Upgrade {
  id: 'hp' | 'atk' | 'shard' | 'heal';
  name: string;
  desc: string;
  per: number;
  max: number;
}
export const UPGRADES: Upgrade[] = [
  { id: 'hp', name: '체력 단련', desc: '최대 체력 +10%', per: 0.1, max: 8 },
  { id: 'atk', name: '무기 단련', desc: '공격력 +8%', per: 0.08, max: 8 },
  { id: 'heal', name: '층마다 회복', desc: '층을 깰 때 체력 +6% 회복', per: 0.06, max: 5 },
  { id: 'shard', name: '등불 기름', desc: '빛 조각 +8%', per: 0.08, max: 5 },
];
export const upgradeCost = (lv: number) => [15, 30, 55, 90, 140, 200, 280, 380][lv] ?? 999;

// 보상 규칙(조건 1번: 직접 조작이 더 많이 받음)
export const REWARD = {
  autoRate: 0.7, // 자동 전투 중 얻은 빛 조각은 70%
  bonusCap: 0.5, // 직접 조작 보너스 최대 +50%
  comboStep: 10, // 콤보 10마다
  comboBonus: 0.02, // +2%
  perfectBonus: 0.03, // 완벽 회피 +3%
  noHitBonus: 0.05, // 한 대도 안 맞고 층 깨기 +5%
  bossManualBonus: 0.05, // 보스를 직접 잡으면 +5%
  bossChest: 50, // 보스 첫 처치 상자(직접만)
  floorClear: 4, // 층 깰 때 기본 조각(×층)
};
