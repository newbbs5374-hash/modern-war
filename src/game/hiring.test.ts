import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from './state';
import { MINISTRIES } from '../data/cabinet';
import { duoMult, lvOf, ministerOf, ministryPower } from './cabinet';
import { EVENTS, OFFER_MS, QUIZ, QUIZ_N, SEARCH_MS, VICE_MS, WEEK_MS, answerEvent, answerQuiz, canReshuffle, canSearch, hiringBadge, hiringOf, hiringTick, keepRaise, keepTalk, openQuiz, reshuffle, searchCost, skipQuiz, startSearch } from './hiring';
import { presOf } from './approval';

const H = 3600e3;
const TICK = 15 * 60e3;
const fresh = (): GameState => {
  const s0 = newGame('t', 'kr', 0, { acts: true, council: true, seed: 7 });
  const c = structuredClone(s0.cabinet!);
  const free = c.people.filter((p) => !p.seat && !p.post && p.country === 'kr');
  MINISTRIES.slice(0, 8).forEach((m, i) => {
    const p = free[i];
    p.group = '내각';
    p.seat = { kind: 'min', id: m.id };
    p.loyalty = 70;
    p.hidden = null;
  });
  free.slice(8, 14).forEach((p) => (p.group = '내각'));
  const me = s0.player.countryId;
  return { ...s0, cabinet: c, nations: { ...s0.nations, [me]: { ...s0.nations[me], treasury: 1_000_000 } } };
};
const at = (s: GameState, ms: number): GameState => ({ ...s, worldMs: ms });
const mods = (s: GameState) => presOf(s).mods.reduce((a, m) => a + m.v, 0);

