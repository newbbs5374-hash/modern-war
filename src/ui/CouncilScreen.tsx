// 11-30 2차 수정안 ②: 국무회의 화면. 결재함 · 진행 중 · 성적표 · 지침.
import { Ico, SceneBand, dirKey } from './art1130';
import { HELP_MAX, helpPlan, playById, playForMinistry } from '../game/plays';
import { PlayRunner } from './plays/PlaysUI';
import { useState } from 'react';
import { MINISTRIES, ministryById, type MinistryId } from '../data/cabinet';
import {
  DIRS,
  DIR_IDS,
  MODES,
  approvePlan,
  bumpPri,
  capLeft,
  cardOf,
  councilOf,
  legacyOn,
  minAbility,
  modeOf,
  pendingPlans,
  planMoney,
  redirectPlan,
  returnPlan,
  runningPlans,
  setAuto,
  setGuide,
  setMode,
  type CouncilPlan,
  type Dir,
  type Mode,
} from '../game/council';
import { ministerSpeaker } from '../game/proposals';
import { budgetPerDay } from '../game/state';
import { Card, fmt } from './common';
import { Fold, useTab } from './kit';
import { MenuTabs } from './menu29';
import { timeLeft } from './officerScreens';
import { Safe } from './Safe';
import type { ScreenProps } from './screens';

type CTab = 'inbox' | 'run' | 'card' | 'guide';
const pct = (v: number) => `${Math.round(v * 100)}%`;
const GRADE_TONE: Record<string, string> = { A: 'ok', B: 'ok', C: '', D: 'warn', F: 'bad' };

function ItemRow({ it, i, off, onToggle }: { it: CouncilPlan['items'][number]; i: number; off?: boolean; onToggle?: (i: number) => void }) {
  return (
    <div className={`cn-item${off || it.st === 'skip' ? ' off' : ''}`}>
      {onToggle ? (
        <button className="cn-check" aria-label={off ? '다시 넣기' : '빼기'} onClick={() => onToggle(i)}>
          {off ? '☐' : '☑'}
        </button>
      ) : (
        <span className="cn-check">{it.st === 'done' ? '✅' : it.st === 'skip' ? '✖' : '⏳'}</span>
      )}
      <span className="cn-item-body">
        <b>{it.title}</b>
        <small className="muted">
          {it.cost}
          {it.note ? ` · ${it.note}` : ''}
        </small>
        {onToggle && <small className="muted">{it.why}</small>}
      </span>
    </div>
  );
}

function PlanCard({ state, actions, p }: Pick<ScreenProps, 'state' | 'actions'> & { p: CouncilPlan }) {
  const [drop, setDrop] = useState<number[]>([]);
  const [dirOpen, setDirOpen] = useState(false);
  const m = ministryById(p.min);
  const ab = minAbility(state, p.min);
  const toggle = (i: number) => setDrop((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]));
  const left = p.items.length - drop.length;
  return (
    <section className={`card cn-plan${p.tut ? ' tut' : ''}`}>
      <div className="cn-plan-head">
        <span>
          {m.icon} <b>{m.name}</b> <small className="muted">{p.whoName} {p.role.replace(m.name, '').trim()}</small>
        </span>
        <span className="cn-dir">
          <Ico k={dirKey(p.dir)} emoji={DIRS[p.dir].icon} cls="ico-in" /> {DIRS[p.dir].name}
        </span>
      </div>
      {p.ask && <p className="small cn-ask">💬 {p.ask}</p>}
      <div className="cn-stats small muted">
        <span>속도 하루 {ab.perDay.toFixed(1)}건</span>
        <span>효과 {pct(ab.eff)}</span>
        <span>비용 {pct(ab.costMult)}</span>
        <span>사고 {pct(ab.accident)}</span>
      </div>
      {p.items.map((it, i) => (
        <ItemRow key={i} it={it} i={i} off={drop.includes(i)} onToggle={toggle} />
      ))}
      <p className="small muted">
        드는 돈 약 {fmt(Math.round(planMoney(p) * ab.costMult))} · 끝나면 {DIRS[p.dir].gain} (성적과 장관 효과만큼)
      </p>
      {dirOpen && (
        <div className="cn-dirs">
          {DIR_IDS.map((d) => (
            <button key={d} className={d === p.dir ? 'on' : ''} onClick={() => (actions.apply((s) => redirectPlan(s, p.id, d)), setDirOpen(false), setDrop([]))}>
              <Ico k={dirKey(d)} emoji={DIRS[d].icon} cls="ico-in" /> {DIRS[d].name}
            </button>
          ))}
        </div>
      )}
      <div className="cn-acts">
        <button className="primary" disabled={left <= 0} onClick={() => actions.apply((s) => approvePlan(s, p.id, drop))}>
          ✍️ 승인{drop.length ? ` (${left}건만)` : ''}
        </button>
        <button onClick={() => setDirOpen((v) => !v)}>🧭 방향 바꾸기</button>
        <button onClick={() => actions.apply((s) => returnPlan(s, p.id))}>↩️ 돌려보내기</button>
      </div>
    </section>
  );
}

