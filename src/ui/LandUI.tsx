// 11-29 🏛️ 국토관리부 화면: 장관 · 권역마다 지침 · 맡길 일 · 지방 예산 · 오늘 올라온 예외.
import { useState } from 'react';
import * as L from '../game/landAdmin';
import { cityById } from '../data/cities';
import { cityCiv } from '../game/civ';
import type { GameState } from '../game/state';
import { cabinetOf } from '../game/cabinet';
import { fmt } from './common';
import { timeLeft } from './officerScreens';
import { PersonFace } from './CabinetUI';
import type { ScreenProps } from './screens';

type Apply = (f: (s: GameState) => GameState) => void;

function PickPerson({ s, value, onPick, label }: { s: GameState; value: number | null; onPick: (id: number | null) => void; label: string }) {
  const cur = value == null ? null : cabinetOf(s).people.find((p) => p.id === value);
  const free = L.freePeople(s).slice(0, 12);
  return (
    <select className="land-pick" value={value ?? ''} onChange={(e) => onPick(e.target.value === '' ? null : Number(e.target.value))} title={label}>
      <option value="">{label} 없음</option>
      {cur && (
        <option value={cur.id}>
          {cur.name} · 행정 {cur.stats.행정} · 충성 {Math.round(cur.loyalty)}
        </option>
      )}
      {free.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} · 행정 {p.stats.행정} · 충성 {Math.round(p.loyalty)}
        </option>
      ))}
    </select>
  );
}

