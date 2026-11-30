// 11-30 성장 7막(전부 하기 · 요약 진행 · 바로 취임)
import { describe, expect, it } from 'vitest';
import { catchUp, newGame, type GameState } from './state';
import * as P from './prelude';
import { FAMILIES, ORIGINS, originEff } from './origin';
import { goalsOf } from './goals';
import { cabinetOf, ministryPower } from './cabinet';
import { civOf } from './civ';

const H = 3600e3;
const playAll = (s: GameState, sc = 95) => P.missionsOf(s.prelude!).reduce((x, m) => P.recordMission(x, m.id, sc), s);
const timeUp = (s: GameState): GameState => ({ ...s, prelude: { ...s.prelude!, actEndMs: s.prelude!.nowMs } });
/** 그 막에서 골라야 하는 것을 모두 고름 */
function picks(s: GameState): GameState {
  const p = s.prelude!;
  switch (p.act) {
    case 1:
      return P.pickSchool(s, 'elite');
    case 2:
      return P.pickSkill(s, P.TRACKS[p.track].skills[0].id);
    case 3:
      return [0, 1, 2].reduce((x, i) => P.toggleCrew(x, i), s);
    case 4:
      return P.pickSecond(P.pickScandal(s, 'open'), FAMILIES.find((f) => f.id !== p.track)!.id);
    case 5:
      return P.pickHome(P.pickRole(s, 'mayor'), P.homeChoices(s)[1]);
    case 6: {
      let x = P.pickCrisis(P.pickMinistry(s, 'mof'), 'go');
      for (const t of x.prelude!.traitOffer!.slice(0, 2)) x = P.toggleTrait(x, t);
      return x;
    }
    default:
      return ['economy', 'welfare', 'clean'].reduce((x, id) => P.togglePledge(x, id), s);
  }
}
function runAll(s: GameState, sc = 95): GameState {
  while (P.inPrelude(s)) s = P.nextAct(timeUp(playAll(picks(s), sc)));
  return s;
}

