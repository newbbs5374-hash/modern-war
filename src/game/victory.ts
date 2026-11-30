// 승리 조건과 명예의 전당. 지도자가 된 뒤 아래 중 하나를 이루면 승리 팝업이 뜸.
import { boardLabel } from './board';
import type { LegacyHero } from './peopleGrow';
//  팝업에서 '승리 선언(새 나라로)' 또는 '계속 플레이'(기록만 남기고 판을 이어 감, 11-25)를 고름.
//  ① 연합 승리: 내 나라 + 연합국이 세계 도시 76% 이상
//  ② 정복 승리: 내 나라 혼자 세계 도시 60% 이상(11-29 중과금 밸런스: 48→60%)
//  ③ 평화 승리: 세계 평화 헌장(서명 2/3)을 7일 지킴 — peace.ts
//  ④ 문화 승리: 다른 나라 2/3에서 문화 우세 + 5단계 문화 시설 2곳을 7일 지킴 — culture.ts
//  둘 중 하나를 HOLD_DAYS일 동안 계속 지켜야 이김(지도자가 된 날 바로 끝나지 않게)
import { FRONT } from '../data/cities';
import { COUNTRIES, countryById } from '../data/world';
import { lordOf } from './surrender';
import { RANKS } from '../data/ranks';
import type { GameState } from './state';
import { playFront, playNations, relationOf, type WorldState } from './world';
import { peaceTick } from './peace';
import { cultureWinTick } from './culture';
import { megaDoneAll } from './megaPlan';
import { INF_HOLD_DAYS, influenceProgress } from './influence';

export const VICTORY_RANK = RANKS.length - 1;
export const ALLIED_SHARE = 0.76;
export const ALONE_SHARE = 0.6;
export const HOLD_DAYS = 10;
const HOLD_MS = HOLD_DAYS * 24 * 3600e3;

export interface Ending {
  kind: '연합 승리' | '정복 승리' | '평화 승리' | '문화 승리' | '과학 승리' | '세계 영향력 승리' | '점수 마감';
  /** 11-28 점수 마감 순위 */
  place?: number;
  /** 전쟁 며칠째에 이겼는지 */
  day: number;
  country: string;
  name: string;
  cities: number;
  captured: string[];
  generals: string[];
  /** 11-30 판 크기 이름(예: "아시아 판 11개국")과 판 속도. 옛 기록은 없음(전 세계 판·보통) */
  board?: string;
  pace?: number;
}

/** 승리 조건을 지킨 시간(ms). 조건을 못 채우면 null */
export const holdLeft = (s: GameState) => (s.officer.winSinceMs == null ? null : Math.max(0, s.officer.winSinceMs + HOLD_MS - s.worldMs));

/** 강대국: 나를 뺀 나라 중 군사력이 가장 센 셋(11-27 정복 승리 조건) */
export const CAPITALS_NEED = 3;
/** 11-30 판 크기: 함께하는 나라 가운데서만 고름. 8개국 아래 판은 두 나라 */
export const capitalsNeed = (w?: Pick<WorldState, 'out'>) => (w && playNations(w).length < 8 ? 2 : CAPITALS_NEED);
export function greatPowers(me: string, w?: Pick<WorldState, 'out'>): string[] {
  return (w ? playNations(w) : COUNTRIES)
    .filter((c) => c.id !== me)
    .sort((a, b) => b.military - a.military)
    .slice(0, capitalsNeed(w))
    .map((c) => c.id);
}

