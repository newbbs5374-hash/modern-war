// 11-30 2차 수정안 ③: 인물 등용 8가지 화면.
//  HiringPanel = 사람 › 인재·등용 맨 위 "인사 현안"(장관 사건 · 빼가기 · 주간 성적표와 개각 · 지정 탐색)
//  HiringQuiz  = 장관을 앉힌 바로 뒤 뜨는 청문회 문답(어느 화면에서든)
import { useState } from 'react';
import { FACTIONS, MINISTRIES, SPECS, ministryById, type Faction, type MinistryId, type SpecId } from '../data/cabinet';
import { COUNTRIES } from '../data/world';
import { NEEDS } from '../data/needs';
import { cabinetOf, fitPct, ministerOf, viceOf, duoMult } from '../game/cabinet';
import { bestFor } from '../game/cabinetOps';
import { cardOf } from '../game/council';
import {
  EVENTS,
  QUIZ,
  QUIZ_ANS,
  QUIZ_PASS,
  SEARCH_MS,
  VICE_MS,
  answerEvent,
  answerQuiz,
  canReshuffle,
  canSearch,
  hiringOf,
  keepRaise,
  keepTalk,
  raiseCost,
  reshuffle,
  searchCost,
  seeWeekly,
  skipQuiz,
  startSearch,
  talkChance,
  type QuizAns,
} from '../game/hiring';
import type { GameState } from '../game/state';
import { PersonFace } from './CabinetUI';
import { Card, fmt } from './common';
import { Modal } from './kit';
import { timeLeft } from './officerScreens';
import type { ScreenProps } from './screens';

type Apply = ScreenProps['actions']['apply'];
const GRADE_TONE: Record<string, string> = { A: 'ok', B: 'ok', C: '', D: 'warn', F: 'bad' };

/** 청문회 문답: 질문 3개에 답 하나씩. 질문 갈래(정책·의혹·흠집)를 읽고 통하는 답을 고른다 */
export function HiringQuiz({ state, apply }: { state: GameState; apply: Apply }) {
  const q = hiringOf(state).quiz;
  const [picks, setPicks] = useState<QuizAns[]>([]);
  if (!q) return null;
  const p = cabinetOf(state).people.find((x) => x.id === q.pid);
  if (!p) return null;
  const i = picks.length;
  const cur = QUIZ[q.qs[Math.min(i, q.qs.length - 1)]];
  const close = () => (setPicks([]), apply(skipQuiz));
  return (
    <Modal title={`인사 청문회 · ${ministryById(q.min).name}`} icon="🎤" onClose={close}>
      <div className="hq-quiz">
        <div className="hq-who">
          <PersonFace p={p} size={56} />
          <span>
            <b>{p.name} 후보</b>
            <small className="muted">
              질문 {Math.min(i + 1, q.qs.length)}/{q.qs.length} · {QUIZ_PASS}개 이상 막으면 충성 +10, 못 막으면 지지도 −2
            </small>
          </span>
        </div>
        <p className="hq-q">
          <em className={`hq-kind k-${cur.kind}`}>{cur.kind} 질문</em>
          야당 의원: “{cur.q}”
        </p>
        <div className="hq-ans">
          {(Object.keys(QUIZ_ANS) as QuizAns[]).map((a) => (
            <button
              key={a}
              className="primary"
              onClick={() => {
                const next = [...picks, a];
                if (next.length >= q.qs.length) {
                  setPicks([]);
                  apply((s) => answerQuiz(s, next));
                } else setPicks(next);
              }}
            >
              {QUIZ_ANS[a].icon} {QUIZ_ANS[a].name}
            </button>
          ))}
        </div>
        <small className="muted">정책을 물으면 소신껏 설명, 의혹을 캐면 자료로 반박, 흠집을 내면 침착하게 넘기는 게 통해요.</small>
        <button className="mini" onClick={close}>
          건너뛰기(그대로 임명)
        </button>
      </div>
    </Modal>
  );
}

