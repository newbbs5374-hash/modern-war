import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import { POOL_MAX, POOL_STAY_MS, REFRESH_RUBY, SCOUT, SCOUT_PITY, cabinetOf, canScout, migratePool, originsFor, refreshPool, scoutInfo } from './cabinet';
import { GRADE_ORDER, PERSON_ORIGINS } from '../data/cabinet';
import { neededSpec, recommend } from './recommend';

const withRuby = (s: GameState, n = 1000): GameState => ({ ...s, goals: { ...s.goals!, ruby: n } });
const pool = (s: GameState) => cabinetOf(s).people.filter((p) => p.group === '인재');
const newest = (s: GameState) => pool(s).reduce((a, b) => (b.id > a.id ? b : a));

describe('인재 초빙(11-29: 💎30, 하루 10번, 7번째 영웅 확정)', () => {
  it('성향·분야를 고르면 그 조건의 우수 이상 한 명이 명단에 옴', () => {
    const s = withRuby(newGame('t', 'kr', 0, { seed: 11 }));
    const s2 = refreshPool(s, { faction: '군부파', spec: '육군통' });
    const p = newest(s2);
    expect(pool(s2).length).toBeLessThanOrEqual(POOL_MAX);
    expect(p.faction).toBe('군부파');
    expect(p.spec).toBe('육군통');
    expect(PERSON_ORIGINS[p.origin].spec).toContain('육군통');
    expect(GRADE_ORDER.indexOf(p.grade)).toBeGreaterThanOrEqual(1);
    expect(s2.goals!.ruby).toBe(1000 - REFRESH_RUBY);
    expect(REFRESH_RUBY).toBe(30);
  });
  it('안 맞는 짝은 분야 쪽 출신으로', () => {
    expect(originsFor({ faction: '경제파', spec: '해군통' }).every((o) => PERSON_ORIGINS[o].spec.includes('해군통'))).toBe(true);
    const s = withRuby(newGame('t', 'kr', 0, { seed: 12 }));
    const p = newest(refreshPool(s, { faction: '경제파', spec: '해군통' }));
    expect(p.faction === '경제파' && p.spec === '해군통').toBe(true);
  });
  it('7번째마다 영웅 이상, 루비 모자라면 안 됨', () => {
    let s = withRuby(newGame('t', 'kr', 0, { seed: 13 }), 10000);
    for (let i = 1; i <= SCOUT_PITY * 2; i++) {
      s = refreshPool(s);
      if (i % SCOUT_PITY === 0) expect(GRADE_ORDER.indexOf(newest(s).grade)).toBeGreaterThanOrEqual(2);
    }
    expect(scoutInfo(s).today).toBe(SCOUT_PITY * 2);
    const poor = withRuby(s, REFRESH_RUBY - 1);
    expect(refreshPool(poor, { spec: '외교통' })).toBe(poor);
  });
  it('시험판은 횟수 제한 없음, 본 서비스는 하루 10번', () => {
    expect(SCOUT.limit).toBeNull();
    expect(SCOUT.live).toBe(10);
    SCOUT.limit = SCOUT.live;
    try {
      let s = withRuby(newGame('t', 'kr', 0, { seed: 15 }), 10000);
      for (let i = 0; i < 10; i++) s = refreshPool(s);
      expect(canScout(s)).toMatch(/10번/);
      s = advance(s, 24 * 3600e3);
      expect(canScout(s)).toBeNull();
    } finally {
      SCOUT.limit = null;
    }
  });
  it('비서 추천 분야는 빈 자리에 필요한 분야 중 하나', () => {
    const s = newGame('t', 'kr', 0, { seed: 14 });
    const rep = recommend(s);
    const sp = neededSpec(rep);
    if (rep.noOne.length) expect(sp).not.toBeNull();
    else expect(sp).toBeNull();
  });
});

describe('인재 명단 줄이기(11-29: 12칸, 3시간에 1명, 72시간 뒤 떠남)', () => {
  it('처음 12명, 하루 지나도 12칸을 넘지 않고, 72시간 지난 후보는 떠남', () => {
    let s = newGame('t', 'kr', 0, { seed: 21 });
    expect(pool(s)).toHaveLength(POOL_MAX);
    const first = new Set(pool(s).map((p) => p.id));
    s = advance(s, 24 * 3600e3);
    expect(pool(s).length).toBeLessThanOrEqual(POOL_MAX);
    s = advance(s, POOL_STAY_MS);
    expect(pool(s).some((p) => first.has(p.id))).toBe(false);
  });
  it('옛 저장 명단 20명은 12명으로, 한꺼번에 떠나지 않음', () => {
    const s = newGame('t', 'kr', 0, { seed: 22 });
    const c = structuredClone(cabinetOf(s));
    c.poolV = undefined;
    const extra = structuredClone(pool(s).slice(0, 8)).map((p, i) => ({ ...p, id: 90000 + i, sinceMs: -1e12 }));
    c.people.push(...extra);
    migratePool(c, 1e12);
    expect(c.people.filter((p) => p.group === '인재')).toHaveLength(POOL_MAX);
    expect(c.people.filter((p) => p.group === '인재').every((p) => p.sinceMs >= 1e12 - 24 * 3600e3)).toBe(true);
  });
});
