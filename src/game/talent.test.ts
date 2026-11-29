// 11-29 인물 개편 3: 인재 얻는 길(공채·장관 추천·졸업·스카우트·장 보상·고향 발굴)
import { describe, expect, it } from 'vitest';
import { advance, newGame, type GameState } from './state';
import { cabinetOf, appointMinister, recruit } from './cabinet';
import { EXAM_PICK, GRAD_EVERY_MS, GRAD_N, actHero, canPoach, poach, takeExam, talentOf } from './talent';
import { GRADE_ORDER } from '../data/cabinet';

const H = 3600e3;
const pool = (s: GameState) => cabinetOf(s).people.filter((p) => p.group === '인재');

describe('인재 얻는 길(11-29)', { timeout: 60000 }, () => {
  it('공채: 시작하면 후보 3명, 한 명 뽑으면 바로 내 사람(무료), 12시간 뒤 새 공고', () => {
    let s = advance(newGame('t', 'kr', 0, { seed: 31 }), H);
    const t = talentOf(s);
    expect(t.exam).toHaveLength(EXAM_PICK);
    const money = s.nations.kr.treasury;
    const pick = t.exam[1];
    s = takeExam(s, 1);
    const p = cabinetOf(s).people.find((x) => x.id === pick.id)!;
    expect(p.group).toBe('내각');
    expect(p.face).toBeDefined();
    expect(s.nations.kr.treasury).toBe(money);
    expect(talentOf(s).exam).toHaveLength(0);
    s = advance(s, 12 * H);
    expect(talentOf(s).exam).toHaveLength(EXAM_PICK);
  });
  it('장관 추천: 장관이 있으면 6시간마다 그 분야 사람이 명단에 오고 궁합이 이어짐', () => {
    let s = newGame('t', 'kr', 0, { seed: 32 });
    s = { ...s, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e9 } } };
    const cand = cabinetOf(s).people.find((p) => p.group === '인재')!;
    s = recruit(s, cand.id);
    s = appointMinister(s, cand.id, 'mof');
    const min = cabinetOf(s).people.find((p) => p.seat?.kind === 'min');
    expect(min).toBeTruthy();
    s = advance(s, 6.5 * H);
    const recs = pool(s).filter((p) => p.career?.some((l) => l.includes('장관 추천')));
    expect(recs.length).toBeGreaterThanOrEqual(1);
    const r = recs[0];
    const m = cabinetOf(s).people.find((x) => r.pals.includes(x.id))!;
    expect(m.pals).toContain(r.id);
  });
  it('졸업: 7일마다 젊은 인재 3명', () => {
    let s = newGame('t', 'kr', 0, { seed: 33 });
    s = advance(s, GRAD_EVERY_MS + H);
    expect(talentOf(s).gradN).toBe(1);
    const grads = cabinetOf(s).people.filter((p) => p.career?.some((l) => l.includes('1기 졸업')));
    expect(grads.length).toBeGreaterThan(0);
    expect(grads.length).toBeLessThanOrEqual(GRAD_N);
    for (const p of grads) expect(p.age).toBeLessThanOrEqual(49); // 얼굴 그림이 40대부터라 40대 젊은 인재
  });
  it('스카우트: 외국 장관을 데려오면 그 나라엔 새 장관, 실패하면 하루 경계', () => {
    let s = newGame('t', 'kr', 0, { seed: 34 });
    s = { ...s, officer: { ...s.officer, intel: 1000 }, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 1e9 } } };
    const f = cabinetOf(s).people.find((p) => p.group === '외국')!;
    const n0 = cabinetOf(s).people.filter((p) => p.group === '외국' && p.country === f.country).length;
    const r = poach(s, f.id);
    const p = cabinetOf(r.state).people.find((x) => x.id === f.id)!;
    if (r.ok) {
      expect(p.group).toBe('인재');
      expect(p.title).toMatch(/망명한/);
      expect(cabinetOf(r.state).people.filter((x) => x.group === '외국' && x.country === f.country).length).toBe(n0);
    } else {
      expect(canPoach(r.state, f.id)).toMatch(/경계/);
    }
    expect(r.state.officer.intel).toBeLessThan(1000);
  });
  it('장 보상: 영웅 이상 한 명', () => {
    const s = actHero(newGame('t', 'kr', 0, { seed: 35 }), 2);
    const p = pool(s).find((x) => x.career?.some((l) => l.includes('장 보상')))!;
    expect(GRADE_ORDER.indexOf(p.grade)).toBeGreaterThanOrEqual(2);
  });
});
