// 11-30 2차 종합수정안 ⑦: 지도자 후 5장의 큰 사건.
// 장마다 조용한 구간 뒤에 큰 사건이 와요. 큰 사건은 앞 장보다 한 단계씩 커져요
// (재난 → 미사일 위기 → 해협 봉쇄 → 핵 위기·수도 공성전 → 수도 방어 3연전).
// 사건은 ① 직접 조작(놀이 한 판, 맡길 수도 있음)이거나 ② 선택지 가운데 하나를 고르는 것.
// 하루(실제 24시간) 안에 답이 없으면 참모가 맡아서 처리해요. 한 판에 한 번씩만 와요.
import { COUNTRIES, countryById } from '../data/world';
import { neighborsOf } from './acts';
import { EVENT_LOG_MAX, chapterOf } from './balance';
import { applyFx, fill, fxText, type CrisisOption, type Fx } from './crisis';
import { goalsOf } from './goals';
import { delegateScore, playBonus, starsOf, type PlayId } from './plays';
import { pushReport } from './report';
import type { GameState } from './state';
import { isAlive, isRival, relationOf } from './world';

const H = 3600e3;
/** 답할 수 있는 시간. 지나면 참모가 맡음 */
export const STORY_ANSWER_MS = 24 * H;
/** 사건과 사건 사이 최소 간격 */
export const STORY_GAP_MS = 6 * H;
/** 이기는 점수 */
export const STORY_PASS = 55;
/** 루비: 이기면(별마다 더) · 지면 · 선택 사건 */
export const STORY_RUBY = { win: 20, star: 5, lose: 8, pick: 15 };

export interface StoryDef {
  id: string;
  /** 보이는 장(1~5) */
  ch: 1 | 2 | 3 | 4 | 5;
  /** 그 장이 시작되고 몇 시간 뒤(실제 시간) */
  atH: number;
  icon: string;
  title: string;
  /** {X} 상대 나라 · {L} 그 지도자 */
  text: string;
  /** 장면 그림(scenes/scene-ch-<art>.webp) */
  art: string;
  /** 상대를 고르는 법: 이웃 · 숙적(전쟁 중인 나라 먼저) */
  target?: 'neighbor' | 'rival';
  /** 직접 조작 사건 */
  play?: PlayId;
  win?: Fx[];
  lose?: Fx[];
  winSay?: string;
  loseSay?: string;
  /** 선택 사건 */
  options?: CrisisOption[];
  /** 답이 없을 때 참모가 고르는 선택지 */
  auto?: number;
  /** 이 사건과 함께 열리는 것(새 장난감 계단) */
  toy?: string;
}

