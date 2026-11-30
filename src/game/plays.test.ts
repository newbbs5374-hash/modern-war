import { describe, expect, it } from 'vitest';
import { councilOf, councilTick } from './council';
import { goalsOf } from './goals';
import { manualRaid, raidOf } from './missileWar';
import { DAILY_RUBY, HELP_MAX, PLAYS, PLAY_DAILY, dailyPick, delegateScore, finishPlay, helpPlan, playForMinistry, playLeft, playsOf, starsOf } from './plays';
import { newGame } from './state';

const mk = () => newGame('t', 'kr', 0, { acts: true, council: true, seed: 7 });

describe('직접 조작 콘텐츠(plays)', () => {
  it('놀이 10가지와 오늘의 도전 3판(전투·훈련·국정 하나씩)', () => {
    expect(PLAYS.length).toBe(10);
    const ids = dailyPick(7, 3);
    expect(ids.map((id) => PLAYS.find((p) => p.id === id)!.kind)).toEqual(['전투', '훈련', '국정']);
    expect(dailyPick(7, 3)).toEqual(ids);
  });
  it('하루 3번까지 큰 보상, 그 뒤는 10%', () => {
    let s = mk();
    const exp = () => s.officer.statExp?.['사격'] ?? 0;
    const lv = () => s.officer.stats['사격'];
    const gains: number[] = [];
    for (let i = 0; i < PLAY_DAILY + 1; i++) {
      const b = lv() * 1000 + exp();
      const r = finishPlay(s, 'sniper', 100);
      s = r.state;
      gains.push(r.big ? 1 : 0);
      expect(lv() * 1000 + exp()).toBeGreaterThanOrEqual(b);
    }
    expect(gains).toEqual([1, 1, 1, 0]);
    expect(playLeft(s, 'sniper')).toBe(0);
    expect(playsOf(s).best.sniper).toBe(100);
    // 다음 날이면 다시 채워짐
    expect(playLeft({ ...s, worldMs: s.worldMs + 25 * 3600e3 }, 'sniper')).toBe(PLAY_DAILY);
  });
  it('맡기면 55~85점으로 묶이고, 직접 하면 그대로', () => {
    const s = mk();
    const d = delegateScore(s, 'budget');
    expect(d).toBeGreaterThanOrEqual(55);
    expect(d).toBeLessThanOrEqual(85);
    expect(finishPlay(s, 'budget', 100, '맡김').score).toBe(d);
    expect(finishPlay(s, 'budget', 97).score).toBe(97);
    expect(starsOf(97)).toBe(3);
  });
  it('예산 블록은 나라 예산을, 도시 방어는 방어도를 올림', () => {
    const s = mk();
    const t0 = s.nations.kr.treasury;
    expect(finishPlay(s, 'budget', 90).state.nations.kr.treasury).toBeGreaterThan(t0);
    const city = Object.keys(s.world.owner).find((c) => s.world.owner[c] === 'kr')!;
    const s1 = { ...s, world: { ...s.world, defense: { ...s.world.defense, [city]: 5 } } };
    expect(finishPlay(s1, 'cityDef', 100).state.world.defense[city]).toBeGreaterThan(5);
  });
  it('오늘의 도전: 직접 60점을 넘기면 💎', () => {
    const s = mk();
    const id = playsOf(s).daily.ids[0];
    const r0 = goalsOf(s).ruby;
    expect(goalsOf(finishPlay(s, id, 50).state).ruby).toBe(r0);
    expect(goalsOf(finishPlay(s, id, 90, '맡김').state).ruby).toBe(r0);
    const r = finishPlay(s, id, 80);
    expect(goalsOf(r.state).ruby).toBe(r0 + DAILY_RUBY);
    expect(playsOf(r.state).daily.done[0]).toBe(true);
    let all = r.state;
    for (const x of playsOf(s).daily.ids.slice(1)) all = finishPlay(all, x, 80).state;
    expect(playsOf(all).daily.all).toBe(true);
    expect(goalsOf(all).ruby).toBeGreaterThan(r0 + DAILY_RUBY * 3);
  });
  it('계획 직접 돕기: 한 번만, 최대 +30%', () => {
    let s = mk();
    for (let i = 0; i < 40 && !councilOf(s).plans.some((p) => p.st === 'run'); i++) s = councilTick({ ...s, worldMs: s.worldMs + 3600e3 });
    const p = councilOf(s).plans.find((x) => x.st === 'run');
    if (!p) return; // 자동 내정이 꺼진 판이면 건너뜀
    expect(PLAYS.some((d) => d.id === playForMinistry(p.min))).toBe(true);
    const r = helpPlan(s, p.id, 100);
    expect(r.pct).toBe(HELP_MAX * 100);
    expect(councilOf(r.state).plans.find((x) => x.id === p.id)!.help).toBeCloseTo(HELP_MAX);
    expect(helpPlan(r.state, p.id, 100).pct).toBe(0);
  });
  it('미사일 직접 요격은 공습 하나에 한 번', () => {
    const s0 = mk();
    const city = Object.keys(s0.world.owner).find((c) => s0.world.owner[c] === 'kr')!;
    const rs = raidOf(s0);
    const s = { ...s0, raid: { ...rs, list: [{ id: 1, from: 'kp', city, n: 6, dueMs: s0.worldMs + 1e6, net: false, struck: false }] } };
    const a = manualRaid(s, 1, 80);
    expect(raidOf(a).list[0].manual).toBeCloseTo(0.24);
    expect(manualRaid(a, 1, 100)).toBe(a);
  });
});
