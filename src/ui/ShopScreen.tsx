import { Ico, emgKey } from './art1130';
import { TEST_MODE } from '../game/balance';
import { PAY_BOOST_CAP, PAY_BOOST_HOURS, PAY_BUDGET_PER_SALARY, PAY_RUBY_CAP } from '../game/payday';
import { Safe } from './Safe';
// 상점 탭: 매일 할 일 · 업적 · 루비 상점
import { Card, fmt } from './common';
import { Fold, Tabs, useTab } from './kit';
import type { ScreenProps } from './screens';
import { timeLeft } from './officerScreens';
import {
  achList,
  DAILY_BONUS_BOOSTS,
  DAILY_BONUS_RUBY,
  DAILY_RUBY,
  SHOP,
  achState,
  buy,
  canBuy,
  claimAch,
  claimAll,
  claimAllPreview,
  claimDaily,
  claimSpoils,
  SPOILS,
  SPOIL_SMALL_CAP,
  SPOIL_SMALL_BOOST_CAP,
  achBoosts,
  dailyInfo,
  dayOf,
  goalsOf,
  rubyOf,
} from '../game/goals';

import { canMoveDef, defMoveAmount, moveDefToNation } from '../game/defFund';
import { FUND_FEE, bondSize, borrow, canBorrow, fundValue, withdrawFund } from '../game/bonds';
import { EMERGENCY, EMG_DAILY_MAX, buyEmg, canEmg, emgPrice, emgToday, incomeHours, urgentEmg } from '../game/emergency';

const DAY = 24 * 3600e3;

function Bar({ have, need }: { have: number; need: number }) {
  return (
    <span className="bar">
      <span className="bar-fill" style={{ width: `${Math.min(100, (have / Math.max(1, need)) * 100)}%` }} />
    </span>
  );
}