export const STORIES: StoryDef[] = [
  // ── 1장 취임 100일 ──
  {
    id: 'ch1-disaster', ch: 1, atH: 72, icon: '🌀', title: '첫 재난', art: 'disaster', play: 'disaster', toy: '긴급 지원',
    text: '취임하고 처음 맞는 큰 재난이에요. 온 나라가 새 지도자가 어떻게 움직이는지 지켜봐요. 직접 지휘하거나 장관에게 맡겨요.',
    win: [{ k: 'approval', v: 6 }, { k: 'trust', v: 4 }, { k: 'fame', v: 4 }], winSay: '피해를 빨리 막았습니다. 국민이 새 지도자를 믿기 시작했습니다.',
    lose: [{ k: 'money', v: -3000 }, { k: 'approval', v: -4 }], loseSay: '대응이 늦었습니다. 복구비가 더 들고 민심이 식었습니다.',
  },
  // ── 2장 지역의 맹주 ──
  {
    id: 'ch2-missile', ch: 2, atH: 48, icon: '🚀', title: '국경 미사일 위기', art: 'missile', play: 'intercept', target: 'neighbor', toy: '미사일 방어',
    text: '{L}이(가) 국경 너머에서 우리 도시로 미사일을 쐈어요. 요격망을 직접 잡거나 방공 사령관에게 맡겨요.',
    win: [{ k: 'trust', v: 5 }, { k: 'fame', v: 6 }, { k: 'approval', v: 4 }], winSay: '대부분 하늘에서 터졌습니다. 우리 방공망이 세계에 이름을 알렸습니다.',
    lose: [{ k: 'money', v: -4000 }, { k: 'approval', v: -3 }, { k: 'tension', v: 15 }], loseSay: '몇 발이 도시에 떨어졌습니다. 복구와 함께 긴장이 치솟았습니다.',
  },
  {
    id: 'ch2-capital', ch: 2, atH: 192, icon: '⚔️', title: '이웃 수도 앞 결전', art: 'capital', play: 'front', target: 'neighbor', toy: '속국',
    text: '{X}의 수도로 가는 길목에서 두 나라 주력이 마주 섰어요. 전선을 직접 그리거나 참모총장에게 맡겨요.',
    win: [{ k: 'fame', v: 10 }, { k: 'trust', v: 4 }, { k: 'boost', v: 3 }], winSay: '적 주력이 무너졌습니다. 수도로 가는 길이 열렸습니다.',
    lose: [{ k: 'troops', v: -0.05 }, { k: 'approval', v: -3 }], loseSay: '밀고 밀리다 물러섰습니다. 병력을 다시 모아야 합니다.',
  },
  // ── 3장 진영의 시대 ──
  {
    id: 'ch3-blocs', ch: 3, atH: 6, icon: '🧭', title: '세계가 갈리다', art: 'blocs', target: 'rival', auto: 0, toy: '진영',
    text: '세계가 편을 가르기 시작했어요. {L}은(는) 벌써 자기 편을 모으고 있어요. 우리는 어떤 얼굴로 나설까요?',
    options: [
      { label: '먼저 손을 내밀어요', fx: [{ k: 'money', v: -3000 }, { k: 'favor', who: 'all', v: 6 }, { k: 'fame', v: 4 }], say: '여러 나라가 우리 초대장에 답했습니다.' },
      { label: '실리를 챙기며 지켜봐요', fx: [{ k: 'money', v: 5000 }, { k: 'fame', v: -3 }], say: '두 편 모두와 장사했습니다. 다만 믿음직하다는 말은 못 들었습니다.' },
      { label: '우리 깃발을 세워요', fx: [{ k: 'fame', v: 10 }, { k: 'intel', v: 2 }, { k: 'tension', v: 10 }], say: '우리 이름으로 편이 섰습니다. 맞은편이 우리를 경계합니다.' },
    ],
  },
  {
    id: 'ch3-strait', ch: 3, atH: 72, icon: '⚓', title: '해협 봉쇄', art: 'strait', play: 'sonar', target: 'rival', toy: '해협·항공모함',
    text: '상대 진영이 바닷길을 막았어요. {X}의 잠수함이 우리 수송선을 노려요. 잠수함을 직접 찾거나 해군에 맡겨요.',
    win: [{ k: 'money', v: 6000 }, { k: 'fame', v: 6 }, { k: 'trust', v: 3 }], winSay: '봉쇄를 뚫었습니다. 수송선이 무사히 들어왔습니다.',
    lose: [{ k: 'money', v: -6000 }, { k: 'approval', v: -3 }], loseSay: '수송선 몇 척을 잃었습니다. 물가가 오르고 있습니다.',
  },
  {
    id: 'ch3-election', ch: 3, atH: 144, icon: '🗳️', title: '총선의 밤', art: 'election', auto: 1, toy: '총선·개각',
    text: '취임 뒤 첫 총선이에요. 이기면 법안이 술술 풀리고, 지면 의회가 발목을 잡아요. 마지막 한 주를 어떻게 쓸까요?',
    options: [
      { label: '전국을 돌며 유세해요', fx: [{ k: 'money', v: -4000 }, { k: 'approval', v: 8 }, { k: 'trust', v: 5 }], say: '가는 곳마다 사람이 모였습니다. 여당이 과반을 지켰습니다.' },
      { label: '토론에서 정면 승부해요', fx: [{ k: 'fame', v: 8 }, { k: 'trust', v: 4 }, { k: 'approval', v: 2 }], say: '토론 영상이 온 나라에 돌았습니다. 의회가 한결 조용해졌습니다.' },
      { label: '민생 예산을 풀어요', fx: [{ k: 'money', v: -8000 }, { k: 'approval', v: 12 }], say: '장바구니가 가벼워졌다는 말이 나옵니다. 표가 따라왔습니다.' },
    ],
  },
  // ── 4장 세계 대전 ──
  {
    id: 'ch4-coalition', ch: 4, atH: 12, icon: '🤝', title: '반대 연합', art: 'coalition', target: 'rival', auto: 0, toy: '전략군',
    text: '억지가 무너졌어요. 우리가 앞서 나가자 {L}이(가) 뒤따르는 나라들을 모아 우리를 막으려 해요.',
    options: [
      { label: '연합을 외교로 갈라놓아요', fx: [{ k: 'money', v: -6000 }, { k: 'favor', who: 'all', v: 8 }], say: '두 나라가 발을 뺐습니다. 연합이 느슨해졌습니다.' },
      { label: '우리도 맞불 동맹을 모아요', fx: [{ k: 'money', v: -3000 }, { k: 'favor', who: 'all', v: 4 }, { k: 'trust', v: 4 }, { k: 'fame', v: 4 }], say: '우리 편도 뭉쳤습니다. 세계가 둘로 섰습니다.' },
      { label: '신경 쓰지 않고 밀어붙여요', fx: [{ k: 'fame', v: 8 }, { k: 'boost', v: 3 }, { k: 'tension', v: 15 }], say: '전선은 빨라졌지만 맞은편이 더 단단히 뭉쳤습니다.' },
    ],
  },
  {
    id: 'ch4-nuke', ch: 4, atH: 96, icon: '☢️', title: '핵 위기 · 벼랑 끝 협상', art: 'nuke', target: 'rival', auto: 2, toy: 'ICBM 요격',
    text: '{L}이(가) 핵 부대를 움직였어요. 한 발 물러설지, 끝까지 버틸지 세계가 우리 입을 봐요.',
    options: [
      { label: '끝까지 버텨요', fx: [{ k: 'fame', v: 12 }, { k: 'approval', v: 4 }, { k: 'tension', v: 25 }], say: '상대가 먼저 눈을 깜빡였습니다. 등에 땀이 식지 않습니다.' },
      { label: '한 발 물러서요', fx: [{ k: 'favor', who: 'target', v: 12 }, { k: 'tension', v: -25 }, { k: 'fame', v: -6 }], say: '위기는 넘겼습니다. 물러섰다는 말은 한동안 따라다닐 겁니다.' },
      { label: '비밀 통로로 협상해요', fx: [{ k: 'money', v: -5000 }, { k: 'intel', v: 3 }, { k: 'tension', v: -15 }], say: '아무도 모르게 매듭을 풀었습니다. 양쪽 모두 체면을 지켰습니다.' },
    ],
  },
  {
    id: 'ch4-siege', ch: 4, atH: 168, icon: '🏰', title: '강대국 수도 공성전', art: 'siege', play: 'fpv', target: 'rival', toy: '강대국 수도',
    text: '{X}의 수도 방어선 앞이에요. 이번 판에서 가장 큰 싸움이에요. 드론 선봉을 직접 몰거나 사령관에게 맡겨요.',
    win: [{ k: 'fame', v: 14 }, { k: 'trust', v: 5 }, { k: 'boost', v: 4 }], winSay: '방어선에 구멍이 났습니다. 온 세계가 이 싸움을 지켜봅니다.',
    lose: [{ k: 'troops', v: -0.06 }, { k: 'approval', v: -4 }], loseSay: '첫 공격은 막혔습니다. 피해를 추스르고 다시 갑니다.',
  },
  // ── 5장 마지막 위기 ──
  {
    id: 'ch5-three', ch: 5, atH: 2, icon: '🔥', title: '세 나라의 선포', art: 'three', play: 'front', target: 'rival', toy: '위기 카드 3장',
    text: '가장 센 나라들이 한꺼번에 선포했어요. 모든 전선에서 경보가 울려요. 첫 전선을 직접 그리거나 참모총장에게 맡겨요.',
    win: [{ k: 'trust', v: 6 }, { k: 'fame', v: 6 }], winSay: '첫 파도를 막았습니다. 수도까지는 아직 멉니다.',
    lose: [{ k: 'troops', v: -0.05 }, { k: 'trust', v: -3 }], loseSay: '전선이 뒤로 밀렸습니다. 수도 방어를 준비해야 합니다.',
  },
  {
    id: 'ch5-def1', ch: 5, atH: 30, icon: '🏙️', title: '수도 방어 3연전 ① 시가 방어', art: 'lastdef', play: 'cityDef', toy: '수도 방어 3연전',
    text: '적이 수도 바깥 고리까지 왔어요. 세 번을 막아야 해요. 첫 번째는 시가 방어예요.',
    win: [{ k: 'trust', v: 4 }, { k: 'approval', v: 4 }], winSay: '바깥 고리를 지켰습니다. 시민들이 방어선에 물과 밥을 날랐습니다.',
    lose: [{ k: 'troops', v: -0.04 }, { k: 'approval', v: -3 }], loseSay: '바깥 고리를 내줬습니다. 안쪽에서 다시 막습니다.',
  },
  {
    id: 'ch5-def2', ch: 5, atH: 54, icon: '🚀', title: '수도 방어 3연전 ② 미사일 요격', art: 'lastdef', play: 'intercept',
    text: '두 번째 밤이에요. 수도 하늘로 미사일이 쏟아져요. 요격망을 잡아요.',
    win: [{ k: 'trust', v: 4 }, { k: 'fame', v: 6 }], winSay: '수도의 불빛이 꺼지지 않았습니다.',
    lose: [{ k: 'money', v: -6000 }, { k: 'approval', v: -4 }], loseSay: '몇 발이 시내에 떨어졌습니다. 밤새 불을 껐습니다.',
  },
  {
    id: 'ch5-def3', ch: 5, atH: 78, icon: '🛡️', title: '수도 방어 3연전 ③ 마지막 전선', art: 'lastdef', play: 'front',
    text: '마지막 날이에요. 적이 남은 힘을 모두 쏟아부어요. 여기서 막으면 끝이 보여요.',
    win: [{ k: 'fame', v: 12 }, { k: 'trust', v: 6 }, { k: 'boost', v: 5 }], winSay: '수도를 지켜 냈습니다. 적의 기세가 꺾였습니다.',
    lose: [{ k: 'troops', v: -0.06 }, { k: 'trust', v: -4 }], loseSay: '큰 피해를 입었지만 수도는 아직 우리 것입니다.',
  },
  {
    id: 'ch5-talk', ch: 5, atH: 150, icon: '🕊️', title: '마지막 회담', art: 'lasttalk', target: 'rival', auto: 0, toy: '결말',
    text: '{L}이(가) 마지막으로 회담을 청했어요. 오래 겨뤄 온 맞수와 마주 앉아요. 무슨 말을 남길까요?',
    options: [
      { label: '끝까지 간다고 말해요', fx: [{ k: 'fame', v: 10 }, { k: 'trust', v: 5 }, { k: 'tension', v: 10 }], say: '회담장은 조용했습니다. 이제 결과만 남았습니다.' },
      { label: '명예로운 끝을 약속해요', fx: [{ k: 'favor', who: 'all', v: 8 }, { k: 'tension', v: -20 }, { k: 'approval', v: 4 }], say: '맞수가 처음으로 고개를 숙였습니다. 세계가 한숨을 돌렸습니다.' },
      { label: '전쟁 뒤의 세계를 함께 그려요', fx: [{ k: 'favor', who: 'target', v: 15 }, { k: 'fame', v: 6 }, { k: 'research', v: 300 }], say: '적이던 두 사람이 지도를 사이에 두고 밤을 새웠습니다.' },
    ],
  },
];
export const storyById = (id: string) => STORIES.find((d) => d.id === id)!;
export const storiesOf = (ch: number) => STORIES.filter((d) => d.ch === ch);