function AutoSwitch({ state, actions }: Pick<ScreenProps, 'state' | 'actions'>) {
  const c = councilOf(state);
  return (
    <section className={`card cn-auto${c.auto ? ' on' : ''}`}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span>
          <b>🤖 자동 내정 {c.auto ? '켜짐' : '꺼짐'}</b>
          <br />
          <small className="muted">{c.auto ? '모든 부처가 지침 안에서 알아서 해요. 큰 건만 결재함에 와요.' : '부처마다 정한 대로(직접·결재·위임) 돌아가요.'}</small>
        </span>
        <button className={c.auto ? '' : 'primary'} onClick={() => actions.apply((s) => setAuto(s, !c.auto))}>
          {c.auto ? '끄기' : '켜기'}
        </button>
      </div>
    </section>
  );
}

export function CouncilScreen(props: ScreenProps) {
  const { state, actions, go } = props;
  const [tab, setTab] = useTab<CTab>('council', 'inbox');
  const [help, setHelp] = useState<number | null>(null);
  const helpP = help != null ? councilOf(state).plans.find((x) => x.id === help) : null;
  const c = councilOf(state);
  const pend = pendingPlans(state);
  const run = runningPlans(state);
  const seated = MINISTRIES.filter((m) => ministerSpeaker(state, m.id));
  const day = budgetPerDay(state, state.player.countryId) * 24;
  return (
    <>
      <SceneBand name="scene-council-room" />
      <AutoSwitch state={state} actions={actions} />
      <MenuTabs
        props={props}
        screen="council"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'inbox', icon: '📥', label: '결재함', badge: pend.length || undefined },
          { id: 'run', icon: '⚙️', label: '진행 중', badge: run.length || undefined },
          { id: 'card', icon: '📊', label: '성적표' },
          { id: 'guide', icon: '🧭', label: '지침' },
        ]}
      />
      <Safe key={tab} where={`council/${tab}`}>
        {tab === 'inbox' && (
          <>
            {!seated.length && (
              <Card title="장관이 아직 없어요">
                <p className="small">장관(또는 차관)이 있어야 그 부처 계획이 올라와요. 사람을 먼저 앉혀 주세요.</p>
                <button className="primary" onClick={() => go('society')}>
                  🏛️ 부처·시설로 가서 장관 임명하기
                </button>
              </Card>
            )}
            {!!seated.length && !pend.length && (
              <Card title="결재할 계획이 없어요">
                <p className="small muted">
                  {c.auto ? '자동 내정이 켜져 있어 장관들이 알아서 하고 있어요. 큰 건이 생기면 여기로 와요.' : '장관은 3일마다 계획을 올려요. 올라오면 여기서 승인하거나 고치거나 돌려보낼 수 있어요.'}
                </p>
              </Card>
            )}
            {pend.map((p) => (
              <PlanCard key={p.id} state={state} actions={actions} p={p} />
            ))}
            <Fold title="📋 국무회의 기록">
              {c.log.length === 0 && <p className="small muted">아직 기록이 없어요.</p>}
              {c.log.map((t, i) => (
                <p key={i} className="small">{t}</p>
              ))}
            </Fold>
          </>
        )}
        {tab === 'run' && (
          <>
            {!run.length && (
              <Card title="진행 중인 계획이 없어요">
                <p className="small muted">승인하거나 위임한 계획이 여기서 한 건씩 실행돼요.</p>
              </Card>
            )}
            {run.map((p) => {
              const m = ministryById(p.min);
              const done = p.items.filter((i) => i.st === 'done').length;
              return (
                <section key={p.id} className="card cn-plan">
                  <div className="cn-plan-head">
                    <span>
                      {m.icon} <b>{m.name}</b> <small className="muted">{p.whoName}{p.auto ? ' · 위임' : ''}</small>
                    </span>
                    <span className="cn-dir">
                      {DIRS[p.dir].icon} {done}/{p.items.length}
                    </span>
                  </div>
                  {p.items.map((it, i) => (
                    <ItemRow key={i} it={it} i={i} />
                  ))}
                  <small className="muted">{p.nextMs > state.worldMs ? `다음 건까지 ${timeLeft(p.nextMs - state.worldMs)}` : '돈·자원·차례를 기다리는 중'}</small>
                  <div className="cn-acts">
                    {p.help != null ? (
                      <small className="pl-helped">🎮 직접 도움 · 이 계획 효과 +{Math.round(p.help * 100)}%</small>
                    ) : (
                      <button onClick={() => setHelp(p.id)}>
                        🎮 직접 돕기 <small>{playById(playForMinistry(p.min)).name} · 최대 +{Math.round(HELP_MAX * 100)}%</small>
                      </button>
                    )}
                  </div>
                </section>
              );
            })}
            {c.done.length > 0 && (
              <Card title="최근 끝난 계획">
                {c.done.slice(0, 8).map((p) => (
                  <div key={p.id} className="list-row small">
                    <span style={{ flex: 1 }}>
                      {ministryById(p.min).icon} {ministryById(p.min).name} · {DIRS[p.dir].name}
                      <br />
                      <span className="muted">{p.result}</span>
                    </span>
                    <b className={GRADE_TONE[p.grade ?? 'C']}>{p.grade}</b>
                  </div>
                ))}
              </Card>
            )}
          </>
        )}
        {help != null && helpP && (
          <PlayRunner
            state={state}
            id={playForMinistry(helpP.min)}
            title={`${ministryById(helpP.min).name} 계획 직접 돕기`}
            onScore={(sc) => {
              const pct = props.actions.applyWith((s) => { const r = helpPlan(s, help, sc); return { state: r.state, out: r.pct }; }) ?? 0;
              return `이 계획이 끝날 때 효과가 +${pct}% 더 붙어요.`;
            }}
            onClose={() => setHelp(null)}
          />
        )}
        {tab === 'card' && (
          <Card title="부처 성적표" right={<small className="muted">맡기는 정도를 부처마다 고를 수 있어요</small>}>
            {c.auto && <p className="small muted">지금은 자동 내정이 켜져 있어 모든 부처가 위임이에요. 부처마다 다르게 하려면 위에서 자동 내정을 꺼 주세요.</p>}
            {MINISTRIES.map((m) => {
              const sp = ministerSpeaker(state, m.id);
              const card = cardOf(state, m.id);
              const mode = modeOf(state, m.id);
              const ab = sp ? minAbility(state, m.id) : null;
              return (
                <div key={m.id} className="cn-min">
                  <div className="cn-plan-head">
                    <span>
                      {m.icon} <b>{m.name}</b>{' '}
                      <small className="muted">{sp ? `${sp.name}${sp.acting ? '(차관 대행)' : ''}` : '빈 자리'}</small>
                      {legacyOn(state, m.id) && <em className="emg-note">🏅 명장관</em>}
                    </span>
                    <b className={card ? GRADE_TONE[card.grade] : 'muted'}>{card ? `${card.grade} (${card.avg}점 · ${card.n}번)` : '아직 없음'}</b>
                  </div>
                  {ab && (
                    <div className="cn-stats small muted">
                      <span>속도 {ab.perDay.toFixed(1)}건</span>
                      <span>효과 {pct(ab.eff)}</span>
                      <span>비용 {pct(ab.costMult)}</span>
                      <span>사고 {pct(ab.accident)}</span>
                    </div>
                  )}
                  <div className="cn-modes">
                    {(Object.keys(MODES) as Mode[]).map((k) => (
                      <button key={k} className={mode === k ? 'on' : ''} disabled={c.auto} title={MODES[k].text} onClick={() => actions.apply((s) => setMode(s, m.id as MinistryId, k))}>
                        {MODES[k].icon} {MODES[k].name}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </Card>
        )}
        {tab === 'guide' && (
          <>
            <Card title="💰 위임한 계획이 하루에 쓸 수 있는 돈">
              <p className="small muted">장관에게 맡긴 계획은 이 한도 안에서만 돈을 써요. 내가 직접 승인한 계획은 한도와 상관없어요.</p>
              <div className="cn-dirs">
                {[0.25, 0.5, 0.75].map((v) => (
                  <button key={v} className={Math.abs(c.guide.cap - v) < 0.01 ? 'on' : ''} onClick={() => actions.apply((s) => setGuide(s, { cap: v }))}>
                    하루 수입의 {pct(v)}
                  </button>
                ))}
              </div>
              <p className="small">
                오늘 한도 {fmt(Math.round(day * c.guide.cap))} · 남은 돈 <b>{fmt(Math.round(capLeft(state)))}</b>
              </p>
              <label className="small cn-toggle">
                <input type="checkbox" checked={c.guide.askBig} onChange={(e) => actions.apply((s) => setGuide(s, { askBig: e.target.checked }))} /> 한 건이 하루 한도를 넘으면 먼저 물어보기
              </label>
            </Card>
            <Card title="🧭 방향 우선순위" right={<small className="muted">합 10점 · 방향마다 0~4점</small>}>
              <p className="small muted">점수가 높은 방향의 일을 장관들이 먼저 계획에 넣어요. 장관마다 타고난 방향(성향)도 같이 반영돼요.</p>
              {DIR_IDS.map((d: Dir) => (
                <div key={d} className="cn-pri">
                  <span>
                    <Ico k={dirKey(d)} emoji={DIRS[d].icon} cls="ico-in" /> <b>{DIRS[d].name}</b> <small className="muted">{DIRS[d].gain}</small>
                  </span>
                  <span className="cn-pri-ctl">
                    <button aria-label="내리기" onClick={() => actions.apply((s) => bumpPri(s, d, -1))}>−</button>
                    <b>{c.guide.pri[d]}</b>
                    <button aria-label="올리기" onClick={() => actions.apply((s) => bumpPri(s, d, 1))}>＋</button>
                  </span>
                </div>
              ))}
            </Card>
            <Card title="언제나 지도자가 직접 하는 일">
              <p className="small muted">전쟁 선포, 정상회담, 대전투, 체제 바꾸기, 핵 관련 결정은 계획에 넣지 않아요. 맡겨 두어도 이 일들은 물어봐요.</p>
            </Card>
          </>
        )}
      </Safe>
    </>
  );
}
