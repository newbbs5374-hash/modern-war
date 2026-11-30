// 11-30 2차 수정안 ③: 인물 등용을 더 무겁게 만드는 8가지.
//  1 지정 탐색(조건 걸고 12시간 뒤 후보 3명)   2 인사 청문회 문답(막아 내면 충성 +10, 못 막으면 지지도 −2, 건너뛰기 가능)
//  3 장관·차관 궁합(cabinet.ts duoMult)        4 주간 성적표와 개각(여럿을 한 번에 바꾸면 지지도 +3, 새 장관은 2시간 뒤부터 일함)
//  5 차관 승진 길(차관 3일 → 장관이 되면 레벨 +3) 6 인재 빼가기(후반, 충성 낮은 장관. 봉급 인상·면담으로 붙잡음)
//  7 장관 사건(스캔들·과로·큰 공로, 사흘에 한 번쯤) 8 명장관의 유산(A 10개 장관이 물러나면 그 부처 영구 +3%)
import { MINISTRIES, ministryById, GRADES, type Grade, type MinistryId } from '../data/cabinet';
import { COUNTRIES } from '../data/world';
import { addPresMod } from './approval';
import { actOf } from './balance';
import {
  addCareer,
  appointMinister,
  cabLog,
  cabinetOf,
  genPerson,
  giveFaces,
  lvCap,
  lvOf,
  ministerCount,
  ministerOf,
  ministerSlotsOf,
  originsFor,
  takenNames,
  trimPool,
  type CabinetState,
  type Person,
  type PoolWant,
} from './cabinet';
import { cardOf } from './council';
import { note } from './officer';
import { Rng } from './rng';
import { budgetPerDay, type GameState } from './state';

const H = 3600e3;
const DAY = 24 * H;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/* ───────── 숫자 ───────── */
export const SEARCH_MS = 12 * H;
/** 지정 탐색 값(하루 수입의 몇 배) */
export const SEARCH_COST: Record<'우수' | '영웅', number> = { 우수: 0.2, 영웅: 1 };
export const QUIZ_N = 3;
export const QUIZ_PASS = 2;
export const WEEK_MS = 7 * DAY;
/** 개각으로 앉은 장관이 일을 시작하기까지 */
export const RESHUFFLE_REST_MS = 2 * H;
export const RESHUFFLE_APPROVAL = 3;
/** 차관으로 이만큼 일하면 장관이 될 때 레벨 +3 */
export const VICE_MS = 3 * DAY;
export const VICE_LV = 3;
/** 빼가기 제안이 오는 충성 기준 · 답할 시간 */
export const OFFER_LOYALTY = 55;
export const OFFER_MS = 12 * H;
/** 장관 사건 사이(2~4일) · 답할 시간 */
export const EVENT_GAP_MS: [number, number] = [2 * DAY, 4 * DAY];
export const EVENT_MS = DAY;
export const LEGACY_MULT = 1.03;

/* ───────── 2 청문회 문답 ───────── */
export type QuizAns = 'explain' | 'data' | 'calm';
export const QUIZ_ANS: Record<QuizAns, { icon: string; name: string }> = {
  explain: { icon: '🗣️', name: '소신껏 설명' },
  data: { icon: '📑', name: '자료로 반박' },
  calm: { icon: '🙂', name: '침착하게 넘기기' },
};
/** 질문 갈래마다 통하는 답이 하나: 정책 질문 → 설명 · 의혹 질문 → 자료 · 흠집 내기 → 침착 */
export const QUIZ: Array<{ kind: '정책' | '의혹' | '흠집'; q: string; best: QuizAns }> = [
  { kind: '정책', q: '후보자는 이 부처를 맡으면 첫 100일 동안 무엇부터 하겠습니까?', best: 'explain' },
  { kind: '정책', q: '전임 장관의 정책을 뒤집겠다는 겁니까, 이어 가겠다는 겁니까?', best: 'explain' },
  { kind: '정책', q: '예산이 깎이면 어느 사업부터 줄일 생각입니까?', best: 'explain' },
  { kind: '정책', q: '후보자의 전문 분야와 이 부처가 무슨 상관입니까?', best: 'explain' },
  { kind: '의혹', q: '5년 전 재산이 갑자기 늘었습니다. 어떻게 된 일입니까?', best: 'data' },
  { kind: '의혹', q: '자녀의 채용 과정에 후보자가 전화를 넣었다는 제보가 있습니다.', best: 'data' },
  { kind: '의혹', q: '논문 일부가 다른 글과 똑같다는 지적이 있습니다.', best: 'data' },
  { kind: '의혹', q: '퇴직 뒤 자문료로 받은 돈의 출처를 밝히십시오.', best: 'data' },
  { kind: '흠집', q: '솔직히 지도자와 친해서 이 자리에 온 것 아닙니까?', best: 'calm' },
  { kind: '흠집', q: '후보자, 방금 웃었습니까? 국회를 무시하는 겁니까!', best: 'calm' },
  { kind: '흠집', q: '10년 전 인터뷰에서 한 말과 오늘 말이 다르군요. 어느 쪽이 거짓말입니까?', best: 'calm' },
  { kind: '흠집', q: '그 나이에 이 격무를 버틸 수 있겠습니까?', best: 'calm' },
];

