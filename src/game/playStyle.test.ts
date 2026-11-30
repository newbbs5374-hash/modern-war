import { describe, expect, it } from 'vitest';
import { newGame, catchUp } from './state';
import { councilOf } from './council';
import { applyStyle, setHand, setMood, setPace, startStyle, styleOf, STYLES, STYLE_IDS } from './playStyle';

const T0 = 1_700_000_000_000;
const game = () => newGame('시험', 'kr', T0, { acts: true, council: true });

describe('플레이 성향', () => {
  it('옛 저장은 보통 속도·균형', () => {
    const s = game();
    expect(styleOf(s).pace).toBe(1);
    expect(styleOf(s).mood).toBe('even');
  });
  it('성향 4가지가 손잡이를 맞춘다', () => {
    for (const id of STYLE_IDS) {
      const s = applyStyle(game(), id);
      expect(s.style!.id).toBe(id);
      expect(s.style!.hands).toEqual(STYLES[id].set.hands);
      expect(councilOf(s).auto).toBe(STYLES[id].set.hands.dom === 'delegate');
    }
  });
  it('속도형: 자동 내정·돌발 맡김·건의 자동 승인', () => {
    const s = applyStyle(game(), 'speed');
    expect(councilOf(s).auto).toBe(true);
    expect(s.orders!.crisisToAide).toBe(true);
    expect(s.props!.autoAll).toBe(true);
    expect(s.style!.pace).toBe(2);
  });
  it('손잡이를 만지면 직접 맞춤이 된다', () => {
    let s = applyStyle(game(), 'balanced');
    s = setHand(s, 'dom', 'delegate');
    expect(s.style!.id).toBe('custom');
    expect(councilOf(s).auto).toBe(true);
    s = setHand(s, 'dom', 'direct');
    expect(councilOf(s).auto).toBe(false);
    expect(Object.values(councilOf(s).modes).every((m) => m === 'direct')).toBe(true);
    s = setHand(s, 'dom', 'approve');
    expect(Object.values(councilOf(s).modes).some((m) => m === 'direct')).toBe(false);
  });
  it('판 성격은 긴장 배수를 바꾼다', () => {
    expect(setMood(game(), 'peace').world.mood).toBe(0.7);
    expect(setMood(game(), 'war').world.mood).toBe(1.35);
  });
  it('새 게임에서 속도만 바꾸면 직접 맞춤', () => {
    expect(startStyle(game(), 'battle').style!.id).toBe('battle');
    const s = startStyle(game(), 'battle', 2);
    expect(s.style!.id).toBe('custom');
    expect(s.style!.pace).toBe(2);
    expect(s.style!.hands.war).toBe('direct');
  });
  it('빠름은 같은 시간에 두 배로 흐른다', () => {
    const a = catchUp(setPace(game(), 1), T0 + 3_600_000);
    const b = catchUp(setPace(game(), 2), T0 + 3_600_000);
    expect(b.worldMs - a.worldMs).toBeCloseTo(3_600_000, -3);
  });
});
