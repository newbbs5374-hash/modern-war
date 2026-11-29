// 11-29 도시 2.5배(886곳·한국 39): 새 도시에도 내정 기능이 모두 되는지(구역·자원·민심·성장·특화·특구·지사·시설)
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import * as C from './civ';
import { CITIES, cityById } from '../data/cities';
import { BASE_CITY_N } from '../data/citiesMore';
import { cityMap } from '../data/cityMap';
import { KR_CITY_INFO } from '../data/krCities';
import { canSpec, upSpec } from './citySpec';
import { canZone, myCityIds, zoneSlots } from './zones';
import { cityStage, cityGrowth } from './growth';
import { governorsOf } from './governors';

const H = 3600e3;
const rich = (s: GameState): GameState => ({
  ...s,
  nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e9 } },
  economy: { ...s.economy, stock: Object.fromEntries(Object.keys(s.economy.stock).map((k) => [k, 5000])) as GameState['economy']['stock'] },
});
const isNew = (id: string) => Number(id.split('-').pop()) >= (BASE_CITY_N[cityById(id).home] ?? 99);

describe('새 도시 내정(11-29)', () => {
  const krNew = CITIES.filter((c) => c.home === 'kr' && isNew(c.id));
  it('한국 새 도시 26곳: 내 도시이고, 주요 8·지방 18, 실제 정보가 있음', () => {
    const s = newGame('t', 'kr', 0, { seed: 5 });
    expect(krNew).toHaveLength(26);
    expect(krNew.filter((c) => c.tier === 'main')).toHaveLength(8);
    for (const c of krNew) {
      expect(s.world.owner[c.id], c.name).toBe('kr');
      expect(myCityIds(s)).toContain(c.id);
      expect(KR_CITY_INFO[c.name], c.name).toBeTruthy();
      expect(C.cityMarks(c.id).length, c.name).toBe(KR_CITY_INFO[c.name].landmarks.length);
    }
  });
  it('구역·광산·민심·인구·몫이 새 도시마다 계산되고, 구역을 지을 수 있음', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 5 }));
    for (const c of krNew) {
      expect(C.districtSlots(s, c.id), c.name).toBeGreaterThanOrEqual(2);
      expect(C.loyaltyTarget(s, c.id)).toBeGreaterThan(0);
      expect(C.popCap(s, c.id)).toBeGreaterThan(0);
      expect(C.cityShare(s, c.id)).toBeGreaterThan(0);
      expect(C.cityPeople(s, c.id)).toBeGreaterThan(0);
      expect(cityStage(s, c.id).stage).toBeTruthy();
      expect(Number.isFinite(cityGrowth(s, c.id))).toBe(true);
      const marks = new Set(C.cityMarks(c.id).map((m) => m.tile));
      const free = cityMap(c.id).tiles.filter((t) => !t.center && !marks.has(`${t.q},${t.r}`) && !C.deposits(c.id).some((d) => d.tile === `${t.q},${t.r}`));
      const tile = free.map((t) => `${t.q},${t.r}`).find((k) => !C.canDistrict(s, c.id, k, 'arms'));
      expect(tile, c.name).toBeTruthy();
      s = C.buildDistrict(s, c.id, tile!, 'arms');
      expect(C.cityCiv(s, c.id).districts.length, c.name).toBe(1);
    }
    s = advance(s, 30 * H);
    for (const c of krNew) expect(C.cityCiv(s, c.id).districts[0].doneMs, c.name).toBeLessThanOrEqual(s.worldMs);
  });
  it('특화·특구·시설 올리기·지사가 새 도시에도 됨', () => {
    let s = rich(newGame('t', 'kr', 0, { seed: 5 }));
    const suwon = krNew.find((c) => c.name === '수원')!;
    expect(canSpec(s, suwon.id, 'ind')).toBeNull();
    s = upSpec(s, suwon.id, 'ind');
    expect(zoneSlots(s)).toBe(5);
    const coast = krNew.find((c) => c.name === '거제')!;
    expect(canZone(s, coast.id, 'port')).toBeNull();
    const m = C.cityMarks(suwon.id).find((x) => x.lv < 5)!;
    expect(C.canUpgradeMark(s, suwon.id, m.id)).toBeNull();
    s = advance(s, 2 * H);
    for (const c of krNew) expect(governorsOf(s)[c.id], c.name).toBeTruthy();
  });
  it('다른 나라 새 도시도 도시 화면·구역 칸이 있음', () => {
    for (const c of CITIES.filter((c) => c.home !== 'kr' && isNew(c.id))) {
      const m = cityMap(c.id);
      expect(m.tiles.length, c.name).toBeGreaterThan(100);
      expect(c.hub && cityById(c.hub).front, c.name).toBe(true);
    }
  });
});