/* ───────── 7 장관 사건 ───────── */
export type EvKind = 'scandal' | 'overwork' | 'merit';
export interface EvChoice { id: string; icon: string; name: string; text: string }
export const EVENTS: Record<EvKind, { icon: string; title: string; text: (n: string, m: string) => string; choices: EvChoice[] }> = {
  scandal: {
    icon: '📰', title: '장관 스캔들',
    text: (n, m) => `${m} ${n} 장관의 부적절한 처신이 보도됐어요. 어떻게 할까요?`,
    choices: [
      { id: 'cover', icon: '🛡️', name: '감싸기', text: '충성 +10 · 지지도 −3(12시간)' },
      { id: 'fire', icon: '👋', name: '해임', text: '자리에서 물러남 · 지지도 +2(12시간)' },
      { id: 'probe', icon: '🔎', name: '조사', text: '반반: 결백이면 지지도 +2, 사실이면 물러나고 신뢰도 +2' },
    ],
  },
  overwork: {
    icon: '😵', title: '장관 과로',
    text: (n, m) => `${m} ${n} 장관이 며칠째 집에 못 갔다고 해요.`,
    choices: [
      { id: 'rest', icon: '🛌', name: '휴가 보내기', text: '12시간 쉼 · 충성 +10' },
      { id: 'bonus', icon: '💵', name: '격려금', text: '나라 예산 −봉급 · 충성 +6' },
      { id: 'push', icon: '😐', name: '그대로 두기', text: '충성 −8' },
    ],
  },
  merit: {
    icon: '🏅', title: '장관의 큰 공로',
    text: (n, m) => `${m} ${n} 장관이 큰일을 해냈다고 칭찬이 자자해요.`,
    choices: [
      { id: 'medal', icon: '🎖️', name: '훈장 주기', text: '충성 +10 · 지지도 +2(12시간)' },
      { id: 'prize', icon: '💰', name: '포상금', text: '나라 예산 −봉급 · 충성 +15 · 경험치 +12' },
      { id: 'skip', icon: '😐', name: '넘어가기', text: '충성 −3' },
    ],
  },
};
/** 답이 없을 때 고르는 무난한 쪽 */
const EV_DEFAULT: Record<EvKind, string> = { scandal: 'probe', overwork: 'rest', merit: 'medal' };

