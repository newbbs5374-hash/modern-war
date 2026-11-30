import { describe, expect, it } from 'vitest';
import { newGame } from './state';
import { FAMILIES, ORIGINS, originFits, originOpen } from './origin';
import { COUNTRIES } from '../data/world';
import { STAT_IDS } from '../data/officers';
import { approvalOf, fieldScore } from './approval';
import { researchRate } from './civ';

describe('지도자 직업 36가지', () => {
  it('36가지(9계열 × 4), 스탯 합은 72 그대로, 처음엔 22가지가 열림', () => {
    expect(ORIGINS.length).toBe(36);
    expect(FAMILIES.length).toBe(9);
    for (const f of FAMILIES) expect(f.jobs.length).toBe(4);
    expect(new Set(FAMILIES.flatMap((f) => f.jobs)).size).toBe(36);
    for (const c of COUNTRIES) expect(ORIGINS.filter((o) => originFits(o, c.id)).length).toBeGreaterThanOrEqual(3);
    for (const o of ORIGINS) {
      const s = newGame('t', 'kr', 0, { seed: 1, origin: o.id });
      expect(STAT_IDS.reduce((a, id) => a + s.officer.stats[id], 0)).toBe(72);
      expect(s.player.origin).toBe(o.id);
    }
    expect(ORIGINS.filter((o) => originOpen(o, [])).length).toBe(22);
    expect(ORIGINS.filter((o) => originOpen(o, [{ kind: '정복 승리' }, { kind: '연합 승리' }, { kind: '평화 승리' }])).length).toBe(33);
    expect(ORIGINS.filter((o) => originOpen(o, ['정복 승리', '연합 승리', '평화 승리', '과학 승리', '문화 승리', '세계 영향력 승리'].map((kind) => ({ kind })))).length).toBe(36);
  });
  it('출신이 출발점과 효과를 바꿈', () => {
    const base = newGame('t', 'kr', 0, { seed: 2 });
    const athlete = newGame('t', 'kr', 0, { seed: 2, origin: 'athlete' });
    expect(approvalOf(athlete)).toBeGreaterThan(approvalOf(base));
    expect(athlete.officer.trust).toBeLessThan(base.officer.trust);
    const econ = newGame('t', 'kr', 0, { seed: 2, origin: 'econ' });
    expect(fieldScore(econ, 'economy')).toBeGreaterThan(fieldScore(base, 'economy'));
    const sci = newGame('t', 'kr', 0, { seed: 2, origin: 'scientist' });
    expect(researchRate(sci)).toBeGreaterThan(researchRate(base));
    const chaebol = newGame('t', 'kr', 0, { seed: 2, origin: 'chaebol' });
    expect(chaebol.nations.kr.treasury).toBeCloseTo(base.nations.kr.treasury * 1.5);
  });
});
