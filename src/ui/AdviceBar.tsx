// 화면별 담당 부하 조언 줄(11-24 대장 요청 3번). 국방·외교·사회·경제 큰 탭 맨 위.
import { useMemo, useState } from 'react';
import { approx, pickRecs, recLogOf, runRec, setAuto, AUTO_CAP, type Picked } from '../game/recs';
import { COUNTRIES } from '../data/world';
import { advisorOf, adviceAccuracy, canFollow, followAdvice, tone, type AdviceField, type Tip } from '../game/advice';
import { civOf } from '../game/civ';
import { GROUPS, groupSat } from '../game/groups';
import { mediaOf } from '../game/media';
import { busyProjects } from '../game/projects';
import { canAddWork, canRecruit, cultureOf } from '../game/culture';
import { BUILD_TEAMS, STAR_KINDS, WORK_KINDS } from '../data/culture';
import { spyOf } from '../game/spy';
import { pairKey } from '../game/world';
import { RISKS, STAGES, riskLevel } from '../game/econRisk';
import { clashes, deployOf, openRequests, tired } from '../game/deploy';
import { RecommendSheet } from './RecommendSheet';
import type { GameState } from '../game/state';
import { generalSlots } from '../data/officers';
import { PersonFace } from './CabinetUI';
import { needPick } from './InteriorScreen';

const NAME: Record<AdviceField, string> = { defense: '국방', diplo: '외교', society: '사회', economy: '경제', culture: '문화' };

/** 내 나라와 가장 긴장이 높은 나라 */
function hotPair(s: GameState): { id: string; name: string; tension: number; war: boolean } | null {
  const me = s.player.countryId;
  let best: { id: string; name: string; tension: number; war: boolean } | null = null;
  for (const c of COUNTRIES) {
    if (c.id === me) continue;
    const p = s.world.pairs[pairKey(me, c.id)];
    if (!p) continue;
    const war = p.rel === '전쟁';
    const v = war ? 200 : p.tension;
    if (!best || v > (best.war ? 200 : best.tension)) best = { id: c.id, name: c.name, tension: Math.round(p.tension), war };
  }
  return best;
}