export interface StoryDone { score: number; how: '직접' | '맡김' | '선택'; win: boolean; pick?: number }
export interface StoryState {
  done: Record<string, StoryDone>;
  open: { id: string; untilMs: number; target: string | null } | null;
  /** 다음 사건이 올 수 있는 가장 이른 때 */
  nextMs: number;
}
export const storyOf = (s: GameState): StoryState => s.story ?? { done: {}, open: null, nextMs: 0 };
export const storyOpen = (s: GameState): { def: StoryDef; untilMs: number; target: string | null } | null => {
  const o = storyOf(s).open;
  return o ? { def: storyById(o.id), untilMs: o.untilMs, target: o.target } : null;
};
export const storyText = (d: StoryDef, target: string | null) => fill(d.text, target);
export const storyFxText = (fx: Fx[], target: string | null) => fxText(fx, target);

function pickTarget(s: GameState, how: StoryDef['target']): string | null {
  if (!how) return null;
  const me = s.player.countryId;
  const alive = COUNTRIES.map((c) => c.id).filter((id) => id !== me && isAlive(s.world, id) && !s.world.out?.[id]);
  const strong = (list: string[]) => [...list].sort((a, b) => countryById(b).military - countryById(a).military)[0] ?? null;
  const wars = alive.filter((id) => relationOf(s.world, me, id) === '전쟁');
  if (how === 'neighbor') {
    const nb = neighborsOf(me, s.world).filter((id) => alive.includes(id));
    return strong(nb.filter((id) => wars.includes(id))) ?? strong(nb) ?? strong(alive);
  }
  return strong(wars) ?? strong(alive.filter((id) => isRival(me, id))) ?? strong(alive);
}

