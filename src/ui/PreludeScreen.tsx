// 11-30 🌱 지도자가 되기까지(성장 7막) 화면. 세계는 멈춰 있고, 막마다 그 직업으로 일하며 스탯·사람·공약을 쌓은 뒤 취임.
import { FAM_ART, SceneBand } from './art1130';
import { useEffect, useState } from 'react';
import * as P from '../game/prelude';
import { TEST_MODE } from '../game/balance';
import { boostsOf, boostsAffordable, boostPrice } from '../game/boost';
import { goalsOf } from '../game/goals';
import { FAMILIES, familyById } from '../game/origin';
import type { GameState } from '../game/state';
import { MINISTRIES, PERSON_ORIGINS, ministryById } from '../data/cabinet';
import { cityById } from '../data/cities';
import { timeLeft } from './officerScreens';
import { MiniGame } from './preludeGames';
import { PlayGame } from './plays/games';
import { markVeteran } from './preludeVeteran';

type Apply = (f: (s: GameState) => GameState) => void;

/** 7막 개표의 밤: 득표율이 올라가는 것을 보여 주고 취임 */
function CountNight({ p, onDone }: { p: P.PreludeState; onDone: () => void }) {
  const final = P.finalVoteOf(p);
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 5000);
      setPct(k);
      if (k >= 1) clearInterval(id);
    }, 80);
    return () => clearInterval(id);
  }, []);
  // 개표 중에는 엎치락뒤치락하다가 마지막에 제 값으로
  const wob = Math.sin(pct * 14) * (1 - pct) * 6;
  const mine = Math.round((50 + (final - 50) * pct + wob) * 10) / 10;
  const win = final >= 50;
  return (
    <div className="start start-compact prelude">
      <h1>🌙 개표의 밤</h1>
      <SceneBand name="scene-pre-7" />
      <div className="card pre-count">
        <small className="muted">개표율 {Math.round(pct * 100)}%</small>
        <div className="pre-count-bar">
          <i style={{ width: `${mine}%` }} />
        </div>
        <div className="pre-row">
          <b>나 {mine.toFixed(1)}%</b>
          <b>{p.rival} {(100 - mine).toFixed(1)}%</b>
        </div>
        {pct >= 1 && <p className="small">{win ? `🎉 득표 ${final}%로 당선이 확정됐어요! 맞수 ${p.rival}은(는) 야당 대표가 돼요.` : `😮 득표 ${final}%. 결선 투표 끝에 가까스로 이겼어요. 맞수 ${p.rival}은(는) 야당 대표가 돼요.`}</p>}
      </div>
      <button className="primary big wide" disabled={pct < 1} onClick={onDone}>
        🎖️ 대통령 취임
        <small style={{ display: 'block' }}>💎150 · 🎫20 · 부하 3명 · 고향 도시 · 공약</small>
      </button>
    </div>
  );
}

