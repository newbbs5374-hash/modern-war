// 천년 전선(가칭) — 규칙 자료: 지형·시대·기술·유닛·건물·진급·나라
// 문명6식 장르 규칙(육각 칸, 한 칸 한 유닛, 전투력 차이로 피해 계산)을 우리 이름·숫자로 만든 것

export type Terrain = 'grass' | 'plains' | 'desert' | 'tundra' | 'hill' | 'forest' | 'mountain' | 'coast' | 'ocean';
export interface TerrainDef { name: string; food: number; prod: number; gold: number; cost: number; def: number; land: boolean; pass: boolean; color: number }
export const TERRAIN: Record<Terrain, TerrainDef> = {
  grass: { name: '초원', food: 2, prod: 0, gold: 0, cost: 1, def: 0, land: true, pass: true, color: 0x7fae5a },
  plains: { name: '평원', food: 1, prod: 1, gold: 0, cost: 1, def: 0, land: true, pass: true, color: 0xa8b95e },
  desert: { name: '사막', food: 0, prod: 0, gold: 1, cost: 1, def: 0, land: true, pass: true, color: 0xd9c587 },
  tundra: { name: '툰드라', food: 1, prod: 0, gold: 0, cost: 1, def: 0, land: true, pass: true, color: 0x9aa595 },
  hill: { name: '언덕', food: 0, prod: 2, gold: 0, cost: 2, def: 3, land: true, pass: true, color: 0x9a9257 },
  forest: { name: '숲', food: 1, prod: 1, gold: 0, cost: 2, def: 3, land: true, pass: true, color: 0x5f8f44 },
  mountain: { name: '산', food: 0, prod: 0, gold: 0, cost: 99, def: 0, land: true, pass: false, color: 0x8a8680 },
  coast: { name: '얕은 바다', food: 1, prod: 0, gold: 1, cost: 1, def: 0, land: false, pass: true, color: 0x4aa0c8 },
  ocean: { name: '깊은 바다', food: 1, prod: 0, gold: 0, cost: 1, def: 0, land: false, pass: true, color: 0x2f6f9f },
};

export const ERAS = ['고대', '고전', '중세', '르네상스', '산업', '현대', '원자력', '정보'];
// 시대별 기술 값(과학 점수). 시뮬레이션(logic.test.ts)으로 맞춤
export const ERA_COST = [22, 55, 100, 160, 240, 330, 430, 560];

export interface Tech { id: string; name: string; era: number; req: string[]; desc: string }
export const TECHS: Tech[] = [
  // 고대
  { id: 'pottery', name: '도기', era: 0, req: [], desc: '곡물 창고' },
  { id: 'animal', name: '목축', era: 0, req: [], desc: '목초지 식량 +' },
  { id: 'mining', name: '채광', era: 0, req: [], desc: '언덕 광산(생산 +1)' },
  { id: 'archery', name: '궁술', era: 0, req: ['animal'], desc: '궁수' },
  { id: 'masonry', name: '석조', era: 0, req: ['mining'], desc: '성벽' },
  { id: 'bronze', name: '청동기', era: 0, req: ['mining'], desc: '창병 · 군사 구역' },
  { id: 'sailing', name: '항해', era: 0, req: ['pottery'], desc: '갤리선' },
  // 고전
  { id: 'writing', name: '문자', era: 1, req: ['pottery'], desc: '학문 구역' },
  { id: 'horseback', name: '기마술', era: 1, req: ['animal'], desc: '기마병' },
  { id: 'iron', name: '철기', era: 1, req: ['bronze'], desc: '검사' },
  { id: 'currency', name: '화폐', era: 1, req: ['writing'], desc: '상업 구역' },
  { id: 'math', name: '수학', era: 1, req: ['writing', 'masonry'], desc: '투석기' },
  // 중세
  { id: 'machinery', name: '기계', era: 2, req: ['math', 'archery'], desc: '석궁병' },
  { id: 'chivalry', name: '기사도', era: 2, req: ['horseback', 'iron'], desc: '기사' },
  { id: 'education', name: '교육', era: 2, req: ['currency'], desc: '대학(과학 +)' },
  // 르네상스
  { id: 'gunpowder', name: '화약', era: 3, req: ['machinery', 'chivalry'], desc: '머스킷병' },
  { id: 'printing', name: '인쇄술', era: 3, req: ['education'], desc: '과학 +10%' },
  // 산업
  { id: 'industry', name: '산업화', era: 4, req: ['gunpowder', 'printing'], desc: '공장(생산 +25%)' },
  { id: 'rifling', name: '강선', era: 4, req: ['gunpowder'], desc: '보병' },
  // 현대
  { id: 'combustion', name: '내연기관', era: 5, req: ['industry', 'rifling'], desc: '전차' },
  { id: 'electricity', name: '전기', era: 5, req: ['industry'], desc: '기관총 사수' },
  // 원자력
  { id: 'rocketry', name: '로켓', era: 6, req: ['combustion', 'electricity'], desc: '미사일 포대' },
  { id: 'computers', name: '컴퓨터', era: 6, req: ['electricity'], desc: '연구소(과학 +50%)' },
  // 정보(근미래)
  { id: 'robotics', name: '로봇 공학', era: 7, req: ['computers', 'rocketry'], desc: '첨단 보병 · 레일건 전차' },
  { id: 'space', name: '우주 개척', era: 7, req: ['robotics'], desc: '이주선 발사(과학 승리)' },
];
export const TECH: Record<string, Tech> = Object.fromEntries(TECHS.map(t => [t.id, t]));
export const techCost = (id: string) => ERA_COST[TECH[id].era];

