// 11-29 인물 개편 3: 인재를 얻는 길 8가지(대장 결정 "카드 하나 + 명단 줄이기")
//  📝 공채: 하루 2번(12시간마다) 3명 중 1명 골라 바로 내 사람으로(무료). 인사수석이 유능하면 등급이 오름
//  🤝 장관 추천: 6시간마다 앉아 있는 장관 한 명이 자기 분야 사람을 명단에 올림(그 장관과 궁합)
//  🚌 고향 발굴: 도시마다 숨은 인재 1명(순방을 마치면 우수 이상 확정, tour.ts)
//  🎓 사관학교·대학 졸업: 7일마다 젊은 인재 3명(교육부 힘이 크면 등급이 오름)
//  🌐 스카우트: 다른 나라 외교·국방장관을 정보·예산으로 빼 옴(성공 약 30%, 국정원 힘이 크면 더)
//  📒 인맥·정적 포섭: 지금 그대로(meet.ts)
//  🏆 장 보상: 장을 처음 넘길 때 영웅 이상 1명(acts.ts)
//  💎 인재 초빙: cabinet.ts refreshPool(💎30)
import { countryById } from '../data/world';
import { GRADES, ministryById, type Grade, type PersonOrigin } from '../data/cabinet';
import { addCareer, cabLog, cabinetOf, genPerson, giveFaces, ministryPower, postPower, takenNames, trimPool, type CabinetState, type Person } from './cabinet';
import { Rng } from './rng';
import { priceBase, type GameState } from './state';

const H = 3600e3;
export const EXAM_EVERY_MS = 12 * H;
export const EXAM_PICK = 3;
export const REC_EVERY_MS = 6 * H;
export const GRAD_EVERY_MS = 7 * 24 * H;
export const GRAD_N = 3;
export const POACH_INTEL = 40;
export const POACH_DAYS = 1;
export const POACH_BASE = 0.3;
export const POACH_COOL_MS = 24 * H;

export interface TalentState {
  /** 공채: 다음 공고 시각 · 지금 고를 수 있는 후보(명단과 따로) */
  examMs: number;
  exam: Person[];
  recMs: number;
  gradMs: number;
  /** 졸업 기수 */
  gradN: number;
  /** 스카우트 실패 뒤 기다림(사람 id → 시각) */
  poachCool: Record<number, number>;
}
type Cab = CabinetState & { talent?: TalentState };

export function talentOf(s: GameState): TalentState {
  const t = (cabinetOf(s) as Cab).talent;
  return t ?? { examMs: s.worldMs, exam: [], recMs: s.worldMs + REC_EVERY_MS, gradMs: s.worldMs + GRAD_EVERY_MS, gradN: 0, poachCool: {} };
}
function withTalent(s: GameState, f: (c: Cab, t: TalentState, rng: Rng) => void): GameState {
  const c = structuredClone(cabinetOf(s)) as Cab;
  const t = structuredClone(talentOf(s));
  const rng = new Rng(c.seed);
  f(c, t, rng);
  c.seed = rng.seed;
  c.talent = t;
  // 공채 후보도 얼굴을 같이 나눔(판 안에서 겹치지 않게)
  const ids = new Set(t.exam.map((p) => p.id));
  c.people.push(...t.exam);
  giveFaces(c);
  t.exam = c.people.filter((p) => ids.has(p.id));
  c.people = c.people.filter((p) => !ids.has(p.id));
  return { ...s, cabinet: c };
}

/** 등급 주사위: up(0~1)이 크면 좋은 등급 쪽으로 */
function rollGrade(rng: Rng, base: [number, number, number], up: number): Grade {
  const [hero, good, leg] = base;
  const r = rng.next();
  const k = 1 + Math.max(0, Math.min(1, up));
  if (r < leg * k) return '전설';
  if (r < (leg + hero) * k) return '영웅';
  if (r < (leg + hero + good) * k) return '우수';
  return '일반';
}