export function victoryProgress(s: GameState) {
  const me = s.player.countryId;
  const owner = s.world.owner;
  // 11-25: 점령 도시(거점)만 셈. 내정 도시는 거점을 따라감
  const mine = FRONT.filter((c) => owner[c.id] === me);
  const allied = FRONT.filter((c) => owner[c.id] === me || relationOf(s.world, me, owner[c.id]) === '연합').length;
  // 11-27: 정복 승리는 강대국 수도 3곳도 쥐어야 함(내 것이거나 내 속국 것). 장 기록이 없는 옛 저장은 조건 없음
  const caps = greatPowers(me, s.world).map((id) => {
    const o = owner[`${id}-0`];
    return { id, name: countryById(id).name, city: countryById(id).cities[0], held: o === me || lordOf(s, o) === me };
  });
  const capsNeed = s.world.act == null ? 0 : capitalsNeed(s.world);
  // 11-30 판 크기: 승리 조건의 분모는 이 판의 거점만
  const total = playFront(s.world).length;
  return {
    caps,
    capsNeed,
    capsHave: caps.filter((c) => c.held).length,
    capsOk: caps.filter((c) => c.held).length >= capsNeed,
    mine: mine.length,
    allied,
    total,
    needAllied: Math.ceil(total * ALLIED_SHARE),
    needAlone: Math.ceil(total * ALONE_SHARE),
    captured: mine.filter((c) => c.home !== me).map((c) => c.name),
  };
}

/** 이미 이루고 '계속 플레이'를 고른 승리인지 */
export const hasWon = (s: GameState, kind: Ending['kind']) => !!s.wins?.some((w) => w.kind === kind);

/** 승리 팝업에서 '계속 플레이': 승리는 기록만 남기고 판은 그대로 이어 감(11-25 대장 요청) */
export function continueAfterWin(s: GameState): GameState {
  if (!s.ending) return s;
  const e = s.ending;
  const ev = { t: s.worldMs, kind: '점령' as const, text: `▶️ ${e.kind}를 기록하고 계속 플레이해요. 다른 승리에도 도전할 수 있어요.`, mine: true };
  const officer = e.kind === '정복 승리' || e.kind === '연합 승리' ? { ...s.officer, winSinceMs: null } : s.officer;
  return { ...s, ending: null, officer, wins: [...(s.wins ?? []), e], world: { ...s.world, events: [ev, ...s.world.events] } };
}

/** 이겼으면 ending을 채운 새 상태, 아니면 그대로 */
export function checkVictory(s: GameState): GameState {
  if (s.ending) return s;
  const pt = peaceTick(s);
  s = pt.s;
  const ct = cultureWinTick(s);
  s = ct.s;
  s = inflTick(s);
  if (s.ending) return s;
  if (s.player.rankIndex < VICTORY_RANK) return s;
  const p = victoryProgress(s);
  if (pt.won && !hasWon(s, '평화 승리')) return finish(s, '평화 승리', p);
  if (ct.won && !hasWon(s, '문화 승리')) return finish(s, '문화 승리', p);
  // 11-27 국가 대계획 3가지를 모두 끝내면 과학 승리
  if (megaDoneAll(s) && !hasWon(s, '과학 승리')) return finish(s, '과학 승리', p);
  const kind = p.mine >= p.needAlone && p.capsOk && !hasWon(s, '정복 승리') ? '정복 승리' : p.allied >= p.needAllied && !hasWon(s, '연합 승리') ? '연합 승리' : null;
  const since = s.officer.winSinceMs ?? null;
  if (!kind) return since === null ? s : { ...s, officer: { ...s.officer, winSinceMs: null } };
  if (since === null) {
    const ev = { t: s.worldMs, kind: '점령' as const, text: `🏁 승리 조건 달성! ${HOLD_DAYS}일 동안 지키면 이겨요.`, mine: true };
    return { ...s, officer: { ...s.officer, winSinceMs: s.worldMs }, world: { ...s.world, events: [ev, ...s.world.events] } };
  }
  if (s.worldMs - since < HOLD_MS) return s;
  return finish(s, kind, p);
}

