// 11-30 ⑦ 5장의 큰 사건 창: 장면 그림 + 직접 지휘(놀이)·맡기기 또는 선택지.
import { useState } from 'react';
import type { GameState } from '../game/state';
import { STORY_PASS, resolveStoryPick, resolveStoryPlay, storyFxText, storyOpen, storyText, type StoryDef } from '../game/story';
import { delegateScore, playById } from '../game/plays';
import { SceneBand } from './art1130';
import { Modal } from './kit';
import { PlayRunner } from './plays/PlaysUI';

type ApplyWith = <T>(f: (s: GameState) => { state: GameState; out: T }) => T | undefined;
const leftText = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
};

export function StoryModal({ state, applyWith, onClose }: { state: GameState; applyWith: ApplyWith; onClose: () => void }) {
  const o = storyOpen(state);
  // 끝낸 뒤에도 결과를 보여 주려고 사건을 붙잡아 둠
  const [keep] = useState<{ def: StoryDef; target: string | null } | null>(o ? { def: o.def, target: o.target } : null);
  const [res, setRes] = useState<{ win: boolean; text: string } | null>(null);
  const [play, setPlay] = useState(false);
  if (!keep) return null;
  const d = keep.def;
  const run = (f: (s: GameState) => { state: GameState; win: boolean; text: string }) => {
    const r = applyWith((s) => { const x = f(s); return { state: x.state, out: { win: x.win, text: x.text } }; });
    if (r) setRes(r);
    return r?.text ?? '';
  };
  if (play && d.play)
    return (
      <PlayRunner
        state={state}
        id={d.play}
        title={d.title}
        onScore={(sc, how) => run((s) => resolveStoryPlay(s, sc, how))}
        onClose={() => setPlay(false)}
      />
    );
  return (
    <Modal title={`${d.ch}장 큰 사건`} icon={d.icon} onClose={onClose} big>
      <SceneBand name={`scene-ch-${d.art}`} tall>
        <b>
          {d.icon} {d.title}
        </b>
        {!res && o && <small>남은 {leftText(o.untilMs - state.worldMs)}</small>}
      </SceneBand>
      {!res ? (
        <>
          <p className="act-sub">{storyText(d, keep.target)}</p>
          {d.play ? (
            <>
              <div className="counter-pick">
                <button className="primary" onClick={() => setPlay(true)}>
                  <b>🎮 직접 지휘</b>
                  <small>
                    {playById(d.play).icon} {playById(d.play).name} · {STORY_PASS}점부터 성공
                  </small>
                </button>
                <button onClick={() => run((s) => resolveStoryPlay(s, delegateScore(s, d.play!), '맡김'))}>
                  <b>🤝 맡기기</b>
                  <small>참모가 {delegateScore(state, d.play)}점으로 처리</small>
                </button>
              </div>
              <p className="small muted">
                성공: {storyFxText(d.win ?? [], keep.target)}
                <br />
                실패: {storyFxText(d.lose ?? [], keep.target)}
              </p>
            </>
          ) : (
            <div className="counter-pick story-pick">
              {d.options!.map((op, i) => (
                <button key={i} className={i === 0 ? 'primary' : ''} onClick={() => run((s) => resolveStoryPick(s, i))}>
                  <b>{op.label}</b>
                  <small>{storyFxText(op.fx, keep.target)}</small>
                </button>
              ))}
            </div>
          )}
          <p className="small muted">하루 안에 답이 없으면 참모가 대신 처리해요.{d.toy ? ` 이 사건과 함께 열려요: ${d.toy}` : ''}</p>
        </>
      ) : (
        <div className="mg-intro pl-result">
          <b className="pl-score">{d.play ? (res.win ? '성공' : '실패') : '결정 완료'}</b>
          <p className="small">{res.text}</p>
          <button className="primary" onClick={onClose}>
            확인
          </button>
        </div>
      )}
    </Modal>
  );
}