/* ───────── 📝 공채 ───────── */
const EXAM_ORIGINS: PersonOrigin[] = ['econ', 'diplomat', 'lawyer', 'prosecutor', 'mayor', 'scientist', 'professor', 'journalist', 'exec', 'soldier'];
export const examUp = (s: GameState) => Math.min(1, postPower(s, 'hr') * 0.5);
export function canExam(s: GameState, i: number): string | null {
  const t = talentOf(s);
  if (!t.exam.length) return '다음 공채를 기다려요';
  if (i < 0 || i >= t.exam.length) return '없는 후보예요';
  return null;
}
/** 공채 후보 한 명을 골라 내 사람으로(나머지는 돌아감) */
export function takeExam(s: GameState, i: number): GameState {
  if (canExam(s, i)) return s;
  return withTalent(s, (c, t) => {
    const p = t.exam[i];
    p.group = '내각';
    p.known = true;
    p.sinceMs = s.worldMs;
    addCareer(p, '📝 공채로 들어옴', s.worldMs);
    c.people.push(p);
    t.exam = [];
    cabLog(c, `📝 공채에서 ${GRADES[p.grade].icon}${p.name}을(를) 뽑았어요.`);
  });
}

/* ───────── 🌐 스카우트 ───────── */
export const poachChance = (s: GameState) => Math.min(0.6, POACH_BASE + ministryPower(s, 'nis') * 0.1);
export const poachCost = (s: GameState) => Math.round(priceBase(s) * POACH_DAYS);
export function canPoach(s: GameState, pid: number): string | null {
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!p || p.group !== '외국') return '다른 나라 장관만 데려올 수 있어요';
  const cool = talentOf(s).poachCool[pid] ?? 0;
  if (cool > s.worldMs) return '얼마 전 실패해서 경계하고 있어요(하루 뒤)';
  if (s.officer.intel < POACH_INTEL) return `정보 ${POACH_INTEL} 필요`;
  if ((s.nations[s.player.countryId]?.treasury ?? 0) < poachCost(s)) return `나라 예산 ${poachCost(s).toLocaleString('ko-KR')} 필요`;
  return null;
}
/** 스카우트 시도. 성공하면 명단에(그 나라엔 새 장관), 실패하면 하루 경계 */
export function poach(s: GameState, pid: number): { state: GameState; ok: boolean } {
  if (canPoach(s, pid)) return { state: s, ok: false };
  const me = s.player.countryId;
  const chance = poachChance(s);
  let ok = false;
  let ns: GameState = { ...s, officer: { ...s.officer, intel: s.officer.intel - POACH_INTEL }, nations: { ...s.nations, [me]: { ...s.nations[me], treasury: s.nations[me].treasury - poachCost(s) } } };
  ns = withTalent(ns, (c, t, rng) => {
    const p = c.people.find((x) => x.id === pid)!;
    ok = rng.chance(chance);
    if (!ok) {
      t.poachCool[pid] = s.worldMs + POACH_COOL_MS;
      cabLog(c, `🌐 ${p.name}(${countryById(p.country).name}) 스카우트에 실패했어요.`);
      return;
    }
    const was = p.title ?? `${countryById(p.country).name} 인사`;
    p.group = '인재';
    p.title = `망명한 ${was}`;
    p.sinceMs = s.worldMs;
    p.known = true;
    addCareer(p, `🌐 ${was}에서 스카우트`, s.worldMs);
    // 그 나라엔 새 장관
    const nu = genPerson(c, rng, { country: p.country, group: '외국', origin: p.origin, age: [52, 66], title: was }, s.worldMs, takenNames(c, s));
    nu.known = true;
    c.people.push(nu);
    trimPool(c);
    cabLog(c, `🌐 ${countryById(p.country).name}의 ${was} ${p.name}을(를) 데려왔어요!`);
  });
  return { state: ns, ok };
}