export function LandPanel({ state: s, actions }: ScreenProps) {
  const apply: Apply = actions.apply;
  const l = L.landOf(s);
  const [open, setOpen] = useState<string | null>(null);
  const regions = L.regionsOf(s);
  const total = regions.reduce((a, r) => a + r.cities.length, 0);
  if (!l.on) {
    const why = L.canFound(s);
    return (
      <div className="land">
        <div className="card land-intro">
          <b>🏛️ 국토관리부 세우기</b>
          <p className="small">
            도시가 많아지면 하나하나 돌보기 어려워요. 국토관리부를 세우면 원래 나라별로 묶은 <b>권역</b>마다 본부를 두고, 대장님은 <b>지침</b>만 고르면 돼요. 본부장이 지침대로 구역·시설·채굴장·지사 요구·배급·치안·복구를 맡고, 예외만 보고해요.
          </p>
          <small className="muted">지금 도시 {total}곳 · 권역 {regions.length}곳</small>
          <button className="gold wide" disabled={!!why} onClick={() => apply(L.found)}>
            🏛️ 국토관리부 세우기 <small>{why ?? `💰${fmt(L.foundCost(s))}`}</small>
          </button>
        </div>
      </div>
    );
  }
  const min = l.minister == null ? null : cabinetOf(s).people.find((p) => p.id === l.minister);
  const spent = L.spentToday(s);
  const cap = L.dayBudget(s);
  return (
    <div className="land">
      <div className="card land-head">
        <div className="land-min">
          {min ? <PersonFace p={min} size={46} /> : <span className="land-noface">🧑‍💼</span>}
          <div className="land-min-txt">
            <b>장관 {min?.name ?? '없음'}</b> {min && <span className="tag">행정 {min.stats.행정}</span>}
            <small className="muted">
              하루 {L.roundsPerDay(s)}번 돌봄 · 본부 {L.hqCount(s)}/{L.hqMax(s)} · 도시 {total}곳 · 처리 {l.done}건 · 다음 {timeLeft(Math.max(0, l.nextMs - s.worldMs))}
            </small>
            <PickPerson s={s} value={l.minister} label="장관" onPick={(id) => apply((x) => L.setMinister(x, id))} />
            <button className="small gold" disabled={!!L.canRush(s)} title={L.canRush(s) ?? ''} onClick={() => apply(L.rush)}>
              ⚡ 긴급 돌봄 지금 한 번 더 <small>{L.canRush(s) ?? `💎${L.rushPrice(L.rushToday(s))} (오늘 ${L.rushToday(s)}/${L.RUSH_MAX})`}</small>
            </button>
          </div>
        </div>
        <div className="land-budget">
          <small>💰 지방 예산(하루 수입의)</small>
          <div className="land-chips">
            {L.PCT_STEPS.map((p) => (
              <button key={p} className={l.pct === p ? 'on' : ''} onClick={() => apply((x) => L.setPct(x, p))}>
                {p}%
              </button>
            ))}
          </div>
          <div className="bar">
            <i style={{ width: `${Math.min(100, (spent / Math.max(1, cap)) * 100)}%` }} />
          </div>
          <small className="muted">
            오늘 {fmt(spent)} / {fmt(cap)} · 한 건 {fmt(L.bigLine(s))} 넘으면 보고
          </small>
        </div>
      </div>

      {l.exc.length > 0 && (
        <div className="card land-exc">
          <b>📨 올라온 예외 {l.exc.length}건</b>
          {l.exc.map((e) => {
            const why = L.excCanDo(s, e.id);
            return (
              <div key={e.id} className="land-exc-row">
                <small>{e.text}</small>
                <span className="land-exc-btns">
                  <button className="primary" disabled={!!why} title={why ?? ''} onClick={() => apply((x) => L.excApprove(x, e.id))}>
                    {e.kind === 'leak' ? '교체' : e.kind === 'nohq' ? '본부 열기' : e.kind === 'full' ? '확인' : '승인'}
                  </button>
                  <button onClick={() => apply((x) => L.excDismiss(x, e.id))}>지침대로</button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="card">
        <b>⚙️ 맡길 일</b>
        <div className="land-jobs">
          {L.JOB_IDS.map((j) => (
            <button key={j} className={l.jobs.includes(j) ? 'on' : ''} onClick={() => apply((x) => L.toggleJob(x, j))}>
              {L.JOBS[j].icon} {L.JOBS[j].name}
            </button>
          ))}
        </div>
      </div>

      <div className="land-regions">
        {regions.map((reg) => {
          const r = L.regionOf(s, reg.key);
          const head = r.head == null ? null : cabinetOf(s).people.find((p) => p.id === r.head);
          const low = reg.cities.filter((c) => cityCiv(s, c).loyalty < 50).length;
          const isOpen = open === reg.key;
          return (
            <div key={reg.key} className={`card land-reg ${r.hq ? '' : 'off'}`}>
              <button className="land-reg-top" onClick={() => setOpen(isOpen ? null : reg.key)}>
                <b>
                  {L.POLICIES[r.policy].icon} {reg.name} {reg.cities.length}곳
                </b>
                <small className="muted">
                  {r.hq ? `본부장 ${head?.name ?? '없음'}` : '본부 없음'}
                  {low ? ` · 😟${low}` : ''}
                </small>
              </button>
              {r.hq ? (
                <div className="land-pols">
                  {(Object.keys(L.POLICIES) as L.Policy[]).map((p) => (
                    <button key={p} className={r.policy === p ? 'on' : ''} title={L.POLICIES[p].text} onClick={() => apply((x) => L.setPolicy(x, reg.key, p))}>
                      {L.POLICIES[p].icon}
                      {L.POLICIES[p].name}
                    </button>
                  ))}
                </div>
              ) : (
                <button className="primary wide" disabled={!!L.canOpenHq(s, reg.key)} onClick={() => apply((x) => L.openHq(x, reg.key))}>
                  🏢 본부 열기 <small>{L.canOpenHq(s, reg.key) ?? `💰${fmt(L.hqCost(s))}`}</small>
                </button>
              )}
              {isOpen && (
                <div className="land-reg-more">
                  {r.hq && <small>{L.POLICIES[r.policy].text}</small>}
                  {r.hq && <PickPerson s={s} value={r.head} label="본부장" onPick={(id) => apply((x) => L.setHead(x, reg.key, id))} />}
                  <small className="muted">
                    {reg.cities
                      .slice(0, 12)
                      .map((c) => `${cityById(c).name} ${Math.round(cityCiv(s, c).loyalty)}`)
                      .join(' · ')}
                    {reg.cities.length > 12 ? ` 외 ${reg.cities.length - 12}곳` : ''}
                  </small>
                  {r.hq && reg.key !== s.player.countryId && (
                    <button className="small" onClick={() => apply((x) => L.closeHq(x, reg.key))}>
                      본부 닫기
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {l.log.length > 0 && (
        <details className="card">
          <summary>📜 최근 한 일</summary>
          {l.log.slice(0, 10).map((x, i) => (
            <small key={i} className="muted" style={{ display: 'block' }}>
              {x}
            </small>
          ))}
        </details>
      )}
    </div>
  );
}