export function PreludeScreen({ state: s, apply }: { state: GameState; apply: Apply }) {
  const p = s.prelude!;
  const [play, setPlay] = useState<P.Mission | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [skipAsk, setSkipAsk] = useState(false);
  const [count, setCount] = useState(false);
  const tr = P.TRACKS[p.track];
  const title = p.act <= 1 ? '학생' : p.act <= 4 ? tr.ladder[p.act - 2] : p.act === 5 ? (P.ROLES5.find((x) => x.id === p.role)?.name ?? '정치 신인') : p.act === 6 ? (p.ministry ? `${ministryById(p.ministry).name} 장관` : '장관 내정자') : '대선 후보';
  const act = P.ACTS[p.act - 1];
  const left = P.timeLeftMs(p);
  const need = P.boostNeed(p);
  const can = P.canNextAct(p);
  const ruby = Math.floor(goalsOf(s).ruby ?? 0);

  if (count) return <CountNight p={p} onDone={() => (p.mode !== 'brief' && markVeteran(p.track), setCount(false), apply(P.nextAct))} />;

  if (play) {
    const g = P.gameInfo(play.game);
    const done = (sc: number) => {
      const before = p.best[play.id] ?? -1;
      apply((x) => P.recordMission(x, play.id, sc));
      const [a, b] = P.gainOf(sc, play.big);
      setResult(`${play.icon} ${play.name} ${sc}점${sc > before ? (before >= 0 ? ' · 최고 기록!' : '') : ` (최고 ${before}점)`} · ${a ? `${g.stats[0]} +${a}` : `스탯은 ${play.big ? 40 : 60}점부터`}${b ? ` · ${g.stats[1]} +${b}` : ''}`);
      setPlay(null);
    };
    const key = play.id + (p.tries[play.id] ?? 0);
    return (
      <div className="start start-compact prelude">
        {play.id === 'event3' && <SceneBand name={`scene-event-${FAM_ART[p.track]}`} />}
        <div className="pre-gamehead">
          <b>
            {play.big ? '🔥 큰 사건 · ' : ''}
            {play.icon} {play.name}
          </b>
          <small className="muted">
            {g.icon} {g.name} · {g.how} · {g.stats[0]}·{g.stats[1]} 오름
          </small>
        </div>
        {P.isPlay(play.game) ? <PlayGame key={key} id={play.game} lv={play.lv} onDone={done} /> : <MiniGame key={key} id={play.game} lv={play.lv} onDone={done} />}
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
            <small>{a.n}막</small>
          </span>
        ))}
      </div>

      <SceneBand name={p.act >= 2 && p.act <= 4 && p.best.promo != null ? `scene-career-${FAM_ART[p.track]}` : `scene-pre-${p.act}`} tall>
        <b>
          {act.icon} {p.act}막 {act.name}
        </b>
        <small>{tr.icon} {title}</small>
      </SceneBand>
      <div className="card pre-head">
        <div className="pre-row">
          <b>
            {act.icon} {p.act}막 {act.name} <small className="muted">· {tr.icon} {title}</small>
          </b>
          <small className="muted">{left > 0 ? `⏳ ${timeLeft(left)} 남음` : '✅ 시간 다 됨'}</small>
        </div>
        <div className="pre-gain">
          {Object.entries(p.gain).length === 0 ? (
            <small className="muted">임무에서 60점(큰 사건은 40점)을 넘기면 지도자 스탯이 올라요. 이 막의 새 동사는 「{act.verb}」예요.{p.mode === 'brief' ? ` 요약 진행: 막마다 큰 사건 한 판, 보상 ${Math.round((p.share ?? 1) * 100)}%.` : ''}</small>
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
                <small className="muted">동아리: {P.SCHOOLS[k].club.name}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 2 && (
        <div className="card">
          <b>
            {tr.icon} {tr.name} 계열 · {tr.ladder[0]} → {tr.ladder[1]} → {tr.ladder[2]}
          </b>
          <small className="muted">입사 동기 {p.rival}이(가) 같은 자리를 노려요. 직업 특기 하나를 골라 취임 뒤까지 가져가요.</small>
          <div className="pre-pick">
            {tr.skills.map((k) => (
              <button key={k.id} className={p.skill === k.id ? 'on' : ''} disabled={!!p.skill && p.skill !== k.id} onClick={() => apply((x) => P.pickSkill(x, k.id))}>
                <b>
                  {k.icon} {k.name}
                </b>
                <small>{k.text}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 3 && (
        <div className="card">
          <b>🧑‍🤝‍🧑 내 사람 3명 ({p.crew.length}/3)</b>
          <small className="muted">취임하면 이 사람들이 인재 명단에 먼저 올라와요. 임무를 잘하면 믿음이 오르고, 믿음이 높을수록 맡겼을 때 점수가 좋아요.</small>
          <div className="pre-pick">
            {p.crewPool.map((c, i) => (
              <button key={i} className={p.crew.includes(i) ? 'on' : ''} onClick={() => apply((x) => P.toggleCrew(x, i))}>
                <b>
                  {PERSON_ORIGINS[c.origin].icon} {c.name}
                </b>
                <small>
                  {PERSON_ORIGINS[c.origin].name} · {c.role}
                </small>
                <small className="muted">믿음 {c.trust}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 4 && (
        <div className="card">
          <b>📰 {P.SCANDAL4.text}</b>
          <div className="pre-pick">
            {P.SCANDAL4.opts.map((o) => (
              <button key={o.id} className={p.scandal === o.id ? 'on' : ''} disabled={!!p.scandal && p.scandal !== o.id} onClick={() => apply((x) => P.pickScandal(x, o.id))}>
                <b>{o.label}</b>
                <small>{o.note}</small>
              </button>
            ))}
          </div>
          <b>🧭 두 번째 경력 {p.second ? `· ${familyById(p.second).name}` : ''}</b>
          <small className="muted">다른 계열 하나를 골라 그 계열 혜택의 30%를 얻어요.</small>
          <div className="pre-pick pre-pick3">
            {FAMILIES.filter((f) => f.id !== p.track).map((f) => (
              <button key={f.id} className={p.second === f.id ? 'on' : ''} onClick={() => apply((x) => P.pickSecond(x, f.id))}>
                <b>
                  {f.icon} {f.name}
                </b>
                <small>{f.gain}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 5 && (
        <div className="card">
          <b>🏙️ 정계에 어떻게 들어갈까요?</b>
          <div className="pre-pick">
            {P.ROLES5.map((r) => (
              <button key={r.id} className={p.role === r.id ? 'on' : ''} disabled={!!p.role && p.role !== r.id} onClick={() => apply((x) => P.pickRole(x, r.id))}>
                <b>
                  {r.icon} {r.name}
                </b>
                <small>{r.text}</small>
              </button>
            ))}
          </div>
          <b>🏡 고향 도시 {p.home ? `· ${cityById(p.home).name}` : ''}</b>
          <small className="muted">
            취임하면 이 도시의 민심 +{P.HOME_BONUS.loyalty} · 방어도 +{P.HOME_BONUS.defense}. 지금 예상 득표 {P.voteOf(p)}%
          </small>
          <div className="pre-pick pre-pick3">
            {P.homeChoices(s).map((c) => (
              <button key={c} className={p.home === c ? 'on' : ''} onClick={() => apply((x) => P.pickHome(x, c))}>
                <b>{cityById(c).name}</b>
              </button>
            ))}
          </div>
        </div>
      )}
      {p.act === 6 && (
        <div className="card">
          <b>🏛️ 어느 부처를 맡을까요? {p.ministry ? `· ${ministryById(p.ministry).name}` : ''}</b>
          <small className="muted">장관이 되어 계획을 올려 봐요. 취임 뒤에는 반대로 이 계획을 받는 쪽이 돼요. 맡았던 부처는 능력 +5%.</small>
          <div className="pre-pick pre-pick3">
            {MINISTRIES.filter((m) => P.MINISTRY6.includes(m.id)).map((m) => (
              <button key={m.id} className={p.ministry === m.id ? 'on' : ''} onClick={() => apply((x) => P.pickMinistry(x, m.id))}>
                <b>
                  {m.icon} {m.name}
                </b>
              </button>
            ))}
          </div>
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
      {p.act === 7 && (
        <div className="card">
          <b>📜 대선 공약 3개 ({p.pledges.length}/3)</b>
          <small className="muted">
            맞수는 {p.rival}. 지금 예상 득표 {P.finalVoteOf(p)}%. 공약은 취임 뒤 국정 과제가 돼요.
          </small>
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
        </div>
      )}

      <div className="pre-missions">
        {missions.map((mi) => {
          const best = p.best[mi.id];
          const g = P.gameInfo(mi.game);
          const canDel = p.act >= 3 && p.crew.length >= 3;
          return (
            <div key={mi.id} className={`pre-mis ${best != null ? 'done' : ''} ${mi.big ? 'big' : ''}`}>
              <button className="pre-mis-main" onClick={() => (setResult(null), setPlay(mi))}>
                <span className="pre-mis-ico">{mi.icon}</span>
                <span className="pre-mis-txt">
                  <b>
                    {mi.big ? '🔥 ' : ''}
                    {mi.name} {'★'.repeat(mi.lv)}
                  </b>
                  <small>{mi.text}</small>
                  <small className="muted">
                    {g.icon} {g.name} · {g.stats[0]}·{g.stats[1]}
                  </small>
                </span>
                <span className="pre-mis-sc">{best != null ? `${best}점` : '시작'}</span>
              </button>
              {canDel && (
                <button
                  className="pre-mis-del"
                  onClick={() => {
                    let sc = 0;
                    apply((x) => {
                      const r = P.delegateMission(x, mi.id);
                      sc = r.score;
                      return r.state;
                    });
                    setResult(`🤝 ${mi.name}을(를) 부하들에게 맡겼어요.${sc ? ` ${sc}점` : ''}`);
                  }}
                >
                  🤝 맡기기
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button className="primary big wide" disabled={!!can} onClick={() => (setResult(null), p.act >= P.LAST_ACT ? setCount(true) : apply(P.nextAct))}>
        {p.act >= P.LAST_ACT ? '🌙 개표의 밤으로' : `다음 막: ${P.ACTS[p.act].icon} ${P.ACTS[p.act].name}`}
        <small style={{ display: 'block' }}>{can ?? (p.act >= P.LAST_ACT ? '대선 결과를 지켜봐요' : p.mode === 'brief' ? '준비 완료' : `준비 완료 · 💎${P.ACT_REWARD.ruby} · 🎫${P.ACT_REWARD.boosts}`)}</small>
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
          <small>지금까지 오른 스탯만 가지고 취임해요(취임 보상·부하·공약 없음).</small>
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