describe('성장 7막(11-30)', () => {
  it('세계는 멈추고 성장 시계만 간다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 4, origin: 'chaebol' }), 0);
    const w0 = s.worldMs;
    s = catchUp(s, 5 * H);
    expect(s.worldMs).toBe(w0);
    expect(s.prelude!.nowMs).toBe(5 * H);
    expect(P.inPrelude(s)).toBe(true);
    expect(s.prelude!.track).toBe('eco');
  });

  it('7막 23일 · 임무 35개 · 9계열 모두 2막 8개와 큰 사건을 가짐', () => {
    expect(P.ACTS.length).toBe(7);
    expect(P.ACTS.reduce((a, x) => a + x.hours, 0)).toBe(23 * 24);
    expect(P.ACTS.reduce((a, x) => a + x.brief, 0)).toBe(24);
    for (const f of FAMILIES) {
      const tr = P.TRACKS[f.id];
      expect(tr.career.length).toBe(8);
      expect(tr.career.filter((m) => m.big).length).toBe(1);
      expect(tr.skills.length).toBe(3);
      expect(tr.crew.length).toBe(5);
      const p = { track: f.id, school: 'elite' as const };
      const all = [1, 2, 3, 4, 5, 6, 7].flatMap((a) => P.fullMissions(p, a));
      expect(all.length).toBe(35);
      for (let a = 1; a <= 7; a++) expect(P.fullMissions(p, a).filter((m) => m.big).length).toBe(1);
    }
    for (const o of ORIGINS) expect(P.TRACKS[P.trackOf(o.id)]).toBeTruthy();
  });

  it('전부 하면 스탯·특기·부하·고향·부처·공약·보상을 받고 취임한다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 5, origin: 'broadcaster', council: true }), 0);
    const st0 = { ...s.officer.stats };
    const ruby0 = goalsOf(s).ruby;
    const ppl0 = cabinetOf(s).people.length;
    expect(P.canNextAct(s.prelude!)).toBe('학교를 고르세요');
    s = playAll(picks(s));
    expect(P.canNextAct(s.prelude!)).toMatch(/시간/);
    const need = P.boostNeed(s.prelude!);
    s = { ...s, officer: { ...s.officer, boosts: need } };
    s = P.boostPrelude(s, need);
    expect(P.timeLeftMs(s.prelude!)).toBe(0);
    s = P.nextAct(s);
    expect(s.prelude!.act).toBe(2);
    expect(P.missionsOf(s.prelude!).map((m) => m.game)).toContain('headline');
    // 큰 사건을 안 하면 못 넘어감
    const noBig = P.missionsOf(s.prelude!).filter((m) => !m.big).reduce((x, m) => P.recordMission(x, m.id, 90), picks(s));
    expect(P.canNextAct(timeUp(noBig).prelude!)).toMatch(/큰 사건/);
    const home = P.homeChoices(s)[1];
    const loy0 = civOf(s).cities[home]?.loyalty ?? 0;
    const mof0 = ministryPower(s, 'mof');
    s = runAll(s);
    const p = s.prelude!;
    expect(p.done).toBe(true);
    expect(p.finalVote).toBeGreaterThan(50);
    const gained = Object.keys(st0).reduce((a, k) => a + (s.officer.stats[k as keyof typeof st0] - st0[k as keyof typeof st0]), 0);
    expect(gained).toBeGreaterThan(40);
    expect(gained).toBeLessThan(100);
    expect(goalsOf(s).ruby).toBe(ruby0 + 150 + 7 * P.ACT_REWARD.ruby);
    expect(originEff(s, 'fieldEconomy')).toBeGreaterThan(0);
    expect(originEff(s, 'loyalty')).toBeGreaterThan(0);
    // 부하 3명 + 학교 동기 1명
    expect(cabinetOf(s).people.length).toBe(ppl0 + 4);
    expect(cabinetOf(s).people.filter((x) => x.buddy).map((x) => x.name)).toContain(p.crewPool[0].name);
    expect(civOf(s).cities[home].loyalty).toBeGreaterThanOrEqual(Math.min(100, loy0 + 1));
    expect(ministryPower(s, 'mof')).toBeGreaterThanOrEqual(mof0);
    expect(s.officer.rivals.some((r) => r.name === p.rival)).toBe(true);
  });

  it('요약 진행: 하루, 막마다 큰 사건 한 판, 80%(해 본 계열은 100%)', () => {
    const base = newGame('t', 'kr', 0, { seed: 6, origin: 'general' });
    let b = P.startPrelude(base, 0, 'brief');
    expect(P.missionsOf(b.prelude!).length).toBe(1);
    expect(b.prelude!.actEndMs).toBe(3 * H);
    b = runAll(b);
    const f = runAll(P.startPrelude(base, 0, 'full'));
    const v = runAll(P.startPrelude(base, 0, 'brief', true));
    const tot = (s: GameState) => P.gainTotal(s.prelude!);
    expect(tot(b)).toBeLessThan(tot(f));
    expect(tot(b)).toBeGreaterThan(tot(f) * 0.65);
    expect(tot(v)).toBeGreaterThan(tot(b));
    expect(b.prelude!.share).toBe(0.8);
  });

  it('두 번째 경력은 그 계열 혜택의 30%', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 8, origin: 'teacher' }), 0);
    const d0 = originEff(s, 'fieldDefense');
    while (s.prelude!.act < 4) s = P.nextAct(timeUp(playAll(picks(s))));
    expect(P.pickSecond(s, 'law').prelude!.second).toBeUndefined(); // 내 계열은 못 고름
    s = runAll(s); // picks가 군 계열을 고름
    expect(s.prelude!.second).toBe('mil');
    expect(originEff(s, 'fieldDefense') - d0 - (s.prelude!.eff.fieldDefense ?? 0)).toBeCloseTo(10 * 0.3, 5);
  });

  it('같은 임무를 다시 해도 더 좋은 점수만 남는다 · 3막부터 부하에게 맡길 수 있다', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 6 }), 0);
    s = P.recordMission(s, 'exam', 65);
    expect(s.prelude!.gain.군수).toBe(1);
    s = P.recordMission(s, 'exam', 45);
    expect(s.prelude!.gain.군수).toBe(1);
    s = P.recordMission(s, 'exam', 92);
    expect(s.prelude!.gain.군수).toBe(1);
    expect(s.prelude!.gain.정치).toBe(1);
    expect(P.delegateMission(s, 'exam').score).toBe(0);
    while (s.prelude!.act < 3) s = P.nextAct(timeUp(playAll(picks(s))));
    s = picks(s);
    const r = P.delegateMission(s, 'team1');
    expect(r.score).toBeGreaterThanOrEqual(45);
    expect(r.score).toBeLessThanOrEqual(85);
    expect(r.state.prelude!.best.team1).toBe(r.score);
  });

  it('건너뛰면 보상 없이 바로 취임', () => {
    let s = P.startPrelude(newGame('t', 'kr', 0, { seed: 7 }), 0);
    const r0 = goalsOf(s).ruby;
    s = P.finishPrelude(s, true);
    expect(P.inPrelude(s)).toBe(false);
    expect(goalsOf(s).ruby).toBe(r0);
  });
});
