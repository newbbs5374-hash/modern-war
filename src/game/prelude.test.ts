// 11-29 성장 5막
import { describe, expect, it } from 'vitest';
import { catchUp, newGame, type GameState } from './state';
import * as P from './prelude';
import { originEff } from './origin';
import { goalsOf } from './goals';
import { cabinetOf } from './cabinet';

const H = 3600e3;
const playAll = (s: GameState, sc = 95) => P.missionsOf(s.prelude!).reduce((x, m) => P.recordMission(x, m.id, sc), s);
const timeUp = (s: GameState): GameState => ({ ...s, prelude: { ...s.prelude!, actEndMs: s.prelude!.nowMs } });

describe('성장 5막(11-29)', () => {
  it('세계는 멈추고 성장 시계만 간다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 4, origin: 'chaebol' }), 0);
    const w0 = s.worldMs;
    s = catchUp(s, 5 * H);
    expect(s.worldMs).toBe(w0);
    expect(s.prelude!.nowMs).toBe(5 * H);
    expect(P.inPrelude(s)).toBe(true);
    expect(s.prelude!.track).toBe('business');
  });

  it('5막을 다 하면 스탯·특성·공약·보상을 받고 취임한다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 5, origin: 'broadcaster' }), 0);
    const st0 = { ...s.officer.stats };
    const ruby0 = goalsOf(s).ruby;
    const ppl0 = cabinetOf(s).people.length;
    expect(P.canNextAct(s.prelude!)).toBe('학교를 고르세요');
    s = P.pickSchool(s, 'elite');
    s = playAll(s);
    expect(P.canNextAct(s.prelude!)).toMatch(/시간/);
    // 가속: 가속권으로 남은 시간 줄이기
    const need = P.boostNeed(s.prelude!);
    s = { ...s, officer: { ...s.officer, boosts: need } };
    s = P.boostPrelude(s, need);
    expect(P.timeLeftMs(s.prelude!)).toBe(0);
    s = P.nextAct(s);
    expect(s.prelude!.act).toBe(2);
    expect(P.missionsOf(s.prelude!).map((m) => m.game)).toContain('headline');
    s = P.nextAct(timeUp(playAll(s)));
    expect(s.prelude!.act).toBe(3);
    s = P.nextAct(timeUp(playAll(s)));
    expect(s.prelude!.vote).toBeGreaterThan(50);
    s = playAll(s);
    s = P.pickCrisis(s, 'go');
    for (const t of s.prelude!.traitOffer!.slice(0, 2)) s = P.toggleTrait(s, t);
    s = P.nextAct(timeUp(s));
    expect(s.prelude!.act).toBe(5);
    for (const id of ['economy', 'welfare', 'clean']) s = P.togglePledge(s, id);
    s = P.nextAct(timeUp(playAll(s)));
    expect(s.prelude!.done).toBe(true);
    expect(P.inPrelude(s)).toBe(false);
    const gained = Object.keys(st0).reduce((a, k) => a + (s.officer.stats[k as keyof typeof st0] - st0[k as keyof typeof st0]), 0);
    expect(gained).toBeGreaterThan(30);
    expect(goalsOf(s).ruby).toBe(ruby0 + 150);
    expect(originEff(s, 'fieldEconomy')).toBeGreaterThan(0);
    expect(originEff(s, 'loyalty')).toBeGreaterThan(0);
    expect(cabinetOf(s).people.length).toBe(ppl0 + 2);
  });

  it('같은 임무를 다시 해도 더 좋은 점수의 차이만 오른다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 6 }), 0);
    s = P.recordMission(s, 'exam', 50);
    expect(s.prelude!.gain.군수).toBe(1);
    s = P.recordMission(s, 'exam', 45);
    expect(s.prelude!.gain.군수).toBe(1);
    s = P.recordMission(s, 'exam', 92);
    expect(s.prelude!.gain.군수).toBe(3);
    expect(s.prelude!.gain.정치).toBe(1);
  });

  it('건너뛰면 보상 없이 바로 취임', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 7 }), 0);
    const r0 = goalsOf(s).ruby;
    s = P.finishPrelude(s, true);
    expect(P.inPrelude(s)).toBe(false);
    expect(goalsOf(s).ruby).toBe(r0);
  });
});
