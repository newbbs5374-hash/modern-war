import { REGION_OF } from './regions';
// 3D 도시 자료가 있는 도시(11/26): 도시 id → public/city3d/<파일>.json. 목록은 scripts/city3d_cities.json(+서울)과 맞춤.
export const CITY3D_FILE: Record<string, string> = {
  'kr-0': 'seoul',
  'kr-1': 'busan',
  'kr-2': 'daegu',
  'kr-3': 'gwangju',
  'kr-4': 'daejeon',
  'kr-5': 'jeonju',
  'kr-6': 'gangneung',
  'kr-7': 'jeju',
  'kr-8': 'yeosu',
  'kr-9': 'suncheon',
  'kr-10': 'iksan',
  'kr-11': 'incheon',
  'kr-12': 'ulsan',
  // 11-29 한국 새 도시(OpenStreetMap 자료)
  'kr-13': 'suwon',
  'kr-14': 'goyang',
  'kr-15': 'yongin',
  'kr-16': 'seongnam',
  'kr-17': 'hwaseong',
  'kr-18': 'cheongju',
  'kr-19': 'cheonan',
  'kr-20': 'changwon',
  'kr-21': 'pyeongtaek',
  'kr-22': 'paju',
  'kr-23': 'chuncheon',
  'kr-24': 'wonju',
  'kr-25': 'sokcho',
  'kr-26': 'chungju',
  'kr-27': 'sejong',
  'kr-28': 'seosan',
  'kr-29': 'gunsan',
  'kr-30': 'mokpo',
  'kr-31': 'pohang',
  'kr-32': 'gyeongju',
  'kr-33': 'andong',
  'kr-34': 'gumi',
  'kr-35': 'jinju',
  'kr-36': 'gimhae',
  'kr-37': 'geoje',
  'kr-38': 'seogwipo',
  'us-0': 'washington',
  'us-1': 'newyork',
  'us-8': 'losangeles',
  'cn-0': 'beijing',
  'cn-7': 'shanghai',
  'cn-2': 'guangzhou',
  'ru-0': 'moscow',
  'ru-1': 'stpetersburg',
  'ru-9': 'novosibirsk',
  'de-0': 'berlin',
  'de-1': 'hamburg',
  'de-2': 'munich',
  'jp-0': 'tokyo',
  'jp-2': 'osaka',
  'jp-3': 'nagoya',
  'uk-0': 'london',
  'uk-1': 'birmingham',
  'uk-2': 'manchester',
  'in-0': 'newdelhi',
  'in-4': 'mumbai',
  'in-2': 'bengaluru',
  'tr-0': 'ankara',
  'tr-1': 'istanbul',
  'tr-2': 'izmir',
  'il-0': 'telaviv',
  'il-1': 'haifa',
  'il-3': 'ashdod',
  'ir-0': 'tehran',
  'ir-5': 'mashhad',
  'ir-1': 'isfahan',
  'ua-0': 'kyiv',
  'ua-1': 'kharkiv',
  'ua-2': 'odesa',
  'kp-0': 'pyongyang',
  'kp-4': 'hamhung',
  'kp-5': 'chongjin',
  'tw-0': 'taipei',
  'tw-1': 'kaohsiung',
  'tw-2': 'taichung',
  'pl-0': 'warsaw',
  'pl-1': 'krakow',
  'pl-3': 'wroclaw',
  'ph-0': 'manila',
  'ph-1': 'cebu',
  'ph-2': 'davao',
  'pk-0': 'islamabad',
  'pk-1': 'karachi',
  'pk-2': 'lahore',
  'sa-0': 'riyadh',
  'sa-1': 'jeddah',
  'sa-2': 'dammam',
};

// 11-29 대장 결정 4번: 3D 자료가 없는 도시는 "틀"로 시작(같은 나라 3D 도시, 없으면 비슷한 지역 모양 8가지 중 하나).
// 한국 새 도시 26곳은 진짜 자료를 만드는 중(scripts/city3d_cities.json → Actions city3d-data). 오면 위 목록에 넣으면 틀 대신 진짜가 나와요.

/** 틀 모양 8가지 */
export const CITY3D_STYLES: Record<string, { name: string; files: string[] }> = {
  eastBig: { name: '동아시아 큰 도시', files: ['tokyo', 'shanghai', 'osaka', 'taipei'] },
  eastSmall: { name: '동아시아 지방 도시', files: ['jeonju', 'iksan', 'suncheon', 'gangneung', 'yeosu'] },
  america: { name: '아메리카 도시', files: ['losangeles', 'washington', 'newyork'] },
  europe: { name: '유럽 도시', files: ['munich', 'krakow', 'wroclaw', 'hamburg', 'manchester'] },
  eurasia: { name: '러시아·동유럽 도시', files: ['novosibirsk', 'kharkiv', 'odesa', 'stpetersburg'] },
  mideast: { name: '중동·북아프리카 도시', files: ['riyadh', 'jeddah', 'dammam', 'isfahan', 'izmir'] },
  south: { name: '남아시아 도시', files: ['mumbai', 'lahore', 'karachi', 'bengaluru'] },
  tropic: { name: '열대·남반구 도시', files: ['manila', 'cebu', 'davao'] },
};
const STYLE_OF_COUNTRY: Record<string, string> = {
  ca: 'america', mx: 'america', br: 'tropic', ar: 'america', co: 'tropic', ve: 'tropic', cl: 'america',
  eg: 'mideast', dz: 'mideast', ng: 'tropic', et: 'tropic', za: 'tropic', au: 'america',
  fr: 'europe', it: 'europe', es: 'europe', gr: 'europe', fi: 'europe',
};
const STYLE_OF_REGION: Record<string, string> = { asia: 'eastSmall', europe: 'europe', mideast: 'mideast', americas: 'america', africa: 'tropic', oceania: 'tropic' };
const BY_COUNTRY: Record<string, string[]> = {};
for (const [id, f] of Object.entries(CITY3D_FILE)) (BY_COUNTRY[id.split('-')[0]] ??= []).push(f);

/** 이 도시의 3D: 진짜 자료가 있으면 그것, 없으면 틀(template: true) */
export function city3dOf(id: string): { file: string; template: boolean; style?: string } {
  if (CITY3D_FILE[id]) return { file: CITY3D_FILE[id], template: false };
  const [cc, n] = id.split('-');
  const k = Number(n) || 0;
  if (cc === 'kr') {
    const f = CITY3D_STYLES.eastSmall.files;
    return { file: f[k % f.length], template: true, style: CITY3D_STYLES.eastSmall.name };
  }
  const own = BY_COUNTRY[cc];
  if (own?.length) return { file: own[k % own.length], template: true, style: '같은 나라 도시' };
  const st = STYLE_OF_COUNTRY[cc] ?? STYLE_OF_REGION[REGION_OF[cc] ?? ''] ?? 'europe';
  const f = CITY3D_STYLES[st].files;
  return { file: f[k % f.length], template: true, style: CITY3D_STYLES[st].name };
}
