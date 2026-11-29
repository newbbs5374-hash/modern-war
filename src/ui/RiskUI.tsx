// 11-29 경제 > 🚨 경제 위기: 경보 5단계 · 지표 8개 · 위기 6종 압력 · 조치 카드 18개 · 비상경제회의 · IMF.
import { useState } from 'react';
import * as R from '../game/econRisk';
import { polityOf } from '../game/polity';
import { baseOf } from '../game/econ';
import type { GameState } from '../game/state';
import { fmt } from './common';
import { BoostBar } from './BoostBar';
import { timeLeft } from './officerScreens';
import type { ScreenProps } from './screens';

const STAGE_COLOR = ['#5fd08a', '#c5d35a', '#ffb020', '#ff8a3d', '#ff5b5b'];

export function riskBadge(s: GameState): string | null {
  if (!s.risk) return null;
  const lv = R.riskLevel(s).stage;
  return lv >= 2 ? '!' : null;
}

export function RiskPanel({ state: s, actions }: ScreenProps) {
  const apply = actions.apply;
  const [all, setAll] = useState(false);
  const [msg, setMsg] = useState('');
  if (!s.polity) return <p className="muted small">경제 상황판이 아직 준비 중이에요.</p>;
  const r = R.riskOf(s);
  const lv = R.riskLevel(s);
  const cn = R.crisisNow(s);
  const stage = cn ? 4 : lv.stage;
  const top = cn ? cn.kind : lv.top;
  const e = polityOf(s).econ;
  const b = baseOf(s);
  const next = R.hoursToNext(s);
  const trend = R.trendOf(s);
  const inds: Array<[string, string, boolean]> = [
    ['🛒 물가', `${e.cpi.toFixed(1)}%`, e.cpi - b.cpi > 2.5],
    ['🏠 집값', `${e.house > 0 ? '+' : ''}${Math.round(e.house)}%`, e.house > 15],
    ['💳 가계 빚', `${Math.round(r.debt)}%`, r.debt > 100],
    ['💱 환율', `${Math.round(e.fx * 12)}`, e.fx > 116],
    ['🏦 외환', `${fmt(r.fxRes)}억`, r.fxRes < 2400],
    ['📜 국채 금리', `${r.bondY.toFixed(1)}%`, r.bondY - e.rate > 1],
    ['🏧 은행 건전', `${Math.round(r.bank)}`, r.bank < 65],
    ['🚢 무역', `${r.trade > 0 ? '+' : ''}${Math.round(r.trade)}억`, r.trade < 0],
  ];
  const sorted = [...R.ACTS].filter((a) => a.need !== 'crisis' || !!cn).sort((a, b2) => (b2.for.includes(top) ? 1 : 0) - (a.for.includes(top) ? 1 : 0));
  const shown = all ? sorted : sorted.slice(0, 6);
  const c = r.council && r.council.endMs > s.worldMs ? r.council : null;
  return (
    <div className="risk">
      <div className="card">
        <div className="risk-top">
          <b>위기 단계</b>
          <b style={{ color: STAGE_COLOR[stage] }}>
            {['①', '②', '③', '④', '⑤'][stage]} {R.STAGES[stage]}
          </b>
        </div>
        <div className="risk-steps">
          {R.STAGES.map((n, i) => (
            <i key={n} style={{ background: i <= stage ? STAGE_COLOR[i] : undefined }} title={n} />
          ))}
        </div>
        <small className="muted">
          {cn
            ? `💥 ${R.RISKS[cn.kind].name} 중 · ${R.RISKS[cn.kind].hit} · 남은 ${timeLeft(cn.untilMs - s.worldMs)}`
            : `가장 큰 걱정: ${R.RISKS[lv.top].icon} ${R.RISKS[lv.top].name} ${Math.round(lv.v)}${next != null && next < 200 ? ` · 지금 속도면 ${Math.round(next)}시간 뒤 다음 단계` : ''}`}
        </small>
        {cn && (
          <>
            <small className="muted" style={{ display: 'block' }}>
              ⏩ 줄이는 법: 💰 긴급 재정 투입(최대 −96시간) · 🩹 회복 조치(6~24시간씩) · 🎫 가속권/💎 루비(30분씩) · 🏛️ IMF(바로 끝, 7일 긴축)
            </small>
            <BoostBar state={s} apply={apply} target={{ kind: 'econCrisis' }} />
          </>
        )}
      </div>

      <div className={`card risk-fund ${cn ? 'hot' : ''}`}>
        <b>💰 긴급 재정 투입</b>{' '}
        <small className="muted">
          {cn ? '나라 예산을 쏟아부어 터진 위기를 빨리 끝내요' : '나라 예산으로 가장 큰 위기 압력을 바로 낮춰요'} · 오늘 {R.fundToday(s)}/3 (다시 쓸수록 1.5배)
        </small>
        <div className="risk-fund-row">
          {R.FUND_DAYS.map((d) => {
            const why = R.canFund(s, d);
            const eff = R.fundEffect(s, d);
            return (
              <button key={d} className="gold" disabled={!!why} title={why ?? ''} onClick={() => (apply((x) => R.fund(x, d)), setMsg(`💰 긴급 재정 투입: ${eff.hours ? `위기 ${eff.hours}시간 단축` : `${R.RISKS[lv.top].name} 압력 −${eff.top}`}`))}>
                <b>{['소', '중', '대', '총력'][R.FUND_DAYS.indexOf(d)]}</b>
                <small>💰{fmt(R.fundCost(s, d))}</small>
                <small>{eff.hours ? `−${eff.hours}시간` : `−${eff.top}`}</small>
              </button>
            );
          })}
        </div>
        {R.canFund(s, 1) && <small className="muted">{R.canFund(s, 1)}</small>}
      </div>

      <div className="card">
        <b>🔎 조기 경보 지표</b>
        <div className="risk-inds">
          {inds.map(([n, v, bad]) => (
            <div key={n} className={`risk-ind ${bad ? 'bad' : ''}`}>
              <small>{n}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <b>🌡️ 위기 6종 압력</b>
        {R.RISK_IDS.map((k) => (
          <div key={k} className="risk-p">
            <span>
              {R.RISKS[k].icon} {R.RISKS[k].name}
            </span>
            <span className="risk-bar">
              <i style={{ width: `${r.p[k]}%`, background: STAGE_COLOR[r.p[k] >= 65 ? 3 : r.p[k] >= 45 ? 2 : r.p[k] >= 25 ? 1 : 0] }} />
            </span>
            <small>
              {Math.round(r.p[k])}
              {trend[k] > 0.3 ? '↑' : trend[k] < -0.3 ? '↓' : ''}
            </small>
          </div>
        ))}
      </div>

      <div className="card">
        <b>{cn ? '🩹 회복 조치 · 할 수 있는 조치' : '🧰 지금 할 수 있는 조치'}</b> <small className="muted">(경제부총리·중앙은행 총재 능력 ×{R.skillMult(s).toFixed(2)})</small>
        <div className="risk-acts">
          {shown.map((a) => {
            const why = R.canAct(s, a.id);
            const cost = R.actCost(s, a);
            if (why && !R.canRush(s, a.id))
              return (
                <button key={a.id} className="risk-act gold" onClick={() => apply((x) => R.rushAct(x, a.id))}>
                  <b>
                    {a.icon} {a.name}
                  </b>
                  <small>💎{R.rushPrice(R.rushToday(s))}로 대기 없애기 (오늘 {R.rushToday(s)}/{R.RUSH_MAX})</small>
                </button>
              );
            return (
              <button
                key={a.id}
                className={`risk-act ${a.for.includes(top) ? 'hot' : ''}`}
                disabled={!!why}
                title={why ?? a.text}
                onClick={() => {
                  apply((x) => R.doAct(x, a.id));
                  setMsg(`${a.icon} ${a.name}: ${a.text}`);
                }}
              >
                <b>
                  {a.icon} {a.name}
                </b>
                <small>{why ?? `${a.text}${cost ? ` · 💰${fmt(cost)}` : ''}`}</small>
              </button>
            );
          })}
        </div>
        <button className="small wide" onClick={() => setAll(!all)}>
          {all ? '접기' : `조치 ${sorted.length}개 모두 보기`}
        </button>
        {msg && <p className="small result">{msg}</p>}
      </div>

      <div className="card risk-council">
        <b>🚨 비상경제회의</b>
        {!c && (
          <button className="gold wide" disabled={!!R.canCouncil(s)} onClick={() => apply(R.openCouncil)}>
            🚨 회의 열기 (72시간 3단계) <small>{R.canCouncil(s) ?? ''}</small>
          </button>
        )}
        {c && c.stage === 1 && (
          <>
            <small>1단계: 장관들이 서로 다른 원인을 말해요. 진짜 원인을 고르면 대책 효과 1.5배.</small>
            <div className="risk-acts">
              {R.RISK_IDS.map((k) => (
                <button key={k} onClick={() => apply((x) => R.councilCause(x, k))}>
                  {R.RISKS[k].icon} {R.RISKS[k].name}
                </button>
              ))}
            </div>
          </>
        )}
        {c && c.stage === 2 && (
          <>
            <small>{c.right ? '🎯 원인을 정확히 짚었어요!' : '🤔 원인이 빗나갔어요.'} 2단계: 대책 묶음을 고르세요.</small>
            <div className="risk-acts">
              {(Object.keys(R.PLANS) as Array<keyof typeof R.PLANS>).map((p) => (
                <button key={p} onClick={() => apply((x) => R.councilPlan(x, p))}>
                  <b>
                    {R.PLANS[p].icon} {R.PLANS[p].name}
                  </b>
                  <small>{R.PLANS[p].text}</small>
                </button>
              ))}
            </div>
          </>
        )}
        {c && c.stage === 3 && (
          <>
            <small>3단계: 대국민 담화. 어떻게 말할까요?</small>
            <div className="risk-acts">
              {(Object.keys(R.TALKS) as Array<keyof typeof R.TALKS>).map((t) => (
                <button key={t} onClick={() => apply((x) => R.councilTalk(x, t))}>
                  <b>
                    {R.TALKS[t].icon} {R.TALKS[t].name}
                  </b>
                  <small>{R.TALKS[t].text}</small>
                </button>
              ))}
            </div>
          </>
        )}
        {c && c.stage === 4 && <small>회의 대책이 진행 중이에요 · 남은 {timeLeft(c.endMs - s.worldMs)}</small>}
        {cn && (
          <button className="wide" disabled={!!R.canImf(s)} onClick={() => apply(R.askImf)}>
            🏛️ IMF 지원 요청 <small>{R.canImf(s) ?? '위기를 바로 끝냄 · 7일 동안 나라 예산 −15% · 지지도 −3'}</small>
          </button>
        )}
      </div>

      <details className="card">
        <summary>🏅 달성 목표 · 최근 일</summary>
        <small className="muted" style={{ display: 'block' }}>
          위기 없이 30일 → 경제 영향력 +20·💎60 (지금 {Math.floor((s.worldMs - r.calmSince) / 86400000)}일째) · 경계→정상 되돌리기 → 💎10·🎫5 · 터진 위기 2일 안에 끝내기 → 💎30·🎫3
        </small>
        {r.log.slice(0, 8).map((x, i) => (
          <small key={i} className="muted" style={{ display: 'block' }}>
            {x}
          </small>
        ))}
      </details>
    </div>
  );
}
