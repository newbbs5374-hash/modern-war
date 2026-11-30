import { artTabs } from './tabArt';
import { BigDomPanel } from './BigDomUI';
import { bigBadge } from '../game/bigdom';
import { Safe } from './Safe';
// 외교 화면: 무역(한 번 사고팔기 · 정기 수입/수출 계약) · 국가정보(나라 카드) · 외교관계(관계도 + 목록)
import { ResIcon } from './iconArt';
import { useState } from 'react';
import { LEADERS } from '../data/leaders';
import { RESOURCES, SELL_RATE, type Res } from '../data/economy';
import { BLOCS, COUNTRIES, countryById, type Relation } from '../data/world';
import { COMMAND_TOP, DIPLO_COOLDOWN_HOURS, diploReady } from '../game/command';
import {
  contractMax,
  CONTRACT_QTY,
  addContract,
  canContract,
  canTrade,
  cancelContract,
  contractMoney,
  contractPaused,
  producesOf,
  trade,
  tradePartners,
  tradePrice,
  buyCost,
  sellGain,
  sellPrice,
  marketRoom,
  LOCAL_CHEAP,
  LOCAL_DEAR,
  MARKET_DAY_CAP,
} from '../game/economy';
import { citiesOf, isAlive, pairKey, relationOf } from '../game/world';
import { RelTag, TensionBar, fmt } from './common';
import { FLAG, Flag } from './flag';
import { Chip, Help, Modal, useTab, type TabDef } from './kit';
import { MenuTabs, regTabs } from './menu29';
import { timeLeft } from './officerScreens';
import { FieldBar } from './PresUI';
import type { ScreenProps } from './screens';
import { civOf, favorOf } from '../game/civ';
import { AgreePanel, CouncilPanel, IslandPanel } from './CivScreens';
import { REL_COLORS } from './WorldMap';
import { PersonFace } from './People';
import { ForeignPeople, MinistryCards } from './CabinetUI';
import { SummitPanel } from './MediaUI';
import { clashes, openRequests } from '../game/deploy';
import { DeployPanel } from './DeployPanel';
import { threatOf, wantOf } from '../game/intel';
import { ENVOY2_COST, ENVOY2_TENSION, canSendEnvoy, sendEnvoy2, EMBASSY_COST, EMBASSY_MAX_FAVOR, canOpenEmbassy, closeEmbassy, embassyFavor, embassyOf, embassySlots, openEmbassy } from '../game/embassy';
import { CountryDetail } from './CountryDetail';
import { HegemonyPanel, hegemonyBadge } from './HegemonyPanel';
import { AdviceBar } from './AdviceBar';
import { WorldOrderPanel, campBadge } from './WorldOrderPanel';

type Tab = 'big' | 'mofa' | 'nations' | 'camp' | 'heg' | 'rel' | 'agree' | 'deploy' | 'isle' | 'council';
/** 작은 탭 목록(화면과 국정 나무가 함께 씀) */
export function diploTabs(props: ScreenProps): TabDef<Tab>[] {
  const civ = civOf(props.state);
  return artTabs('diplo', [
          { id: 'mofa', label: '외교부', icon: '🌐' },
          { id: 'nations', label: '국가정보', icon: '🗂️' },
          { id: 'camp', label: '진영', icon: '🌐', badge: campBadge(props.state) },
          { id: 'heg', label: '패권', icon: '👑', badge: hegemonyBadge(props) },
          { id: 'rel', label: '외교관계', icon: '🕸️' },
          { id: 'agree', label: '호감·협정', icon: '🤝' },
          { id: 'deploy', label: '파병', icon: '🪖', badge: clashes(props.state).length ? `⚔️${clashes(props.state).length}` : openRequests(props.state).length ? `📨${openRequests(props.state).length}` : props.state.deploy?.list.length ? String(props.state.deploy.list.length) : null },
          { id: 'isle', label: '분쟁 지역', icon: '🏝️' },
          { id: 'council', label: '국제 회의', icon: '🏛️', badge: civ.council.open && civ.council.open.vote === null ? '!' : null },
          { id: 'big', label: '큰 국정', icon: '🌟', badge: bigBadge(props.state, 'diplo') },
  ]);
}