// 유닛 동작 종류(화면 연출용)와 진급 갈래(cls)
export type Anim = 'melee' | 'arrow' | 'rifle' | 'mounted' | 'siege' | 'tank' | 'missile' | 'naval' | 'civil';
export type Cls = 'melee' | 'ranged' | 'mounted' | 'siege' | 'armor' | 'naval' | 'civil';
export interface UnitDef {
  id: string; name: string; icon: string; tech: string | null; cost: number; cs: number; rcs?: number; range?: number; moves: number;
  anim: Anim; cls: Cls; up?: string; vsMounted?: number; vsCity?: number; naval?: boolean; civil?: boolean; sight?: number;
}
export const UNITS: UnitDef[] = [
  { id: 'settler', name: '개척자', icon: '개', tech: null, cost: 60, cs: 0, moves: 2, anim: 'civil', cls: 'civil', civil: true },
  { id: 'warrior', name: '전사', icon: '전', tech: null, cost: 30, cs: 20, moves: 2, anim: 'melee', cls: 'melee', up: 'swordsman' },
  { id: 'archer', name: '궁수', icon: '궁', tech: 'archery', cost: 50, cs: 15, rcs: 25, range: 2, moves: 2, anim: 'arrow', cls: 'ranged', up: 'crossbow' },
  { id: 'spearman', name: '창병', icon: '창', tech: 'bronze', cost: 55, cs: 25, moves: 2, anim: 'melee', cls: 'melee', vsMounted: 10, up: 'musket' },
  { id: 'galley', name: '갤리선', icon: '배', tech: 'sailing', cost: 65, cs: 25, moves: 3, anim: 'naval', cls: 'naval', naval: true },
  { id: 'horseman', name: '기마병', icon: '기', tech: 'horseback', cost: 80, cs: 36, moves: 4, anim: 'mounted', cls: 'mounted', up: 'knight' },
  { id: 'swordsman', name: '검사', icon: '검', tech: 'iron', cost: 90, cs: 36, moves: 2, anim: 'melee', cls: 'melee', up: 'musket' },
  { id: 'catapult', name: '투석기', icon: '투', tech: 'math', cost: 120, cs: 23, rcs: 35, range: 2, moves: 2, anim: 'siege', cls: 'siege', vsCity: 12, up: 'missile' },
  { id: 'crossbow', name: '석궁병', icon: '석', tech: 'machinery', cost: 150, cs: 30, rcs: 40, range: 2, moves: 2, anim: 'arrow', cls: 'ranged', up: 'mg' },
  { id: 'knight', name: '기사', icon: '사', tech: 'chivalry', cost: 180, cs: 48, moves: 4, anim: 'mounted', cls: 'mounted', up: 'tank' },
  { id: 'musket', name: '머스킷병', icon: '머', tech: 'gunpowder', cost: 240, cs: 55, moves: 2, anim: 'rifle', cls: 'melee', up: 'infantry' },
  { id: 'infantry', name: '보병', icon: '보', tech: 'rifling', cost: 330, cs: 68, moves: 2, anim: 'rifle', cls: 'melee', up: 'future' },
  { id: 'tank', name: '전차', icon: '차', tech: 'combustion', cost: 430, cs: 82, moves: 4, anim: 'tank', cls: 'armor', up: 'railtank' },
  { id: 'mg', name: '기관총 사수', icon: '총', tech: 'electricity', cost: 400, cs: 60, rcs: 78, range: 2, moves: 2, anim: 'rifle', cls: 'ranged' },
  { id: 'missile', name: '미사일 포대', icon: '미', tech: 'rocketry', cost: 520, cs: 35, rcs: 95, range: 4, moves: 2, anim: 'missile', cls: 'siege', vsCity: 15 },
  { id: 'future', name: '첨단 보병', icon: '첨', tech: 'robotics', cost: 620, cs: 92, moves: 3, anim: 'rifle', cls: 'melee' },
  { id: 'railtank', name: '레일건 전차', icon: '레', tech: 'robotics', cost: 700, cs: 105, moves: 4, anim: 'tank', cls: 'armor' },
];
export const UNIT: Record<string, UnitDef> = Object.fromEntries(UNITS.map(u => [u.id, u]));

