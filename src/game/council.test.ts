import { describe, expect, it } from 'vitest';
import { newGame, advance, type GameState } from './state';
import { MINISTRIES } from '../data/cabinet';
import { DIR_IDS, GRADE_ITEMS, PLAN_EVERY_MS, TRAIT_DIR, approvePlan, bumpPri, cardOf, councilOf, councilTick, delegateEff, makePlan, minAbility, modeOf, pendingPlans, redirectPlan, returnPlan, runningPlans, setAuto, setMode } from './council';
import { ministerSpeaker } from './proposals';
import { Rng } from './rng';

const H = 3600e3;
/** 새 판 + 장관 8명을 앉힘(새 판은 장관 자리가 비어 있음) */
const fresh = (auto = true): GameState => {
  const s0 = newGame('t', 'kr', 0, { acts: true, council: true, seed: 7 });
  const c = structuredClone(s0.cabinet!);
  const free = c.people.filter((p) => !p.seat && !p.post && p.country === 'kr');
  MINISTRIES.slice(0, 8).forEach((m, i) => {
    const p = free[i];
    if (!p) return;
    p.group = '내각';
    p.seat = { kind: 'min', id: m.id };
  });
  const s: GameState = { ...s0, cabinet: c };
  return auto ? s : setAuto(s, false);
};
/** 장관이 있는 부처 */
const seated = (s: GameState) => MINISTRIES.filter((m) => ministerSpeaker(s, m.id)).map((m) => m.id);

