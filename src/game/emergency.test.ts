import { describe, expect, it } from 'vitest';
import { newGame, budgetPerDay, type GameState } from './state';
import { EMERGENCY, buyEmg, canEmg, emgPrice, emgToday, incomeHours, urgentEmg } from './emergency';
import { goalsOf } from './goals';
import { pairKey } from './world';

const rich = (s: GameState, ruby = 5000): GameState => ({ ...s, goals: { ...goalsOf(s), ruby } });
const base = () => rich(newGame('t', 'kr', 0, { acts: true }));

describe('긴급 지원 12종(11-30 2차 수정안 ①)', () => {
  it('12가지, id가 겹치지 않음', () => {
    expect(EMERGENCY).toHaveLength(12);
    expect(new Set(EMERGENCY.map((x) => x.id)).size).toBe(12);
  });
  it('긴급 추경: 하루 수입의 6시간치·1일치·3일치, 살 때마다 1.5배, 하루 3번', () => {
    let s = base();
    const t0 = s.nations.kr.treasury;
    expect(incomeHours(s, 24)).toBe(Math.round(budgetPerDay(s, 'kr') * 24));
    expect(emgPrice(s, 'budget', 0)).toBe(30);
    expect(emgPrice(s, 'budget', 1)).toBe(80);
    expect(emgPrice(s, 'budget', 2)).toBe(200);
    s = buyEmg(s, 'budget', 0);
    expect(s.nations.kr.treasury - t0).toBe(incomeHours(s, 6));
    expect(goalsOf(s).ruby).toBe(5000 - 30);
    expect(emgPrice(s, 'budget', 0)).toBe(45);
    s = buyEmg(buyEmg(s, 'budget', 0), 'budget', 0);
    expect(emgToday(s, 'budget')).toBe(3);
    expect(canEmg(s, 'budget', 0)).toMatch(/3번/);
    // 다음 날이면 다시
    expect(canEmg({ ...s, worldMs: s.worldMs + 24 * 3600e3 }, 'budget', 0)).toBeNull();
  });
  it('루비가 모자라면 못 삼', () => {
    const s = rich(newGame('t', 'kr', 0, { acts: true }), 10);
    expect(canEmg(s, 'budget', 0)).toMatch(/루비/);
    expect(buyEmg(s, 'budget', 0)).toBe(s);
  });
  it('유엔 긴급 중재: 전쟁 중에만, 하루 1번, 마지막 장 금지', () => {
    let s = base();
    expect(canEmg(s, 'mediate')).toBeTruthy();
    const k = pairKey('kr', 'kp');
    s = { ...s, world: { ...s.world, act: 2, pairs: { ...s.world.pairs, [k]: { ...s.world.pairs[k], rel: '전쟁' } } } };
    expect(canEmg(s, 'mediate')).toBeNull();
    expect(canEmg({ ...s, world: { ...s.world, act: 4 } }, 'mediate')).toMatch(/마지막 장/);
    const a = buyEmg(s, 'mediate');
    expect(a.world.pairs[k].rel).toBe('휴전');
    const again = { ...a, world: { ...a.world, pairs: { ...a.world.pairs, [k]: { ...a.world.pairs[k], rel: '전쟁' as const } } } };
    expect(canEmg(again, 'mediate')).toMatch(/1번/);
  });
  it('긴급 구호: 민심 35 아래 도시가 있을 때, 낮은 3곳 +20', () => {
    let s = base();
    const ids = Object.keys(s.world.owner).filter((id) => s.world.owner[id] === 'kr').slice(0, 2);
    expect(canEmg(s, 'relief')).toBeTruthy();
    const cities = { ...s.civ!.cities, [ids[0]]: { loyalty: 20, pop: 1, grow: 0, districts: [] } };
    s = { ...s, civ: { ...s.civ!, cities } };
    expect(urgentEmg(s).some((u) => u.it.id === 'relief')).toBe(true);
    const a = buyEmg(s, 'relief');
    expect(a.civ!.cities[ids[0]].loyalty).toBe(40);
  });
  it('긴급 수리: 잃은 부대를 6시간 안에 되살림', () => {
    let s = base();
    expect(canEmg(s, 'repair')).toBeTruthy();
    s = { ...s, economy: { ...s.economy, army: { 전차: 1 }, lastLoss: { units: { 전차: 2 }, atMs: s.worldMs } } };
    const a = buyEmg(s, 'repair');
    expect(a.economy.army['전차']).toBe(3);
    expect(canEmg({ ...s, worldMs: s.worldMs + 7 * 3600e3 }, 'repair')).toBeTruthy();
  });
  it('묶음은 주 1번', () => {
    const s = buyEmg(base(), 'pack');
    expect(goalsOf(s).ruby).toBe(5000 - 150);
    expect(canEmg({ ...s, worldMs: s.worldMs + 24 * 3600e3 }, 'pack')).toMatch(/이번 주/);
    expect(canEmg({ ...s, worldMs: s.worldMs + 7 * 24 * 3600e3 }, 'pack')).toBeNull();
  });
  it('모든 지원: 못 쓸 때 사도 상태가 그대로, 쓸 수 있으면 오류 없이 적용', () => {
    const s = base();
    for (const it of EMERGENCY) {
      const why = canEmg(s, it.id);
      const a = buyEmg(s, it.id);
      if (why) expect(a).toBe(s);
      else expect(goalsOf(a).ruby).toBeLessThan(5000);
      expect(typeof it.text(s)).toBe('string');
    }
  });
});
