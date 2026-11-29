import { TEST_MODE } from './balance';
import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from './state';
import { cabinetOf } from './cabinet';
import { cityCiv } from './civ';
import { citiesOf } from './world';
import { ISSUES, TOUR_GAP_MS, canPickEv, canSolve, canTour, payCost, pickEv, solveIssue, startTour, tourOf } from './tour';
import { SURPRISES } from '../data/tourEvents';
import { RESOURCES } from '../data/economy';
import { forceBoost, boostLeft } from './boost';
import { cityMarks, upgradeMark, markLevel } from './civ';

describe('지방 순방', () => {
  const s0 = (() => {
    const s = newGame('t', 'kr', 0, { seed: 5 });
    return { ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e6 } } };
  })();
  const city = citiesOf(s0.world, 'kr')[1];
  it('현안 3곳이 서로 다르게 나온다', () => {
    const s = startTour(s0, city);
    const o = tourOf(s).open!;
    expect(o.issues.length).toBe(3);
    expect(new Set(o.issues.map((x) => x.def)).size).toBe(3);
    expect(canTour(s, city)).not.toBeNull();
  });
  it('다 풀면 민심·인재·하루 쉬기', () => {
    let s = startTour(s0, city);
    const before = cityCiv(s, city).loyalty;
    const people = cabinetOf(s).people.length;
    const money = s.nations.kr.treasury;
    s = solveIssue(s, 0, 'pay');
    expect(s.nations.kr.treasury).toBe(money - payCost(s0));
    expect(canSolve(s, 0, 'talk')).not.toBeNull();
    s = solveIssue(s, 1, 'talk');
    expect(tourOf(s).open).not.toBeNull();
    s = solveIssue(s, 2, 'talk');
    expect(tourOf(s).open).toBeNull();
    expect(tourOf(s).count).toBe(1);
    expect(cityCiv(s, city).loyalty).toBeGreaterThanOrEqual(Math.min(100, before + 1));
    const cab = cabinetOf(s);
    expect(cab.people.length).toBe(people + 1);
    expect(cab.people.at(-1)!.home).toBe(city);
    // 시험판(TEST_MODE.freeTour)은 바로 다시, 본 서비스는 하루 한 번
    expect(canTour(s, city)).toBeNull();
    TEST_MODE.freeTour = false;
    expect(canTour(s, city)).toBe('순방은 하루에 한 번이에요');
    TEST_MODE.freeTour = true;
    expect(canTour({ ...s, worldMs: s.worldMs + TOUR_GAP_MS }, city)).toBeNull();
  });
  it('남의 도시는 못 간다', () => {
    const other = citiesOf(s0.world, 'jp')[0];
    expect(canTour(s0, other)).not.toBeNull();
  });
  it('현안 40가지·돌발 30가지, 돌발은 순방마다 2개', () => {
    expect(new Set(ISSUES.map((x) => x.id)).size).toBe(40);
    expect(new Set(SURPRISES.map((x) => x.id)).size).toBe(30);
    for (const d of SURPRISES) for (const o of d.opts) for (const r of [o.give, o.fail ?? {}]) for (const k of Object.keys(r.res ?? {})) expect(RESOURCES).toContain(k);
    const s = startTour(s0, city);
    expect(tourOf(s).open!.evs!.length).toBe(2);
  });
  it('돌발 이벤트를 고르면 보상이 들어오고 다시는 못 고름', () => {
    let s = startTour(s0, city);
    const before = { ruby: s.goals?.ruby ?? 0, boosts: s.officer.boosts ?? 0, money: s.nations.kr.treasury, loy: cityCiv(s, city).loyalty };
    s = pickEv(s, 0, 0);
    const e = tourOf(s).open!.evs![0];
    expect(e.done).toBe(0);
    expect(canPickEv(s, 0, 1)).not.toBeNull();
    const after = { ruby: s.goals?.ruby ?? 0, boosts: s.officer.boosts ?? 0, money: s.nations.kr.treasury, loy: cityCiv(s, city).loyalty };
    expect(JSON.stringify(after) !== JSON.stringify(before) || e.ok === false || Object.keys(SURPRISES.find((x) => x.id === e.def)!.opts[0].give).length === 0).toBe(true);
  });
});

describe('도시 고유 시설 발전 가속(11-29)', () => {
  it('향일암 같은 시설 공사를 가속권으로 줄인다', () => {
    const s = newGame('t', 'kr', 0, { seed: 5 });
    let g: GameState = { ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e9 } }, economy: { ...s.economy, stock: { ...s.economy.stock, 강철: 999 } }, officer: { ...s.officer, boosts: 50 } };
    const cityId = citiesOf(g.world, 'kr').find((c) => cityMarks(c).some((m) => !m.home && markLevel(g, c, m.id) < 5))!;
    const mk = cityMarks(cityId).find((m) => !m.home && markLevel(g, cityId, m.id) < 5)!;
    const lv = markLevel(g, cityId, mk.id);
    g = upgradeMark(g, cityId, mk.id);
    const t = { kind: 'mark' as const, city: cityId, id: mk.id };
    expect(boostLeft(g, t)).toBeGreaterThan(0);
    g = forceBoost(g, t, 99);
    expect(boostLeft(g, t)).toBe(0);
    expect(markLevel(g, cityId, mk.id)).toBe(lv + 1);
    expect(g.officer.boosts).toBeLessThan(50);
  });
});