/** 분야별 할 말 후보(무게 > 0 = 진짜 급한 일) */
export function adviceTips(s: GameState, f: AdviceField): Tip[] {
  const civ = civOf(s);
  const o = s.officer;
  const hot = hotPair(s);
  const T = (id: string, text: string, tab: string, weight: number): Tip => ({ id, text, tab, weight });
  const out: Tip[] = [];
  if (f === 'defense') {
    if (hot?.war) out.push(T('war', `${hot.name}과(와) 전쟁 중입니다. 부대부터 살피셔야 합니다.`, 'forces', 6));
    else if (hot && hot.tension >= 55) out.push(T('tension', `${hot.name}과(와) 긴장이 ${hot.tension}입니다. 작전 지도로 대비하시죠.`, 'ops', 4));
    if (o.active && s.worldMs >= o.active.endMs) out.push(T('opdone', '끝난 작전 보고가 와 있습니다.', 'ops', 5));
    if (!civ.cur.mil && needPick(s)) out.push(T('tech', '군사 연구가 멈춰 있습니다. 다음 연구를 골라 주세요.', 'tech', 4));
    if (generalSlots(s.player.rankIndex) > o.generals.length) out.push(T('gen', '빈 장군 자리가 있습니다. 지휘부를 채우시죠.', 'command', 3));
    if (!spyOf(s).active.length) out.push(T('spy', '지금 돌아가는 공작이 없습니다. 정보전을 한번 보시죠.', 'spy', 1.5));
    out.push(T('i-fac', '국방 시설을 한 단계 더 올려 두면 든든합니다.', 'fac', 0), T('i-forces', '부대 편성을 한번 둘러보시죠.', 'forces', 0), T('i-ops', '작전 지도에서 국경을 살펴보시죠.', 'ops', 0));
  } else if (f === 'diplo') {
    if (civ.council.open && civ.council.open.vote === null) out.push(T('council', '국제 회의 표결이 열려 있습니다. 표를 던지셔야 합니다.', 'council', 5));
    if (hot && !hot.war && hot.tension >= 45) out.push(T('tension', `${hot.name}과(와) 긴장이 ${hot.tension}입니다. 관계를 풀어야 합니다.`, 'rel', 4));
    if (hot?.war) out.push(T('war', `${hot.name}과(와) 전쟁 중입니다. 우방을 모아야 합니다.`, 'agree', 4));
    const cl = clashes(s).length;
    if (cl) out.push(T('clash', `파병 부대가 교전 중입니다(${cl}곳). 지원할지 정하셔야 합니다.`, 'deploy', 5));
    const rq = openRequests(s).length;
    if (rq) out.push(T('dreq', `파병 요청 ${rq}건이 들어와 있습니다. 받으면 호감과 은혜가 쌓입니다.`, 'deploy', 3));
    const tr = deployOf(s).list.filter((x) => tired(s, x)).length;
    if (tr) out.push(T('tired', `오래 머문 파병 부대 ${tr}곳이 지쳤습니다. 교대가 필요합니다.`, 'deploy', 3));
    out.push(T('isle', '분쟁 지역 영향력을 챙기면 다투는 나라를 앞설 수 있습니다.', 'isle', 1));
    out.push(T('i-nat', '다른 나라 정보를 한번 훑어보시죠.', 'nations', 0), T('i-agree', '호감을 쌓아 두면 협정이 쉬워집니다.', 'agree', 0), T('i-mofa', '정상회담 일정을 챙겨 보시죠.', 'mofa', 0));
  } else if (f === 'society') {
    if (!civ.gov) out.push(T('gov', '아직 체제를 정하지 않으셨습니다. 체제부터 고르시죠.', 'gov', 5));
    if (o.chiefRival || o.dismissDeadlineMs !== null) out.push(T('rival', '정계가 시끄럽습니다. 정적과 국회를 먼저 챙기셔야 합니다.', 'politics', 5));
    const low = GROUPS.map((g) => [g, groupSat(s, g.id)] as const).sort((a, b) => a[1] - b[1])[0];
    if (low && low[1] <= 35) out.push(T('group', `${low[0].icon}${low[0].name} 만족도가 ${Math.round(low[1])}입니다. 달래야 합니다.`, 'opinion', low[1] <= 25 ? 5 : 3));
    if (!civ.cur.soc && needPick(s)) out.push(T('tech', '사회 연구가 멈춰 있습니다.', 'tech', 3));
    const m = mediaOf(s);
    if (m.petitions.length) out.push(T('pet', `국민 청원 ${m.petitions.length}건이 답을 기다립니다.`, 'press', 3));
    else if (s.worldMs >= m.pressMs) out.push(T('press', '기자회견을 열 때가 됐습니다.', 'press', 2));
    out.push(T('i-city', '도시를 키우면 민심이 따라옵니다.', 'city', 0), T('i-mins', '사회 부처 업무를 맡겨 두시죠.', 'mins', 0), T('i-op', '여론 단체를 한번 만나 보시죠.', 'opinion', 0));
  } else if (f === 'culture') {
    const c = cultureOf(s);
    if (c.builds.length < BUILD_TEAMS) out.push(T('build', `문화 시설 공사 팀 ${BUILD_TEAMS - c.builds.length}개가 놀고 있습니다. 시설을 올리시죠.`, 'venue', 3));
    if (STAR_KINDS.some((k) => !canRecruit(s, k.id))) out.push(T('star', '지금 데려올 수 있는 스타가 있습니다.', 'stars', 3));
    if (WORK_KINDS.some((k) => !canAddWork(s, k.id))) out.push(T('work', '걸작을 들일 수 있습니다. 문화 점수를 써 두시죠.', 'works', 3));
    if (!(c.event && s.worldMs < c.event.endMs)) out.push(T('event', '열려 있는 문화 행사가 없습니다.', 'event', 1.5));
    out.push(T('i-tour', '관광 코스를 늘리면 관광 수입이 들어옵니다.', 'tour', 0), T('i-world', '우리 문화가 어디까지 퍼졌는지 보시죠.', 'world', 0), T('i-venue', '문화 시설 별을 하나씩 올려 두시죠.', 'venue', 0));
  } else {
    const rk = riskLevel(s);
    if (rk.stage >= 1) out.push(T('risk', `경제 경보 '${STAGES[rk.stage]}' 단계입니다. ${RISKS[rk.top].icon}${RISKS[rk.top].name} 압력이 ${Math.round(rk.v)}까지 올랐습니다.`, 'risk', [0, 2.5, 4, 6, 8][rk.stage]));
    if (s.economy.chore && s.worldMs >= s.economy.chore.endMs) out.push(T('chore', '끝난 시설 공사가 있습니다. 확인해 주세요.', 'facall', 4));
    if (busyProjects(s).some(([, p]) => p.endMs <= s.worldMs)) out.push(T('proj', '국가 사업 하나가 끝났습니다.', 'proj', 4));
    if (!s.economy.chore) out.push(T('idlefac', '쉬는 공사 인력이 있습니다. 산업 시설을 올리시죠.', 'ind', 2.5));
    out.push(T('i-trade', '무역 계약을 늘리면 돈이 꾸준히 들어옵니다.', 'trade', 0), T('i-res', '자원 창고를 한번 보시죠.', 'res', 0), T('i-tax', '세금과 예산 비율을 점검해 보시죠.', 'tax', 0));
  }
  return out;
}

