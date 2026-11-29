// 11-29 국토관리부
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import * as L from './landAdmin';
import { cityCiv, civOf } from './civ';
import { myCityIds } from './zones';
import { OCC_KINDS } from './occAdmin';

const H = 3600e3;
const rich = (s: GameState): GameState => ({ ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e12 } }, economy: { ...s.economy, stock: Object.fromEntries(Object.entries(s.economy.stock).map(([k]) => [k, 9999])) as GameState['economy']['stock'] } });

describe('국토관리부(11-29)', { timeout: 60000 }, () => {
  it('세우면 본토 본부가 열리고, 지침대로 도시를 돌본다', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 3 }));
    expect(L.canFound(s)).toBeNull();
    s = L.found(s);
    expect(L.landOf(s).on).toBe(true);
    expect(L.regionOf(s, 'kr').hq).toBe(true);
    const m0 = myCityIds(s).reduce((a, c) => a + Object.keys(civOf(s).cities[c]?.marks ?? {}).length, 0);
    s = L.setPct(s, 40);
    s = advance(s, 30 * H);
    const m1 = myCityIds(s).reduce((a, c) => a + Object.keys(civOf(s).cities[c]?.marks ?? {}).length, 0);
    expect(L.landOf(s).done).toBeGreaterThan(0);
    expect(m1).toBeGreaterThan(m0);
    expect(L.spentToday(s)).toBeLessThanOrEqual(L.dayBudget(s));
  });
  it('민심 지침: 민심 낮은 도시에 배급하면 민심 효과가 붙는다', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 4 }));
    s = L.found(s);
    s = L.setPolicy(s, 'kr', 'loyal');
    const civ = structuredClone(civOf(s));
    const c0 = myCityIds(s)[2];
    civ.cities[c0] = { ...structuredClone(cityCiv(s, c0)), loyalty: 40 };
    s = { ...s, civ };
    s = L.landRound(s);
    const fx = Object.keys(L.landOf(s).fx);
    expect(fx.length).toBeGreaterThan(0);
    expect(L.fxOf(s, fx[0])).toBe(6);
  });
  it('예외: 비싼 일은 올라오고 승인하면 사라진다', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 5 }));
    s = L.found(s);
    s = { ...s, land: { ...L.landOf(s), exc: [{ id: 99, kind: 'loy', region: 'kr', city: myCityIds(s)[0], text: 'x', job: 'ration', cost: 10, atMs: s.worldMs, untilMs: s.worldMs + H }] } };
    s = L.excApprove(s, 99);
    expect(L.landOf(s).exc.length).toBe(0);
    expect(L.fxOf(s, myCityIds(s)[0])).toBe(8);
  });
  it('점령지 관리청 업무 24가지', () => {
    expect(new Set(OCC_KINDS.map((k) => k.id)).size).toBe(24);
  });
});
