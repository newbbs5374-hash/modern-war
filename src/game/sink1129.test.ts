// 11-29 고과금 밸런스: 루비 쓰는 곳(대전투 4번 1.5배 · 여론전 · 긴급 돌봄 · 경제 조치 대기 없애기)
import { describe, expect, it } from 'vitest';
import { newGame } from './state';
import { goalsOf, rubyOf } from './goals';
import { grandExtraRuby } from './balance';
import { buyCb, canBuyCb, cbBuyPrice, ladderOf, CB_BUY_MAX } from './ladder';
import * as L from './landAdmin';
import * as R from './econRisk';

const withRuby = <T extends ReturnType<typeof newGame>>(s: T, r: number) => ({ ...s, goals: { ...goalsOf(s), ruby: r } });

describe('루비 쓰는 곳(11-29)', { timeout: 60000 }, () => {
  it('대전투 추가는 살 때마다 1.5배', () => {
    expect([0, 1, 2, 3].map(grandExtraRuby)).toEqual([60, 90, 135, 203]);
  });
  it('여론전: 명분 +15, 하루 3번, 1.5배', () => {
    let s = withRuby(newGame('t', 'kr', 0, { seed: 3 }), 1000);
    const foe = 'jp';
    expect(canBuyCb(s, foe)).toBeNull();
    for (let i = 0; i < CB_BUY_MAX; i++) s = buyCb(s, foe).state;
    expect(ladderOf(s).cb[foe]).toBe(45);
    expect(rubyOf(s)).toBe(1000 - cbBuyPrice(0) - cbBuyPrice(1) - cbBuyPrice(2));
    expect(canBuyCb(s, foe)).toContain('오늘');
  });
  it('국토관리부 긴급 돌봄 · 경제 조치 대기 없애기', () => {
    let s = withRuby(newGame('t', 'kr', 0, { seed: 4 }), 500);
    s = { ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e12 } } };
    s = L.found(s);
    expect(L.canRush(s)).toBeNull();
    s = L.rush(s);
    expect(L.rushToday(s)).toBe(1);
    expect(rubyOf(s)).toBe(480);
    expect(R.canRush(s, 'price')).toBeTruthy();
    s = R.doAct(s, 'price');
    expect(R.canAct(s, 'price')).toBeTruthy();
    s = R.rushAct(s, 'price');
    expect(R.canAct(s, 'price')).toBeNull();
    expect(rubyOf(s)).toBe(455);
  });
});
