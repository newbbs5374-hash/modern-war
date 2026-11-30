// 11-30 2차 수정안 ⑤: 직접 조작 놀이를 여는 창(직접 하기·맡기기·난이도)과 연습장·오늘의 도전
import { PLAY_ART, SceneBand } from '../art1130';
import { useState } from 'react';
import { DAILY_ALL, DAILY_PASS, DAILY_RUBY, PLAYS, PLAY_DAILY, delegateScore, finishPlay, playById, playLeft, playsOf, starsOf, type PlayId } from '../../game/plays';
import type { GameState } from '../../game/state';
import { Modal } from '../kit';
import { PlayGame } from './games';

const LV = [
  { name: '쉬움', mult: 0.85 },
  { name: '보통', mult: 1 },
  { name: '어려움', mult: 1.15 },
];
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);

/**
 * 놀이 한 판. 끝나면 onScore(점수, 직접/맡김)를 한 번 부르고 결과를 보여 줌.
 * onScore가 돌려주는 글이 결과 줄에 나옴.
 */
export function PlayRunner({ state, id, title, onScore, onClose }: { state: GameState; id: PlayId; title?: string; onScore: (score: number, how: '직접' | '맡김') => string; onClose: () => void }) {
  const d = playById(id);
  const [lv, setLv] = useState(1);
  const [step, setStep] = useState<'intro' | 'play' | 'done'>('intro');
  const [res, setRes] = useState<{ score: number; text: string; how: string } | null>(null);
  const finish = (raw: number, how: '직접' | '맡김') => {
    const score = how === '맡김' ? raw : Math.max(0, Math.min(100, Math.round(raw * LV[lv].mult)));
    setRes({ score, text: onScore(score, how), how });
    setStep('done');
  };
  const del = delegateScore(state, id);
  return (
    <Modal title={title ?? d.name} icon={d.icon} onClose={onClose} big>
      {step === 'intro' && (
        <div className="mg-intro">
          <SceneBand name={`scene-play-${PLAY_ART[id] ?? id}`} />
          <b>
            {d.icon} {d.name} <small className="muted">{d.code} · {d.kind}</small>
          </b>
          <p className="small">{d.how}.</p>
          <div className="style-knob">
            <span>난이도</span>
            <div className="seg">
              {LV.map((l, i) => (
                <button key={i} className={lv === i ? 'on' : ''} onClick={() => setLv(i)}>
                  {l.name}
                </button>
              ))}
            </div>
          </div>
          <small className="muted">쉬움은 점수의 85%, 어려움은 115%로 쳐요(최대 100점).</small>
          <div className="counter-pick">
            <button className="primary" onClick={() => setStep('play')}>
              <b>🎮 직접 하기</b>
              <small>잘하면 100점까지</small>
            </button>
            <button onClick={() => finish(del, '맡김')}>
              <b>🤝 맡기기</b>
              <small>{d.stat} 스탯으로 {del}점</small>
            </button>
          </div>
        </div>
      )}
      {step === 'play' && <PlayGame id={id} lv={lv} onDone={(sc) => finish(sc, '직접')} />}
      {step === 'done' && res && (
        <div className="mg-intro pl-result">
          <b className="pl-score">
            {res.score}점 <span>{stars(starsOf(res.score))}</span>
          </b>
          <small className="muted">{res.how === '맡김' ? '참모에게 맡겼어요.' : `${LV[lv].name} 난이도로 직접 했어요.`}</small>
          {res.text && <p className="small">{res.text}</p>}
          <button className="primary" onClick={onClose}>
            확인
          </button>
        </div>
      )}
    </Modal>
  );
}

type Apply = <T>(f: (s: GameState) => { state: GameState; out: T }) => T | undefined;

/** 작전 › 훈련·도전 맨 위: 오늘의 도전 3판 + 연습장 10가지 */
export function PlaysHub({ state, applyWith }: { state: GameState; applyWith: Apply }) {
  const [open, setOpen] = useState<PlayId | null>(null);
  const [all, setAll] = useState(false);
  const p = playsOf(state);
  const done = p.daily.done.filter(Boolean).length;
  const run = (id: PlayId) => (score: number, how: '직접' | '맡김') =>
    applyWith((s) => {
      const r = finishPlay(s, id, score, how);
      return { state: r.state, out: `${r.text}${r.big ? '' : ' (오늘 큰 보상은 다 받았어요)'}${r.daily ? `\n${r.daily}` : ''}` };
    }) ?? '';
  return (
    <section className="card pl-hub">
      <SceneBand name="scene-play-daily" />
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <b>🏅 오늘의 도전 {done}/3</b>
        <small className="muted">
          직접 {DAILY_PASS}점을 넘기면 💎{DAILY_RUBY} · 세 판 모두 넘기면 💎{DAILY_ALL.ruby}·🎫{DAILY_ALL.boosts} 더
        </small>
      </div>
      <div className="pl-daily">
        {p.daily.ids.map((id, i) => {
          const d = playById(id);
          return (
            <button key={i} className={p.daily.done[i] ? 'done' : ''} onClick={() => setOpen(id)}>
              <span className="pl-ico">{d.icon}</span>
              <b>{d.name}</b>
              <small>{p.daily.done[i] ? '✅ 통과' : d.kind}</small>
            </button>
          );
        })}
      </div>
      <button className="link-btn" onClick={() => setAll((v) => !v)}>
        🎮 연습장 {PLAYS.length}가지 {all ? '접기 ▲' : '펼치기 ▼'}
      </button>
      {all && (
        <div className="pl-list">
          {PLAYS.map((d) => (
            <button key={d.id} onClick={() => setOpen(d.id)}>
              <span className="pl-ico">{d.icon}</span>
              <span>
                <b>{d.name}</b> <small className="muted">{d.kind}</small>
                <br />
                <small className="muted">{d.gain}</small>
              </span>
              <span className="pl-meta">
                <small>최고 {p.best[d.id] ?? 0}점</small>
                <small className={playLeft(state, d.id) ? '' : 'muted'}>큰 보상 {playLeft(state, d.id)}/{PLAY_DAILY}</small>
              </span>
            </button>
          ))}
          <small className="muted">같은 놀이는 하루 {PLAY_DAILY}번까지 큰 보상을 줘요. 인사 청문회는 사람 › 인재·등용에서, 미사일 요격과 계획 돕기는 실전에서도 나와요.</small>
        </div>
      )}
      {open && <PlayRunner key={open} state={state} id={open} onScore={run(open)} onClose={() => setOpen(null)} />}
    </section>
  );
}