/* ───────── 상태 ───────── */
export interface HiringState {
  seed: number;
  search: { want: PoolWant; grade: '우수' | '영웅'; endMs: number } | null;
  quiz: { pid: number; min: MinistryId; qs: number[] } | null;
  /** 주간 성적표(마지막 것) */
  weekly: { week: number; rows: Array<{ min: MinistryId; name: string; grade: string }>; seen: boolean } | null;
  /** 마지막으로 개각한 주 */
  shuffleWeek: number;
  offers: Array<{ pid: number; from: string; endMs: number; talked?: boolean }>;
  event: { pid: number; kind: EvKind; endMs: number } | null;
  eventMs: number;
  /** 부처에 남은 명장관 이름 */
  legacy: Partial<Record<MinistryId, string>>;
  /** 부처별 지금 장관(바뀜을 알아채려고) */
  seats: Partial<Record<MinistryId, { pid: number; name: string }>>;
}
export const newHiring = (seed: number, nowMs: number): HiringState => ({ seed: (seed ^ 0x51a7) >>> 0, search: null, quiz: null, weekly: null, shuffleWeek: -1, offers: [], event: null, eventMs: nowMs + 3 * DAY, legacy: {}, seats: {} });
export const hiringOf = (s: GameState): HiringState => s.hiring ?? newHiring(s.cabinet?.seed ?? 1, s.worldMs);
const dayIncome = (s: GameState) => Math.max(200, budgetPerDay(s, s.player.countryId) * 24);
const pay = (s: GameState, v: number): GameState => {
  const me = s.player.countryId;
  return { ...s, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - v } } };
};
const treasury = (s: GameState) => s.nations[s.player.countryId]?.treasury ?? 0;
function mut(s: GameState, f: (h: HiringState, c: CabinetState, ns: GameState) => GameState | void): GameState {
  const h = structuredClone(hiringOf(s));
  const c = structuredClone(cabinetOf(s));
  const ns: GameState = { ...s, hiring: h, cabinet: c };
  return f(h, c, ns) ?? ns;
}
const say = (s: GameState, c: CabinetState, text: string): GameState => {
  const ns = { ...s, world: { ...s.world, events: [...s.world.events] } };
  note(ns, text);
  cabLog(c, text);
  return ns;
};

/* ───────── 1 지정 탐색 ───────── */
export const searchCost = (s: GameState, grade: '우수' | '영웅') => Math.round(dayIncome(s) * SEARCH_COST[grade]);
export function canSearch(s: GameState, grade: '우수' | '영웅'): string | null {
  if (hiringOf(s).search) return '이미 찾는 중이에요';
  if (grade === '영웅' && actOf(s.world) < 2 && s.world.act != null) return '영웅 탐색은 2장부터 할 수 있어요';
  if (treasury(s) < searchCost(s, grade)) return `나라 예산 ${searchCost(s, grade).toLocaleString('ko-KR')}이 필요해요`;
  return null;
}
export function startSearch(s: GameState, want: PoolWant, grade: '우수' | '영웅'): GameState {
  if (canSearch(s, grade)) return s;
  return mut(pay(s, searchCost(s, grade)), (h, c, ns) => {
    h.search = { want, grade, endMs: ns.worldMs + SEARCH_MS };
    cabLog(c, `🔭 지정 탐색을 시작했어요(${want.spec ?? '분야 무관'} · ${want.faction ?? '성향 무관'} · ${grade} 이상). 12시간 뒤 후보 3명.`);
  });
}
function finishSearch(h: HiringState, c: CabinetState, ns: GameState): string {
  const sr = h.search!;
  const rng = new Rng(h.seed);
  const taken = takenNames(c, ns);
  const origins = originsFor(sr.want);
  const names: string[] = [];
  for (let i = 0; i < 3; i++) {
    // 영웅 조건: 한 명은 영웅(전설 10%), 나머지는 우수 이상 · 우수 조건: 모두 우수(영웅 10%)
    const grade: Grade = sr.grade === '영웅' && i === 0 ? (rng.chance(0.1) ? '전설' : '영웅') : rng.chance(0.1) ? '영웅' : '우수';
    const p = genPerson(c, rng, { country: ns.player.countryId, group: '인재', age: [46, 68], grade, origin: rng.pick(origins) }, ns.worldMs, taken);
    if (sr.want.spec) p.spec = sr.want.spec;
    if (sr.want.faction) p.faction = sr.want.faction;
    p.career = ['🔭 지정 탐색으로 명단에 올라옴'];
    c.people.push(p);
    names.push(`${GRADES[grade].icon}${p.name}`);
  }
  trimPool(c);
  giveFaces(c);
  h.seed = rng.seed;
  h.search = null;
  return `🔭 지정 탐색 끝: 후보 ${names.join(' · ')}이(가) 인재 명단에 올라왔어요.`;
}

