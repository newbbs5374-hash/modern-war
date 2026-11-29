// 11-29 인물 개편 4: 특기·승진·이야기·팀·유산
import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from './state';
import { appointMinister, appointVice, cabinetOf, lvOf, personPower, recruit } from './cabinet';
import { PROMO_LV, SKILLS, STORY_LV, addHero, canSkill, canStory, heroCandidates, playStory, promote, toHero, useSkill } from './peopleGrow';
import { applyLegacy } from './unlock';

const rich = (s: GameState): GameState => ({ ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e9 } } });
function withMine(seed: number, n: number): { s: GameState; ids: number[] } {
  let s = rich(newGame('t', 'kr', 0, { seed }));
  const ids = cabinetOf(s).people.filter((p) => p.group === '인재').slice(0, n).map((p) => p.id);
  for (const id of ids) s = recruit(s, id);
  return { s, ids };
}
const edit = (s: GameState, id: number, f: (p: ReturnType<typeof cabinetOf>['people'][number]) => void): GameState => {
  const c = structuredClone(cabinetOf(s));
  f(c.people.find((p) => p.id === id)!);
  return { ...s, cabinet: c };
};

describe('인물 키우기(11-29)', () => {
  it('특기: 자리에 앉아야 쓰고 하루 1번, 쓰면 부처 업무 덤이 생김', () => {
    let { s, ids } = withMine(41, 1);
    expect(canSkill(s, ids[0])).toMatch(/자리/);
    s = appointMinister(s, ids[0], 'mof');
    const b0 = cabinetOf(s).buffs.length;
    s = useSkill(s, ids[0]);
    expect(cabinetOf(s).buffs.length).toBeGreaterThan(b0);
    expect(canSkill(s, ids[0])).toMatch(/하루/);
  });
  it('승진: 차관 Lv10이면 장관으로, 레벨 상한 +2', () => {
    let { s, ids } = withMine(42, 1);
    s = appointVice(s, ids[0], 'mofa');
    s = edit(s, ids[0], (p) => (p.xp = 1.2 * (PROMO_LV - 1) ** 2));
    expect(lvOf(cabinetOf(s).people.find((p) => p.id === ids[0])!)).toBe(PROMO_LV);
    s = promote(s, ids[0]);
    const p = cabinetOf(s).people.find((x) => x.id === ids[0])!;
    expect(p.seat).toEqual({ kind: 'min', id: 'mofa' });
    expect(p.promo).toBe(1);
  });
  it('이야기: 영웅·전설만, 레벨이 되면 1→2→3장, 3장이면 특기 각성(×1.5)', () => {
    let { s, ids } = withMine(43, 1);
    s = edit(s, ids[0], (p) => {
      p.grade = '영웅';
      p.xp = 1.2 * (STORY_LV[2] - 1) ** 2;
    });
    s = appointMinister(s, ids[0], 'mnd');
    for (let i = 0; i < 3; i++) {
      expect(canStory(s, ids[0])).toBeNull();
      s = playStory(s, ids[0]);
    }
    expect(cabinetOf(s).people.find((p) => p.id === ids[0])!.story).toBe(3);
    expect(canStory(s, ids[0])).toMatch(/모두/);
    s = edit(s, ids[0], (p) => (p.spec = '경제통'));
    s = useSkill(s, ids[0]);
    expect(cabinetOf(s).buffs.at(-1)!.v).toBeCloseTo(SKILLS.경제통.v * 1.5);
  });
  it('팀 궁합: 같이 앉은 친한 사람 2명이면 힘이 더 큼', () => {
    let { s, ids } = withMine(44, 3);
    const [a, b, c] = ids;
    s = edit(s, a, (p) => (p.pals = [b, c]));
    s = appointMinister(s, a, 'mof');
    const solo = personPower(cabinetOf(s).people.find((p) => p.id === a)!, 'mof', cabinetOf(s));
    s = appointMinister(s, b, 'mofa');
    s = appointMinister(s, c, 'moe');
    const team = personPower(cabinetOf(s).people.find((p) => p.id === a)!, 'mof', cabinetOf(s));
    expect(team / solo).toBeCloseTo(1.2, 2);
  });
  it('유산: 명예의 전당 인물이 다음 판에 내 사람으로', () => {
    const { s } = withMine(45, 2);
    const h = toHero(heroCandidates(s)[0]);
    const next = applyLegacy(newGame('t', 'jp', 0, { seed: 46 }), [{ kind: '정복 승리', hero: h, at: 1 }]);
    const p = cabinetOf(next).people.find((x) => x.name === h.name)!;
    expect(p.group).toBe('내각');
    expect(p.face).toBeDefined();
    expect(addHero(next, h)).toBe(next); // 두 번 안 더함
  });
});
