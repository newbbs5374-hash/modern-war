// 11-29 내정 확장: 분야마다 "🌟 큰 국정" 탭 하나. 위에 4개 칸(★ 먼저)을 고르면 아래에 그 카드 하나만 펼쳐요(화면이 길어지지 않게).
import { useState } from 'react';
import * as B from '../game/bigdom';
import { cityById } from '../data/cities';
import { countryById } from '../data/world';
import { GRADES } from '../data/cabinet';
import type { GameState } from '../game/state';
import { priceBase } from '../game/state';
import { myCityIds } from '../game/zones';
import { timeLeft } from './officerScreens';
import { fmt } from './common';
import { Meter } from './kit';
import type { ScreenProps } from './screens';

type Apply = (f: (s: GameState) => GameState) => void;
const won = (s: GameState, days: number) => `💰${fmt(priceBase(s) * days)}`;
const left = (s: GameState, ms: number) => timeLeft(ms - s.worldMs);

function Opt({ icon, name, text, why, onClick }: { icon: string; name: string; text: string; why?: string | null; onClick: () => void }) {
  return (
    <button className="big-opt" disabled={!!why} title={why ?? text} onClick={onClick}>
      <span className="big-opt-ic">{icon}</span>
      <b>{name}</b>
      <small>{why ?? text}</small>
    </button>
  );
}
function Running({ s, r, label }: { s: GameState; r: B.BigRun | undefined; label: string }) {
  if (!r) return null;
  return (
    <p className="big-run">
      ⏳ {label} · 남은 {left(s, r.endMs)}
    </p>
  );
}