export interface BuildingDef { id: string; name: string; tech: string | null; cost: number; desc: string; district?: boolean; model?: string }
export const BUILDINGS: BuildingDef[] = [
  { id: 'granary', name: '곡물 창고', tech: 'pottery', cost: 55, desc: '식량 +2' },
  { id: 'walls', name: '성벽', tech: 'masonry', cost: 70, desc: '도시 체력 +100 · 방어 +8' },
  { id: 'barracks', name: '군사 구역', tech: 'bronze', cost: 80, desc: '새 유닛 경험치 +15 · 생산 +1', district: true, model: 'd5' },
  { id: 'campus', name: '학문 구역', tech: 'writing', cost: 80, desc: '과학 +3', district: true, model: 'd4' },
  { id: 'market', name: '상업 구역', tech: 'currency', cost: 80, desc: '금 +4', district: true, model: 'd6' },
  { id: 'university', name: '대학', tech: 'education', cost: 160, desc: '과학 +4 (학문 구역 필요)' },
  { id: 'factory', name: '공장', tech: 'industry', cost: 260, desc: '생산 +25%' },
  { id: 'lab', name: '연구소', tech: 'computers', cost: 380, desc: '과학 +50% (학문 구역 필요)' },
];
export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));
export const SPACESHIP_COST = 900;

