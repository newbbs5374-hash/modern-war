// 11-30 2차 수정안 ①: 유지비. 나라가 커질수록 하루 수입에서 조금씩 빠지는 고정 지출 세 가지.
//  - 부대 유지비: 본토만 있을 때 1%, 나라가 32배쯤 커지면 6%까지
//  - 시설 유지비: 1% + 시설 단계가 찰수록 3%까지
//  - 점령지 행정비: 군정 도시 세금의 10%, 민정 5%, 편입하면 0
// 목표: 초반(본토만) 수입의 3% 안쪽, 후반 10% 안팎 → 후반 금고가 지금의 70~90%만 쌓이게.
import { CITIES, homeValue } from '../data/cities';
import { BUILDINGS } from '../data/economy';
import { CIVIL_BUDGET, OCCUPIED_BUDGET, UPKEEP } from './balance';
import { incomeShare } from './world';
import type { GameState } from './state';

export interface Upkeep {
  /** 부대 */
  units: number;
  /** 시설 */
  fac: number;
  /** 점령지 행정 */
  occ: number;
  /** 합(0~UPKEEP.max). 수입에 (1 − total)을 곱함 */
  total: number;
}

let memo: { owner: unknown; annex: unknown; annexed: unknown; me: string; share: number; occ: number } | null = null;
/** 가진 도시 몫(본토 = 1)과, 그 가운데 군정·민정 도시에서 나가는 행정비 몫 */
function landOf(s: GameState): { share: number; occ: number } {
  const w = s.world;
  const me = s.player.countryId;
  if (memo && memo.owner === w.owner && memo.annex === w.annex && memo.annexed === w.annexed && memo.me === me) return memo;
  let occ = 0;
  for (const c of CITIES) {
    if (w.owner[c.id] !== me) continue;
    if ((w.annexed?.[c.id] ?? c.home) === me) continue;
    const a = w.annex?.[c.hub];
    if (a?.mode) continue; // 괴뢰·기지·특구는 따로 값을 치르고 있음
    const civil = a?.stage === '민정';
    const ctl = a ? 0.6 + 0.4 * ((a.ctl ?? 50) / 100) : 1;
    occ += c.value * (civil ? CIVIL_BUDGET * UPKEEP.civil : OCCUPIED_BUDGET * UPKEEP.military) * ctl * (1 - Math.min(90, a?.damage ?? 0) / 100);
  }
  memo = { owner: w.owner, annex: w.annex, annexed: w.annexed, me, share: incomeShare(w, me, true), occ: occ / homeValue(me) };
  return memo;
}

/** 내 나라 유지비(수입에서 빠지는 비율) */
export function upkeepOf(s: GameState): Upkeep {
  const { share, occ } = landOf(s);
  const grown = Math.min(1, Math.log2(Math.max(1, share)) / UPKEEP.unitsFullAt);
  const units = UPKEEP.unitsBase + (UPKEEP.unitsMax - UPKEEP.unitsBase) * grown;
  const b = s.economy?.buildings ?? {};
  const lv = BUILDINGS.reduce((a, x) => a + Math.max(0, Math.min(5, b[x.id]?.level ?? 0)), 0) / (BUILDINGS.length * 5);
  const fac = UPKEEP.facBase + (UPKEEP.facMax - UPKEEP.facBase) * lv;
  const occR = share > 0 ? occ / share : 0;
  return { units, fac, occ: occR, total: Math.min(UPKEEP.max, units + fac + occR) };
}
/** 수입에 곱하는 값(1 − 유지비) */
export const upkeepMult = (s: GameState) => 1 - upkeepOf(s).total;
