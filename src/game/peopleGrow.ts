// 11-29 인물 개편 4: 자리에 앉힌 뒤에도 키우고 쓸 일(특기 발동 · 승진 사다리 · 팀 궁합 · 인물 이야기 · 다음 판 유산)
import { GRADES, ministryById, type MinistryId, type PersonOrigin, type SpecId } from '../data/cabinet';
import { ALL_STATS } from '../data/stats2';
import { addCareer, cabLog, cabinetOf, giveFaces, lvOf, ministerOf, type CabinetState, type CabBuff, type Person } from './cabinet';
import type { GameState } from './state';

const H = 3600e3;
export const SKILL_COOL_MS = 24 * H;
export const SKILL_MS = 12 * H;

/* ───────── ⚡ 특기 발동(하루 1번) ───────── */
export interface SkillDef {
  icon: string;
  name: string;
  text: string;
  key: CabBuff['key'];
  v: number;
}
/** 특화마다 특기 하나(자리에 앉아 있어야 씀). 2번째 특기(각성)는 인물 이야기 3장을 끝내면 효과 1.5배 */
export const SKILLS: Record<SpecId, SkillDef> = {
  경제통: { icon: '📈', name: '긴급 재정', text: '경제 점수 +8(12시간)', key: 'econScore', v: 8 },
  외교통: { icon: '🌙', name: '밤샘 협상', text: '외교 점수 +8(12시간)', key: 'diploScore', v: 8 },
  행정통: { icon: '🗂️', name: '규제 정비', text: '자원 생산 +5%(12시간)', key: 'res', v: 0.05 },
  복지통: { icon: '🏥', name: '민생 현장', text: '사회 점수 +8(12시간)', key: 'socScore', v: 8 },
  과학자: { icon: '🔬', name: '연구 돌파', text: '생산·건설 +5%(12시간)', key: 'build', v: 0.05 },
  홍보통: { icon: '📣', name: '여론 반전', text: '지지도 +3(12시간)', key: 'approval', v: 3 },
  육군통: { icon: '🪖', name: '야전 점검', text: '안보 점수 +8(12시간)', key: 'secScore', v: 8 },
  해군통: { icon: '⚓', name: '해상 시위', text: '안보 점수 +6 · 외교 +2(12시간)', key: 'secScore', v: 6 },
  공군통: { icon: '✈️', name: '긴급 출격 태세', text: '안보 점수 +8(12시간)', key: 'secScore', v: 8 },
  정보통: { icon: '🕵️', name: '방첩 강화', text: '적 공작 막기(12시간)', key: 'counter', v: 1 },
  군수통: { icon: '📦', name: '보급 총동원', text: '생산·건설 +6%(12시간)', key: 'build', v: 0.06 },
};
export const skillOf = (p: Person) => SKILLS[p.spec];
/** 특기를 쓸 수 있는지 */
export function canSkill(s: GameState, pid: number): string | null {
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!p || p.group !== '내각') return '내 사람만 써요';
  if (!p.seat && !p.post) return '자리에 앉아 있어야 써요';
  if ((p.skillMs ?? -Infinity) > s.worldMs - SKILL_COOL_MS) return '오늘은 이미 썼어요(하루 1번)';
  return null;
}
export function useSkill(s: GameState, pid: number): GameState {
  if (canSkill(s, pid)) return s;
  const c = structuredClone(cabinetOf(s));
  const p = c.people.find((x) => x.id === pid)!;
  const sk = skillOf(p);
  const k = (p.story ?? 0) >= 3 ? 1.5 : 1;
  c.buffs = [...c.buffs.filter((b) => b.untilMs > s.worldMs), { key: sk.key, v: sk.v * k, untilMs: s.worldMs + SKILL_MS, why: `${p.name} ${sk.name}` }].slice(-16);
  if (p.spec === '해군통') c.buffs.push({ key: 'diploScore', v: 2 * k, untilMs: s.worldMs + SKILL_MS, why: `${p.name} ${sk.name}` });
  p.skillMs = s.worldMs;
  p.xp = (p.xp ?? 0) + 2;
  cabLog(c, `${sk.icon} ${p.name}의 특기 「${sk.name}」! ${sk.text}${k > 1 ? ' ×1.5(각성)' : ''}`);
  return { ...s, cabinet: c };
}