/** 11-28 장관 추천 카드(숫자 + 바로 실행). 장관이 없으면 비서실이 1개만 */
export function RecCards({ state, apply, field, go }: { state: GameState; apply: (f: (s: GameState) => GameState) => void; field: AdviceField; go: (tab: string) => void }) {
  const hour = Math.floor(state.worldMs / 3600e3);
  // 실제 1분마다·자원·군대·파병이 바뀔 때만 다시 계산
  const v = useMemo(() => pickRecs(state, field, 3), [hour, Math.floor(state.worldMs / 60e3), state.economy, state.deploy, state.nations, field]); // eslint-disable-line react-hooks/exhaustive-deps
  const lg = recLogOf(state);
  const on = !!lg.auto[field];
  if (!v.list.length) return null;
  const sc = v.advisor ? lg.score[v.advisor.p.id] : undefined;
  return (
    <div className="mrec-box">
      <div className="mrec-head">
        <b>📋 {v.advisor ? `${v.advisor.where} ${v.advisor.p.name}` : '비서실'} 추천</b>
        <small className="muted">
          정확도 {Math.round(v.acc * 100)}%{sc ? ` · 따른 추천 ${sc.n}건 중 1순위 ${sc.ok}건` : ''}
        </small>
      </div>
      {v.list.map((r: Picked, i) => (
        <div key={r.id} className="mrec-card">
          <span className="mrec-ic">{r.icon}</span>
          <span className="mrec-txt">
            <b>
              {i + 1}. {r.title}
            </b>
            <small>{r.why}</small>
          </span>
          <span className="mrec-act">
            <b className={r.gain(r.k).startsWith('−') ? 'bad' : 'good'}>{r.gain(r.k)}</b>
            {r.act ? (
              <button onClick={() => apply((s) => runRec(s, field, r.id))}>실행</button>
            ) : (
              <button onClick={() => go(r.tab)}>보기 →</button>
            )}
          </span>
        </div>
      ))}
      {field !== 'economy' && (
        <label className="mrec-auto small">
        <input type="checkbox" checked={on} onChange={(e) => apply((s) => setAuto(s, field, e.target.checked))} />
        {NAME[field]} 맡기기: 1시간마다 1순위를 알아서 실행(한 번에 {approx(lg.autoCap ?? AUTO_CAP)}까지)
      </label>
      )}
      {on && lg.log.length > 0 && <small className="muted">최근 맡긴 일: {lg.log.slice(0, 3).join(' · ')}</small>}
    </div>
  );
}

export function AdviceBar(props: { state: GameState; apply: (f: (s: GameState) => GameState) => void; field: AdviceField; go: (tab: string) => void }) {
  return (
    <>
      <BriefCard {...props} />
    </>
  );
}

