import { describe, expect, it } from 'vitest';
import { newGame, priceBase, costGrow, budgetPerDay, advance } from './state';
import { upkeepOf } from './upkeep';
import { UPKEEP } from './balance';
import { CITIES } from '../data/cities';

describe('유지비(11-30 2차 수정안 ①)', () => {
  it('본토만 있을 때는 수입의 3% 안쪽', () => {
    const s = newGame('t', 'kr', 0, { acts: true });
    const u = upkeepOf(s);
    expect(u.occ).toBe(0);
    expect(u.total).toBeLessThanOrEqual(0.03);
    expect(u.total).toBeGreaterThan(0.015);
  });
  it('나라가 커지면 부대 유지비가 늘고, 군정 도시는 행정비가 붙고, 합은 한도를 넘지 않음', () => {
    const s = newGame('t', 'kr', 0, { acts: true });
    const owner = { ...s.world.owner };
    for (const c of CITIES) if (c.home === 'jp' || c.home === 'cn') owner[c.id] = 'kr';
    const big = { ...s, world: { ...s.world, owner } };
    const u = upkeepOf(big);
    expect(u.units).toBeGreaterThan(upkeepOf(s).units);
    expect(u.occ).toBeGreaterThan(0.03);
    expect(u.total).toBeLessThanOrEqual(UPKEEP.max);
  });
  it('순수입만 쌓임', () => {
    const s = newGame('t', 'kr', 0, { acts: true });
    const a = advance(s, 60e3);
    const got = a.nations.kr.treasury + (a.nations.kr.def ?? 0) - s.nations.kr.treasury - (s.nations.kr.def ?? 0);
    const gross = (budgetPerDay(s, 'kr') * 60e3) / 3600e3;
    expect(got).toBeLessThan(gross);
    expect(got).toBeGreaterThan(gross * 0.96);
  });
  it('내정 비용: 커진 몫의 20%만 따라감(3배 → 1.4배, 최대 5배)', () => {
    expect(costGrow(1)).toBe(1);
    expect(costGrow(3)).toBeCloseTo(1.4);
    expect(costGrow(100)).toBe(5);
    const s = newGame('t', 'kr', 0, { acts: true });
    expect(priceBase(s)).toBeGreaterThan(0);
  });
});
