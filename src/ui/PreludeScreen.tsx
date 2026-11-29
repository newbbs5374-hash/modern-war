// 11-29 🌱 지도자가 되기까지(성장 5막) 화면. 세계는 멈춰 있고, 막마다 미니게임 임무로 스탯을 올린 뒤 취임.
import { useState } from 'react';
import * as P from '../game/prelude';
import { TEST_MODE } from '../game/balance';
import { boostsOf, boostsAffordable, boostPrice } from '../game/boost';
import { goalsOf } from '../game/goals';
import type { GameState } from '../game/state';
import { timeLeft } from './officerScreens';
import { MiniGame } from './preludeGames';

type Apply = (f: (s: GameState) => GameState) => void;

export function PreludeScreen({ state: s, apply }: { state: GameState; apply: Apply }) {
  const p = s.prelude!;
  const [play, setPlay] = useState<P.Mission | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [skipAsk, setSkipAsk] = useState(false);
  const act = P.ACTS[p.act - 1];
  const left = P.timeLeftMs(p);
  const need = P.boostNeed(p);
  const can = P.canNextAct(p);
  const ruby = Math.floor(goalsOf(s).ruby ?? 0);

  if (play) {
    const g = P.MINIS[play.game];
    return (
      <div className="start start-compact prelude">
        <div className="pre-gamehead">
          <b>
            {play.icon} {play.name}
          </b>
          <small className="muted">
            {g.icon} {g.name} · {g.how} · {g.stats[0]}·{g.stats[1]} 오름
          </small>
        </div>
        <MiniGame
          key={play.id + (p.tries[play.id] ?? 0)}
          id={play.game}
          lv={play.lv}
          onDone={(sc) => {
            const before = p.best[play.id] ?? -1;
            apply((x) => P.recordMission(x, play.id, sc));
            const [a, b] = P.gainOf(sc);
            setResult(`${play.icon} ${play.name} ${sc}점${sc > before ? (before >= 0 ? ' · 최고 기록!' : '') : ` (최고 ${before}점)`} · ${a ? `${g.stats[0]} +${a}` : '스탯은 40점부터'}${b ? ` · ${g.stats[1]} +${b}` : ''}`);
            setPlay(null);
          }}
        />
        <button className="small" onClick={() => setPlay(null)}>
          그만두기
        </button>
      </div>
    );
  }

  const missions = P.missionsOf(p);
  return (
    <div className="start start-compact prelude">
      <h1>🌱 지도자가 되기까지</h1>
      <div className="pre-acts">
        {P.ACTS.map((a) => (
          <span key={a.n} className={a.n === p.act ? 'on' : a.n < p.act ? 'done' : ''}>
            {a.icon}
            <small>{a.name}</small>
          </span>
        ))}
      </div>

      <div className="card pre-head">
        <div className="pre-row">
          <b>
            {act.icon} {p.act}막 {act.name}
          </b>
          <small className="muted">{left > 0 ? `⏳ ${timeLeft(left)} 남음` : '✅ 시간 다 됨'}</small>
        </div>
        <div className="pre-gain">
          {Object.entries(p.gain).length === 0 ? (
            <small className="muted">미니게임에서 40점 넘기면 지도자 스탯이 올라요. 이 시기에 해 본 게임은 나중에 기업·언론·외교·재판 콘텐츠에서 다시 나와요.</small>
          ) : (
            Object.entries(p.gain).map(([k, v]) => (
              <span key={k} className="tag">
                {k} +{v}
              </span>
            ))
          )}
        </div>
        {left > 0 && (
          <div className="pre-boost">
            <button disabled={boostsAffordable(s) < 1} onClick={() => apply((x) => P.boostPrelude(x, 1))}>
              🎫 30분 줄이기
            </button>
            <button disabled={boostsAffordable(s) < 1} onClick={() => apply((x) => P.boostPrelude(x, 4))}>
              🎫×4 2시간
            </button>
            <button className="gold" disabled={boostsAffordable(s) < need} onClick={() => apply((x) => P.boostPrelude(x, need))}>
              ⚡ 바로 끝내기 {(() => {
                const pr = boostPrice(s, need);
                return `🎫${pr.boosts}${pr.ruby ? ` + 💎${pr.ruby}` : ''}`;
              })()}
            </button>
            {TEST_MODE.skip24 && (
              <button className="small" onClick={() => apply((x) => ({ ...x, prelude: { ...x.prelude!, actEndMs: x.prelude!.nowMs } }))}>
                🧪 시험: 시간 넘기기
              </button>
            )}
            <small className="muted">
              🎫 {boostsOf(s)}장 · 💎 {ruby} (가속권이 없으면 💎5로 1장)
            </small>
          </div>
        )}
      </div>

      {result && <p className="small result">{result}</p>}

      {p.act === 1 && !p.school && (
        <div className="card">
          <b>🏫 어느 학교로 갈까요?</b>
          <div className="pre-pick">
            {(Object.keys(P.SCHOOLS) as P.School[]).map((k) => (
              <button key={k} onClick={() => apply((x) => P.pickSchool(x, k))}>
                <b>
                  {P.SCHOOLS[k].icon} {P.SCHOOLS[k].name}
                </b>
                <small>{P.SCHOOLS[k].text}</small>
                <small className="muted">
                  동아리: {P.SCHOOLS[k].club.name}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 2 && (
        <small className="muted">
          {P.TRACKS[p.track].icon} {P.TRACKS[p.track].name} 경력 · 출신에 맞는 임무 6개 중 3개 이상 해내면 다음 막
        </small>
      )}
      {p.act === 3 && (
        <small className="muted">
          🗳️ 국회의원 선거 · 지금 예상 득표 {P.voteOf(p)}%
        </small>
      )}

      <div className="pre-missions">
        {missions.map((mi) => {
          const best = p.best[mi.id];
          const g = P.MINIS[mi.game];
          return (
            <button key={mi.id} className={`pre-mis ${best != null ? 'done' : ''}`} onClick={() => (setResult(null), setPlay(mi))}>
              <span className="pre-mis-ico">{mi.icon}</span>
              <span className="pre-mis-txt">
                <b>
                  {mi.name} {'★'.repeat(mi.lv)}
                </b>
                <small>{mi.text}</small>
                <small className="muted">
                  {g.icon} {g.name} · {g.stats[0]}·{g.stats[1]}
                </small>
              </span>
              <span className="pre-mis-sc">{best != null ? `${best}점` : '시작'}</span>
            </button>
          );
        })}
      </div>

      {p.act === 4 && (
        <div className="card">
          <b>🆘 {P.CRISIS4[0].text}</b>
          <div className="pre-pick">
            {P.CRISIS4[0].opts.map((o) => (
              <button key={o.id} className={p.crisis === o.id ? 'on' : ''} disabled={!!p.crisis && p.crisis !== o.id} onClick={() => apply((x) => P.pickCrisis(x, o.id))}>
                <b>{o.label}</b>
                <small>{o.note}</small>
              </button>
            ))}
          </div>
          {p.traitOffer && (
            <>
              <b>🧬 지도자 특성 2개 ({p.traits.length}/2)</b>
              <div className="pre-pick">
                {p.traitOffer.map((id) => {
                  const t = P.TRAITS.find((x) => x.id === id)!;
                  return (
                    <button key={id} className={p.traits.includes(id) ? 'on' : ''} onClick={() => apply((x) => P.toggleTrait(x, id))}>
                      <b>
                        {t.icon} {t.name}
                      </b>
                      <small>{t.text}</small>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
      {p.act === 5 && (
        <div className="card">
          <b>📜 대선 공약 3개 ({p.pledges.length}/3)</b>
          <div className="pre-pick">
            {P.PLEDGES.map((pl) => (
              <button key={pl.id} className={p.pledges.includes(pl.id) ? 'on' : ''} onClick={() => apply((x) => P.togglePledge(x, pl.id))}>
                <b>
                  {pl.icon} {pl.name}
                </b>
                <small>{pl.text}</small>
              </button>
            ))}
          </div>
          <small className="muted">마지막 연설은 하지 않아도 되지만, 잘하면 취임 지지도가 더 올라요.</small>
        </div>
      )}

      <button className="primary big wide" disabled={!!can} onClick={() => (setResult(null), apply(P.nextAct))}>
        {p.act >= 5 ? '🎖️ 대통령 취임' : `다음 막: ${P.ACTS[p.act].icon} ${P.ACTS[p.act].name}`}
        <small style={{ display: 'block' }}>{can ?? (p.act >= 5 ? '💎150 · 🎫20 · 지지도 덤' : '준비 완료')}</small>
      </button>

      <details className="card">
        <summary>📜 지금까지 한 일</summary>
        {p.log.slice(0, 12).map((x, i) => (
          <small key={i} className="muted" style={{ display: 'block' }}>
            {x}
          </small>
        ))}
      </details>
      {!skipAsk ? (
        <button className="small" onClick={() => setSkipAsk(true)}>
          ⏭️ 성장 과정 건너뛰고 바로 취임
        </button>
      ) : (
        <div className="row" style={{ gap: 6 }}>
          <small>지금까지 오른 스탯만 가지고 취임해요(취임 보상 없음).</small>
          <button className="small" onClick={() => apply((x) => P.finishPrelude(x, true))}>
            네, 취임
          </button>
          <button className="small" onClick={() => setSkipAsk(false)}>
            아니요
          </button>
        </div>
      )}
    </div>
  );
}