function close(s: GameState, d: StoryDef, target: string | null, rec: StoryDone, fx: Fx[], say: string, ruby: number): GameState {
  const st = storyOf(s);
  let out = applyFx(s, fx, target);
  const g = goalsOf(out);
  const head = rec.how === '선택' ? d.options![rec.pick ?? 0].label : `${rec.win ? '성공' : '실패'}(${rec.score}점${rec.how === '맡김' ? ' · 맡김' : ''})`;
  const text = `${d.icon} ${d.title}: ${head}`;
  out = {
    ...out,
    goals: { ...g, ruby: g.ruby + ruby },
    story: { ...st, done: { ...st.done, [d.id]: rec }, open: null, nextMs: s.worldMs + STORY_GAP_MS },
    world: { ...out.world, events: [{ t: s.worldMs, kind: '외교' as const, text, mine: true }, ...out.world.events].slice(0, EVENT_LOG_MAX) },
  };
  return pushReport(out, { icon: d.icon, text: `${d.title}: ${say} (💎 +${ruby})` });
}

export interface StoryResult { state: GameState; win: boolean; text: string }
/** 직접 조작 사건을 끝냄(score 0~100. 맡기면 delegateScore. 맡겨도 통과는 하지만 별이 적음) */
export function resolveStoryPlay(s: GameState, rawScore: number, how: '직접' | '맡김' = '직접'): StoryResult {
  const o = storyOpen(s);
  if (!o || !o.def.play) return { state: s, win: false, text: '' };
  const d = o.def;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const win = score >= STORY_PASS;
  const fx = (win ? d.win : d.lose) ?? [];
  const say = (win ? d.winSay : d.loseSay) ?? '';
  const ruby = Math.round((win ? STORY_RUBY.win + STORY_RUBY.star * starsOf(score) : STORY_RUBY.lose) * (how === '직접' ? playBonus(s) : 1));
  const state = close(s, d, o.target, { score, how, win }, fx, say, ruby);
  return { state, win, text: `${say} ${fxText(fx, o.target)} · 💎 +${ruby}` };
}
/** 선택 사건을 끝냄 */
export function resolveStoryPick(s: GameState, i: number, byAide = false): StoryResult {
  const o = storyOpen(s);
  if (!o || !o.def.options) return { state: s, win: true, text: '' };
  const d = o.def;
  const opt = d.options![Math.max(0, Math.min(d.options!.length - 1, i))];
  const ruby = byAide ? STORY_RUBY.lose : STORY_RUBY.pick;
  const state = close(s, d, o.target, { score: 0, how: '선택', win: true, pick: d.options!.indexOf(opt) }, opt.fx, opt.say, ruby);
  return { state, win: true, text: `${opt.say} ${fxText(opt.fx, o.target)} · 💎 +${ruby}` };
}