/* ───────── 내용마다 카드 몸 ───────── */
function Body({ id, s, apply }: { id: B.BigId; s: GameState; apply: Apply }) {
  const b = B.bigOf(s);
  const mine = myCityIds(s);
  const [city, setCity] = useState(mine[0] ?? '');
  const [who, setWho] = useState('');
  const cityPick = (list: string[]) => (
    <select value={list.includes(city) ? city : list[0] ?? ''} onChange={(e) => setCity(e.target.value)}>
      {list.map((c) => (
        <option key={c} value={c}>
          {cityById(c).name}
        </option>
      ))}
    </select>
  );
  const cur = mine.includes(city) ? city : mine[0];
  switch (id) {
    case 'arms': {
      const next = B.armsNext(s);
      return (
        <>
          <p className="small">사업: {B.ARMS_ITEMS.map((x) => ((b.done.arms ?? []).includes(x) ? `✅${x}` : x === next ? `▶️${x}` : x)).join(' · ')}</p>
          <Running s={s} r={b.run.arms} label={`${b.run.arms?.kind} 도입 중`} />
          {!b.run.arms && next && (
            <div className="big-opts">
              {B.ARMS_OPTS.map((o) => (
                <Opt key={o.id} icon={o.icon} name={`${o.name} ${won(s, o.days)}`} text={`${o.hours}시간 · ${o.text}`} why={B.canArms(s, o.id)} onClick={() => apply((x) => B.startArms(x, o.id))} />
              ))}
            </div>
          )}
        </>
      );
    }
    case 'drill': {
      const al = B.drillAllies(s);
      return (
        <>
          <Running s={s} r={b.run.drill} label={`${b.run.drill ? countryById(b.run.drill.target!).name : ''}와 훈련 중(안보 +8 · 징병 +5%)`} />
          {!al.length && <p className="small muted">연합국이 있어야 해요(외교 → 호감·협정).</p>}
          <div className="big-opts">
            {al.map((c) => (
              <Opt key={c} icon="🤝" name={countryById(c).name} text={`72시간 · ${won(s, 2)}`} why={B.canDrill(s, c)} onClick={() => apply((x) => B.startDrill(x, c))} />
            ))}
          </div>
          {B.coolLeft(s, 'drill') > 0 && !b.run.drill && <small className="muted">다음 훈련까지 {timeLeft(B.coolLeft(s, 'drill'))}</small>}
        </>
      );
    }
    case 'shelter': {
      const lv = Number(b.lv.shelter ?? 0);
      return (
        <>
          <p className="small">
            대피소 {lv}/{B.SHELTER_MAX}단계 · 폭격 때 민심 하락 −{lv * 10}%
          </p>
          <Meter value={lv} max={B.SHELTER_MAX} tone="blue" />
          <Running s={s} r={b.run.shelter} label={`${b.run.shelter?.stage}단계 공사 중`} />
          {lv < B.SHELTER_MAX && !b.run.shelter && <Opt icon="🚧" name={`${lv + 1}단계 짓기 ${won(s, 1 + lv)}`} text={`${6 + 6 * lv}시간 · 사회 +${lv + 1}`} why={B.canShelter(s)} onClick={() => apply(B.buildShelter)} />}
        </>
      );
    }
    case 'service': {
      const m = Number(b.lv.service ?? 18);
      return (
        <>
          <div className="big-opts">
            {B.SERVICE.map((d) => (
              <Opt key={d.m} icon={d.m === m ? '✅' : '🪖'} name={`${d.m}개월`} text={d.text} why={d.m === m ? '지금 이 기간' : B.coolLeft(s, 'service') ? `${timeLeft(B.coolLeft(s, 'service'))} 뒤 바꿀 수 있어요` : null} onClick={() => apply((x) => B.setService(x, d.m))} />
            ))}
          </div>
          <Opt icon="📯" name="예비군 소집(24시간)" text="징병 +15% · 경제 −5 · 3일에 한 번" why={B.coolLeft(s, 'reserve') ? `${timeLeft(B.coolLeft(s, 'reserve'))} 뒤` : null} onClick={() => apply(B.callReserve)} />
        </>
      );
    }
    case 'unvote': {
      const cands = B.unCandidates(s);
      const pid = cands.some((p) => String(p.id) === who) ? Number(who) : cands[0]?.id;
      const r = b.run.unvote;
      return (
        <>
          <p className="small">우리 수장: {(b.done.unvote ?? []).map((o) => B.ORGS.find((x) => x.id === o)!.name).join(' · ') || '없음'}</p>
          <Running s={s} r={r} label={`${r ? B.ORGS.find((o) => o.id === r.kind)!.name : ''} 선거 운동(당선 확률 ${Math.round(Number(r?.opt ?? 0) * 100)}%)`} />
          {!r && (
            <>
              {cands.length ? (
                <label className="small">
                  후보:{' '}
                  <select value={pid} onChange={(e) => setWho(e.target.value)}>
                    {cands.map((p) => (
                      <option key={p.id} value={p.id}>
                        {GRADES[p.grade].icon} {p.name} (외교 {p.stats['외교'] ?? 0})
                      </option>
                    ))}
                  </select>{' '}
                  · 당선 확률 {Math.round(B.unChance(s, pid ?? -1) * 100)}%
                </label>
              ) : (
                <p className="small muted">자리에 앉지 않은 내 사람이 있어야 후보로 낼 수 있어요.</p>
              )}
              <div className="big-opts">
                {B.ORGS.map((o) => (
                  <Opt key={o.id} icon={o.icon} name={`${o.name} ${won(s, 3)}`} text={`72시간 · 당선되면 ${o.text}(영구, 그 사람은 해외로)`} why={pid == null ? '후보 없음' : B.canRunOrg(s, o.id, pid)} onClick={() => apply((x) => B.runOrg(x, o.id, pid!))} />
                ))}
              </div>
            </>
          )}
        </>
      );
    }
    case 'mediate': {
      const wars = B.warPairs(s);
      const r = b.run.mediate;
      return (
        <>
          <Running s={s} r={r} label={`${r ? r.target!.split('|').map((c) => countryById(c).name).join('–') : ''} 중재(성공 ${Math.round(Number(r?.opt ?? 0) * 100)}%)`} />
          {!wars.length && <p className="small muted">지금 세계에 전쟁 중인 두 나라가 없어요.</p>}
          <div className="big-opts">
            {!r &&
              wars.slice(0, 6).map(([x, y]) => (
                <Opt key={`${x}${y}`} icon="🕊️" name={`${countryById(x).name} ⚔️ ${countryById(y).name}`} text={`48시간 · ${won(s, 1.5)} · 성공 ${Math.round(B.mediateChance(s, x, y) * 100)}% → 휴전·외교 +8`} why={B.canMediate(s, x, y)} onClick={() => apply((z) => B.startMediate(z, x, y))} />
              ))}
          </div>
        </>
      );
    }
    case 'oda': {
      const r = b.run.oda;
      const targets = Object.keys(s.nations)
        .filter((c) => c !== s.player.countryId)
        .slice(0, 40);
      const to = targets.includes(who) ? who : targets[0];
      return (
        <>
          <Running s={s} r={r} label={`${r ? countryById(r.target!).name : ''} 원조 공사`} />
          {!r && (
            <>
              <label className="small">
                받는 나라:{' '}
                <select value={to} onChange={(e) => setWho(e.target.value)}>
                  {targets.map((c) => (
                    <option key={c} value={c}>
                      {countryById(c).name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="big-opts">
                {B.ODA_OPTS.map((o) => (
                  <Opt key={o.id} icon={o.icon} name={`${o.name} ${won(s, 2)}`} text={`48시간 · ${o.text}`} why={B.canOda(s, to, o.id)} onClick={() => apply((x) => B.startOda(x, to, o.id))} />
                ))}
              </div>
            </>
          )}
        </>
      );
    }
    case 'evac': {
      const o = b.offer.evac;
      if (!o || o.untilMs < s.worldMs) return <p className="small muted">지금은 교민 위기가 없어요. 생기면 여기와 탭에 ❗가 떠요(24시간 안에 답하기).</p>;
      return (
        <>
          <p className="big-alert">🚨 {o.text} (남은 {left(s, o.untilMs)})</p>
          <div className="big-opts">
            {B.EVAC_OPTS.map((x) => (
              <Opt key={x.id} icon={x.icon} name={x.name} text={x.text} why={x.id === 'talk' && s.officer.intel < 20 ? '정보 20 필요' : null} onClick={() => apply((z) => B.answerEvac(z, x.id))} />
            ))}
          </div>
        </>
      );
    }
    case 'court': {
      const j = B.justiceOf(s);
      const o = b.offer.court;
      const cands = B.justiceCands(s);
      return (
        <>
          <p className="small">
            대법관: {j ? `${GRADES[j.grade].icon} ${j.name}(신뢰도 +2 · 범죄 증가 −20%)` : '비어 있어요'}
          </p>
          {!j && (
            <div className="big-opts">
              {cands.map((p) => (
                <Opt key={p.id} icon="⚖️" name={p.name} text={`법률 ${p.stats['법률'] ?? 0} · 청렴 ${p.stats['청렴'] ?? 0}`} onClick={() => apply((x) => B.setJustice(x, p.id))} />
              ))}
            </div>
          )}
          {o && o.untilMs > s.worldMs ? (
            <>
              <p className="big-alert">📜 {o.text} (남은 {left(s, o.untilMs)})</p>
              <div className="big-opts">
                {B.COURT_OPTS.map((x) => (
                  <Opt key={x.id} icon={x.icon} name={x.name} text={x.text} onClick={() => apply((z) => B.answerCourt(z, x.id))} />
                ))}
              </div>
            </>
          ) : (
            <p className="small muted">큰 판결은 2~3일에 한 번 나와요.</p>
          )}
        </>
      );
    }
    case 'region': {
      const list = B.fadingCities(s);
      return (
        <>
          <p className="small">
            사람이 줄어드는 지방 도시 {list.length}곳 · 살린 곳 {(b.done.region ?? []).length}번
          </p>
          {!list.length && <p className="small muted">지금 소멸 위험 도시가 없어요(한 도시는 3일에 한 번).</p>}
          {list.length > 0 && (
            <>
              {cityPick(list)}
              <div className="big-opts">
                {B.REGION_OPTS.map((o) => (
                  <Opt key={o.id} icon={o.icon} name={`${o.name} ${won(s, o.days)}`} text={o.text} onClick={() => apply((x) => B.reviveCity(x, list.includes(city) ? city : list[0], o.id))} />
                ))}
              </div>
            </>
          )}
        </>
      );
    }
    case 'police': {
      const cr = Math.round(B.crimeOf(s));
      return (
        <>
          <p className="small">
            범죄율 {cr} {cr > 60 ? '🔴 민심·사회 하락' : cr > 40 ? '🟠 사회 하락' : '🟢 괜찮아요'}
          </p>
          <Meter value={cr} max={100} tone={cr > 60 ? 'red' : cr > 40 ? 'gold' : 'green'} />
          <div className="big-opts">
            {B.POLICE_OPTS.map((o) => (
              <Opt key={o.id} icon={o.icon} name={`${o.name} ${won(s, o.days)}`} text={o.text} why={B.coolLeft(s, 'police') ? `${timeLeft(B.coolLeft(s, 'police'))} 뒤` : null} onClick={() => apply((x) => B.doPolice(x, o.id))} />
            ))}
          </div>
        </>
      );
    }
    case 'welfare': {
      const cur2 = String(b.lv.welfare ?? 'now');
      return (
        <div className="big-opts">
          {B.WELFARE.map((w) => (
            <Opt key={w.id} icon={w.id === cur2 ? '✅' : w.icon} name={w.name} text={w.text} why={w.id === cur2 ? '지금 방향' : B.coolLeft(s, 'welfare') ? `${timeLeft(B.coolLeft(s, 'welfare'))} 뒤 바꿈` : null} onClick={() => apply((x) => B.setWelfare(x, w.id))} />
          ))}
        </div>
      );
    }
    case 'fab': {
      const o = b.offer.fab;
      return (
        <>
          <p className="small">유치한 공장: {(b.done.fab ?? []).join(' · ') || '없음'}</p>
          {o && o.untilMs > s.worldMs ? (
            <>
              <p className="big-alert">
                🏭 {o.text}가 새 공장 자리를 찾아요! (남은 {left(s, o.untilMs)})
              </p>
              <label className="small">들일 도시: {cityPick(mine)}</label>
              <div className="big-opts">
                {B.FAB_BIDS.map((d) => (
                  <Opt key={d.id} icon={d.icon} name={`${d.name} ${won(s, d.days)}`} text={`이길 확률 ${Math.round(B.fabChance(s, d.id) * 100)}% · 자원 +2% · 예산 +1.5%(영구)`} onClick={() => apply((x) => B.bidFab(x, d.id, cur))} />
                ))}
              </div>
            </>
          ) : (
            <p className="small muted">세계 기업이 2~3일에 한 번 공장 자리를 찾아요. 산업부·중기부 장관이 강하면 더 잘 이겨요.</p>
          )}
        </>
      );
    }
    case 'energy': {
      const e = String(b.lv.energy ?? 'mix');
      return (
        <div className="big-opts">
          {B.ENERGY.map((x) => (
            <Opt key={x.id} icon={x.id === e ? '✅' : x.icon} name={x.name} text={x.text} why={x.id === e ? '지금 비율' : B.coolLeft(s, 'energy') ? `${timeLeft(B.coolLeft(s, 'energy'))} 뒤 바꿈` : null} onClick={() => apply((z) => B.setEnergy(z, x.id))} />
          ))}
        </div>
      );
    }
    case 'food': {
      const lv = Number(b.lv.food ?? 0);
      return (
        <>
          <p className="small">
            비축 {lv}/{B.FOOD_MAX}단계 · 사회·민심 +{(lv * (lv + 1)) / 2}
          </p>
          <Meter value={lv} max={B.FOOD_MAX} tone="green" />
          {lv < B.FOOD_MAX && <Opt icon="🌾" name={`${lv + 1}단계 비축 ${won(s, 1.5 * (lv + 1))}`} text={`사회 +${lv + 1} · 민심 +${lv + 1}(영구)`} onClick={() => apply(B.stockFood)} />}
        </>
      );
    }
    case 'wage': {
      const cl = B.coolLeft(s, 'wage');
      return (
        <>
          {b.lv.wage && <p className="small">올해 결정: {B.WAGE.find((w) => w.id === b.lv.wage)?.name}</p>}
          <div className="big-opts">
            {B.WAGE.map((w) => (
              <Opt key={w.id} icon={w.icon} name={w.name} text={w.text} why={cl ? `다음 협상까지 ${timeLeft(cl)}` : null} onClick={() => apply((x) => B.setWage(x, w.id))} />
            ))}
          </div>
        </>
      );
    }
    case 'games': {
      const r = b.run.games;
      if (r) {
        const g = B.GAMES.find((x) => x.id === r.kind)!;
        const stage = ['', '🗳️ 표 얻는 중', '🏗️ 경기장 공사 중', '🎉 대회 중'][r.stage ?? 1];
        const today = r.cheerDay === Math.floor(s.worldMs / 86400e3);
        return (
          <>
            <p className="small">
              {g.icon} {cityById(r.target!).name} {g.name} · {stage}
              {r.stage === 1 ? `(유치 확률 ${Math.round(Number(r.opt) * 100)}%)` : ''}
            </p>
            <Running s={s} r={r} label={stage} />
            {r.stage === 3 && (
              <>
                <p className="small">🏅 메달 {r.medals ?? 0}개 · 응원 {r.cheer ?? 0}번</p>
                <Opt icon="📣" name="오늘 응원하기" text="메달 1~4개 · 지지도 +1" why={today ? '오늘은 응원했어요(내일 다시)' : null} onClick={() => apply(B.cheerGames)} />
              </>
            )}
          </>
        );
      }
      return (
        <>
          <p className="small">
            연 대회: {(b.done.games ?? []).join(' · ') || '없음'} · 유치 확률 {Math.round(B.gamesChance(s) * 100)}%(호감 평균·문체부 장관)
          </p>
          <label className="small">개최 도시: {cityPick(mine)}</label>
          <div className="big-opts">
            {B.GAMES.map((g) => (
              <Opt key={g.id} icon={g.icon} name={`${g.name} ${won(s, g.days)}`} text="표 72시간 → 공사 96시간 → 대회 7일" why={B.canGames(s, g.id, cur)} onClick={() => apply((x) => B.startGames(x, g.id, cur))} />
            ))}
          </div>
        </>
      );
    }
    case 'heritage': {
      const list = B.heritageCands(s);
      const r = b.run.heritage;
      return (
        <>
          <p className="small">등재: {(b.done.heritage ?? []).length}곳 · 한 곳마다 지지도 +1 · 호감 +1(영구) · 💠200</p>
          <Running s={s} r={r} label={`${r?.target} 심사 중`} />
          {!r && (
            <div className="big-opts">
              {list.slice(0, 6).map((h) => (
                <Opt key={h.key} icon="🏯" name={`${h.city} ${h.name}`} text={`72시간 심사 · ${won(s, 2)}`} why={B.canHeritage(s, h.key)} onClick={() => apply((x) => B.applyHeritage(x, h.key))} />
              ))}
            </div>
          )}
          {!r && !list.length && <p className="small muted">신청할 곳이 없어요.</p>}
        </>
      );
    }
    case 'festival': {
      const ok = mine.filter((c) => !B.canFestival(s, c));
      return (
        <>
          <p className="small">
            축제 연 도시 {(b.done.festival ?? []).length}곳 · 지금 열 수 있는 곳 {ok.length}곳
          </p>
          {ok.length > 0 && (
            <>
              {cityPick(ok)}
              <Opt icon="🎆" name={`${B.festivalOf(ok.includes(city) ? city : ok[0])} ${won(s, 1)}`} text="그 도시 민심 +8 · 💠50 · 지지도 +1(1일) · 도시마다 5일에 한 번" onClick={() => apply((x) => B.holdFestival(x, ok.includes(city) ? city : ok[0]))} />
            </>
          )}
        </>
      );
    }
    case 'nobel': {
      const why = B.canNobel(s);
      return (
        <>
          <p className="small">수상: {(b.done.nobel ?? []).join(' · ') || '없음'}</p>
          {why && <p className="small muted">{B.coolLeft(s, 'nobel') ? `다음 시상까지 ${timeLeft(B.coolLeft(s, 'nobel'))}` : why}</p>}
          {!why &&
            B.NOBEL.map((n) => (
              <div key={n.id} className="big-opts">
                {B.nobelCands(s, n.id).map((p) => (
                  <Opt key={p.id} icon={n.icon} name={`${n.name}: ${p.name}`} text={`수상 확률 ${Math.round(B.nobelChance(s, p.id, n.id) * 100)}%`} onClick={() => apply((x) => B.nominate(x, p.id, n.id))} />
                ))}
              </div>
            ))}
        </>
      );
    }
  }
}

/** 한 칸에 표시할 짧은 상태 */
function chip(s: GameState, id: B.BigId): string | null {
  const b = B.bigOf(s);
  if (b.offer[id] && b.offer[id]!.untilMs > s.worldMs) return '❗';
  if (b.run[id]) return '⏳';
  if (id === 'games' && b.run.games?.stage === 3) return '📣';
  return null;
}

export function BigDomPanel({ state, actions, field }: Pick<ScreenProps, 'state' | 'actions'> & { field: B.BigField }) {
  const list = B.bigOfField(field);
  const [pick, setPick] = useState<B.BigId>(list.find((d) => chip(state, d.id) === '❗')?.id ?? list[0].id);
  const d = B.bigById(list.some((x) => x.id === pick) ? pick : list[0].id);
  const logs = B.bigOf(state).log;
  return (
    <div className="bigdom">
      <div className="big-chips">
        {list.map((x) => (
          <button key={x.id} className={`big-chip${x.id === d.id ? ' on' : ''}${x.star ? ' star' : ''}`} onClick={() => setPick(x.id)}>
            <span className="big-chip-ic">{x.icon}</span>
            <span className="big-chip-nm">
              {x.star ? '★ ' : ''}
              {x.name}
            </span>
            {chip(state, x.id) && <span className="big-chip-badge">{chip(state, x.id)}</span>}
          </button>
        ))}
      </div>
      <section className="big-card">
        <h3>
          {d.icon} {d.name}
        </h3>
        <p className="small muted">{d.text}</p>
        <Body key={d.id} id={d.id} s={state} apply={actions.apply} />
      </section>
      {logs.length > 0 && (
        <details className="fold">
          <summary>📜 큰 국정 소식</summary>
          <div className="fold-body small">
            {logs.slice(0, 8).map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
