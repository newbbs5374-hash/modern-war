import { describe, expect, it } from 'vitest';
import { newGame, budgetPerDay, type GameState } from './state';
import { LATE_WORKS, canLate, doLate, lateCost, lateCount, railMult } from './lateWorks';
import { fundInfluence, fundValue } from './bonds';

const at = (act: number, treasury = 1e9): GameState => {
  const s = newGame('t', 'kr', 0, { acts: true });
  return { ...s, world: { ...s.world, act }, nations: { ...s.nations, kr: { ...s.nations.kr, treasury } } };
};
describe('후반 큰 사업 6개(11-30 2차 수정안 ①)', () => {
  it('6개, 3장부터', () => {
    expect(LATE_WORKS).toHaveLength(6);
    expect(canLate(at(2), 'aid')).toMatch(/3장/);
    expect(canLate(at(3), 'aid')).toBeNull();
  });
  it('값 = 하루 수입 × 며칠치, 할 때마다 1.5배', () => {
    const s = at(3);
    const c0 = lateCost(s, 'expo');
    expect(c0).toBe(Math.round(budgetPerDay(s, 'kr') * 24 * 2));
    const a = doLate(s, 'expo');
    expect(a.nations.kr.treasury).toBe(s.nations.kr.treasury - c0);
    expect(lateCount(a, 'expo')).toBe(1);
    expect(lateCost(a, 'expo') / lateCost(a, 'aid')).toBeGreaterThan(2.9);
  });
  it('모든 사업이 오류 없이 되고, 돈이 모자라면 안 됨', () => {
    for (const w of LATE_WORKS) {
      const a = doLate(at(3), w.id);
      expect(lateCount(a, w.id)).toBe(1);
      expect(canLate(at(3, 10), w.id)).toMatch(/나라 예산/);
    }
  });
  it('대륙 철도: 예산 +1%씩 최대 5번', () => {
    let s = at(4);
    const b0 = budgetPerDay(s, 'kr');
    for (let i = 0; i < 5; i++) s = doLate(s, 'rail');
    expect(railMult(s)).toBeCloseTo(1.05);
    expect(budgetPerDay(s, 'kr') / b0).toBeGreaterThan(1.04);
    expect(canLate(s, 'rail')).toMatch(/5번/);
  });
  it('방산 대량 발주: 쓴 돈의 1.3배가 국방비로', () => {
    const s = at(3);
    const a = doLate(s, 'arms');
    expect((a.nations.kr.def ?? 0) - (s.nations.kr.def ?? 0)).toBe(Math.round(lateCost(s, 'arms') * 1.3));
  });
  it('국부 펀드가 클수록 영향력 덤(하루 수입 10일치면 최대 30)', () => {
    const s = at(3);
    const day = budgetPerDay(s, 'kr') * 24;
    expect(fundInfluence(s)).toBe(0);
    expect(fundInfluence({ ...s, fund: { units: (day * 5.1) / 2500, cost: day * 5 } })).toBe(15);
    expect(fundInfluence({ ...s, fund: { units: (day * 50) / 2500, cost: day * 50 } })).toBe(30);
    expect(fundValue({ ...s, fund: { units: 4, cost: 1 } })).toBe(10000);
  });
});