/* ───────── 2 청문회 문답 ───────── */
/** 장관을 앉힌 바로 뒤에 부른다(인사를 맡겼으면 문답 없이 지나감) */
export function openQuiz(s: GameState, pid: number, min: MinistryId): GameState {
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!p || p.seat?.kind !== 'min' || p.seat.id !== min || s.style?.hands.hr === 'delegate') return s;
  return mut(s, (h) => {
    const rng = new Rng(h.seed);
    const pool = QUIZ.map((_, i) => i);
    const qs: number[] = [];
    while (qs.length < QUIZ_N) qs.push(pool.splice(Math.floor(rng.next() * pool.length), 1)[0]);
    h.seed = rng.seed;
    h.quiz = { pid, min, qs };
  });
}
export function answerQuiz(s: GameState, picks: QuizAns[]): GameState {
  const q = hiringOf(s).quiz;
  if (!q) return s;
  const right = q.qs.filter((qi, i) => QUIZ[qi].best === picks[i]).length;
  const ok = right >= QUIZ_PASS;
  let out = mut(s, (h, c, ns) => {
    h.quiz = null;
    const p = c.people.find((x) => x.id === q.pid);
    if (!p) return;
    if (ok) {
      p.loyalty = clamp(p.loyalty + 10);
      addCareer(p, `🎤 청문회를 잘 넘김(${right}/${QUIZ_N})`, ns.worldMs);
    }
    return say(ns, c, ok ? `🎤 ${p.name} 후보가 청문회 질문 ${right}개를 막아 냈어요. 충성 +10` : `🎤 ${p.name} 후보가 청문회에서 쩔쩔맸어요(${right}/${QUIZ_N}). 지지도 −2(12시간)`);
  });
  if (!ok) out = addPresMod(out, '🎤 청문회 진땀', -2, 12);
  return out;
}
export const skipQuiz = (s: GameState): GameState => (hiringOf(s).quiz ? mut(s, (h) => void (h.quiz = null)) : s);

/** 장관 임명 + 청문회 문답 열기(화면에서 쓰는 한 줄) */
export const appointAsk = (s: GameState, pid: number, min: MinistryId): GameState => openQuiz(appointMinister(s, pid, min), pid, min);

/* ───────── 4 주간 성적표와 개각 ───────── */
export const weekOf = (s: GameState) => Math.floor(s.worldMs / WEEK_MS);
export const canReshuffle = (s: GameState): string | null => (hiringOf(s).shuffleWeek === weekOf(s) ? '개각은 일주일에 한 번만 할 수 있어요' : cabinetOf(s).hearing ? '청문회가 끝난 뒤에 할 수 있어요' : null);
/** 개각: 여러 자리를 한 번에 바꿈. 청문회 없이 바로 앉고 2시간 뒤부터 일함. 2명 이상이면 지지도 +3(하루) */
export function reshuffle(s: GameState, moves: Array<{ pid: number; min: MinistryId }>): GameState {
  if (canReshuffle(s) || !moves.length) return s;
  let done = 0;
  let out = mut(s, (h, c, ns) => {
    const names: string[] = [];
    for (const mv of moves) {
      const p = c.people.find((x) => x.id === mv.pid);
      if (!p || p.group !== '내각' || p.post) continue;
      const old = ministerOf(c, mv.min);
      if (old?.id === p.id) continue;
      if (!old && !(p.seat?.kind === 'min') && ministerCount(c) >= ministerSlotsOf(ns)) continue;
      if (old) {
        old.seat = null;
        addCareer(old, `↩️ 개각으로 ${ministryById(mv.min).name} 장관에서 물러남`, ns.worldMs);
      }
      p.seat = { kind: 'min', id: mv.min };
      p.readyMs = ns.worldMs + RESHUFFLE_REST_MS;
      addCareer(p, `🔄 개각으로 ${ministryById(mv.min).name} 장관`, ns.worldMs);
      names.push(`${ministryById(mv.min).name} ${p.name}`);
      done++;
    }
    if (!done) return;
    h.shuffleWeek = weekOf(ns);
    return say(ns, c, `🔄 개각 발표: ${names.join(' · ')}. 새 장관은 2시간 뒤부터 일해요.${done >= 2 ? ` 지지도 +${RESHUFFLE_APPROVAL}(하루)` : ''}`);
  });
  if (done >= 2) out = addPresMod(out, '🔄 개각', RESHUFFLE_APPROVAL, 24);
  return out;
}
export const seeWeekly = (s: GameState): GameState => (hiringOf(s).weekly && !hiringOf(s).weekly!.seen ? mut(s, (h) => void (h.weekly!.seen = true)) : s);

