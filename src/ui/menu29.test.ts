// 11-30 메뉴 29칸: 옛 탭이 하나도 빠지지 않고 한 칸에만 들어가는지
import { describe, expect, it } from 'vitest';
import { newGame } from '../game/state';
import { branchesOf, bundleBranches } from './TreeScreen';
import { personalTabs } from './MainScreens';
import { BUNDLES, CELL_COUNT, findCell } from './menu29';
import type { ScreenProps } from './screens';

const s = newGame('시험', 'kr', 1_700_000_000_000, { acts: true, council: true });

describe('메뉴 29칸', () => {
  it('모두 29칸', () => {
    expect(CELL_COUNT).toBe(29);
  });
  it('옛 탭은 모두 어느 칸엔가 들어 있다', () => {
    const old = [...branchesOf(s).flatMap((b) => b.leaves.map((l) => `${b.id}/${l.id}`)), ...personalTabs({ state: s } as unknown as ScreenProps).map((t) => `personal/${t.id}`)];
    expect(old.length).toBeGreaterThan(50);
    const lost = old.filter((k) => !findCell(k.split('/')[0], k.split('/')[1]));
    expect(lost).toEqual([]);
  });
  it('한 화면은 한 칸에만', () => {
    const all = BUNDLES.flatMap((b) => b.cells.flatMap((c) => c.members.map((m) => `${m.screen}/${m.tab}`)));
    expect(new Set(all).size).toBe(all.length);
  });
  it('국정 허브에는 묶음 6개', () => {
    const br = bundleBranches(s);
    expect(br.map((b) => b.name)).toEqual(['재정·경제', '국토·건설', '민심·정치', '연구', '외교', '문화']);
    expect(br.reduce((a, b) => a + b.leaves.length, 0)).toBe(17);
  });
});
