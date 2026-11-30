import { describe, expect, it } from 'vitest';
import { newGame, setRank, type GameState } from './state';
import { RANKS } from '../data/ranks';
import { rubyOf } from './goals';
import { STORIES, STORY_ANSWER_MS, STORY_GAP_MS, STORY_PASS, STORY_RUBY, resolveStoryPick, resolveStoryPlay, storiesOf, storyLine, storyOf, storyOpen, storyTick } from './story';
import { PLAYS } from './plays';
import { sceneFile } from '../ui/scenes';

const H = 3600e3;
const fresh = () => setRank(newGame('시험', 'kr', 0, { seed: 7, acts: true }), RANKS.length - 1);
const at = (s: GameState, act: number, bloc: boolean, h: number): GameState => ({ ...s, worldMs: s.worldMs + h * H, world: { ...s.world, act, bloc, actSinceMs: s.worldMs } });

describe('11-30 ⑦ 5장의 큰 사건', () => {
  it('장마다 사건이 있고, 놀이·그림이 모두 있다', () => {
    for (const ch of [1, 2, 3, 4, 5]) expect(storiesOf(ch).length).toBeGreaterThanOrEqual(1);
    expect(storiesOf(5).filter((d) => d.id.startsWith('ch5-def')).map((d) => d.play)).toEqual(['cityDef', 'intercept', 'front']);
    for (const d of STORIES) {
      expect(!!d.play !== !!d.options).toBe(true);
      if (d.play) expect(PLAYS.some((p) => p.id === d.play)).toBe(true);
      expect(sceneFile(`scene-ch-${d.art}`)).toBeTruthy();
    }
  });

  it('때가 되면 열리고, 직접 하면 점수대로 성공·실패가 갈린다', () => {
    let s = fresh();
    expect(storyTick(s).story?.open ?? null).toBeNull();
    s = storyTick(at(s, 1, false, 72));
    expect(storyOpen(s)!.def.id).toBe('ch1-disaster');
    expect(storyLine(s, 1)[0].state).toBe('open');
    const r0 = rubyOf(s);
    const win = resolveStoryPlay(s, 96);
    expect(win.win).toBe(true);
    expect(rubyOf(win.state) - r0).toBe(STORY_RUBY.win + STORY_RUBY.star * 3);
    expect(storyOf(win.state).done['ch1-disaster']).toMatchObject({ win: true, how: '직접', score: 96 });
    expect(storyOpen(win.state)).toBeNull();
    const lose = resolveStoryPlay(s, STORY_PASS - 1);
    expect(lose.win).toBe(false);
    expect(lose.state.nations.kr.treasury).toBeLessThanOrEqual(s.nations.kr.treasury);
    // 한 판에 한 번만
    expect(storyTick({ ...win.state, worldMs: win.state.worldMs + STORY_GAP_MS }).story!.open).toBeNull();
  });

  it('답이 없으면 하루 뒤 참모가 맡아 처리한다', () => {
    let s = storyTick(at(fresh(), 3, true, 6));
    expect(storyOpen(s)!.def.id).toBe('ch3-blocs');
    expect(storyOpen(s)!.target).toBeTruthy();
    s = storyTick({ ...s, worldMs: s.worldMs + STORY_ANSWER_MS });
    expect(storyOf(s).done['ch3-blocs']).toMatchObject({ how: '선택', pick: 0 });
    // 간격을 두고 다음 사건
    expect(storyTick({ ...s, worldMs: s.worldMs + 70 * H }).story!.open!.id).toBe('ch3-strait');
    const p = storyTick({ ...s, worldMs: s.worldMs + 70 * H });
    const auto = storyTick({ ...p, worldMs: p.worldMs + STORY_ANSWER_MS });
    expect(storyOf(auto).done['ch3-strait'].how).toBe('맡김');
  });

  it('선택 사건은 고른 대로 효과가 붙는다', () => {
    const s = storyTick(at(fresh(), 3, true, 6));
    const r = resolveStoryPick(s, 1);
    expect(r.state.nations.kr.treasury).toBe(s.nations.kr.treasury + 5000);
    expect(storyOf(r.state).done['ch3-blocs'].pick).toBe(1);
  });

  it('5장에서는 선포 뒤 수도 방어 3연전이 차례로 온다', () => {
    let s = at(fresh(), 4, false, 2);
    const seen: string[] = [];
    for (let h = 0; h < 200; h += 4) {
      s = storyTick({ ...s, worldMs: s.worldMs + 4 * H });
      const o = storyOpen(s);
      if (o) {
        seen.push(o.def.id);
        s = o.def.play ? resolveStoryPlay(s, 90).state : resolveStoryPick(s, 0).state;
      }
    }
    expect(seen).toEqual(['ch5-three', 'ch5-def1', 'ch5-def2', 'ch5-def3', 'ch5-talk']);
  });
});