/* ───────── ⬆️ 승진 사다리: 차관 → 장관 → 국무총리 ───────── */
/** 승진할 때마다 레벨 상한 +2(최대 +4) */
export const PROMO_LV = 10;
export function canPromote(s: GameState, pid: number): string | null {
  const c = cabinetOf(s);
  const p = c.people.find((x) => x.id === pid);
  if (!p || p.group !== '내각') return '내 사람만';
  if (p.seat?.kind !== 'vice') return '차관만 장관으로 승진해요';
  if (lvOf(p) < PROMO_LV) return `Lv${PROMO_LV}부터`;
  return null;
}
/** 차관을 같은 부처 장관으로(장관이 있으면 그 장관은 내려와 쉼) */
export function promote(s: GameState, pid: number): GameState {
  if (canPromote(s, pid)) return s;
  const c = structuredClone(cabinetOf(s)) as CabinetState;
  const p = c.people.find((x) => x.id === pid)!;
  const min = p.seat!.id as MinistryId;
  const old = ministerOf(c, min);
  if (old) {
    old.seat = null;
    old.loyalty = Math.max(0, old.loyalty - 5);
    addCareer(old, `↩️ ${ministryById(min).name} 장관에서 물러남(차관 승진)`, s.worldMs);
  }
  p.seat = { kind: 'min', id: min };
  p.promo = Math.min(2, (p.promo ?? 0) + 1);
  p.loyalty = Math.min(100, p.loyalty + 10);
  addCareer(p, `⬆️ ${ministryById(min).name} 장관으로 승진`, s.worldMs);
  cabLog(c, `⬆️ ${p.name} 차관이 ${ministryById(min).name} 장관으로 승진했어요(레벨 상한 +2).`);
  return { ...s, cabinet: c };
}

/* ───────── 📖 인물 이야기(영웅·전설만, 3장) ───────── */
export const STORY_LV = [5, 12, 20];
const STORY: Record<'mil' | 'gov' | 'civ', [string, string, string]> = {
  mil: ['옛 부대 전우들이 찾아와 지난 작전의 진실을 털어놓았어요.', '전선 시찰에서 무너진 보급선을 직접 다시 이었어요.', '마지막 시험: 명령과 양심 사이에서 부하들을 지켜 냈어요. 특기가 각성했어요!'],
  gov: ['첫 부임지에서 막혔던 민원을 밤새 풀었어요.', '반대파의 거센 공격을 끝까지 설득으로 넘었어요.', '나라의 큰 결정을 앞두고 모든 걸 걸고 진언했어요. 특기가 각성했어요!'],
  civ: ['고향 사람들이 모여 그의 첫 성공을 축하했어요.', '세계 무대에서 이름이 처음으로 알려졌어요.', '평생의 꿈을 이루는 순간, 나라 전체가 박수를 보냈어요. 특기가 각성했어요!'],
};
const MIL: PersonOrigin[] = ['general', 'soldier', 'admiral', 'commando'];
const storyKind = (o: PersonOrigin): 'mil' | 'gov' | 'civ' => (MIL.includes(o) ? 'mil' : ['econ', 'diplomat', 'lawyer', 'prosecutor', 'mayor', 'partisan'].includes(o) ? 'gov' : 'civ');
export const hasStory = (p: Person) => p.grade === '영웅' || p.grade === '전설';
export function storyNext(p: Person): { ch: number; text: string; need: number } | null {
  if (!hasStory(p)) return null;
  const ch = p.story ?? 0;
  if (ch >= 3) return null;
  return { ch: ch + 1, text: STORY[storyKind(p.origin)][ch], need: STORY_LV[ch] };
}
export function canStory(s: GameState, pid: number): string | null {
  const p = cabinetOf(s).people.find((x) => x.id === pid);
  if (!p || p.group !== '내각') return '내 사람만';
  const n = storyNext(p);
  if (!n) return hasStory(p) ? '이야기를 모두 마쳤어요' : '영웅·전설만 이야기가 있어요';
  if (lvOf(p) < n.need) return `Lv${n.need}부터 ${n.ch}장`;
  return null;
}
/** 다음 장 보기: 1장 충성 +10 · 2장 가장 높은 스탯 +3 · 3장 특기 각성(×1.5) */
export function playStory(s: GameState, pid: number): GameState {
  if (canStory(s, pid)) return s;
  const c = structuredClone(cabinetOf(s));
  const p = c.people.find((x) => x.id === pid)!;
  const n = storyNext(p)!;
  if (n.ch === 1) p.loyalty = Math.min(100, p.loyalty + 10);
  if (n.ch === 2) {
    const top = ALL_STATS.reduce((a, b) => ((p.stats[b] ?? 0) > (p.stats[a] ?? 0) ? b : a));
    p.stats[top] = (p.stats[top] ?? 0) + 3;
  }
  p.story = n.ch;
  addCareer(p, `📖 이야기 ${n.ch}장`, s.worldMs);
  cabLog(c, `📖 ${p.name} 이야기 ${n.ch}장: ${n.text}`);
  return { ...s, cabinet: c };
}

