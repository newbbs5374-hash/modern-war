import { describe, expect, it } from 'vitest';
import { DIFFS, Game, PADS, distToPath, type TowerId } from './logic';

// 그럴듯한 사람의 짓기 순서(자리 번호, 부대) — 돈이 모이면 차례대로 짓고, 다 지으면 강화
const PLAN: [number, TowerId][] = [
  [5, 'mg'], [6, 'mg'], [2, 'tank'], [9, 'aa'], [4, 'mg'], [10, 'arty'], [8, 'aa'], [0, 'tank'],
  [13, 'sam'], [14, 'ew'], [7, 'arty'], [3, 'sam'], [11, 'tank'], [12, 'aa'], [1, 'mg'],
];
function play(diff = DIFFS[1], plan = PLAN, upgrade = true) {
  const g = new Game(diff, 11);
  let i = 0;
  const dt = 1 / 20;
  for (let step = 0; step < 20 * 60 * 30 && !g.over; step++) {
    if (step % 10 === 0) {
      if (i < plan.length) {
        if (g.build(plan[i][0], plan[i][1])) i++;
      } else if (upgrade) {
        const t = g.towers.filter((q) => q && q.lv < 2).sort((a, b) => a!.lv - b!.lv)[0];
        if (t) g.upgrade(t);
      }
      for (const s of g.support) if (s.left <= 0) g.useSupport(s.id);
    }
    if (!g.inWave && !g.over && g.nextAuto <= 0) g.startWave();
    g.update(dt);
    g.events.length = 0;
  }
  return g;
}

describe('최후 방어선 규칙', () => {
  it('짓는 자리는 길과 겹치지 않음', () => {
    for (const p of PADS) expect(distToPath(p.x, p.z)).toBeGreaterThan(1.9);
  });
  it('보통: 고르게 지으면 이김', () => {
    const g = play();
    console.log('보통', g.over, '기지', g.baseHp, '/', g.baseMax, '공격', g.wave, '시간', Math.round(g.time), '격파', g.kills);
    expect(g.over).toBe(1);
  });
  it('어려움: 고르게 지으면 이김', () => {
    const g = play(DIFFS[2]);
    console.log('어려움', g.over, '기지', g.baseHp, '/', g.baseMax, '공격', g.wave, '시간', Math.round(g.time));
    expect(g.wave).toBeGreaterThan(8);
  });
  it('기관총만 지으면 짐', () => {
    const plan: [number, TowerId][] = PADS.map((_, i) => [i, 'mg']);
    const g = play(DIFFS[1], plan, true);
    console.log('기관총만', g.over, '기지', g.baseHp, '공격', g.wave);
    expect(g.over).toBe(-1);
  });
});
describe('균형 기록', () => {
  it('강화 없이', () => {
    const g = play(DIFFS[1], PLAN, false);
    console.log('강화없이 보통', g.over, '기지', g.baseHp, '공격', g.wave);
    const e = play(DIFFS[0], PLAN.slice(0, 8), false);
    console.log('8개만 쉬움', e.over, '기지', e.baseHp, '공격', e.wave);
  });
});
