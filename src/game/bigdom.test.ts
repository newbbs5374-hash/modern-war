// 11-29 내정 확장: 🌟 큰 국정 20개(★10 + 분야마다 2개)
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import * as B from './bigdom';
import { domEff } from './domestic';
import { cabinetOf, recruit } from './cabinet';
import { myCityIds } from './zones';
import { pairKey } from './world';

const H = 3600e3;
const rich = (s: GameState): GameState => ({ ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e12 } } });
const start = (seed: number) => rich(newGame('t', 'kr', 0, { seed }));
const hire = (s: GameState, n: number) => {
  for (const p of cabinetOf(s).people.filter((x) => x.group === '인재' || x.group === '관료' || x.group === '공공').slice(0, n)) s = recruit(s, p.id);
  return s;
};

describe('큰 국정 20개(11-29)', { timeout: 60000 }, () => {
  it('분야마다 4개, ★는 모두 10개', () => {
    for (const f of ['defense', 'diplo', 'society', 'economy', 'culture'] as const) expect(B.bigOfField(f)).toHaveLength(4);
    expect(B.BIG.filter((b) => b.star)).toHaveLength(10);
    expect(new Set(B.BIG.map((b) => b.id)).size).toBe(20);
  });
  it('무기 도입: 국산 개발을 마치면 국방·생산이 영구히 오름', () => {
    let s = start(1);
    const d0 = domEff(s, 'defense');
    s = B.startArms(s, 'home');
    expect(B.bigOf(s).run.arms).toBeDefined();
    s = advance(s, 100 * H);
    expect(B.bigOf(s).done.arms).toContain('차기 전투기');
    expect(domEff(s, 'defense')).toBeGreaterThan(d0);
    expect(B.armsNext(s)).toBe('차기 잠수함');
  });
  it('연합 대훈련: 연합국과만, 72시간 안보 +', () => {
    let s = start(2);
    const ally = B.drillAllies(s)[0];
    if (!ally) {
      const w = structuredClone(s.world);
      w.pairs[pairKey('kr', 'us')].rel = '연합';
      s = { ...s, world: w };
    }
    const a = B.drillAllies(s)[0];
    expect(a).toBeDefined();
    const d0 = domEff(s, 'defense');
    s = B.startDrill(s, a);
    expect(domEff(s, 'defense')).toBeGreaterThan(d0 + 7);
    expect(B.canDrill(s, a)).not.toBeNull();
    s = advance(s, 73 * H);
    expect(B.bigOf(s).effs.some((e) => e.why.includes('연합 대훈련'))).toBe(false);
  });
  it('대피소·복무·예비군', () => {
    let s = start(3);
    s = B.buildShelter(s);
    s = advance(s, 7 * H);
    expect(B.bigOf(s).lv.shelter).toBe(1);
    expect(B.shelterCut(s)).toBeCloseTo(0.1);
    const t0 = domEff(s, 'troop');
    s = B.setService(s, 24);
    expect(domEff(s, 'troop')).toBeCloseTo(t0 + 0.12);
    s = B.callReserve(s);
    expect(domEff(s, 'troop')).toBeCloseTo(t0 + 0.27);
  });
  it('평화 중재: 성공하면 휴전', () => {
    let s = start(4);
    const w = structuredClone(s.world);
    w.pairs[pairKey('fr', 'de')] = { ...(w.pairs[pairKey('fr', 'de')] ?? { tension: 0, weariness: 0 }), rel: '전쟁' } as never;
    s = { ...s, world: w };
    expect(B.warPairs(s).some(([a, b]) => [a, b].includes('fr') && [a, b].includes('de'))).toBe(true);
    s = B.startMediate(s, 'de', 'fr');
    const r = B.bigOf(s).run.mediate!;
    const b = structuredClone(B.bigOf(s));
    b.run.mediate = { ...r, opt: '1' };
    s = { ...s, dom: { ...s.dom!, big: b } } as GameState;
    s = advance(s, 49 * H);
    const rel = s.world.pairs[pairKey('fr', 'de')].rel;
    expect(rel).not.toBe('전쟁');
    expect(B.bigOf(s).log.some((l) => l.includes('🕊️'))).toBe(true);
  });
  it('국제기구 선거·ODA·교민', () => {
    let s = hire(start(5), 4);
    const c = B.unCandidates(s)[0];
    expect(c).toBeDefined();
    s = B.runOrg(s, 'un', c.id);
    expect(B.bigOf(s).run.unvote).toBeDefined();
    s = advance(s, 73 * H);
    expect(B.bigOf(s).run.unvote).toBeUndefined();
    const to = Object.keys(s.nations).find((c) => c !== 'kr' && !B.canOda(s, c, 'school'))!;
    s = B.startOda(s, to, 'school');
    s = advance(s, 49 * H);
    expect(B.bigOf(s).done.oda).toContain(to);
    // 교민 위기는 시간이 지나면 생김
    s = advance(s, 80 * H);
    const b = B.bigOf(s);
    expect(b.nextMs.evac).toBeGreaterThan(0);
  });
  it('사법부·지방·치안·복지', () => {
    let s = hire(start(6), 4);
    const j = B.justiceCands(s)[0];
    s = B.setJustice(s, j.id);
    expect(B.justiceOf(s)?.id).toBe(j.id);
    const t0 = domEff(s, 'trust');
    s = advance(s, 10 * H);
    expect(B.crimeOf(s)).toBeGreaterThan(30);
    const cr = B.crimeOf(s);
    s = B.doPolice(s, 'sweep');
    expect(B.crimeOf(s)).toBeLessThan(cr);
    expect(domEff(s, 'trust')).toBeGreaterThanOrEqual(t0 - 0.001);
    const list = B.fadingCities(s);
    if (list.length) {
      s = B.reviveCity(s, list[0], 'agency');
      expect(B.bigOf(s).done.region).toContain(list[0]);
    }
    const a0 = domEff(s, 'approval');
    s = B.setWelfare(s, 'basic');
    expect(domEff(s, 'approval')).toBeGreaterThan(a0 + 2);
  });
  it('공장 유치·에너지·식량·최저임금', () => {
    let s = start(7);
    s = advance(s, 40 * H);
    const b = structuredClone(B.bigOf(s));
    b.offer.fab = { kind: 'fab', text: '배터리 대기업', untilMs: s.worldMs + 10 * H };
    s = { ...s, dom: { ...s.dom!, big: b } } as GameState;
    s = B.bidFab(s, 'high', myCityIds(s)[0]);
    expect(B.bigOf(s).offer.fab).toBeUndefined();
    const r0 = domEff(s, 'res');
    s = B.setEnergy(s, 'nuke');
    expect(domEff(s, 'res')).toBeCloseTo(r0 + 0.03);
    s = B.stockFood(s);
    expect(B.bigOf(s).lv.food).toBe(1);
    s = B.setWage(s, 'big');
    expect(s.dom!.groups.mods.some((m) => m.g === 'labor' && m.v === 10)).toBe(true);
    expect(B.coolLeft(s, 'wage')).toBeGreaterThan(0);
  });
  it('올림픽: 유치 → 공사 → 7일 대회 → 끝나면 영구 효과', () => {
    let s = start(8);
    const city = myCityIds(s)[0];
    s = B.startGames(s, 'olympic', city);
    const b = structuredClone(B.bigOf(s));
    b.run.games = { ...b.run.games!, opt: '1' };
    s = { ...s, dom: { ...s.dom!, big: b } } as GameState;
    s = advance(s, 73 * H);
    const r = B.bigOf(s).run.games;
    if (r) {
      expect(r.stage).toBe(2);
      s = advance(s, 97 * H);
      expect(B.bigOf(s).run.games?.stage).toBe(3);
      s = B.cheerGames(s);
      expect(B.bigOf(s).run.games?.medals).toBeGreaterThan(0);
      s = advance(s, 7 * 24 * H + H);
      expect(B.bigOf(s).done.games?.length).toBe(1);
    }
  });
  it('세계유산·축제·노벨상', () => {
    let s = hire(start(9), 3);
    const h = B.heritageCands(s);
    expect(h.length).toBeGreaterThan(0);
    s = B.applyHeritage(s, h[0].key);
    s = advance(s, 73 * H);
    expect(B.bigOf(s).run.heritage).toBeUndefined();
    const city = myCityIds(s)[0];
    const p0 = s.culture?.points ?? 0;
    s = B.holdFestival(s, city);
    expect(s.culture?.points ?? 0).toBeGreaterThanOrEqual(p0 + 50);
    expect(B.canFestival(s, city)).not.toBeNull();
    const n = B.nobelCands(s, 'sci')[0];
    s = B.nominate(s, n.id, 'sci');
    expect(B.canNobel(s)).not.toBeNull();
  });
});