/* ───────── 🤝 팀 궁합: 같이 앉은 친한 사람 2명 이상이면 세트(cabinet.ts personPower ×1.2) ───────── */
export function teams(c: CabinetState): Person[][] {
  const seated = c.people.filter((p) => p.group === '내각' && (p.seat || p.post));
  const ids = new Set(seated.map((p) => p.id));
  const out: Person[][] = [];
  const seen = new Set<number>();
  for (const p of seated) {
    if (seen.has(p.id)) continue;
    const mates = p.pals.filter((id) => ids.has(id));
    if (mates.length < 2) continue;
    const team = [p, ...seated.filter((x) => mates.includes(x.id))];
    team.forEach((x) => seen.add(x.id));
    out.push(team);
  }
  return out;
}

/* ───────── 🏛️ 다음 판 유산 ───────── */
export interface LegacyHero {
  name: string;
  sex: 'm' | 'f';
  age: number;
  country: string;
  eth?: string;
  origin: PersonOrigin;
  grade: Person['grade'];
  spec: SpecId;
  trait: Person['trait'];
  faction: Person['faction'];
  stats: Person['stats'];
}
/** 명예의 전당 후보(자리에 앉은 사람, 등급·레벨 높은 순) */
export function heroCandidates(s: GameState, n = 4): Person[] {
  const order = ['일반', '우수', '영웅', '전설'];
  return cabinetOf(s)
    .people.filter((p) => p.group === '내각')
    .sort((a, b) => order.indexOf(b.grade) - order.indexOf(a.grade) || lvOf(b) - lvOf(a))
    .slice(0, n);
}
export const toHero = (p: Person): LegacyHero => ({ name: p.name, sex: p.sex, age: p.age, country: p.country, eth: p.eth, origin: p.origin, grade: p.grade, spec: p.spec, trait: p.trait, faction: p.faction, stats: { ...p.stats } });
/** 새 판에 유산 인물 한 명(내 사람으로, 다른 나라로 시작해도 함께) */
export function addHero(s: GameState, h: LegacyHero): GameState {
  const c = structuredClone(cabinetOf(s));
  if (c.people.some((p) => p.name === h.name)) return s;
  const id = c.nextId++;
  const p: Person = {
    id,
    name: h.name,
    sex: h.sex,
    age: h.age,
    country: h.country,
    eth: h.eth,
    origin: h.origin,
    grade: h.grade,
    stats: { ...h.stats },
    spec: h.spec,
    trait: h.trait,
    hidden: null,
    known: true,
    faction: h.faction,
    loyalty: 90,
    group: '내각',
    title: '명예의 전당',
    seat: null,
    pals: [],
    foes: [],
    pay: GRADES[h.grade].pay,
    sinceMs: s.worldMs,
    career: ['🏛️ 명예의 전당에서 다시 함께함'],
    xp: 1.2 * 9 * 9, // Lv10부터
  };
  c.people.push(p);
  giveFaces(c);
  cabLog(c, `🏛️ 명예의 전당의 ${p.name}이(가) 다시 함께해요.`);
  return { ...s, cabinet: c };
}