export function ShopScreen({ state, actions }: ScreenProps) {
  const [tab, setTab] = useTab<'daily' | 'ach' | 'shop' | 'emg'>('shop', 'daily');
  const urgent = urgentEmg(state);
  const g = goalsOf(state);
  const sameDay = g.day === dayOf(state.worldMs);
  const daily = sameDay ? g.daily : [];
  const dReady = daily.filter((x) => !x.claimed && x.have >= x.need).length;
  const aReady = achList(state).filter((a) => achState(state, a).ready).length;
  const resetIn = (dayOf(state.worldMs) + 1) * DAY - state.worldMs;
  const all = claimAllPreview(state);
  const spoils = g.spoils ?? [];
  return (
    <>
      <Card title="💎 루비" right={<b>{fmt(rubyOf(state))}</b>}>
        <p className="small muted">매일 할 일·업적·전과(모든 콘텐츠)·봉급날로 루비와 🎫 가속권을 모아요. 루비는 상점에서 {TEST_MODE.noBoost ? '자원으로' : '가속권·자원으로'} 바꿔요.{TEST_MODE.noBoost ? ' (시험판은 가속을 끔: 🎫 가속권은 모아만 둬요)' : ''}</p>
        <button className={all.ruby > 0 ? 'primary' : ''} disabled={all.ruby <= 0 && all.boosts <= 0} style={{ width: '100%', marginTop: 6 }} onClick={() => actions.apply(claimAll)}>
          {all.ruby > 0 || all.boosts > 0 ? `🎁 모두받기 · 💎 ${fmt(all.ruby)}${all.boosts ? ` + 🎫 ${all.boosts}장` : ''} (${all.count}개)` : '🎁 모두받기 · 받을 보상이 없어요'}
        </button>
      </Card>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'daily', icon: '📅', label: '매일 할 일', badge: dReady + (spoils.length ? 1 : 0) || undefined },
          { id: 'ach', icon: '🏅', label: '업적', badge: aReady || undefined },
          { id: 'shop', icon: '🛒', label: '루비 상점' },
          { id: 'emg', icon: '🚨', label: '긴급 지원', badge: urgent.length || undefined },
        ]}
      />
      <Safe key={tab} where={`shop/${tab}`}>
      {tab === 'daily' && (
        <Card title="오늘 할 일" right={<small className="muted">새로 바뀌기까지 {timeLeft(resetIn)}</small>}>
          {!sameDay && <p className="small muted">새 할 일을 불러오는 중…</p>}
          {daily.map((x, i) => {
            const d = dailyInfo(x.id);
            const done = x.have >= x.need;
            return (
              <div key={x.id} className="list-row small">
                <span style={{ flex: 1 }}>
                  {d.icon} {d.name} {x.have}/{x.need}
                  <Bar have={x.have} need={x.need} />
                </span>
                <button className={done && !x.claimed ? 'primary' : ''} disabled={!done || x.claimed} onClick={() => actions.apply((s) => claimDaily(s, i))}>
                  {x.claimed ? '받음' : `💎 ${DAILY_RUBY}`}
                </button>
              </div>
            );
          })}
          <p className="small muted">
            할 일을 다 하면 받을 수 있어요. 3개 모두 받으면 보너스 💎 {DAILY_BONUS_RUBY} + 🎫 가속권 {DAILY_BONUS_BOOSTS}장{g.bonus ? ' (오늘 받음 ✓)' : ''}. 연속 {g.streak}일째.
          </p>
        </Card>
      )}
      {tab === 'daily' && (
        <Card title="🏆 전과 보상" right={<small className="muted">작은 전과 하루 최대 💎 {SPOIL_SMALL_CAP} · 🎫 {SPOIL_SMALL_BOOST_CAP}</small>}>
          {spoils.length === 0 && <p className="small muted">본부·개인·국방·외교·사회·경제·문화 어디서든 일을 마치면 루비와 가속권이 여기 쌓여요.</p>}
          {spoils.map((x) => (
            <div key={x.k} className="list-row small">
              <span style={{ flex: 1 }}>
                {SPOILS[x.k].icon} {SPOILS[x.k].name} ×{x.n}
              </span>
              <b>💎 {x.ruby}{x.boosts ? ` · 🎫 ${x.boosts}` : ''}</b>
            </div>
          ))}
          {spoils.length > 0 && (
            <button className="primary" onClick={() => actions.apply(claimSpoils)}>
              전과 보상 받기
            </button>
          )}
          <Fold title="📋 어디서 얼마나 받나요(모든 콘텐츠)">
            {['본부', '개인', '국방', '외교', '사회', '경제', '문화'].map((w) => (
              <p key={w} className="small">
                <b>{w}</b>{' '}
                {(Object.keys(SPOILS) as Array<keyof typeof SPOILS>)
                  .filter((k) => SPOILS[k].where === w && SPOILS[k].ruby > 0)
                  .map((k) => `${SPOILS[k].icon} ${SPOILS[k].name} 💎${SPOILS[k].ruby}${SPOILS[k].boosts ? `+🎫${SPOILS[k].boosts}` : ''}`)
                  .join(' · ')}
                {w === '본부' ? ' · 💵 봉급 받기(아래)' : ''}
              </p>
            ))}
          </Fold>
          <p className="small muted">💵 봉급 받기: 봉급 1마다 나라 예산 {PAY_BUDGET_PER_SALARY} · 1시간치마다 💎1(하루 {PAY_RUBY_CAP}) · {PAY_BOOST_HOURS}시간치마다 🎫1(하루 {PAY_BOOST_CAP})
          </p>
        </Card>
      )}
      {tab === 'ach' && (
        <Card title="업적" right={<small className="muted">{achList(state).filter((a) => g.got.includes(a.id)).length}/{achList(state).length}</small>}>
          {achList(state).map((a) => {
            const st = achState(state, a);
            return (
              <div key={a.id} className={`list-row small ${st.got ? 'muted' : ''}`}>
                <span style={{ flex: 1 }}>
                  {a.icon} <b>{a.name}</b> · {a.text} {st.have}/{st.need}
                  <Bar have={st.have} need={st.need} />
                </span>
                <button className={st.ready ? 'primary' : ''} disabled={!st.ready} onClick={() => actions.apply((s) => claimAch(s, a.id))}>
                  {st.got ? '받음' : `💎 ${a.ruby} 🎫${achBoosts(a)}`}
                </button>
              </div>
            );
          })}
        </Card>
      )}
      {tab === 'shop' && (
        <Card title="루비 상점">
          {SHOP.filter((it) => !(TEST_MODE.noBoost && it.id.startsWith('boost'))).map((it) => {
            const why = canBuy(state, it.id);
            return (
              <div key={it.id} className="list-row small">
                <span style={{ flex: 1 }}>
                  {it.icon} <b>{it.name}</b>
                  <br />
                  <span className="muted">{it.text}</span>
                </span>
                <button disabled={!!why} title={why ?? ''} onClick={() => actions.apply((s) => buy(s, it.id))}>
                  💎 {it.price}
                </button>
              </div>
            );
          })}
          <p className="small muted">진짜 돈 결제는 없어요. 루비는 게임 안에서만 얻어요.</p>
        </Card>
      )}
      {tab === 'emg' && <EmergencyPanel state={state} actions={actions} />}
      </Safe>
    </>
  );
}