describe('인물 등용 8가지(11-30 2차 수정안 ③)', () => {
  it('1 지정 탐색: 값을 내고 12시간 뒤 조건에 맞는 후보 3명', () => {
    let s = fresh();
    expect(canSearch(s, '우수')).toBeNull();
    const t0 = s.nations.kr.treasury;
    const n0 = s.cabinet!.people.filter((p) => p.group === '인재').length;
    s = startSearch(s, { spec: '경제통' }, '우수');
    expect(s.nations.kr.treasury).toBe(t0 - searchCost(fresh(), '우수'));
    expect(canSearch(s, '우수')).toBeTruthy();
    s = hiringTick(at(s, SEARCH_MS - TICK), TICK);
    expect(hiringOf(s).search).not.toBeNull();
    s = hiringTick(at(s, SEARCH_MS), TICK);
    expect(hiringOf(s).search).toBeNull();
    const found = s.cabinet!.people.filter((p) => p.career?.[0]?.includes('지정 탐색'));
    expect(found).toHaveLength(3);
    expect(found.every((p) => p.spec === '경제통' && p.grade !== '일반')).toBe(true);
    expect(s.cabinet!.people.filter((p) => p.group === '인재').length).toBeLessThanOrEqual(Math.max(12, n0 + 3));
  });
  it('2 청문회 문답: 두 개 이상 막으면 충성 +10, 못 막으면 지지도 −2, 건너뛰기 가능', () => {
    const s0 = fresh();
    const p = ministerOf(s0.cabinet!, 'mnd')!;
    const s = openQuiz(s0, p.id, 'mnd');
    const q = hiringOf(s).quiz!;
    expect(q.qs).toHaveLength(QUIZ_N);
    expect(new Set(q.qs).size).toBe(QUIZ_N);
    const good = answerQuiz(s, q.qs.map((i) => QUIZ[i].best));
    expect(ministerOf(good.cabinet!, 'mnd')!.loyalty).toBe(80);
    expect(hiringOf(good).quiz).toBeNull();
    const bad = answerQuiz(s, q.qs.map((i) => (QUIZ[i].best === 'calm' ? 'data' : 'calm')));
    expect(ministerOf(bad.cabinet!, 'mnd')!.loyalty).toBe(70);
    expect(mods(bad)).toBe(mods(s) - 2);
    expect(hiringOf(skipQuiz(s)).quiz).toBeNull();
    // 인사를 맡겼으면 문답 없이
    expect(hiringOf(openQuiz({ ...s0, style: { id: 'speed', hands: { dom: 'delegate', war: 'delegate', dip: 'delegate', hr: 'delegate' }, pace: 2, mood: 'even' } }, p.id, 'mnd')).quiz).toBeNull();
  });
  it('3 장관과 차관 궁합', () => {
    const s = fresh();
    const m = ministerOf(s.cabinet!, 'mof')!;
    const v = s.cabinet!.people.find((p) => p.group === '내각' && !p.seat)!;
    expect(duoMult(m, null)).toBe(1);
    expect(duoMult({ ...m, pals: [v.id] }, v)).toBe(1.1);
    expect(duoMult({ ...m, pals: [], foes: [v.id] }, { ...v, pals: [] })).toBe(0.85);
  });
  it('4 개각: 2명 이상 한 번에 바꾸면 지지도 +3, 새 장관은 2시간 뒤부터 일함, 일주일에 한 번', () => {
    const s = fresh();
    const free = s.cabinet!.people.filter((p) => p.group === '내각' && !p.seat && !p.post);
    const out = reshuffle(s, [{ pid: free[0].id, min: 'mnd' }, { pid: free[1].id, min: 'mof' }]);
    expect(ministerOf(out.cabinet!, 'mnd')!.id).toBe(free[0].id);
    expect(ministerOf(out.cabinet!, 'mof')!.id).toBe(free[1].id);
    expect(mods(out)).toBe(mods(s) + 3);
    expect(ministryPower(out, 'mnd')).toBe(0);
    expect(ministryPower(at(out, 2 * H), 'mnd')).toBeGreaterThan(0);
    expect(canReshuffle(out)).toBeTruthy();
    expect(canReshuffle(at(out, WEEK_MS))).toBeNull();
    // 한 명만 바꾸면 지지도는 그대로
    expect(mods(reshuffle(s, [{ pid: free[0].id, min: 'mnd' }]))).toBe(mods(s));
  });
  it('4 주간 성적표는 일주일마다', () => {
    let s = hiringTick(fresh(), TICK);
    expect(hiringOf(s).weekly?.week).toBe(-1);
    s = hiringTick(at(s, WEEK_MS + TICK), TICK);
    expect(hiringOf(s).weekly?.week).toBe(0);
  });
  it('5 차관 3일 → 장관이 되면 레벨 +3', () => {
    let s = fresh();
    const c = structuredClone(s.cabinet!);
    const v = c.people.find((p) => p.group === '내각' && !p.seat)!;
    v.seat = { kind: 'vice', id: 'mnd' };
    v.viceMs = VICE_MS;
    s = hiringTick({ ...s, cabinet: c }, TICK);
    const lv0 = lvOf(v);
    const c2 = structuredClone(s.cabinet!);
    ministerOf(c2, 'mnd')!.seat = null;
    c2.people.find((p) => p.id === v.id)!.seat = { kind: 'min', id: 'mnd' };
    s = hiringTick({ ...s, cabinet: c2 }, TICK);
    const now = ministerOf(s.cabinet!, 'mnd')!;
    expect(now.id).toBe(v.id);
    expect(lvOf(now)).toBe(lv0 + 3);
    expect(now.viceUp).toBe(true);
  });
  it('6 빼가기: 봉급 인상은 반드시 붙잡고, 그냥 두면 12시간 뒤 떠남', () => {
    const s0 = fresh();
    const p = ministerOf(s0.cabinet!, 'mof')!;
    const s: GameState = { ...s0, hiring: { ...hiringOf(s0), offers: [{ pid: p.id, from: 'jp', endMs: OFFER_MS }], eventMs: 1e15 } };
    expect(hiringBadge(s)).toBe(1);
    const kept = keepRaise(s, p.id);
    expect(hiringOf(kept).offers).toHaveLength(0);
    expect(ministerOf(kept.cabinet!, 'mof')!.loyalty).toBe(95);
    expect(kept.nations.kr.treasury).toBe(s.nations.kr.treasury - p.pay * 2);
    const talked = keepTalk(s, p.id);
    expect(hiringOf(talked).offers.length === 0 || hiringOf(talked).offers[0].talked === true).toBe(true);
    const gone = hiringTick(at(s, OFFER_MS), TICK);
    expect(ministerOf(gone.cabinet!, 'mof')).toBeNull();
    expect(gone.cabinet!.people.some((x) => x.id === p.id)).toBe(false);
  });
  it('7 장관 사건: 사흘쯤마다 하나, 고른 대로', () => {
    let s = hiringTick(fresh(), TICK);
    s = hiringTick(at(s, 3 * 24 * H), TICK);
    const ev = hiringOf(s).event!;
    expect(ev).toBeTruthy();
    expect(EVENTS[ev.kind].choices).toHaveLength(3);
    const p = s.cabinet!.people.find((x) => x.id === ev.pid)!;
    const forced: GameState = { ...s, hiring: { ...hiringOf(s), event: { ...ev, kind: 'scandal' } } };
    const fired = answerEvent(forced, 'fire');
    expect(fired.cabinet!.people.find((x) => x.id === p.id)!.seat).toBeNull();
    expect(mods(fired)).toBe(mods(forced) + 2);
    const cover = answerEvent(forced, 'cover');
    expect(cover.cabinet!.people.find((x) => x.id === p.id)!.loyalty).toBe(Math.min(100, p.loyalty + 10));
    expect(hiringOf(cover).event).toBeNull();
    // 답이 없으면 하루 뒤 무난한 쪽으로
    const late = hiringTick(at(s, ev.endMs), TICK);
    expect(hiringOf(late).event).toBeNull();
  });
  it('8 명장관의 유산: A 10개 부처의 장관이 물러나면 영구 +3%', () => {
    let s = hiringTick(fresh(), TICK);
    const p = ministerOf(s.cabinet!, 'mnd')!;
    s = { ...s, council: { ...s.council!, cards: { ...s.council!.cards, mnd: { sum: 40, n: 10, a: 10, last: 'A' } } } };
    const c = structuredClone(s.cabinet!);
    const next = c.people.find((x) => x.group === '내각' && !x.seat)!;
    ministerOf(c, 'mnd')!.seat = null;
    next.seat = { kind: 'min', id: 'mnd' };
    const base = ministryPower({ ...s, cabinet: c }, 'mnd');
    s = hiringTick({ ...s, cabinet: c }, TICK);
    expect(hiringOf(s).legacy.mnd).toBe(p.name);
    expect(ministryPower(s, 'mnd')).toBeCloseTo(base * 1.03, 6);
  });
});
