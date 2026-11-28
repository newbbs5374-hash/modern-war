// 거점 도시 목록. 세계지도 자리는 실제 경도·위도(realmap.ts), 크기·도시 칸은 육각 타일 지도(hexmap.ts): 대도시 61칸 · 중도시 37칸 · 소도시 19칸
import { COUNTRIES } from './world';
import { CITY_HEX, type CitySize } from './hexmap';
import { CITY_LONLAT, project } from './realmap';
import { BASE_CITY_N, MAIN_N, MAIN_N_DEFAULT, MORE_CITIES } from './citiesMore';

/** 수입 무게: 대도시 1.5 · 중도시 1.2 · 소도시 1 */
const VALUE: Record<CitySize, number> = { 4: 1.5, 3: 1.2, 2: 1 };

export interface City {
  id: string;
  name: string;
  /** 처음 주인 */
  home: string;
  capital: boolean;
  /** 육각 반지름: 2 소도시 · 3 중도시 · 4 대도시 */
  size: CitySize;
  /** 수입 무게 */
  value: number;
  x: number;
  y: number;
  /** 점령 도시(전쟁으로 직접 빼앗을 수 있는 거점, 11-25). 아니면 내정 도시 */
  front: boolean;
  /** 따라가는 점령 도시 id(점령 도시는 자기 자신). 내정 도시는 이 도시 주인을 따라감 */
  hub: string;
  /** 11-29 도시 3단계: 거점(점령 도시) · 주요 도시 · 지방 도시(새 도시, 가벼운 내정) */
  tier: CityTier;
}
export type CityTier = 'front' | 'main' | 'local';
export const TIER_NAME: Record<CityTier, string> = { front: '거점 도시', main: '주요 도시', local: '지방 도시' };
/** 11-29 새 도시 수입 무게: 주요 1 · 지방 0.6(나라 예산은 '가진 도시 ÷ 처음 도시' 비율이라 도시가 늘어도 예산이 부풀지 않음) */
const MORE_VALUE = { main: 1, local: 0.6 };

/** 나라별 점령 도시(11-25 대장 결정). 나머지는 내정 도시 */
export const FRONT_CITIES: Record<string, string[]> = {
  kr: ['서울', '부산', '대전', '강릉', '전주', '여수'],
  us: ['워싱턴', '뉴욕', '로스앤젤레스', '휴스턴', '샌프란시스코', '호놀룰루', '시카고', '마이애미'], // 11-26 미국이 가장 강하게: 점령 도시 8곳
  cn: ['베이징', '상하이', '광저우', '선전', '톈진', '우한', '충칭'],
  ru: ['모스크바', '상트페테르부르크', '블라디보스토크', '무르만스크', '노보시비르스크', '예카테린부르크'],
  in: ['뉴델리', '뭄바이', '콜카타', '첸나이', '벵갈루루', '하이데라바드'],
  de: ['베를린', '함부르크', '뮌헨', '프랑크푸르트', '쾰른'],
  jp: ['도쿄', '오사카', '나고야', '후쿠오카', '삿포로'],
  uk: ['런던', '버밍엄', '맨체스터', '글래스고', '포츠머스'],
  tr: ['앙카라', '이스탄불', '이즈미르', '아다나', '트라브존'],
  il: ['텔아비브', '하이파', '베르셰바', '아슈도드', '에일라트'],
  ir: ['테헤란', '이스파한', '시라즈', '반다르아바스', '타브리즈'],
  ua: ['키이우', '하르키우', '오데사', '리비우', '드니프로'],
  kp: ['평양', '남포', '원산', '신의주', '함흥'],
  tw: ['타이베이', '가오슝', '타이중', '타이난', '신주'],
  pl: ['바르샤바', '크라쿠프', '그단스크', '브로츠와프', '포즈난'],
  ph: ['마닐라', '세부', '다바오', '수비크', '푸에르토프린세사'],
  pk: ['이슬라마바드', '카라치', '라호르', '페샤와르', '퀘타'],
  sa: ['리야드', '제다', '담맘', '타부크', '지잔'],
  // 11-27 새 나라 18개
  eg: ['카이로', '알렉산드리아', '수에즈', '포트사이드', '아스완'],
  ng: ['아부자', '라고스', '카노', '포트하커트', '이바단'],
  za: ['프리토리아', '요하네스버그', '케이프타운', '더반', '그케베하'],
  et: ['아디스아바바', '디레다와', '메켈레', '바히르다르', '곤다르'],
  dz: ['알제', '오랑', '콘스탄틴', '안나바', '하시메사우드'],
  br: ['브라질리아', '상파울루', '리우데자네이루', '마나우스', '살바도르'],
  ar: ['부에노스아이레스', '코르도바', '로사리오', '멘도사', '바이아블랑카'],
  co: ['보고타', '메데인', '칼리', '바랑키야', '쿠쿠타'],
  ve: ['카라카스', '마라카이보', '마라카이', '바르키시메토', '시우다드과야나'],
  cl: ['산티아고', '발파라이소', '안토파가스타', '콘셉시온', '푼타아레나스'],
  au: ['캔버라', '시드니', '멜버른', '퍼스', '다윈'],
  ca: ['오타와', '토론토', '몬트리올', '밴쿠버', '캘거리'],
  mx: ['멕시코시티', '과달라하라', '몬테레이', '티후아나', '베라크루스'],
  fr: ['파리', '마르세유', '리옹', '툴루즈', '브레스트'],
  it: ['로마', '밀라노', '나폴리', '토리노', '팔레르모'],
  es: ['마드리드', '바르셀로나', '발렌시아', '세비야', '빌바오'],
  gr: ['아테네', '테살로니키', '파트라스', '헤라클리온', '로도스'],
  fi: ['헬싱키', '탐페레', '투르쿠', '오울루', '라펜란타'],
};