/* ───────── 🏆 장 보상 ───────── */
/** 장을 처음 넘길 때 영웅 이상 한 명(acts.ts가 부름) */
export function actHero(s: GameState, act: number): GameState {
  return withTalent(s, (c, _t, rng) => {
    const grade: Grade = act >= 3 && rng.chance(0.5) ? '전설' : rng.chance(0.25) ? '전설' : '영웅';
    const p = genPerson(c, rng, { country: s.player.countryId, group: '인재', grade, age: [44, 62] }, s.worldMs, takenNames(c, s));
    p.known = true;
    addCareer(p, `🏆 ${act}장 보상으로 합류`, s.worldMs);
    c.people.push(p);
    trimPool(c);
    cabLog(c, `🏆 ${act}장 보상: ${GRADES[grade].icon}${grade} ${p.name}이(가) 명단에 올랐어요.`);
  });
}

/* ───────── 시간 흐름: 공채 공고 · 장관 추천 · 졸업 ───────── */
export function talentTick(s: GameState): GameState {
  if (!s.cabinet) return s;
  const t0 = talentOf(s);
  const due = s.worldMs >= t0.examMs || s.worldMs >= t0.recMs || s.worldMs >= t0.gradMs || !(s.cabinet as Cab).talent;
  if (!due) return s;
  const me = s.player.countryId;
  const notes: string[] = [];
  const ns = withTalent(s, (c, t, rng) => {
    const taken = takenNames(c, s);
    // 📝 공채: 지난 공고는 사라지고 새 후보 3명
    if (s.worldMs >= t.examMs) {
      t.examMs = s.worldMs + EXAM_EVERY_MS;
      const up = examUp(s);
      t.exam = Array.from({ length: EXAM_PICK }, () => {
        const p = genPerson(c, rng, { country: me, group: '인재', origin: rng.pick(EXAM_ORIGINS), grade: rollGrade(rng, [0.06, 0.36, 0.01], up), age: [34, 52] }, s.worldMs, taken);
        p.known = true;
        return p;
      });
      notes.push(`📝 공채 공고: 후보 ${EXAM_PICK}명 중 한 명을 고르세요.`);
    }
    // 🤝 장관 추천
    if (s.worldMs >= t.recMs) {
      t.recMs = s.worldMs + REC_EVERY_MS;
      const mins = c.people.filter((p) => p.group === '내각' && p.seat?.kind === 'min');
      if (mins.length) {
        const m = rng.pick(mins);
        const min = ministryById(m.seat!.id);
        const p = genPerson(c, rng, { country: me, group: '인재', grade: rollGrade(rng, [0.08, 0.4, 0.01], m.loyalty >= 80 ? 0.3 : 0), age: [42, 60] }, s.worldMs, taken);
        p.spec = rng.pick(min.spec);
        p.faction = m.faction;
        p.pals.push(m.id);
        m.pals.push(p.id);
        addCareer(p, `🤝 ${m.name} ${min.short} 장관 추천`, s.worldMs);
        c.people.push(p);
        trimPool(c);
        notes.push(`🤝 ${m.name} 장관이 ${p.name}(${p.spec})을(를) 추천했어요.`);
      }
    }
    // 🎓 졸업
    if (s.worldMs >= t.gradMs) {
      t.gradMs = s.worldMs + GRAD_EVERY_MS;
      t.gradN += 1;
      const up = Math.min(1, ministryPower(s, 'moe') * 0.4 + ministryPower(s, 'mnd') * 0.2);
      const origins: PersonOrigin[] = ['soldier', 'scientist', 'professor', 'diplomat', 'econ', 'commando'];
      for (let i = 0; i < GRAD_N; i++) {
        const p = genPerson(c, rng, { country: me, group: '인재', origin: rng.pick(origins), grade: rollGrade(rng, [0.05, 0.3, 0.005], up), age: [40, 47] }, s.worldMs, taken);
        addCareer(p, `🎓 ${t.gradN}기 졸업(사관학교·대학)`, s.worldMs);
        c.people.push(p);
      }
      trimPool(c);
      notes.push(`🎓 ${t.gradN}기 졸업생 ${GRAD_N}명이 인재 명단에 올랐어요.`);
    }
    for (const n of notes) cabLog(c, n);
  });
  return ns;
}