/** 세계 판단마다(actsTick 뒤): 때가 된 사건을 열고, 답이 없는 사건은 참모가 처리 */
export function storyTick(s: GameState): GameState {
  if (s.world.act == null || s.ending) return s;
  const st = storyOf(s);
  if (st.open) {
    if (s.worldMs < st.open.untilMs) return s;
    const d = storyById(st.open.id);
    return d.play ? resolveStoryPlay(s, delegateScore(s, d.play), '맡김').state : resolveStoryPick(s, d.auto ?? 0, true).state;
  }
  if (s.worldMs < st.nextMs) return s;
  const ch = chapterOf(s.world);
  const since = s.world.actSinceMs ?? 0;
  const d = STORIES.find((x) => x.ch === ch && !st.done[x.id] && s.worldMs >= since + x.atH * H);
  if (!d) return s;
  const target = pickTarget(s, d.target);
  const out: GameState = { ...s, story: { ...st, open: { id: d.id, untilMs: s.worldMs + STORY_ANSWER_MS, target } } };
  return pushReport(out, { icon: d.icon, text: `큰 사건 「${d.title}」이(가) 터졌습니다. 본부에서 ${d.play ? '직접 지휘하거나 맡겨' : '결정해'} 주십시오.${d.toy ? ` (새로 열림: ${d.toy})` : ''}` });
}

/** 장 설명 창의 사건 줄: 끝남 · 지금 · 예정 */
export function storyLine(s: GameState, ch: number): Array<{ def: StoryDef; state: 'done' | 'open' | 'wait'; rec?: StoryDone }> {
  const st = storyOf(s);
  return storiesOf(ch).map((def) => ({ def, state: st.done[def.id] ? 'done' : st.open?.id === def.id ? 'open' : 'wait', rec: st.done[def.id] }));
}
