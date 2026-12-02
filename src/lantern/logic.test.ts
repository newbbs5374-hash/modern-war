// 등불 원정대 균형 시험: 자동 전투로 끝까지 돌려 봄
import { describe, expect, it } from 'vitest';
import { applyResult, newSave, Run, type Save } from './logic';
import type { HeroId } from './data';

function play(hero: HeroId, save: Save, seed: number) {
  const r = new Run(hero, save, seed);
  r.setAuto(true);
  const idle = { mx: 0, mz: 0, attack: false, dodge: false, s1: false, s2: false };
  for (let i = 0; i < 60 * 60 * 25 && (r.phase === 'fight' || r.phase === 'choose'); i++) {
    if (r.phase === 'choose') r.choose(r.autoChoice());
    else r.step(1 / 60, idle);
  }
  return r;
}

describe('등불 원정대', () => {
  it('자동 전투(강화 0): 앞쪽 층은 깨고 보스 전에 막히는 일이 많음', () => {
    const floors: number[] = [];
    let wins = 0;
    for (let s = 1; s <= 12; s++) {
      const save = newSave();
      save.bestCleared = 5;
      const r = play('knight', save, s);
      floors.push(r.floor);
      if (r.phase === 'won') wins++;
    }
    console.log('기사 강화0 도달 층', floors.join(','), '승리', wins);
    expect(Math.min(...floors)).toBeGreaterThanOrEqual(2);
    expect(wins).toBeLessThan(12);
  });

  it('자동 전투(강화 많이): 대부분 이김', () => {
    for (const hero of ['knight', 'mage'] as HeroId[]) {
      let wins = 0;
      const fl: number[] = [];
      for (let s = 1; s <= 10; s++) {
        const save = newSave();
        save.bestCleared = 5;
        save.up = { hp: 6, atk: 6, heal: 4 };
        const r = play(hero, save, 100 + s);
        fl.push(r.floor);
        if (r.phase === 'won') wins++;
      }
      console.log(hero, '강화6 도달 층', fl.join(','), '승리', wins);
      expect(wins).toBeGreaterThanOrEqual(4);
    }
  });

  it('보상: 자동은 70%, 직접 보너스는 최대 50%, 처음 가는 층은 자동 불가', () => {
    const save = newSave();
    const r = new Run('knight', save, 7);
    expect(r.setAuto(true)).not.toBeNull(); // 아직 깬 층 없음
    r.manual = 100;
    r.bonus = 0.5;
    r.autoShards = 70;
    r.chest = 50;
    const res = r.result();
    expect(res.total).toBe(150 + 70 + 50);
    applyResult(save, res);
    expect(save.shards).toBe(270);
  });

  it('직접 vs 자동: 같은 판에서 직접(보너스 포함)이 더 많이 받음', () => {
    const save = newSave();
    save.bestCleared = 5;
    save.up = { hp: 6, atk: 6, heal: 4 };
    const a = play('knight', { ...save }, 55).result();
    // 같은 조각을 직접 모았다고 치면: 자동분/0.7 × (1+평균 보너스 0.2)
    const manualEquivalent = (a.auto / 0.7) * 1.2;
    console.log('자동 결과', a.total, '직접이었다면 약', Math.round(manualEquivalent));
    expect(manualEquivalent).toBeGreaterThan(a.total);
  });
});