/** 11-30 긴급 지원 12종: 지금 급해 보이는 것을 맨 위에, 못 쓰는 것은 흐리게 */
export function EmergencyPanel({ state, actions, only }: Pick<ScreenProps, 'state' | 'actions'> & { only?: string[] }) {
  const urgent = urgentEmg(state);
  const urgentIds = new Set(urgent.map((u) => u.it.id));
  const list = EMERGENCY.filter((it) => !only || only.includes(it.id));
  const sorted = [...list.filter((it) => urgentIds.has(it.id)), ...list.filter((it) => !urgentIds.has(it.id) && !it.why(state)), ...list.filter((it) => !urgentIds.has(it.id) && it.why(state))];
  return (
    <Card title="🚨 긴급 지원" right={<small className="muted">같은 지원 하루 {EMG_DAILY_MAX}번 · 살 때마다 1.5배</small>}>
      {!only && <FreeWays state={state} actions={actions} />}
      {!only && <p className="small muted">위기를 넘기는 데만 써요. 양은 지금 하루 수입에 맞춰 커져요. 승리 조건이나 장을 넘는 조건은 살 수 없어요.</p>}
      {sorted.map((it) => {
        const blocked = it.why(state);
        const note = urgent.find((u) => u.it.id === it.id)?.note;
        const n = emgToday(state, it.id);
        return (
          <div key={it.id} className={`emg-row${blocked ? ' off' : ''}${note ? ' hot' : ''}`}>
            <div className="emg-head">
              <span>
                <Ico k={emgKey(it.id)} emoji={it.icon} cls="ico-in" /> <b>{it.name}</b>
                {note && <em className="emg-note">{note}</em>}
              </span>
              <small className="muted">{blocked ?? (it.weekly ? '주 1번' : `오늘 ${n}/${it.daily ?? EMG_DAILY_MAX}`)}</small>
            </div>
            {it.tiers ? (
              <div className="emg-tiers">
                {it.tiers.map((t, i) => {
                  const why = canEmg(state, it.id, i);
                  return (
                    <button key={t.hours} disabled={!!why} title={why ?? ''} onClick={() => actions.apply((s) => buyEmg(s, it.id, i))}>
                      <small>{t.label}</small>
                      <b>+{fmt(incomeHours(state, t.hours))}</b>
                      <span>💎 {emgPrice(state, it.id, i)}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="emg-one">
                <small className="muted">{it.text(state)}<br />쓸 수 있는 때: {it.when}</small>
                <button disabled={!!canEmg(state, it.id)} title={canEmg(state, it.id) ?? ''} onClick={() => actions.apply((s) => buyEmg(s, it.id))}>
                  💎 {emgPrice(state, it.id)}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </Card>
  );
}


/** 루비를 쓰기 전에: 무료로 돈을 구하는 길 세 가지 */
function FreeWays({ state, actions }: Pick<ScreenProps, 'state' | 'actions'>) {
  const mv = defMoveAmount(state);
  const fv = fundValue(state);
  const bw = canBorrow(state);
  return (
    <div className="emg-free">
      <small className="muted">루비 없이 먼저 해 볼 수 있는 길</small>
      <div className="emg-tiers">
        <button disabled={!!canMoveDef(state)} title={canMoveDef(state) ?? ''} onClick={() => actions.apply(moveDefToNation)}>
          <small>💱 국방비에서 옮기기</small>
          <b>+{fmt(mv.to)}</b>
          <span>10% 빠짐</span>
        </button>
        <button disabled={fv <= 0} onClick={() => actions.apply(withdrawFund)}>
          <small>🏛️ 국부 펀드 꺼내기</small>
          <b>+{fmt(Math.round(fv * (1 - FUND_FEE)))}</b>
          <span>수수료 2%</span>
        </button>
        <button disabled={!!bw} title={bw ?? ''} onClick={() => actions.apply(borrow)}>
          <small>🏦 국채</small>
          <b>+{fmt(bondSize(state))}</b>
          <span>48시간 나눠 갚음</span>
        </button>
      </div>
    </div>
  );
}
