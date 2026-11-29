// 11-29 경제 위기 경보판
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import * as R from './econRisk';
import { polityOf } from './polity';

const H = 3600e3;
const rich = (s: GameState): GameState => ({ ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e12 } } });

describe('경제 위기(11-29)', { timeout: 60000 }, () => {
  it('조치 18개·위기 6종, 처음 4일은 위기가 안 터짐', () => {
    expect(R.ACTS).toHaveLength(18);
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
});