// 진급: 갈래마다 3단계 × 2개 중 하나 고름
export interface Promo { id: string; name: string; desc: string; atk?: number; def?: number; moves?: number; range?: number; vsCity?: number; heal?: number; vsRanged?: number }
export const PROMOS: Record<Cls, Promo[][]> = {
  melee: [
    [{ id: 'm1a', name: '공격 훈련', desc: '공격할 때 전투력 +7', atk: 7 }, { id: 'm1b', name: '방패벽', desc: '방어할 때 전투력 +7', def: 7 }],
    [{ id: 'm2a', name: '돌격대', desc: '이동력 +1', moves: 1 }, { id: 'm2b', name: '공성 돌파', desc: '도시 공격 +10', vsCity: 10 }],
    [{ id: 'm3a', name: '정예', desc: '공격·방어 모두 +7', atk: 7, def: 7 }, { id: 'm3b', name: '야전 의무병', desc: '매 턴 체력 +15 더 회복', heal: 15 }],
  ],
  ranged: [
    [{ id: 'r1a', name: '사격 훈련', desc: '원거리 공격 +7', atk: 7 }, { id: 'r1b', name: '엄폐', desc: '원거리 공격을 받을 때 +10', vsRanged: 10 }],
    [{ id: 'r2a', name: '저격수', desc: '사거리 +1', range: 1 }, { id: 'r2b', name: '근접 방어', desc: '방어할 때 전투력 +10', def: 10 }],
    [{ id: 'r3a', name: '명사수', desc: '원거리 공격 +10', atk: 10 }, { id: 'r3b', name: '경계병', desc: '매 턴 체력 +15 더 회복', heal: 15 }],
  ],
  mounted: [
    [{ id: 'h1a', name: '추격', desc: '이동력 +1', moves: 1 }, { id: 'h1b', name: '충격 돌격', desc: '공격할 때 전투력 +7', atk: 7 }],
    [{ id: 'h2a', name: '측면 돌파', desc: '공격 +7', atk: 7 }, { id: 'h2b', name: '중장 갑옷', desc: '방어할 때 +10', def: 10 }],
    [{ id: 'h3a', name: '번개 기병', desc: '이동력 +1 · 공격 +5', moves: 1, atk: 5 }, { id: 'h3b', name: '정예 기병', desc: '공격·방어 +7', atk: 7, def: 7 }],
  ],
  siege: [
    [{ id: 's1a', name: '공성 전문', desc: '도시 공격 +10', vsCity: 10 }, { id: 's1b', name: '포병 훈련', desc: '원거리 공격 +7', atk: 7 }],
    [{ id: 's2a', name: '장거리 포격', desc: '사거리 +1', range: 1 }, { id: 's2b', name: '기동 포대', desc: '이동력 +1', moves: 1 }],
    [{ id: 's3a', name: '파괴자', desc: '도시 공격 +15', vsCity: 15 }, { id: 's3b', name: '정밀 포격', desc: '원거리 공격 +10', atk: 10 }],
  ],
  armor: [
    [{ id: 'a1a', name: '돌파', desc: '공격 +7', atk: 7 }, { id: 'a1b', name: '증가 장갑', desc: '방어 +7', def: 7 }],
    [{ id: 'a2a', name: '기동전', desc: '이동력 +1', moves: 1 }, { id: 'a2b', name: '시가전', desc: '도시 공격 +10', vsCity: 10 }],
    [{ id: 'a3a', name: '전격전', desc: '공격 +10', atk: 10 }, { id: 'a3b', name: '현장 정비', desc: '매 턴 체력 +15 더 회복', heal: 15 }],
  ],
  naval: [
    [{ id: 'n1a', name: '충각', desc: '공격 +7', atk: 7 }, { id: 'n1b', name: '선체 보강', desc: '방어 +7', def: 7 }],
    [{ id: 'n2a', name: '순풍', desc: '이동력 +1', moves: 1 }, { id: 'n2b', name: '해안 습격', desc: '도시 공격 +10', vsCity: 10 }],
    [{ id: 'n3a', name: '바다의 왕', desc: '공격·방어 +7', atk: 7, def: 7 }, { id: 'n3b', name: '수리선', desc: '매 턴 체력 +15 더 회복', heal: 15 }],
  ],
  civil: [],
};
export const PROMO: Record<string, Promo> = {};
for (const tiers of Object.values(PROMOS)) for (const tier of tiers) for (const p of tier) PROMO[p.id] = p;
export const XP_LEVELS = [15, 45, 90]; // 진급 1·2·3단계에 필요한 경험치

// 유닛 기술(스킬): 갈래마다 하나, 쓰면 몇 턴 기다림
export interface Skill { name: string; desc: string; atk?: number; moves?: number; cd: number }
export const SKILLS: Partial<Record<Cls, Skill>> = {
  melee: { name: '돌격 함성', desc: '이번 턴 공격 +8', atk: 8, cd: 3 },
  ranged: { name: '일제 사격', desc: '이번 턴 원거리 공격 +8', atk: 8, cd: 3 },
  mounted: { name: '질주', desc: '이번 턴 이동력 +2', moves: 2, cd: 3 },
  siege: { name: '집중 포격', desc: '이번 턴 공격 +10', atk: 10, cd: 4 },
  armor: { name: '전속 전진', desc: '이번 턴 이동력 +2', moves: 2, cd: 3 },
  naval: { name: '전속 항해', desc: '이번 턴 이동력 +2', moves: 2, cd: 3 },
};