export const CITIES: City[] = COUNTRIES.flatMap((c) =>
  c.cities.map((name, i) => {
    const id = `${c.id}-${i}`;
    const h = CITY_HEX[id];
    // 세계지도 자리 = 실제 위치(육각 칸 자리는 CITY_HEX, 도시·전투 화면용)
    const p = project(...CITY_LONLAT[name]);
    const front = i === 0 || (FRONT_CITIES[c.id] ?? c.cities.slice(0, BASE_CITY_N[c.id])).includes(name);
    const more = i - (BASE_CITY_N[c.id] ?? Infinity);
    const tier: CityTier = front ? 'front' : more < 0 ? 'main' : more < (MAIN_N[c.id] ?? MAIN_N_DEFAULT) ? 'main' : 'local';
    const value = more < 0 ? VALUE[h.size] : MORE_VALUE[tier === 'local' ? 'local' : 'main'];
    return { id, name, home: c.id, capital: i === 0, size: h.size, value, x: p.x, y: p.y, front, hub: id, tier };
  }),
);
// 내정 도시 → 실제 거리로 가장 가까운 같은 나라 점령 도시
for (const c of CITIES) {
  if (c.front) continue;
  const fronts = CITIES.filter((f) => f.home === c.home && f.front);
  c.hub = fronts.slice().sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0].id;
}
/** 점령 도시만(전쟁·승리 계산) */
export const FRONT: City[] = CITIES.filter((c) => c.front);
/** 그 점령 도시를 따라가는 내정 도시 */
export const followersOf = (hubId: string) => CITIES.filter((c) => !c.front && c.hub === hubId);

