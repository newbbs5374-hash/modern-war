// 11-29 대장 "새 게임마다 인물 이름과 얼굴이 절대로 중복되면 안 돼"
import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from './state';
import { ensureGovernors } from './governors';
import { occAdminOf } from './occAdmin';
import { agentsOf } from './agents';
import { allNames, govFace, occFace } from './identity';
import { deckSize, faceTag } from '../data/faces';

function full(seed: number, country = 'kr'): GameState {
  let s = newGame('t', country, 0, { seed });
  s = ensureGovernors(s);
  s = { ...s, occAdmin: occAdminOf(s) };
  s = { ...s, agents: agentsOf(s) };
  return s;
}
/** 판 안 모든 사람의 (얼굴 묶음·성별·번호) */
function faceKeys(s: GameState): string[] {
  const me = s.player.countryId;
  const out = s.cabinet!.people.map((p) => `${faceTag(p.country, p.eth)}-${p.sex}-${p.face}`);
  for (const g of Object.values(s.polity!.governors)) out.push(`${faceTag(me, govFace(s, g)?.eth)}-${g.sex}-${govFace(s, g)?.face}`);
  const a = s.occAdmin!;
  for (const p of [a.chief, ...a.teams]) out.push(`${faceTag(me, occFace(s, p)?.eth)}-${p.sex}-${occFace(s, p)?.face}`);
  return out;
}

function overflow(keys: string[]): number {
  const n = new Map<string, number>();
  for (const k of keys) {
    const t = k.split('-').slice(0, -1);
    const sex = t.pop() as 'm' | 'f';
    const tag = t.join('-');
    n.set(`${tag}|${sex}`, (n.get(`${tag}|${sex}`) ?? 0) + 1);
  }
  let o = 0;
  for (const [k, v] of n) {
    const [tag, sex] = k.split('|');
    o += Math.max(0, v - deckSize(tag, sex as 'm' | 'f'));
  }
  return o;
}

describe('이름·얼굴 겹침 없음(11-29)', () => {
  for (const c of ['kr', 'us', 'jp', 'cn', 'de']) {
    it(`${c}: 한 판 안 이름은 모두 다르고 얼굴도 모두 다름`, () => {
      const s = full(11, c);
      const names = [...s.cabinet!.people.map((p) => p.name), ...Object.values(s.polity!.governors).map((g) => g.name), s.occAdmin!.chief.name, ...s.occAdmin!.teams.map((t) => t.name), ...s.agents!.list.map((a) => a.name)];
      expect(new Set(names).size).toBe(names.length);
      expect(allNames(s).size).toBe(names.length);
      const f = faceKeys(s);
      expect(f.every((k) => !k.endsWith('-undefined'))).toBe(true);
      // 그림이 모자란 묶음(미국 백인 남성 59장 등)만 어쩔 수 없이 겹침: 그 묶음 사람 수 - 그림 수 까지만
      const over = overflow(f);
      expect(f.length - new Set(f).size).toBeLessThanOrEqual(over);
      if (c !== 'us') expect(new Set(f).size).toBe(f.length);
    });
  }
  it('새 판이면 같은 자리 사람도 이름·얼굴이 거의 다 다름', () => {
    const a = full(11);
    const b = full(12);
    const pa = a.cabinet!.people;
    const pb = b.cabinet!.people;
    const n = Math.min(pa.length, pb.length);
    let sameFace = 0;
    let sameName = 0;
    for (let i = 0; i < n; i++) {
      if (pa[i].face === pb[i].face && pa[i].sex === pb[i].sex) sameFace++;
      if (pa[i].name === pb[i].name) sameName++;
    }
    expect(sameFace / n).toBeLessThan(0.15);
    expect(sameName / n).toBeLessThan(0.05);
  });
});