export interface Nation { id: string; name: string; leader: string; color: number; css: string; bonus: string; cities: string[] }
// 나라 이름은 실제 역사 문명, 지도자는 가상 인물(실존 인물·얼굴 쓰지 않음)
export const NATIONS: Nation[] = [
  { id: 'korea', name: '한국', leader: '해온 왕', color: 0x2f6fd0, css: '#2f6fd0', bonus: '과학 +20%', cities: ['한성', '경주', '평양', '개경', '부여', '전주', '공주', '상주', '나주', '강릉', '광주', '진주'] },
  { id: 'rome', name: '로마', leader: '카시우스 황제', color: 0xc8372d, css: '#c8372d', bonus: '생산 +15%', cities: ['로마', '안티움', '쿠마이', '네아폴리스', '라벤나', '아퀼레이아', '밀라노', '피사', '베로나', '카푸아', '아레티움', '루카'] },
  { id: 'egypt', name: '이집트', leader: '네페르 여왕', color: 0xe0b02a, css: '#e0b02a', bonus: '식량 +15%', cities: ['테베', '멤피스', '헬리오폴리스', '아비도스', '기자', '룩소르', '아스완', '엘레판티네', '사이스', '부바스티스', '타니스', '헤르모폴리스'] },
  { id: 'china', name: '중국', leader: '진원 황제', color: 0x2f9e57, css: '#2f9e57', bonus: '금 +20%', cities: ['장안', '낙양', '건강', '개봉', '항주', '성도', '광주', '소주', '양주', '태원', '제남', '무창'] },
  { id: 'mongol', name: '몽골', leader: '테무르 칸', color: 0x7a4fc8, css: '#7a4fc8', bonus: '기병 전투력 +5', cities: ['카라코룸', '울란', '호브드', '다르항', '에르데네트', '바양', '초이발산', '무릉', '알타이', '우르가', '하르호린', '잠'] },
  { id: 'england', name: '영국', leader: '에드릭 왕', color: 0xd0d6e0, css: '#d0d6e0', bonus: '배 이동 +1 · 금 +10%', cities: ['런던', '요크', '노팅엄', '해스팅스', '캔터베리', '코번트리', '옥스퍼드', '브리스톨', '리버풀', '맨체스터', '도버', '바스'] },
  { id: 'greece', name: '그리스', leader: '레안드로스', color: 0x29a9c8, css: '#29a9c8', bonus: '창병·근접 방어 +4', cities: ['아테네', '스파르타', '코린트', '테베', '아르고스', '델포이', '올림피아', '에레트리아', '밀레투스', '로도스', '시라쿠사', '에페소스'] },
  { id: 'usa', name: '미국', leader: '해리슨 대통령', color: 0x1f3d7a, css: '#3b64b8', bonus: '산업 시대 이후 생산 +25%', cities: ['워싱턴', '보스턴', '필라델피아', '뉴욕', '찰스턴', '볼티모어', '애틀랜타', '시카고', '덴버', '시애틀', '댈러스', '포틀랜드'] },
];
export const NATION: Record<string, Nation> = Object.fromEntries(NATIONS.map(n => [n.id, n]));

export const DIFFS = {
  easy: { name: '쉬움', ai: 0.8, aiExtra: 0 },
  normal: { name: '보통', ai: 1.0, aiExtra: 0 },
  hard: { name: '어려움', ai: 1.3, aiExtra: 1 },
};
export type Diff = keyof typeof DIFFS;
export const MAPS = {
  small: { name: '작게', W: 22, H: 15, ais: 2, turns: 220 },
  normal: { name: '보통', W: 28, H: 18, ais: 3, turns: 260 },
  large: { name: '크게', W: 34, H: 22, ais: 5, turns: 300 },
};
export type MapSize = keyof typeof MAPS;