export function DiplomacyScreen(props: ScreenProps) {
  const [raw, setTab] = useTab<Tab>('diplo', 'mofa');
  const tab: Tab = (['big', 'mofa', 'nations', 'camp', 'heg', 'rel', 'agree', 'deploy', 'isle', 'council'] as const).includes(raw) ? raw : 'mofa';
  const [sel, setSel] = useState<string | null>(null);
  return (
    <>
      <FieldBar state={props.state} field="diplo" />
      <AdviceBar state={props.state} apply={props.actions.apply} field="diplo" go={(t) => setTab(t as Tab)} />
      <MenuTabs props={props} screen="diplo" value={tab} onChange={setTab} tabs={diploTabs(props)} />
      <Safe key={tab} where={`diplo/${tab}`}>
      {tab === 'mofa' && (
        <>
          <MinistryCards state={props.state} actions={props.actions} ids={['mofa', 'mou']} title="외교부·통일부" compact go={props.go} />
          <SummitPanel {...props} />
          <EmbassyPanel {...props} />
          <ForeignPeople state={props.state} actions={props.actions} />
        </>
      )}
      {tab === 'camp' && <WorldOrderPanel {...props} />}
      {tab === 'heg' && <HegemonyPanel {...props} />}
      {tab === 'agree' && <AgreePanel {...props} />}
      {tab === 'deploy' && <DeployPanel {...props} />}
      {tab === 'isle' && <IslandPanel {...props} />}
      {tab === 'council' && <CouncilPanel {...props} />}
      {tab === 'big' && <BigDomPanel state={props.state} actions={props.actions} field="diplo" />}
      {tab === 'nations' && <NationsPanel {...props} onPick={setSel} />}
      {tab === 'rel' && <RelationsPanel {...props} onPick={setSel} />}
      {sel && <CountryDetail {...props} id={sel} onClose={() => setSel(null)} />}
      </Safe>
    </>
  );
}