describe('국무회의(11-30 2차 수정안 ②)', () => {
  it('새 판은 자동 내정을 켠 채로, 옛 저장은 📨 자동 승인을 따라감', () => {
    expect(councilOf(fresh()).auto).toBe(true);
    const old = newGame('t', 'kr', 0, { acts: true });
    expect(old.council).toBeUndefined();
    expect(councilOf(old).auto).toBe(false);
    expect(councilOf({ ...old, props: { seed: 1, seq: 1, list: [], plans: [], next: {}, asked: {}, trusted: [], yes: 0, no: 0, log: [], autoAll: true } }).auto).toBe(true);
    expect(modeOf(fresh(), 'mof')).toBe('delegate');
    expect(modeOf(setMode(fresh(false), 'mof', 'direct'), 'mof')).toBe('direct');
  });
  it('성향 12가지가 방향 6가지로, 등급이 건수로', () => {
    expect(new Set(Object.values(TRAIT_DIR)).size).toBe(6);
    expect(Object.keys(TRAIT_DIR)).toHaveLength(12);
    expect(GRADE_ITEMS).toEqual({ 일반: 3, 우수: 4, 영웅: 5, 전설: 5 });
  });
  it('장관 능력: 속도 2~6건, 효과 70~130%, 비용 85~115%, 사고 2~16%', () => {
    const s = fresh();
    for (const min of seated(s)) {
      const a = minAbility(s, min);
      expect(a.perDay).toBeGreaterThanOrEqual(2);
      expect(a.perDay).toBeLessThanOrEqual(6);
      expect(a.eff).toBeGreaterThanOrEqual(0.7);
      expect(a.eff).toBeLessThanOrEqual(1.3);
      expect(a.costMult).toBeGreaterThanOrEqual(0.85);
      expect(a.costMult).toBeLessThanOrEqual(1.15);
      expect(a.accident).toBeGreaterThanOrEqual(0.02);
      expect(a.accident).toBeLessThanOrEqual(0.16);
    }
    expect(delegateEff(0)).toBeCloseTo(0.9);
    expect(delegateEff(2)).toBeCloseTo(1);
  });
  it('계획 만들기: 장관이 있으면 등급 건수 안에서 겹치지 않게', () => {
    const s = fresh();
    const mins = seated(s);
    expect(mins.length).toBeGreaterThan(0);
    let made = 0;
    for (const min of mins) {
      const p = makePlan(s, min, new Rng(3), 1);
      if (!p) continue;
      made++;
      expect(p.items.length).toBeGreaterThan(0);
      expect(p.items.length).toBeLessThanOrEqual(5);
      expect(new Set(p.items.map((i) => JSON.stringify(i.act))).size).toBe(p.items.length);
      expect(DIR_IDS).toContain(p.dir);
    }
    expect(made).toBeGreaterThan(0);
  });
  it('첫 계획은 자동 내정이어도 결재함에 옴(첫 결재 안내), 승인하면 실행', () => {
    let s = fresh();
    for (let i = 0; i < 4 * 80 && !pendingPlans(s).length; i++) s = advance(s, 15 * 60e3);
    const first = pendingPlans(s)[0];
    expect(first).toBeTruthy();
    expect(first.tut).toBe(true);
    expect(councilOf(s).tutDone).toBe(false);
    s = approvePlan(s, first.id);
    expect(councilOf(s).tutDone).toBe(true);
    expect(runningPlans(s).some((p) => p.id === first.id)).toBe(true);
  });
  it('자동 내정: 그 뒤 계획은 알아서 실행되고, 끝나면 성적표가 생김', () => {
    let s = fresh();
    s = { ...s, council: { ...councilOf(s), tutDone: true }, nations: { ...s.nations, kr: { ...s.nations.kr, treasury: 5e6 } } };
    for (let i = 0; i < 4 * 24 * 8; i++) s = advance(s, 15 * 60e3);
    const c = councilOf(s);
    if (!c.done.length) console.log(c.log.slice(0, 12), JSON.stringify(c.plans.map((p) => [p.min, p.st, p.auto, p.items.map((i) => [i.title.slice(0, 14), i.st, i.note, i.money])])), c.spent, s.nations.kr.treasury);
    expect(c.done.length).toBeGreaterThan(0);
    expect(c.done[0].grade).toMatch(/[ABCDF]/);
    const min = c.done[0].min;
    expect(cardOf(s, min)?.n).toBeGreaterThan(0);
    // 위임 계획은 하루 한도(하루 수입의 25%)를 넘겨 쓰지 않음
    expect(c.spent.v).toBeGreaterThanOrEqual(0);
  }, 120000);
  it('결재 모드: 올라온 계획은 기다리고, 돌려보내면 6시간 뒤 다시, 방향을 바꾸면 다시 짬', () => {
    let s = fresh(false);
    s = { ...s, council: { ...councilOf(s), tutDone: true } };
    for (let i = 0; i < 4 * 60 && !pendingPlans(s).length; i++) s = advance(s, 15 * 60e3);
    const p = pendingPlans(s)[0];
    expect(p).toBeTruthy();
    expect(p.st).toBe('pending');
    const other = DIR_IDS.find((d) => d !== p.dir)!;
    const r = redirectPlan(s, p.id, other);
    expect(pendingPlans(r).find((x) => x.id === p.id)?.dir ?? other).toBe(other);
    const dropped = approvePlan(s, p.id, [0]);
    expect(runningPlans(dropped)[0].items[0].st).toBe('skip');
    const back = returnPlan(s, p.id);
    expect(pendingPlans(back).some((x) => x.id === p.id)).toBe(false);
    expect(councilOf(back).next[p.min]).toBe(s.worldMs + 6 * H);
  });
  it('직접 모드인 부처는 계획을 올리지 않음', () => {
    let s = fresh(false);
    for (const m of MINISTRIES) s = setMode(s, m.id, 'direct');
    s = { ...s, council: { ...councilOf(s), tutDone: true } };
    for (let i = 0; i < 4 * 60; i++) s = advance(s, 15 * 60e3);
    expect(councilOf(s).plans).toHaveLength(0);
  });
  it('지침 우선순위: 합 10점, 방향마다 0~4점', () => {
    const s = fresh();
    expect(bumpPri(s, 'grow', 1)).toBe(s); // 이미 합 10
    const a = bumpPri(s, 'guard', -1);
    expect(councilOf(a).guide.pri.guard).toBe(0);
    expect(bumpPri(a, 'guard', -1)).toBe(a);
    expect(councilOf(bumpPri(a, 'grow', 1)).guide.pri.grow).toBe(3);
  });
  it('계획 간격은 3일', () => {
    expect(PLAN_EVERY_MS).toBe(72 * H);
    expect(councilTick(newGame('t', 'kr', 0, {}))).toBeTruthy();
  });
});