/** 11-29 대장 요청: 장관 현안 보고 — 급한 정도 */
export type Urg = 'urgent' | 'high' | 'info';
export const URG: Record<Urg, { icon: string; name: string }> = { urgent: { icon: '🔴', name: '긴급' }, high: { icon: '🟠', name: '중요' }, info: { icon: '🟢', name: '참고' } };
export const urgOf = (w: number): Urg => (w >= 5 ? 'urgent' : w >= 3 ? 'high' : 'info');
export type Issue = Tip & { urg: Urg };
/** 지금 챙길 현안(진짜 급한 일만), 급한 순 */
export function issuesOf(s: GameState, f: AdviceField): Issue[] {
  return adviceTips(s, f)
    .filter((t) => t.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .map((t) => ({ ...t, urg: urgOf(t.weight) }));
}
export function issueCount(s: GameState, f: AdviceField): Record<Urg, number> {
  const c: Record<Urg, number> = { urgent: 0, high: 0, info: 0 };
  for (const i of issuesOf(s, f)) c[i.urg]++;
  return c;
}

/** 현안 목록 줄(화면 위 카드·추천 창이 같이 씀) */
export function IssueList({ list, onGo, max }: { list: Issue[]; onGo: (t: Issue) => void; max?: number }) {
  const v = max ? list.slice(0, max) : list;
  if (!v.length) return <p className="brief-none small muted">지금은 급한 현안이 없습니다. 평소대로 운영하시면 됩니다.</p>;
  return (
    <div className="brief-list">
      {v.map((t, i) => (
        <div key={t.id} className={`brief-item u-${t.urg}`}>
          <span className="brief-n">{i + 1}</span>
          <span className="brief-tag">
            {URG[t.urg].icon}
            {URG[t.urg].name}
          </span>
          <span className="brief-txt">{t.text}</span>
          <button className={t.urg === 'info' ? 'btn-info' : 'btn-go'} onClick={() => onGo(t)}>
            바로가기
          </button>
        </div>
      ))}
    </div>
  );
}

/** 화면 맨 위 장관 현안 보고 카드(눈에 띄게, 급한 순, 바로가기) */
function BriefCard({ state, apply, field, go }: { state: GameState; apply: (f: (s: GameState) => GameState) => void; field: AdviceField; go: (tab: string) => void }) {
  const list = issuesOf(state, field);
  const hasHot = list.some((t) => t.urg !== 'info');
  const [open, setOpen] = useState<boolean | null>(null);
  const [sheet, setSheet] = useState(false);
  const shown = open ?? hasHot;
  const a = advisorOf(state, field);
  const c = { urgent: 0, high: 0, info: 0 } as Record<Urg, number>;
  for (const t of list) c[t.urg]++;
  const top = list[0]?.urg ?? 'none';
  const follow = (t: Issue) => {
    if (a && canFollow(state, field)) apply((s) => followAdvice(s, field, a.p.id, true));
    setOpen(false);
    go(t.tab);
  };
  return (
    <div className={`brief-card top-${top} ${shown ? 'open' : ''}`}>
      <button className="brief-head" onClick={() => setOpen(!shown)}>
        <span className="brief-face">{a ? <PersonFace p={a.p} size={40} /> : <span className="brief-noface">?</span>}</span>
        <span className="brief-who">
          <b>📋 {a ? `${a.where} ${a.p.name}` : `${NAME[field]} 비서실`} 현안 보고</b>
          <small>
            {list.length ? `${list.length}건 · 급한 순` : '급한 현안 없음'}
            {a ? ` · 정확도 ${Math.round(adviceAccuracy(a) * 100)}%` : ' · 장관을 앉히면 더 정확해요'}
          </small>
          {!shown && list[0] && <span className="brief-peek">{URG[list[0].urg].icon} {a ? tone(a.p.trait, list[0].text) : list[0].text}</span>}
        </span>
        <span className="brief-counts">
          {c.urgent > 0 && <i className="u-urgent">🔴{c.urgent}</i>}
          {c.high > 0 && <i className="u-high">🟠{c.high}</i>}
          {c.info > 0 && <i className="u-info">🟢{c.info}</i>}
          <em>{shown ? '접기 ▴' : '펼치기 ▾'}</em>
        </span>
      </button>
      {shown && (
        <div className="brief-body">
          <IssueList list={list} onGo={follow} max={4} />
          <div className="brief-foot">
            <small className="muted">{canFollow(state, field) ? '보고를 따라가면 장관 충성 +2' : '이번 시간에는 이미 보고를 따랐어요'}</small>
            <button className="btn-info" onClick={() => setSheet(true)}>
              📋 전체 보고·추천 보기
            </button>
          </div>
        </div>
      )}
      {sheet && <RecommendSheet state={state} field={field} apply={apply} onGo={go} onClose={() => setSheet(false)} />}
    </div>
  );
}