/* ───────── 6 인재 빼가기 ───────── */
export const raiseCost = (p: Person) => p.pay * 2;
/** 봉급 인상: 반드시 붙잡음(충성 +25, 봉급 ×1.2) */
export function keepRaise(s: GameState, pid: number): GameState {
  const o = hiringOf(s).offers.find((x) => x.pid === pid);
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!o || !p || treasury(s) < raiseCost(p)) return s;
  return mut(pay(s, raiseCost(p)), (h, c, ns) => {
    const q = c.people.find((x) => x.id === pid)!;
    q.loyalty = clamp(q.loyalty + 25);
    q.pay = Math.round(q.pay * 1.2);
    addCareer(q, '💵 다른 나라의 제안을 뿌리침(봉급 인상)', ns.worldMs);
    h.offers = h.offers.filter((x) => x.pid !== pid);
    return say(ns, c, `💵 ${q.name}의 봉급을 올려 붙잡았어요. 충성 +25`);
  });
}
/** 면담 성공 확률: 지도자 신뢰도와 그 사람 충성에 따라 35~85% */
export const talkChance = (s: GameState, p: Person) => Math.max(0.35, Math.min(0.85, 0.3 + s.officer.trust / 200 + p.loyalty / 200 + (p.trait === '충직' ? 0.15 : p.trait === '야심' ? -0.1 : 0)));
/** 면담: 돈은 안 들지만 한 번뿐이고 실패할 수 있음 */
export function keepTalk(s: GameState, pid: number): GameState {
  const o = hiringOf(s).offers.find((x) => x.pid === pid);
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!o || !p || o.talked) return s;
  return mut(s, (h, c, ns) => {
    const rng = new Rng(h.seed);
    const ok = rng.chance(talkChance(ns, p));
    h.seed = rng.seed;
    const q = c.people.find((x) => x.id === pid)!;
    if (ok) {
      q.loyalty = clamp(q.loyalty + 15);
      h.offers = h.offers.filter((x) => x.pid !== pid);
      return say(ns, c, `☕ ${q.name}와(과) 면담했어요. 남기로 했어요. 충성 +15`);
    }
    h.offers.find((x) => x.pid === pid)!.talked = true;
    return say(ns, c, `☕ ${q.name}와(과) 면담했지만 마음을 돌리지 못했어요. 봉급 인상이 남았어요.`);
  });
}

/* ───────── 7 장관 사건 ───────── */
export function answerEvent(s: GameState, choice: string): GameState {
  const ev = hiringOf(s).event;
  if (!ev) return s;
  const p0 = cabinetOf(s).people.find((x) => x.id === ev.pid);
  if (!p0) return mut(s, (h) => void (h.event = null));
  let mod: [string, number] | null = null;
  let trust = 0;
  let cost = 0;
  if ((choice === 'bonus' || choice === 'prize') && treasury(s) < p0.pay) return s;
  let out = mut(s, (h, c, ns) => {
    h.event = null;
    const p = c.people.find((x) => x.id === ev.pid)!;
    const m = p.seat ? ministryById(p.seat.id).name : '';
    const out2 = (t: string) => say(ns, c, t);
    const leave = () => {
      addCareer(p, `👋 ${m} 장관에서 물러남`, ns.worldMs);
      p.seat = null;
      p.loyalty = clamp(p.loyalty - 15);
    };
    switch (`${ev.kind}/${choice}`) {
      case 'scandal/cover':
        p.loyalty = clamp(p.loyalty + 10);
        mod = ['📰 장관 감싸기', -3];
        return out2(`🛡️ ${p.name} 장관을 감쌌어요. 충성 +10 · 지지도 −3(12시간)`);
      case 'scandal/fire':
        leave();
        mod = ['👋 스캔들 장관 해임', 2];
        return out2(`👋 ${p.name}을(를) ${m} 장관에서 해임했어요. 지지도 +2(12시간)`);
      case 'scandal/probe': {
        const rng = new Rng(h.seed);
        const clean = rng.chance(p.hidden === '비리 전력' ? 0.15 : p.trait === '청렴' ? 0.8 : 0.5);
        h.seed = rng.seed;
        if (clean) {
          p.loyalty = clamp(p.loyalty - 5);
          mod = ['🔎 조사 결과 결백', 2];
          return out2(`🔎 조사해 보니 ${p.name} 장관은 결백했어요. 지지도 +2(12시간) · 충성 −5`);
        }
        leave();
        trust = 2;
        return out2(`🔎 조사해 보니 사실이었어요. ${p.name}이(가) ${m} 장관에서 물러났어요. 신뢰도 +2`);
      }
      case 'overwork/rest':
        p.readyMs = ns.worldMs + 12 * H;
        p.loyalty = clamp(p.loyalty + 10);
        return out2(`🛌 ${p.name} 장관을 12시간 쉬게 했어요. 충성 +10`);
      case 'overwork/bonus':
        cost = p.pay;
        p.loyalty = clamp(p.loyalty + 6);
        return out2(`💵 ${p.name} 장관에게 격려금을 줬어요. 충성 +6`);
      case 'overwork/push':
        p.loyalty = clamp(p.loyalty - 8);
        return out2(`😐 ${p.name} 장관은 오늘도 야근이에요. 충성 −8`);
      case 'merit/medal':
        p.loyalty = clamp(p.loyalty + 10);
        mod = ['🎖️ 장관 훈장', 2];
        addCareer(p, '🎖️ 훈장을 받음', ns.worldMs);
        return out2(`🎖️ ${p.name} 장관에게 훈장을 줬어요. 충성 +10 · 지지도 +2(12시간)`);
      case 'merit/prize':
        cost = p.pay;
        p.loyalty = clamp(p.loyalty + 15);
        p.xp = (p.xp ?? 0) + 12;
        return out2(`💰 ${p.name} 장관에게 포상금을 줬어요. 충성 +15 · 경험치 +12`);
      default:
        p.loyalty = clamp(p.loyalty - 3);
        return out2(`😐 ${p.name} 장관의 공로를 그냥 넘겼어요. 충성 −3`);
    }
  });
  if (mod) out = addPresMod(out, mod[0], mod[1], 12);
  if (trust) out = { ...out, officer: { ...out.officer, trust: clamp(out.officer.trust + trust) } };
  if (cost) out = pay(out, cost);
  return out;
}