/** 개각 창: 부처마다 바꿀 사람을 골라 한 번에 발표 */
function ReshuffleModal({ state, apply, onClose }: { state: GameState; apply: Apply; onClose: () => void }) {
  const c = cabinetOf(state);
  const [pick, setPick] = useState<Partial<Record<MinistryId, number>>>({});
  const used = new Set(Object.values(pick));
  const moves = Object.entries(pick).map(([min, pid]) => ({ min: min as MinistryId, pid: pid! }));
  const why = canReshuffle(state);
  // 성적이 낮거나 빈 자리부터
  const order = [...MINISTRIES].sort((a, b) => {
    const rank = (id: MinistryId) => (!ministerOf(c, id) ? -1 : ({ F: 0, D: 1, C: 2, B: 3, A: 4 }[cardOf(state, id)?.grade ?? 'C'] ?? 2));
    return rank(a.id) - rank(b.id);
  });
  return (
    <Modal
      title="개각"
      icon="🔄"
      onClose={onClose}
      footer={
        <button className="gold wide" disabled={!!why || !moves.length} title={why ?? ''} onClick={() => (apply((s) => reshuffle(s, moves)), onClose())}>
          🔄 개각 발표({moves.length}자리){moves.length >= 2 ? ' · 지지도 +3' : ''}
        </button>
      }
    >
      <p className="small muted" style={{ margin: '0 0 6px' }}>
        여러 자리를 한 번에 바꿔요. 청문회 없이 바로 앉고, 새 장관은 2시간 뒤부터 일해요. 2자리 이상이면 지지도 +3(하루). 일주일에 한 번만 할 수 있어요.
      </p>
      {why && <p className="emg-note">{why}</p>}
      <div className="hq-shuffle">
        {order.map((m) => {
          const cur = ministerOf(c, m.id);
          const g = cardOf(state, m.id)?.grade;
          const cands = bestFor(state, m.id, 4).filter((p) => !used.has(p.id) || pick[m.id] === p.id);
          return (
            <div key={m.id} className={`hq-row ${pick[m.id] ? 'on' : ''}`}>
              <span className="hq-row-head">
                <b>
                  {m.icon} {m.short}
                </b>
                <small className="muted">{cur ? cur.name : '빈 자리'}</small>
                {g && <em className={`cn-grade ${GRADE_TONE[g] ?? ''}`}>{g}</em>}
              </span>
              <span className="hq-cands">
                {cands.length ? (
                  cands.map((p) => (
                    <button key={p.id} className={pick[m.id] === p.id ? 'on' : ''} onClick={() => setPick((v) => ({ ...v, [m.id]: v[m.id] === p.id ? undefined : p.id }))}>
                      {p.name} <small>{fitPct(p, NEEDS[m.id], m.spec)}%</small>
                    </button>
                  ))
                ) : (
                  <small className="muted">앉힐 사람이 없어요</small>
                )}
              </span>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/** 지정 탐색 창 */
function SearchModal({ state, apply, onClose }: { state: GameState; apply: Apply; onClose: () => void }) {
  const [spec, setSpec] = useState<SpecId | null>(null);
  const [faction, setFaction] = useState<Faction | null>(null);
  const [grade, setGrade] = useState<'우수' | '영웅'>('우수');
  const why = canSearch(state, grade);
  return (
    <Modal
      title="지정 탐색"
      icon="🔭"
      onClose={onClose}
      footer={
        <button className="gold wide" disabled={!!why} title={why ?? ''} onClick={() => (apply((s) => startSearch(s, { spec, faction }, grade)), onClose())}>
          🔭 찾기 시작 · 나라 예산 {fmt(searchCost(state, grade))}
        </button>
      }
    >
      <p className="small muted" style={{ margin: '0 0 6px' }}>
        조건을 걸고 사람을 찾아요. {SEARCH_MS / 3600e3}시간 뒤 조건에 맞는 후보 3명이 인재 명단에 올라와요.
      </p>
      <h4 className="cab-h">분야</h4>
      <div className="hq-chips">
        <button className={!spec ? 'on' : ''} onClick={() => setSpec(null)}>
          아무나
        </button>
        {SPECS.map((x) => (
          <button key={x} className={spec === x ? 'on' : ''} onClick={() => setSpec(x)}>
            {x}
          </button>
        ))}
      </div>
      <h4 className="cab-h">성향(파벌)</h4>
      <div className="hq-chips">
        <button className={!faction ? 'on' : ''} onClick={() => setFaction(null)}>
          아무나
        </button>
        {FACTIONS.map((f) => (
          <button key={f.id} className={faction === f.id ? 'on' : ''} onClick={() => setFaction(f.id)}>
            {f.icon} {f.id}
          </button>
        ))}
      </div>
      <h4 className="cab-h">등급</h4>
      <div className="hq-chips">
        <button className={grade === '우수' ? 'on' : ''} onClick={() => setGrade('우수')}>
          🔵 우수 이상 3명
        </button>
        <button className={grade === '영웅' ? 'on' : ''} onClick={() => setGrade('영웅')}>
          🟣 영웅 1명 + 우수 2명
        </button>
      </div>
      {why && <p className="emg-note">{why}</p>}
    </Modal>
  );
}

/** 사람 › 인재·등용 맨 위: 인사 현안 */
export function HiringPanel({ state, actions }: ScreenProps) {
  const [pop, setPop] = useState<'shuffle' | 'search' | 'week' | null>(null);
  const h = hiringOf(state);
  const c = cabinetOf(state);
  const apply = actions.apply;
  const ev = h.event;
  const evP = ev ? c.people.find((x) => x.id === ev.pid) : null;
  const tre = state.nations[state.player.countryId]?.treasury ?? 0;
  const duos = MINISTRIES.map((m) => ({ m, v: duoMult(ministerOf(c, m.id), viceOf(c, m.id)) })).filter((x) => x.v !== 1);
  const rising = c.people.filter((p) => p.seat?.kind === 'vice' && !p.viceUp);
  const legacy = Object.entries(h.legacy) as Array<[MinistryId, string]>;
  return (
    <Card title="인사 현안" icon="📌">
      {ev && evP && evP.seat && (
        <div className="hq-card hot">
          <div className="hq-who">
            <PersonFace p={evP} size={48} />
            <span>
              <b>
                {EVENTS[ev.kind].icon} {EVENTS[ev.kind].title}
              </b>
              <small>{EVENTS[ev.kind].text(evP.name, ministryById(evP.seat.id).name)}</small>
              <small className="muted">{timeLeft(ev.endMs - state.worldMs)} 안에 정하지 않으면 무난한 쪽으로 처리돼요.</small>
            </span>
          </div>
          <div className="hq-acts">
            {EVENTS[ev.kind].choices.map((ch) => (
              <button key={ch.id} disabled={(ch.id === 'bonus' || ch.id === 'prize') && tre < evP.pay} onClick={() => apply((s) => answerEvent(s, ch.id))}>
                <b>
                  {ch.icon} {ch.name}
                </b>
                <small>{ch.text}</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {h.offers.map((o) => {
        const p = c.people.find((x) => x.id === o.pid);
        if (!p) return null;
        return (
          <div key={o.pid} className="hq-card hot">
            <div className="hq-who">
              <PersonFace p={p} size={48} />
              <span>
                <b>🧲 인재 빼가기</b>
                <small>
                  {COUNTRIES.find((x) => x.id === o.from)?.name ?? '다른 나라'}이(가) {p.seat ? ministryById(p.seat.id).name : ''} {p.name} 장관을 데려가려 해요(충성 {Math.round(p.loyalty)}).
                </small>
                <small className="muted">{timeLeft(o.endMs - state.worldMs)} 안에 붙잡지 않으면 떠나요.</small>
              </span>
            </div>
            <div className="hq-acts">
              <button disabled={tre < raiseCost(p)} onClick={() => apply((s) => keepRaise(s, p.id))}>
                <b>💵 봉급 인상</b>
                <small>나라 예산 −{fmt(raiseCost(p))} · 반드시 남음</small>
              </button>
              <button disabled={!!o.talked} onClick={() => apply((s) => keepTalk(s, p.id))}>
                <b>☕ 면담</b>
                <small>{o.talked ? '이미 해 봤어요' : `돈 안 듦 · 성공 ${Math.round(talkChance(state, p) * 100)}%`}</small>
              </button>
            </div>
          </div>
        );
      })}
      <div className="hq-tiles">
        <button className={h.weekly && !h.weekly.seen ? 'hot' : ''} onClick={() => (setPop('week'), apply(seeWeekly))}>
          <span>📊</span>
          <b>주간 성적표</b>
          <small>{h.weekly && h.weekly.week >= 0 ? `${h.weekly.week + 1}주차 · A ${h.weekly.rows.filter((r) => r.grade === 'A').length} · D 이하 ${h.weekly.rows.filter((r) => r.grade === 'D' || r.grade === 'F').length}` : '첫 주가 끝나면 나와요'}</small>
        </button>
        <button onClick={() => setPop('shuffle')}>
          <span>🔄</span>
          <b>개각</b>
          <small>{canReshuffle(state) ? '이번 주는 했어요' : '여럿을 한 번에 · 지지도 +3'}</small>
        </button>
        <button onClick={() => !h.search && setPop('search')}>
          <span>🔭</span>
          <b>지정 탐색</b>
          <small>{h.search ? `찾는 중 · ${timeLeft(h.search.endMs - state.worldMs)}` : '조건 걸고 후보 3명'}</small>
        </button>
      </div>
      {(duos.length > 0 || rising.length > 0 || legacy.length > 0) && (
        <div className="hq-notes">
          {duos.map(({ m, v }) => (
            <small key={m.id} className={v > 1 ? 't-up' : 't-dn'}>
              {v > 1 ? '💞' : '💢'} {m.short} 장관·차관 {v > 1 ? '찰떡 궁합 +10%' : '앙숙 −15%'}
            </small>
          ))}
          {rising.map((p) => (
            <small key={p.id}>
              📈 {p.name} 차관 {Math.min(100, Math.round(((p.viceMs ?? 0) / VICE_MS) * 100))}% {(p.viceMs ?? 0) >= VICE_MS ? '· 장관이 되면 바로 레벨 +3' : '· 3일 채우면 승진 때 레벨 +3'}
            </small>
          ))}
          {legacy.map(([min, name]) => (
            <small key={min} className="t-up">
              🏅 {ministryById(min).short} · 명장관 {name}의 유산 +3%
            </small>
          ))}
        </div>
      )}
      {pop === 'shuffle' && <ReshuffleModal state={state} apply={apply} onClose={() => setPop(null)} />}
      {pop === 'search' && <SearchModal state={state} apply={apply} onClose={() => setPop(null)} />}
      {pop === 'week' && (
        <Modal title={h.weekly && h.weekly.week >= 0 ? `${h.weekly.week + 1}주차 내각 성적표` : '주간 성적표'} icon="📊" onClose={() => setPop(null)}>
          {h.weekly?.rows.length ? (
            <div className="hq-week">
              {h.weekly.rows.map((r) => (
                <div key={r.min}>
                  <span>
                    {ministryById(r.min).icon} {ministryById(r.min).short}
                  </span>
                  <small className="muted">{r.name}</small>
                  <em className={`cn-grade ${GRADE_TONE[r.grade] ?? ''}`}>{r.grade}</em>
                </div>
              ))}
            </div>
          ) : (
            <p className="empty">아직 성적이 없어요. 장관이 국무회의 계획을 끝내면 일주일마다 여기에 모여요.</p>
          )}
          <button className="wide" onClick={() => setPop('shuffle')}>
            🔄 개각하러 가기
          </button>
        </Modal>
      )}
    </Card>
  );
}
