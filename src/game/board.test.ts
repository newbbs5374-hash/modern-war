import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../data/world';
import { BOARD_MIN, boardLabel, boardLocked, boardNations, boardOut, outsidePowers } from './board';

describe('판 크기 고르기(11-30 2차 수정안 ④)', () => {
  it('대륙 판: 아시아 9 · 유럽 10 · 아메리카 8 · 중동+아프리카 9', () => {
    expect(boardNations('kr', { kind: 'region' })).toHaveLength(9);
    expect(boardNations('de', { kind: 'region' })).toHaveLength(10);
    expect(boardNations('br', { kind: 'region' })).toHaveLength(8);
    expect(boardNations('tr', { kind: 'region' })).toHaveLength(9);
    expect(boardNations('eg', { kind: 'region' })).toEqual(boardNations('tr', { kind: 'region' }));
  });
  it('바깥 강대국 넣기: 한국이면 미국·러시아가 들어와 11개국', () => {
    expect(outsidePowers('kr')).toEqual(['us', 'ru']);
    const ids = boardNations('kr', { kind: 'region', outside: true });
    expect(ids).toHaveLength(11);
    expect(ids).toContain('us');
    expect(ids).toContain('ru');
  });
  it('강대국 판은 12개국(내 나라가 이미 강대국이면 11)', () => {
    expect(boardNations('ph', { kind: 'powers' })).toHaveLength(12);
    expect(boardNations('kr', { kind: 'powers' })).toHaveLength(11);
    expect(boardNations('ph', { kind: 'powers' })).toContain('ph');
  });
  it('두 대륙 판은 약 20개국', () => {
    expect(boardNations('kr', { kind: 'two', second: 'europe' })).toHaveLength(19);
    expect(boardNations('kr', { kind: 'two' }).length).toBeGreaterThan(15);
  });
  it('전 세계 판은 모두, 관망국 없음', () => {
    expect(boardNations('kr', { kind: 'world' })).toHaveLength(COUNTRIES.length);
    expect(boardOut('kr', { kind: 'world' })).toBeUndefined();
    expect(boardOut('kr', undefined)).toBeUndefined();
  });
  it('직접 고르기: 내 나라와 이웃 2곳은 꼭, 6곳 아래로는 안 내려감', () => {
    expect(boardLocked('kr')).toHaveLength(3);
    const ids = boardNations('kr', { kind: 'custom', ids: ['us'] });
    expect(ids.length).toBe(BOARD_MIN);
    for (const id of boardLocked('kr')) expect(ids).toContain(id);
    expect(ids).toContain('us');
  });
  it('관망국 표와 이름', () => {
    const out = boardOut('kr', { kind: 'region' })!;
    expect(Object.keys(out)).toHaveLength(COUNTRIES.length - 9);
    expect(out.kr).toBeUndefined();
    expect(boardLabel('kr', { kind: 'region', outside: true })).toBe('아시아 판 11개국');
    expect(boardLabel('kr', undefined)).toBe('전 세계 판 36개국');
  });
});

import { advance, newGame } from './state';
import { isAlive, playFront, playNations, relationOf } from './world';
import { victoryProgress, greatPowers } from './victory';
import { influenceAll } from './influence';
import { FRONT } from '../data/cities';
import { neighborsOf } from './acts';

describe('작은 판으로 굴리기', () => {
  const H = 3600e3;
  const s0 = newGame('t', 'kr', 0, { acts: true, council: true, seed: 3, realWorld: true, board: { kind: 'region', outside: true } });
  it('관망국은 처음부터 없는 나라: 살아 있지 않고, 관계는 늘 중립', () => {
    expect(playNations(s0.world)).toHaveLength(11);
    expect(isAlive(s0.world, 'de')).toBe(false);
    expect(isAlive(s0.world, 'jp')).toBe(true);
    expect(relationOf(s0.world, 'ru', 'ua')).toBe('중립');
    expect(s0.world.owner['de-0']).toBe('de');
  });
  it('승리 조건이 판에 맞게 줄어듦', () => {
    const p = victoryProgress(s0);
    expect(p.total).toBe(playFront(s0.world).length);
    expect(p.total).toBeLessThan(FRONT.length);
    expect(greatPowers('kr', s0.world).every((id) => !s0.world.out![id])).toBe(true);
    expect(neighborsOf('kr', s0.world).every((id) => !s0.world.out![id])).toBe(true);
    expect(Object.keys(influenceAll(s0))).toHaveLength(11);
  });
  it('사흘을 굴려도 관망국은 그대로이고 오류가 없다', () => {
    const s1 = advance(s0, 72 * H);
    for (const c of FRONT) if (s0.world.out![c.home]) expect(s1.world.owner[c.id]).toBe(c.home);
    for (const id of Object.keys(s0.world.out!)) {
      expect(s1.nations[id]).toEqual(s0.nations[id]);
      for (const [k, p] of Object.entries(s1.world.pairs)) if (k.split('|').includes(id)) expect(p.rel).toBe('중립');
    }
    expect(s1.world.events.some((e) => e.text.includes('독일'))).toBe(false);
  }, 120000);
  it('가장 작은 판(6개국)도 굴러감', () => {
    const s = newGame('t', 'kr', 0, { acts: true, council: true, seed: 5, board: { kind: 'custom', ids: [] } });
    expect(playNations(s.world)).toHaveLength(6);
    expect(greatPowers('kr', s.world)).toHaveLength(2);
    const s1 = advance(s, 48 * H);
    expect(s1.worldMs).toBe(48 * H);
  }, 120000);
});