/** 11-28 세계 영향력: 700점 + 2등 1.5배를 10일 · 실제 12주 점수 마감 */
function inflTick(s: GameState): GameState {
  const f = s.infl ?? { startMs: s.worldMs, winSinceMs: null };
  if (!s.infl) s = { ...s, infl: f };
  if (f.closed && hasWon(s, '세계 영향력 승리')) return s;
  const ip = influenceProgress(s);
  const p = victoryProgress(s);
  if (!f.closed && s.worldMs >= ip.deadline) {
    const closed = { ...f, closed: true };
    if (ip.place === 1 && !hasWon(s, '세계 영향력 승리')) return finish({ ...s, infl: closed }, '세계 영향력 승리', p);
    const out = finish({ ...s, infl: closed }, '점수 마감', p);
    return out.ending ? { ...out, ending: { ...out.ending, place: ip.place } } : out;
  }
  if (hasWon(s, '세계 영향력 승리') || s.player.rankIndex < VICTORY_RANK) return s;
  if (!ip.ok) return f.winSinceMs == null ? s : { ...s, infl: { ...f, winSinceMs: null } };
  if (f.winSinceMs == null) {
    const ev = { t: s.worldMs, kind: '점령' as const, text: `🌐 세계 영향력 ${ip.mine.total}점(2등의 1.5배 이상)! ${INF_HOLD_DAYS}일 지키면 이겨요.`, mine: true };
    return { ...s, infl: { ...f, winSinceMs: s.worldMs }, world: { ...s.world, events: [ev, ...s.world.events] } };
  }
  if (s.worldMs - f.winSinceMs >= INF_HOLD_DAYS * 24 * 3600e3) return finish(s, '세계 영향력 승리', p);
  return s;
}

function finish(s: GameState, kind: Ending['kind'], p: ReturnType<typeof victoryProgress>): GameState {
  const ending: Ending = {
    kind,
    day: Math.floor(s.worldMs / 3600e3) + 1,
    country: countryById(s.player.countryId).name,
    name: s.player.name,
    cities: p.mine,
    captured: p.captured,
    generals: s.officer.generals.map((g) => g.name),
    board: boardLabel(s.player.countryId, s.board),
    ...(s.style && s.style.pace !== 1 ? { pace: s.style.pace } : {}),
  };
  const ev = { t: s.worldMs, kind: '점령' as const, text: kind === '세계 영향력 승리' ? `🌐 세계 영향력 승리! ${ending.country}이(가) 세계를 이끄는 나라가 됐어요.` : kind === '점수 마감' ? `⏱️ 12주 점수 마감! ${ending.country}의 세계 영향력 순위가 정해졌어요.` : kind === '평화 승리' ? `🕊️ 평화 승리! ${ending.country}이(가) 세계에 평화를 가져왔어요.` : kind === '문화 승리' ? `🎨 문화 승리! ${ending.country}의 문화가 세계를 사로잡았어요.` : kind === '과학 승리' ? `🔬 과학 승리! ${ending.country}이(가) 인류의 내일을 열었어요.` : `🏆 ${kind}! ${ending.country}이(가) 전쟁을 끝냈어요.`, mine: true };
  return { ...s, ending, world: { ...s.world, events: [ev, ...s.world.events] } };
}

// ── 명예의 전당(판이 바뀌어도 남음) ──
const HALL_KEY = 'modern-war-hall';
export interface HallEntry extends Ending {
  at: number;
  /** 11-29 다음 판에 데려갈 인물(명예의 전당) */
  hero?: LegacyHero;
  /** 승리 후 계속 플레이를 고름 */
  kept?: boolean;
}
export function loadHall(): HallEntry[] {
  try {
    const t = localStorage.getItem(HALL_KEY);
    return t ? (JSON.parse(t) as HallEntry[]) : [];
  } catch {
    return [];
  }
}
export function recordHall(e: Ending & { kept?: boolean; hero?: LegacyHero }, at: number) {
  try {
    const list = [{ ...e, at }, ...loadHall()].slice(0, 50);
    localStorage.setItem(HALL_KEY, JSON.stringify(list));
  } catch {
    /* 무시 */
  }
}
