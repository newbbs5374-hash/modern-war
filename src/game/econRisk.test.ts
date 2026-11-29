// 11-29 경제 위기 경보판
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import * as R from './econRisk';
import { polityOf } from './polity';

const H = 3600e3;
const rich = (s: GameState): GameState => ({ ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e12 } } });

describe('경제 위기(11-29)', { timeout: 60000 }, () => {
  it('조치 28개(회복 10)·위기 6종, 처음 4일은 위기가 안 터짐', () => {
    expect(R.ACTS).toHaveLength(28);
    expect(R.RISK_IDS).toHaveLength(6);
    let s = advance(rich(newGame('t', 'kr', 0, { seed: 2 })), 3 * 24 * H);
    expect(R.riskOf(s).active).toBeNull();
  });
  it('압력이 100이면 위기가 터지고, IMF로 끝낼 수 있다', () => {
    let s = advance(rich(newGame('t', 'kr', 0, { seed: 2 })), 5 * 24 * H);
    s = { ...s, risk: { ...R.riskOf(s), p: { ...R.riskOf(s).p, fx: 100 }, fx: [{ k: 'p_fx', v: 200, untilMs: s.worldMs + 10 * H, why: 't' }], hourMs: 0 } };
    s = R.riskTick(s);
    expect(R.riskOf(s).active?.kind).toBe('fx');
    expect(R.canImf(s)).toBeNull();
    s = R.askImf(s);
    s = advance(s, 2 * H);
    expect(R.riskOf(s).active).toBeNull();
    expect(R.riskOf(s).imfUntil).toBeGreaterThan(s.worldMs);
  });
  it('조치: 비축유는 물가를 내리고 다시 쓰려면 기다림', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 3 }));
    s = advance(s, H);
    s = { ...s, economy: { ...s.economy, stock: { ...s.economy.stock, 석유: 100 } } };
    const c0 = polityOf(s).econ.cpi;
    s = R.doAct(s, 'oil');
    expect(polityOf(s).econ.cpi).toBeLessThan(c0);
    expect(s.economy.stock.석유).toBe(80);
    expect(R.canAct(s, 'oil')).not.toBeNull();
  });
  it('비상경제회의 3단계', () => {
    let s = advance(rich(newGame('t', 'kr', 0, { seed: 4 })), 2 * H);
    s = { ...s, risk: { ...R.riskOf(s), p: { ...R.riskOf(s).p, bank: 70 } } };
    expect(R.canCouncil(s)).toBeNull();
    s = R.openCouncil(s);
    s = R.councilCause(s, 'bank');
    expect(R.riskOf(s).council?.right).toBe(true);
    const p0 = R.riskOf(s).p.bank;
    s = R.councilPlan(s, 'boost');
    expect(R.riskOf(s).p.bank).toBeLessThan(p0);
    s = R.councilTalk(s, 'calm');
    expect(R.riskOf(s).council?.stage).toBe(4);
  });

  it('회복 조치·긴급 재정은 터진 위기를 빨리 끝내고, 평소엔 압력을 낮춘다', () => {
    let s = advance(rich(newGame('t', 'kr', 0, { seed: 5 })), 5 * 24 * H);
    expect(R.canAct(s, 'bailout')).toContain('위기');
    const p0 = { ...R.riskOf(s).p, cpi: 50 };
    s = { ...s, risk: { ...R.riskOf(s), p: p0 } };
    expect(R.canFund(s, 2)).toBeNull();
    s = R.fund(s, 2);
    expect(R.riskOf(s).p.cpi).toBeLessThan(50);
    expect(R.fundToday(s)).toBe(1);
    // 위기를 터뜨림
    s = { ...s, risk: { ...R.riskOf(s), p: { ...R.riskOf(s).p, bank: 100 }, fx: [{ k: 'p_bank', v: 200, untilMs: s.worldMs + 10 * H, why: 't' }], hourMs: 0 } };
    s = R.riskTick(s);
    expect(R.riskOf(s).active?.kind).toBe('bank');
    const end0 = R.riskOf(s).active!.untilMs;
    expect(R.canAct(s, 'buyhouse')).toContain('집값');
    expect(R.canAct(s, 'bailout')).toBeNull();
    s = R.doAct(s, 'bailout');
    const end1 = R.riskOf(s).active!.untilMs;
    expect(end1).toBeLessThanOrEqual(end0 - 24 * H);
    const c = R.fundCost(s, 4);
    expect(c).toBeGreaterThan(0);
    s = R.fund(s, 4);
    expect(R.riskOf(s).active!.untilMs).toBeLessThan(end1);
    // 같은 날 다시 쓰면 1.5배
    expect(R.fundCost(s, 1)).toBeGreaterThan(R.fundCost({ ...s, risk: { ...R.riskOf(s), fund: undefined } }, 1));
  });

  it('경기 과열로 터진 금융위기도 긴급 재정·가속권·IMF로 줄인다', async () => {
    const { forceBoost, boostLeft } = await import('./boost');
    const { withPolity } = await import('./polity');
    let s = advance(rich(newGame('t', 'kr', 0, { seed: 6 })), 5 * 24 * H);
    s = withPolity(s, { econ: { ...polityOf(s).econ, crisis: { kind: 'bank', untilMs: s.worldMs + 36 * H } } });
    expect(R.riskLevel(s).stage).toBeLessThan(4);
    expect(R.crisisNow(s)?.kind).toBe('bank');
    expect(R.canFund(s, 1)).toBeNull();
    s = R.fund(s, 1);
    expect(polityOf(s).econ.crisis!.untilMs).toBe(s.worldMs + 24 * H);
    expect(R.canAct(s, 'bailout')).toBeNull();
    expect(boostLeft(s, { kind: 'econCrisis' })).toBe(24 * H);
    s = { ...s, officer: { ...s.officer, boosts: 10 } };
    s = forceBoost(s, { kind: 'econCrisis' }, 4);
    expect(boostLeft(s, { kind: 'econCrisis' })).toBe(22 * H);
    s = R.askImf(s);
    expect(R.crisisNow(s)).toBeNull();
    expect(polityOf(s).econ.crisis).toBeNull();
  });
});