/* ───────── 무역 ───────── */
export function TradePanel({ state, actions }: ScreenProps) {
  const partners = tradePartners(state);
  const [who, setWho] = useState(partners[0] ?? '');
  const [pick, setPick] = useState<Res | null>(null);
  const [qty, setQty] = useState(5);
  const [cq, setCq] = useState(1);
  const [msg, setMsg] = useState('');
  const me = state.player.countryId;
  const contracts = state.economy.contracts ?? [];
  const cur = partners.includes(who) ? who : partners[0];
  const has = cur ? producesOf(state, cur) : [];
  const go = (r: Res, buy: boolean) => {
    const why = canTrade(state, cur, r, qty, buy);
    if (why) return setMsg(why);
    setMsg(`${buy ? '샀어요' : '팔았어요'}: ${r} ${qty}개`);
    actions.apply((s) => trade(s, cur, r, qty, buy));
  };
  const contract = (r: Res, buy: boolean) => {
    const why = canContract(state, cur, r, cq, buy);
    if (why) return setMsg(why);
    setMsg(`정기 ${buy ? '수입' : '수출'} 계약: ${r} 시간당 ${cq}개`);
    actions.apply((s) => addContract(s, cur, r, cq, buy));
  };
  return (
    <>
      <section className="card">
        <div className="row">
          <div className="ichips">
            <Chip icon="💰" value={fmt(state.nations[me].treasury)} label="나라 예산" />
            <Chip icon="🔁" value={`${contracts.length}/${contractMax(state)}`} label="계약" />
          </div>
          <Help title="무역">
            <p>전쟁 중이 아닌 나라와 자원을 사고팔아요. 그 나라 도시에서 나는 자원만 살 수 있고, 팔 때는 값의 {Math.round(SELL_RATE * 100)}%쯤 받아요.</p>
            <p>
              <b>나라별 시세</b>: 그 나라가 만드는 자원은 싸고(×{LOCAL_CHEAP}), 못 만드는 자원은 비싸요(×{LOCAL_DEAR}). 전쟁 중인 나라는 군수 자원이 더 비싸요. 지도자 성향(경제형 싸게·공격형 비싸게)·연합 10% 할인도 붙고, 값은 6시간마다 조금씩 흔들려요.
            </p>
            <p>
              많이 사면 그 나라 값이 오르고, 많이 팔면 내려가요(6시간마다 절반씩 제자리). 한 나라와 한 자원은 하루 {MARKET_DAY_CAP}개까지 거래하고, 상대 국고가 모자라면 그만큼 사 주지 못해요.
            </p>
            <p>
              <b>정기 계약</b>은 매시간 자동으로 수입·수출해요. 전쟁이 나면 멈추고, 돈이나 팔 자원이 모자라면 있는 만큼만 해요. 최대 {contractMax(state)}개(상업 연합 체제·국제 우호 카드로 +1).
            </p>
          </Help>
        </div>
        {contracts.length > 0 && (
          <div className="contracts">
            {contracts.map((c) => {
              const paused = contractPaused(state, c);
              const m = contractMoney(state, c);
              return (
                <div key={c.id} className={`contract ${paused ? 'paused' : ''}`}>
                  <span>
                    {FLAG[c.country]} {c.buy ? '📥 수입' : '📤 수출'} <ResIcon res={c.res} inline />
                    {c.res} {c.qty}/시간
                  </span>
                  <small className={paused ? 'warn' : m >= 0 ? 'ok' : 'muted'}>{paused ?? `${m >= 0 ? '+' : ''}${fmt(m)}💰/시간`}</small>
                  <button className="x-btn" onClick={() => actions.apply((s) => cancelContract(s, c.id))} aria-label="계약 끝내기">
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {!cur ? (
        <p className="empty">거래할 나라가 없어요(모두 전쟁 중).</p>
      ) : (
        <>
          <div className="pillrow">
            {partners.map((id) => (
              <button key={id} className={`flagbtn ${id === cur ? 'on' : ''}`} onClick={() => (setMsg(''), setWho(id))}>
                {FLAG[id]}
              </button>
            ))}
          </div>
          <p className="small muted">
            {countryById(cur).name} · {state.world.personalities[cur]} · <RelTag state={state} id={cur} />
          </p>
          <div className="res-grid">
            {RESOURCES.map((r) => (
              <button key={r} className={`res-card ${has.includes(r) ? 'can' : ''}`} onClick={() => (setMsg(''), setPick(r))}>
                <span className="res-ico">
                  <ResIcon res={r} />
                </span>
                <b>{r}</b>
                <strong>💰{tradePrice(state, cur, r)}</strong>
                <small className="muted">{has.includes(r) ? `보유 ${fmt(state.economy.stock[r])}` : '수출만'}</small>
              </button>
            ))}
          </div>
          {msg && <p className="small result">{msg}</p>}
        </>
      )}
      {pick && cur && (
        <Modal title={`${pick} 무역`} icon={<ResIcon res={pick} />} onClose={() => setPick(null)}>
          <p className="small">
            {FLAG[cur]} {countryById(cur).name} · 살 때 1개 💰{tradePrice(state, cur, pick)} · 팔 때 💰{sellPrice(state, cur, pick)} · 보유 {fmt(state.economy.stock[pick])}
            <br />
            <span className="muted">많이 사면 값이 오르고 많이 팔면 내려가요(6시간마다 절반씩 제자리). 오늘 이 나라와 {pick} 남은 거래 {marketRoom(state, cur, pick)}개</span>
          </p>
          <h4 className="mini-h">한 번 사고팔기</h4>
          <span className="seg">
            {[1, 5, 20, 50].map((n) => (
              <button key={n} className={qty === n ? 'on' : ''} onClick={() => setQty(n)}>
                {n}개
              </button>
            ))}
          </span>
          <div className="buttons" style={{ marginTop: 6 }}>
            <button className="primary" style={{ flex: 1 }} disabled={!has.includes(pick)} onClick={() => go(pick, true)}>
              📥 사기 −💰{fmt(buyCost(state, cur, pick, qty))}
            </button>
            <button style={{ flex: 1 }} onClick={() => go(pick, false)}>
              📤 팔기 +💰{fmt(sellGain(state, cur, pick, qty))}
            </button>
          </div>
          <h4 className="mini-h">정기 계약 (매시간)</h4>
          <span className="seg">
            {CONTRACT_QTY.map((n) => (
              <button key={n} className={cq === n ? 'on' : ''} onClick={() => setCq(n)}>
                {n}/시간
              </button>
            ))}
          </span>
          <div className="buttons" style={{ marginTop: 6 }}>
            <button className="primary" style={{ flex: 1 }} disabled={!!canContract(state, cur, pick, cq, true)} onClick={() => contract(pick, true)}>
              📥 수입 계약 −💰{fmt(tradePrice(state, cur, pick) * cq)}/시간
            </button>
            <button style={{ flex: 1 }} disabled={!!canContract(state, cur, pick, cq, false)} onClick={() => contract(pick, false)}>
              📤 수출 계약 +💰{fmt(sellPrice(state, cur, pick) * cq)}/시간
            </button>
          </div>
          {msg && <p className="small result">{msg}</p>}
        </Modal>
      )}
    </>
  );
}

/* ───────── 국가정보: 나라 카드 ───────── */
/** 카드 한 줄 수치: 천 단위 k, 백만 넘으면 M(칸이 좁아서) */
const kShort = (v: number) => (v >= 999_500 ? `${(v / 1_000_000).toFixed(1)}M` : `${Math.round(v / 1000)}k`);
function NationsPanel({ state, onPick }: ScreenProps & { onPick: (id: string) => void }) {
  const me = state.player.countryId;
  const [byThreat, setByThreat] = useState(true);
  const inBoard = COUNTRIES.filter((c) => !state.world.out?.[c.id]); // 11-30 관망국은 목록에서 뺌
  const list = byThreat ? [...inBoard].sort((a, b) => threatOf(state, b.id) - threatOf(state, a.id)) : inBoard;
  return (
    <>
    <div className="row" style={{ gap: 6, margin: '0 0 6px' }}>
      <button className={`mini ${byThreat ? 'on' : ''}`} onClick={() => setByThreat(true)}>⚠️ 위협 큰 순</button>
      <button className={`mini ${!byThreat ? 'on' : ''}`} onClick={() => setByThreat(false)}>기본 순</button>
    </div>
    <div className="ncards">
      {list.map((c) => {
        const alive = isAlive(state.world, c.id);
        const rel = c.id === me ? '나' : relationOf(state.world, me, c.id);
        return (
          <button key={c.id} className={`ncard ${alive ? '' : 'dead'}`} style={{ borderColor: REL_COLORS[rel as Relation | '나'] }} onClick={() => onPick(c.id)}>
            <span className="ncard-face">
              <PersonFace who={{ kind: 'leader', country: c.id }} keys={[`leader-${c.id}`]} fallback="👤" />
            </span>
            <span className="ncard-body">
              <span className="ncard-head">
                <span className="ncard-flagbig">
                  <Flag id={c.id} />
                </span>
                <b>{c.name}</b>
              </span>
              <small className="ncard-who">
                {LEADERS[c.id].title} {LEADERS[c.id].name}
              </small>
              <span className="ncard-tags">
                <RelTag state={state} id={c.id} />
                <span className="tag">{state.world.personalities[c.id]}</span>
              </span>
              <span className="ncard-stats">
                <small>🏙️{citiesOf(state.world, c.id).length}</small>
                <small>🪖{kShort(state.nations[c.id].troops)}</small>
                <small>💰{kShort(state.nations[c.id].treasury)}</small>
              </span>
              {alive && c.id !== me && (
                <small className="ncard-intel">
                  ⚠️위협 {threatOf(state, c.id)}
                  {wantOf(state, c.id) ? ` · 원함: ${wantOf(state, c.id)}` : ''}
                </small>
              )}
            </span>
          </button>
        );
      })}
    </div>
    </>
  );
}

/* ───────── 외교관계: 관계도 + 관계별 목록 ───────── */
const REL_ORDER: Relation[] = ['연합', '중립', '휴전', '전쟁'];
const REL_ICON: Record<Relation, string> = { 연합: '🤝', 중립: '🏳️', 휴전: '🕊️', 전쟁: '⚔️' };
function RelationsPanel({ state, onPick }: ScreenProps & { onPick: (id: string) => void }) {
  const me = state.player.countryId;
  const w = state.world;
  const others = COUNTRIES.filter((c) => c.id !== me && !w.out?.[c.id]);
  const R = 118;
  const cx = 160;
  const cy = 140;
  const pos = others.map((c, i) => {
    const a = -Math.PI / 2 + (i / others.length) * Math.PI * 2;
    return { c, x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R };
  });
  const top = state.player.rankIndex >= COMMAND_TOP;
  const wait = diploReady(state) - state.worldMs;
  return (
    <>
      <div className="rel-sum">
        {REL_ORDER.map((r) => (
          <span key={r} className="rel-chip" style={{ borderColor: REL_COLORS[r] }}>
            {REL_ICON[r]} {r} <b>{others.filter((c) => isAlive(w, c.id) && relationOf(w, me, c.id) === r).length}</b>
          </span>
        ))}
        <Help title="외교관계">
          <p>가운데가 우리 나라예요. 선 색이 관계예요: 파랑 연합 · 회색 중립 · 주황 휴전 · 빨강 전쟁. 중립·휴전 선이 굵을수록 긴장도가 높아요(100이 되면 휴전이 깨지거나 전쟁).</p>
          <p>나라를 누르면 자세한 정보가 나오고, 나라 창 요약 칸에서 ⚔️ 선전포고(언제든, 연합국도 연합을 깨고 칠 수 있음)·🕊️ 휴전 제안·🤝 연합 제안({DIPLO_COOLDOWN_HOURS}시간마다 한 번)을 해요. 전쟁이 나면 국방 → 작전 → 🏙️ 대전투에서 그 나라 도시를 점령해요.</p>
        </Help>
      </div>
      <svg className="rel-web" viewBox="0 0 320 296" role="img" aria-label="외교 관계도">
        {pos.map(({ c, x, y }) => {
          if (!isAlive(w, c.id)) return null;
          const p = w.pairs[pairKey(me, c.id)];
          const rel = p?.rel ?? '중립';
          const t = rel === '전쟁' || rel === '연합' ? 3 : 1 + (p?.tension ?? 0) / 25;
          return <line key={c.id} x1={cx} y1={cy} x2={x} y2={y} stroke={REL_COLORS[rel]} strokeWidth={t} strokeDasharray={rel === '휴전' ? '5 4' : undefined} opacity={0.85} />;
        })}
        <circle cx={cx} cy={cy} r={26} fill="#1e293b" stroke={REL_COLORS['나']} strokeWidth={3} />
        <g transform={`translate(${cx - 15},${cy - 10})`}>
          <Flag id={me} />
        </g>
        {pos.map(({ c, x, y }) => {
          const alive = isAlive(w, c.id);
          const rel = relationOf(w, me, c.id);
          return (
            <g key={c.id} onClick={() => onPick(c.id)} style={{ cursor: 'pointer' }} opacity={alive ? 1 : 0.35}>
              <circle cx={x} cy={y} r={19} fill="#0f172a" stroke={REL_COLORS[rel]} strokeWidth={2.5} />
              <g transform={`translate(${x - 12},${y - 8})`}>
                <Flag id={c.id} size={0.8} />
              </g>
              <text x={x} y={y + 31} textAnchor="middle" fontSize="9.5" fill="#cbd5e1">
                {c.name.split(' ')[0]}
              </text>
            </g>
          );
        })}
      </svg>
      {top && <p className="small muted center">📜 외교 행동: {wait > 0 ? `${timeLeft(wait)} 뒤 가능` : '지금 가능'}</p>}
      {REL_ORDER.map((r) => {
        const list = others.filter((c) => isAlive(w, c.id) && relationOf(w, me, c.id) === r);
        if (!list.length) return null;
        return (
          <div key={r} className="rel-group">
            <small className="stat-group-name" style={{ color: REL_COLORS[r] }}>
              {REL_ICON[r]} {r} {list.length}
            </small>
            {list.map((c) => {
              const p = w.pairs[pairKey(me, c.id)];
              return (
                <button key={c.id} className="line-item wide-btn" onClick={() => onPick(c.id)}>
                  <span className="li-ico">{FLAG[c.id]}</span>
                  <span className="li-main">
                    <b>{c.name}</b>
                    <small>
                      {state.world.personalities[c.id]} · {BLOCS[c.bloc].name}
                      {r === '전쟁' && p ? ` · 피로도 ${Math.round(p.weariness)}` : ''}
                      {(r === '중립' || r === '휴전') && p ? ` · 긴장 ${Math.round(p.tension)}` : ''}
                    </small>
                  </span>
                  <TensionBar state={state} a={me} b={c.id} />
                </button>
              );
            })}
          </div>
        );
      })}
    </>
  );
}


/* ───────── 11-28 대사관: 호감이 날마다 조금씩(최대 +12) ───────── */
function EmbassyPanel({ state, actions }: ScreenProps) {
  const me = state.player.countryId;
  const e = embassyOf(state);
  const open = Object.keys(e.open);
  const [pick, setPick] = useState('');
  const cands = COUNTRIES.filter((c) => c.id !== me && !open.includes(c.id) && !canOpenEmbassy({ ...state, nations: { ...state.nations, [me]: { ...state.nations[me], treasury: Infinity } } }, c.id));
  const why = pick ? canOpenEmbassy(state, pick) : '나라를 고르세요';
  return (
    <section className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>🏢 대사관</b>
        <small className="muted">
          {open.length}/{embassySlots(state)}곳 · 호감 하루 +2씩(최대 +{EMBASSY_MAX_FAVOR})
        </small>
      </div>
      {open.map((id) => (
        <div key={id} className="row" style={{ gap: 6, marginTop: 4, alignItems: 'center' }}>
          <Flag id={id} />
          <span style={{ flex: 1 }}>
            {countryById(id).name} <small className="muted">호감 +{embassyFavor(state, id)}</small>
          </span>
          <button className="mini" onClick={() => actions.apply((s) => closeEmbassy(s, id))}>
            불러들이기
          </button>
        </div>
      ))}
      <div className="row" style={{ gap: 6, marginTop: 6 }}>
        <select value={pick} onChange={(ev) => setPick(ev.target.value)} style={{ flex: 1 }}>
          <option value="">대사를 보낼 나라</option>
          {cands.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} (호감 {favorOf(state, c.id)})
            </option>
          ))}
        </select>
        <button disabled={!!why} title={why ?? ''} onClick={() => (actions.apply((s) => openEmbassy(s, pick)), setPick(''))}>
          보내기 💵{EMBASSY_COST.toLocaleString('ko-KR')}
        </button>
      </div>
      <EnvoyRow state={state} actions={actions} />
    </section>
  );
}

/** 11-28 특사: 긴장이 높은 나라부터 */
function EnvoyRow({ state, actions }: Pick<ScreenProps, 'state' | 'actions'>) {
  const me = state.player.countryId;
  const list = COUNTRIES.filter((c) => c.id !== me && isAlive(state.world, c.id) && relationOf(state.world, me, c.id) !== '전쟁').sort(
    (a, b) => (state.world.pairs[pairKey(me, b.id)]?.tension ?? 0) - (state.world.pairs[pairKey(me, a.id)]?.tension ?? 0),
  );
  const [to, setTo] = useState('');
  const id = to || list[0]?.id || '';
  const why = id ? canSendEnvoy(state, id) : '나라 없음';
  return (
    <div className="row" style={{ gap: 6, marginTop: 8, alignItems: 'center' }}>
      <small style={{ whiteSpace: 'nowrap' }}>🕴️ 특사</small>
      <select value={id} onChange={(ev) => setTo(ev.target.value)} style={{ flex: 1 }}>
        {list.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} (긴장 {Math.round(state.world.pairs[pairKey(me, c.id)]?.tension ?? 0)})
          </option>
        ))}
      </select>
      <button disabled={!!why} title={why ?? ''} onClick={() => actions.apply((s) => sendEnvoy2(s, id))}>
        긴장 −{ENVOY2_TENSION} 💵{ENVOY2_COST.toLocaleString('ko-KR')}
      </button>
    </div>
  );
}

regTabs('diplo', diploTabs as never);