/** 실제로 바다에 닿은 도시(항만 구역을 지을 수 있음). 강 하구 항구 포함. 서울은 11/24부터 실제 행정구역 모양이라 내륙(인천항은 서울 밖) */
export const COASTAL_CITIES: ReadonlySet<string> = new Set([
  '워싱턴', '뉴욕', '샌프란시스코', '호놀룰루', '휴스턴',
  '톈진', '광저우', '선전', '상하이',
  '상트페테르부르크', '무르만스크', '아르한겔스크', '블라디보스토크',
  '함부르크', '도쿄', '후쿠오카', '런던',
  '콜카타', '첸나이', '뭄바이',
  '부산', '강릉', '제주', '여수', '순천', '인천', '울산',
  '로스앤젤레스', '시애틀', '보스턴', '칭다오', '칼리닌그라드', '코치', '비샤카파트남',
  '오사카', '나고야', '삿포로', '히로시마', '센다이', '나하',
  '글래스고', '포츠머스', '에든버러', '카디프', '벨파스트',
  '트라브존', '안탈리아', '아슈도드', '에일라트', '네타냐', '부셰르', '미콜라이우',
  '원산', '함흥', '청진', '나선', '신의주',
  '마이애미', '샌디에이고', '노퍽', '다롄',
  '이스탄불', '이즈미르', '텔아비브', '하이파', '반다르아바스', '오데사', '남포',
  // 11-26 새 나라
  '가오슝', '타이난', '지룽', '화롄', '신주', '타이중', '마궁',
  '그단스크', '슈체친',
  '마닐라', '세부', '다바오', '수비크', '푸에르토프린세사', '일로일로', '삼보앙가', '바스코',
  '카라치', '과다르',
  '제다', '담맘', '지잔', '네옴', '주바일', '얀부',
  // 11-27 새 나라 18개
  '알렉산드리아', '수에즈', '포트사이드', '후르가다', '마르사마트루흐',
  '라고스', '포트하커트', '칼라바르',
  '케이프타운', '더반', '그케베하', '이스트런던', '리처즈베이',
  '알제', '오랑', '안나바',
  '리우데자네이루', '살바도르', '헤시피', '포르투알레그리', '벨렝', '포르탈레자',
  '부에노스아이레스', '바이아블랑카', '우수아이아', '마르델플라타', '코모도로리바다비아',
  '바랑키야', '카르타헤나', '산타마르타',
  '카라카스', '마라카이보', '푸에르토라크루스',
  '발파라이소', '안토파가스타', '콘셉시온', '푼타아레나스', '이키케', '아리카', '푸에르토몬트',
  '시드니', '멜버른', '퍼스', '다윈', '브리즈번', '애들레이드', '타운즈빌', '호바트', '포트헤들랜드',
  '밴쿠버', '핼리팩스', '이칼루이트',
  '티후아나', '베라크루스', '칸쿤', '아카풀코',
  '마르세유', '브레스트', '보르도', '툴롱',
  '나폴리', '팔레르모', '타란토', '베네치아', '제노바', '칼리아리',
  '바르셀로나', '발렌시아', '빌바오', '카디스', '라코루냐', '팔마',
  '아테네', '테살로니키', '파트라스', '헤라클리온', '로도스', '알렉산드루폴리스', '미틸레네',
  '헬싱키', '투르쿠', '오울루', '바사',
]);
// 11-29 새 도시 중 바닷가
for (const list of Object.values(MORE_CITIES)) for (const m of list) if (m[3]) (COASTAL_CITIES as Set<string>).add(m[0]);
/** 도시가 바다에 닿았는지(분쟁 지역처럼 도시가 아닌 곳은 늘 바닷가) */
export function isCoastalCity(id: string): boolean {
  const c = CITIES.find((x) => x.id === id);
  return c ? COASTAL_CITIES.has(c.name) : true;
}

const byId = new Map(CITIES.map((c) => [c.id, c]));
export function cityById(id: string): City {
  const c = byId.get(id);
  if (!c) throw new Error(`없는 도시: ${id}`);
  return c;
}

/** 나라가 처음 가진 도시 무게 합 */
const homeValues = new Map<string, number>();
for (const c of CITIES) homeValues.set(c.home, (homeValues.get(c.home) ?? 0) + c.value);
export function homeValue(countryId: string): number {
  return homeValues.get(countryId) ?? 0;
}
