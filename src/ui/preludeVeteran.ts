// 끝까지 해 본 계열(이 기기에 기억): 다음 판부터 요약 진행도 100%
const VET_KEY = 'mw-prelude-full';
export function preludeVeteran(track: string): boolean {
  try {
    return (JSON.parse(localStorage.getItem(VET_KEY) ?? '[]') as string[]).includes(track);
  } catch {
    return false;
  }
}
export function markVeteran(track: string) {
  try {
    const cur = JSON.parse(localStorage.getItem(VET_KEY) ?? '[]') as string[];
    if (!cur.includes(track)) localStorage.setItem(VET_KEY, JSON.stringify([...cur, track]));
  } catch {
    /* 저장 못 해도 진행 */
  }
}
