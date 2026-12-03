import { describe, expect, test } from 'vitest';
import {
  attack, buildOptions, canFound, cityAt, declareWar, endTurn, forecast, foundCity, load, moveUnit, newGame, promote, promoChoices, promoReady,
  reachable, save, setResearch, techPath, unitAt, upgrade, canUpgrade, neighbors, isLandPass, type Game, type Unit,
} from './logic';

function setup(seed = 11): Game { return newGame({ seed, nation: 'korea', size: 'small', diff: 'normal' }); }
function place(g: Game, type: string, owner: number, tile: number): Unit {
  const u: Unit = { id: g.nextId++, type, owner, tile, hp: 100, moves: 2, xp: 0, promos: [], acted: false, moved: false, fort: false, cd: 0, boost: 0 };
  g.units.push(u); return u;
}
// 서로 붙은 평지 두 칸 찾기
function flatPair(g: Game): [number, number] {
  for (const t of g.tiles) if ((t.t === 'grass' || t.t === 'plains') && !unitAt(g, t.i) && t.owner < 0) {
    const n = neighbors(g, t.i).find(x => (g.tiles[x].t === 'grass' || g.tiles[x].t === 'plains') && !unitAt(g, x) && g.tiles[x].owner < 0);
    if (n !== undefined) return [t.i, n];
  }
  throw new Error('no pair');
}

describe('천년 전선 규칙', () => {
  test('새 게임: 나라마다 개척자와 전사', () => {
    const g = setup();
    expect(g.players.length).toBe(3);
    for (const p of g.players) { expect(g.units.filter(u => u.owner === p.id && u.type === 'settler').length).toBe(1); expect(g.units.some(u => u.owner === p.id && u.type === 'warrior')).toBe(true); }
    expect(g.players[0].human).toBe(true);
  });
  test('도시 세우기와 이동', () => {
    const g = setup(); const s = g.units.find(u => u.owner === 0 && u.type === 'settler')!;
    expect(canFound(g, s)).toBe(true);
    const c = foundCity(g, s)!; expect(c.capital).toBe(true); expect(cityAt(g, c.tile)).toBe(c);
    expect(g.tiles.filter(t => t.city === c.id).length).toBeGreaterThan(1);
    const w = g.units.find(u => u.owner === 0 && u.type === 'warrior')!;
    const r = reachable(g, w); const dest = [...r.cost.keys()][0];
    expect(moveUnit(g, w, dest)).toBe(true); expect(w.tile).toBe(dest);
  });
  test('같은 힘이면 피해 약 30, 원거리는 반격 없음', () => {
    const g = setup(); const [a, b] = flatPair(g);
    const w1 = place(g, 'warrior', 0, a), w2 = place(g, 'warrior', 1, b);
    expect(forecast(g, w1, b)).not.toBeNull();
    declareWar(g, 0, 1);
    const f = forecast(g, w1, b)!; expect(f.dmgD).toBeGreaterThanOrEqual(26); expect(f.dmgD).toBeLessThanOrEqual(34); expect(f.dmgA).toBeGreaterThan(0);
    expect(attack(g, w1, b)).toBe(true); expect(w2.hp).toBeLessThan(100); expect(w1.hp).toBeLessThan(100); expect(w1.xp).toBeGreaterThan(0);
    const g2 = setup(); const [c, d] = flatPair(g2); const ar = place(g2, 'archer', 0, c); place(g2, 'warrior', 1, d); declareWar(g2, 0, 1);
    const f2 = forecast(g2, ar, d)!; expect(f2.ranged).toBe(true); expect(f2.dmgA).toBe(0);
  });
  test('전쟁 아니면 공격 못 함', () => {
    const g = setup(); const [a, b] = flatPair(g); const w1 = place(g, 'warrior', 0, a); place(g, 'warrior', 1, b);
    expect(attack(g, w1, b)).toBe(false);
  });
  test('진급과 업그레이드', () => {
    const g = setup(); const [a] = flatPair(g); const w = place(g, 'warrior', 0, a); w.xp = 16;
    expect(promoReady(w)).toBe(true); const ch = promoChoices(w); expect(ch.length).toBe(2);
    expect(promote(g, w, ch[0].id)).toBe(true); expect(w.promos.length).toBe(1); expect(promoReady(w)).toBe(false);
    g.players[0].techs.push('mining', 'bronze', 'iron'); g.players[0].gold = 500; g.tiles[a].owner = 0;
    expect(canUpgrade(g, w)).toBe(true); expect(upgrade(g, w)).toBe(true); expect(w.type).toBe('swordsman'); expect(w.promos.length).toBe(1);
  });
  test('기술 길: 목표까지 앞선 기술부터', () => {
    const g = setup(); const p = g.players[0]; const path = techPath(p, 'iron');
    expect(path).toEqual(['mining', 'bronze', 'iron']); setResearch(p, 'iron'); expect(p.research).toBe('mining');
  });
  test('도시 점령', () => {
    const g = setup(); const s = g.units.find(u => u.owner === 1 && u.type === 'settler')!; const c = foundCity(g, s)!;
    const at = neighbors(g, c.tile).find(x => isLandPass(g, x) && !unitAt(g, x))!; const sw = place(g, 'swordsman', 0, at); sw.promos = ['m1a', 'm2b'];
    declareWar(g, 0, 1); c.hp = 5;
    expect(attack(g, sw, c.tile)).toBe(true); expect(c.owner).toBe(0); expect(sw.tile).toBe(c.tile);
  });
  test('저장 후 불러오기', () => {
    const g = setup(); endTurn(g); const s = save(g); const h = load(s);
    expect(h.turn).toBe(g.turn); expect(h.units.length).toBe(g.units.length); expect(h.tiles[5].t).toBe(g.tiles[5].t);
  });
  test('도시에서 만들 수 있는 것', () => {
    const g = setup(); const s = g.units.find(u => u.owner === 0 && u.type === 'settler')!; const c = foundCity(g, s)!;
    const o = buildOptions(g, c); expect(o).toContain('warrior'); expect(o).not.toContain('tank');
    g.players[0].techs.push('pottery'); expect(buildOptions(g, c)).toContain('b:granary');
  });
  test('컴퓨터끼리 한 판: 오류 없이 승부가 남', () => {
    for (const seed of [3, 8]) {
      const g = newGame({ seed, nation: 'rome', size: 'small', diff: 'normal', allAI: true });
      while (!g.winner && g.turn < 400) { endTurn(g); g.events = []; }
      expect(g.winner).not.toBeNull();
      expect(g.turn).toBeLessThanOrEqual(g.maxTurn + 1);
      expect(g.cities.length).toBeGreaterThanOrEqual(4);
    }
  });
});