/** 본부·탭 배지: 내가 답할 인사 현안 수 */
export const hiringBadge = (s: GameState) => {
  const h = hiringOf(s);
  return (h.event ? 1 : 0) + h.offers.length + (h.quiz ? 1 : 0) + (h.weekly && !h.weekly.seen ? 1 : 0);
};

/* ───────── 15분마다 ───────── */
export function hiringTick(s: GameState, tickMs: number): GameState {
  if (!s.cabinet || s.ending) return s;
  const act = s.world.act != null ? actOf(s.world) : 3;
  const delegate = s.style?.hands.hr === 'delegate';
  let auto: Array<() => (x: GameState) => GameState> = [];
  let out = mut(s, (h, c, ns0) => {
    let ns = ns0;
    const rng = new Rng(h.seed);
    const notes: string[] = [];
    // 5 차관 경력 쌓기
    for (const p of c.people) if (p.seat?.kind === 'vice') p.viceMs = (p.viceMs ?? 0) + tickMs;
    // 5·8 장관이 바뀐 자리 살피기
    for (const m of MINISTRIES) {
      const now = ministerOf(c, m.id);
      const was = h.seats[m.id];
      if ((was?.pid ?? 0) === (now?.id ?? 0)) continue;
      if (was && !h.legacy[m.id] && (cardOf(ns, m.id)?.a ?? 0) >= 10) {
        h.legacy[m.id] = was.name;
        notes.push(`🏅 명장관 ${was.name}이(가) 물러났지만 ${m.name}에 유산이 남았어요. 부처 힘 영구 +3%`);
      }
      if (now && (now.viceMs ?? 0) >= VICE_MS && !now.viceUp) {
        const lv = Math.min(lvCap(now), lvOf(now) + VICE_LV);
        now.xp = Math.max(now.xp ?? 0, 1.2 * (lv - 1) * (lv - 1));
        now.viceUp = true;
        addCareer(now, `⬆️ 차관에서 장관으로 승진(Lv${lv})`, ns.worldMs);
        notes.push(`⬆️ 차관 출신 ${now.name}이(가) ${m.name} 장관이 됐어요. 바로 Lv${lv}`);
      }
      if (now) h.seats[m.id] = { pid: now.id, name: now.name };
      else delete h.seats[m.id];
    }
    // 1 지정 탐색
    if (h.search && ns.worldMs >= h.search.endMs) {
      h.seed = rng.seed;
      notes.push(finishSearch(h, c, ns));
      rng.seed = h.seed;
    }
    // 4 주간 성적표
    const wk = weekOf(ns) - 1;
    if (wk >= 0 && (h.weekly?.week ?? -1) < wk) {
      const rows = MINISTRIES.flatMap((m) => {
        const p = ministerOf(c, m.id);
        const cd = cardOf(ns, m.id);
        return p && cd ? [{ min: m.id, name: p.name, grade: cd.grade }] : [];
      });
      h.weekly = { week: wk, rows, seen: !rows.length };
      if (rows.length) notes.push(`📊 ${wk + 1}주차 내각 성적표가 나왔어요. ${rows.filter((r) => r.grade === 'A').length}개 부처 A, ${rows.filter((r) => r.grade === 'D' || r.grade === 'F').length}개 부처 D 이하.`);
    } else if (wk < 0 && !h.weekly) h.weekly = { week: -1, rows: [], seen: true };
    // 6 인재 빼가기(3장부터, 한 번에 한 명)
    h.offers = h.offers.filter((o) => c.people.some((p) => p.id === o.pid && p.seat?.kind === 'min'));
    for (const o of [...h.offers]) {
      if (ns.worldMs < o.endMs) continue;
      const p = c.people.find((x) => x.id === o.pid)!;
      const to = COUNTRIES.find((x) => x.id === o.from);
      c.people = c.people.filter((x) => x.id !== o.pid);
      h.offers = h.offers.filter((x) => x.pid !== o.pid);
      notes.push(`🧲 ${p.name} 장관이 ${to?.name ?? '다른 나라'}(으)로 떠났어요(붙잡지 않았어요).`);
    }
    if (act >= 3 && !h.offers.length) {
      const weak = c.people.filter((p) => p.seat?.kind === 'min' && p.loyalty < OFFER_LOYALTY && p.trait !== '충직' && !p.buddy);
      if (weak.length && rng.chance(0.02 * (tickMs / H) * weak.length)) {
        const p = rng.pick(weak);
        const from = rng.pick(COUNTRIES.filter((x) => x.id !== ns.player.countryId && !ns.world.out?.[x.id])).id;
        h.offers.push({ pid: p.id, from, endMs: ns.worldMs + OFFER_MS });
        notes.push(`🧲 ${COUNTRIES.find((x) => x.id === from)!.name}이(가) ${p.name} 장관을 데려가려 해요. 12시간 안에 붙잡으세요(봉급 인상·면담).`);
        if (delegate) auto.push(() => (x) => (treasury(x) * 0.2 >= raiseCost(p) ? keepRaise(x, p.id) : keepTalk(x, p.id)));
      }
    }
    // 7 장관 사건
    if (h.event && (ns.worldMs >= h.event.endMs || !c.people.some((p) => p.id === h.event!.pid && p.seat?.kind === 'min'))) {
      const ev = h.event;
      if (c.people.some((p) => p.id === ev.pid && p.seat?.kind === 'min')) auto.push(() => (x) => answerEvent(x, EV_DEFAULT[ev.kind]));
      else h.event = null;
    }
    if (!h.event && ns.worldMs >= h.eventMs) {
      h.eventMs = ns.worldMs + Math.round(EVENT_GAP_MS[0] + rng.next() * (EVENT_GAP_MS[1] - EVENT_GAP_MS[0]));
      const list = c.people.filter((p) => p.seat?.kind === 'min');
      if (list.length) {
        const p = rng.pick(list);
        const r = rng.next();
        const kind: EvKind = p.hidden === '비리 전력' && r < 0.6 ? 'scandal' : r < 0.25 ? 'scandal' : r < 0.6 ? 'overwork' : 'merit';
        h.event = { pid: p.id, kind, endMs: ns.worldMs + EVENT_MS };
        notes.push(`${EVENTS[kind].icon} ${EVENTS[kind].title}: ${ministryById(p.seat!.id).name} ${p.name} 장관. 하루 안에 정해 주세요.`);
        if (delegate) auto.push(() => (x) => answerEvent(x, EV_DEFAULT[kind]));
      }
    }
    h.seed = rng.seed;
    if (notes.length) {
      ns = { ...ns, world: { ...ns.world, events: [...ns.world.events] } };
      for (const t of notes) {
        note(ns, t);
        cabLog(c, t);
      }
    }
    return ns;
  });
  for (const f of auto) out = f()(out);
  auto = [];
  return out;
}
