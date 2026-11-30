import { splitOf } from '../game/policy';
import { drillsNow } from '../game/officer';
import { playerKeys } from '../data/looks';
import { goalsReady, rubyOf } from '../game/goals';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CURRENCIES } from '../data/catalog';
import { tierNow, titleOf } from '../game/title';
import { countryById } from '../data/world';
import { gameClock, type GameState } from '../game/state';
import { fmt } from './common';
import { Flag } from './flag';
import { PersonFace } from './People';
import { NAV, NAV5, SCREEN_TITLES, oldMenuOn, type Screen } from './nav';
import { todoCount } from './TreeScreen';
import { UiIcon, fmtKM } from './uiIcon';
import { citiesOf } from '../game/world';
import { moodLabel, presOf } from '../game/approval';
import { PresModal } from './PresUI';
import { reportCount } from './ReportScreen';
import { grandCapLeft } from '../game/acts';

interface Props {
  state: GameState;
  screen: Screen;
  speed: number;
  go: (s: Screen) => void;
  back: () => void;
  children: ReactNode;
  /** 화면 위에 뜨는 것(부관 보고) */
  overlay?: ReactNode;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 화면 틀(용흔 참고): 휴대폰 세로 비율 고정 · 위 띠 고정 · 가운데만 스크롤 · 아래 메뉴 6칸 고정.
 * 본부(홈) 위 띠 = 장교 요약 + 재화 + 설정. 다른 화면 = ← · 화면 이름 · 재화 · 설정 · 본부.
 */
export function Shell({ state, screen, speed, go, back, children, overlay }: Props) {
  const [walletOpen, setWalletOpen] = useState(false);
  const [presOpen, setPresOpen] = useState(false);
  // 11-27 대장 요청: 말풍선 밖(다른 곳)을 누르면 닫힘
  const walletRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!walletOpen) return;
    const close = (e: PointerEvent) => {
      const t = e.target as Node;
      if (bubbleRef.current?.contains(t) || walletRef.current?.contains(t)) return;
      setWalletOpen(false);
    };
    document.addEventListener('pointerdown', close, true);
    return () => document.removeEventListener('pointerdown', close, true);
  }, [walletOpen]);
  const me = countryById(state.player.countryId);
  const rank = titleOf(state);
  const clock = gameClock(state.worldMs);

  const amount = (id: string) =>
    id === 'salary'
      ? state.player.salary
      : id === 'merit'
        ? state.officer.merit
        : id === 'boost'
          ? (state.officer.boosts ?? 0)
          : id === 'ruby'
            ? rubyOf(state)
          : id === 'drill'
            ? drillsNow(state.officer, state.worldMs).count
            : 0;
  const n = state.nations[me.id];
  const pres = presOf(state);
  // 11-27 대장 요청: 맨 위 줄 = 지지도·신뢰도·명성·나라 예산·국방비(큰 수는 k·M). 누르면 말풍선에 전부.
  // 11/28 디자인 개편: 같은 5개를 색 동그라미 + 큰 숫자 알약으로(이모지 대신 한 글자 표시)
  // 11/28 대장 요청: 루비도 넣고 글씨·동그라미를 줄여 3칸×2줄로(위 띠 높이는 그대로)
  const wallet = (
    <button ref={walletRef} className="wallet gx" onClick={() => setWalletOpen((v) => !v)} aria-label="자원 현황 보기">
      <span title="지지도"><i style={{ background: '#2f8a52' }}>♥</i>{Math.round(pres.approval)}</span>
      <span title="신뢰도"><i style={{ background: '#2a7f8c' }}>✓</i>{Math.round(state.officer.trust)}</span>
      <span title="명성"><i style={{ background: '#7a4fc0' }}>★</i>{fmtKM(state.officer.fame)}</span>
      <span title="나라 예산"><i style={{ background: '#a37a10' }}>₩</i>{fmtKM(n.treasury)}</span>
      <span title="국방비"><i style={{ background: '#4a6a8a' }}>⛨</i>{fmtKM(n.def ?? 0)}</span>
      <span title="루비"><i style={{ background: '#c0335a' }}>◆</i>{fmtKM(rubyOf(state))}</span>
    </button>
  );
  const nationRows: Array<{ icon: string; name: string; where: string; v: string; tone?: string }> = [
    { icon: '🙂', name: '지지도', where: pres.impeachMs !== null ? '⚠️ 탄핵 위기' : '국민이 나를 지지하는 정도', v: String(Math.round(pres.approval)), tone: moodLabel(pres.approval).tone },
    { icon: '🤝', name: '신뢰도', where: state.officer.dismissDeadlineMs !== null ? '⚠️ 해임 위기' : '윗선·동료가 나를 믿는 정도', v: String(Math.round(state.officer.trust)), tone: moodLabel(state.officer.trust).tone },
    { icon: '📣', name: '명성', where: '나라 안팎에 이름이 알려진 정도(호칭 점수에 들어가요)', v: fmt(state.officer.fame) },
    { icon: '💰', name: '나라 예산', where: '시설·건물·외교·내정·문화 등 국방 말고 모두(봉급 받을 때도 들어와요)', v: fmt(n.treasury) },
    { icon: '🛡️', name: '국방비', where: `부대 만들기·국방 시설·파병 유지비에만 써요(수입의 국방 몫 ${splitOf(state).def}%)`, v: fmt(n.def ?? 0) },
    { icon: '🪖', name: '병력', where: '우리나라 전체 병력', v: fmt(n.troops) },
    { icon: '🏙️', name: '도시', where: '우리나라가 가진 도시', v: String(citiesOf(state.world, me.id).length) },
  ];
  const nRep = reportCount(state);
  const gear = (
    <>
      {/* 11-25 📨 보고: 건의·할 일을 한곳에서 */}
      <button className="icon-btn rep-btn" onClick={() => go('report')} aria-label={`보고 ${nRep}건`}>
        ✉{nRep > 0 && <i className="rep-badge">{nRep}</i>}
      </button>
      {/* 11/28 개편: 설정은 본부 오른쪽 줄 맨 아래 ⚙️로 옮김(위 띠는 숫자 5개가 넓게 쓰도록) */}
    </>
  );

  return (
    <div className="frame">
      <header className="top">
        {screen === 'home' ? (
          <button className="who" onClick={() => go('personal')}>
            <span className="portrait">
              <PersonFace who={{ kind: 'player' }} keys={playerKeys(state.player)} fallback={<Flag id={me.id} />} />
              <i className="lv">Lv{tierNow(state) + 1}</i>
            </span>
            <span>
              <b>
                {state.player.name}
                <em>{rank.name}</em>
              </b>
              <small>
                {clock.month}/{clock.day} {pad(clock.hour)}:{pad(clock.minute)}
                {speed !== 1 ? ` ×${speed}` : ''}
              </small>
            </span>
          </button>
        ) : (
          <>
            <button className="icon-btn" onClick={back} aria-label="이전">
              ←
            </button>
            <h1 className="title">{SCREEN_TITLES[screen]}</h1>
          </>
        )}
        {wallet}
        {gear}
        {screen !== 'home' && (
          <button className="icon-btn" onClick={() => go('home')} aria-label="본부">
            🏠
          </button>
        )}
        {walletOpen && (
          <div ref={bubbleRef} className="bubble res-bubble" role="dialog" aria-label="자원 현황" onClick={() => setWalletOpen(false)}>
            <b className="bubble-head">🏛️ 나라</b>
            {nationRows.map((r) => (
              <div key={r.name} className={`bubble-row ${r.tone ?? ''}`}>
                <span className="bubble-ico">{r.icon}</span>
                <div>
                  <b>{r.name}</b>
                  <small>{r.where}</small>
                </div>
                <strong>{r.v}</strong>
              </div>
            ))}
            <b className="bubble-head">👤 내 재화</b>
            {CURRENCIES.map((c) => (
              <div key={c.id} className="bubble-row">
                <span className="bubble-ico">{c.icon}</span>
                <div>
                  <b>{c.name}</b>
                  <small>{c.where}</small>
                </div>
                <strong>{fmt(amount(c.id))}</strong>
              </div>
            ))}
            <button
              className="bubble-more"
              onClick={() => {
                try {
                  sessionStorage.setItem('tab:shop', 'emg');
                } catch {
                  /* 무시 */
                }
                go('shop');
              }}
            >
              🚨 예산·병력이 급해요 (긴급 지원)
            </button>
            <button className="bubble-more" onClick={() => setPresOpen(true)}>
              📊 국정 현황 자세히
            </button>
          </div>
        )}
      </header>

      <main className="view" data-screen={screen}>
        {children}
      </main>

      {overlay}
      {presOpen && <PresModal state={state} onClose={() => setPresOpen(false)} />}

      {oldMenuOn() ? (
        <nav className="bottom">
          {NAV.map((nv) => (
            <button
              key={nv.screen}
              className={[screen === nv.screen ? 'active' : '', nv.main ? 'main' : '', nv.locked ? 'locked' : ''].join(' ').trim()}
              onClick={() => go(nv.screen)}
              aria-label={nv.locked ? `${nv.label} · ${nv.locked}` : nv.label}
            >
              <span className="ico">
                <UiIcon label={nv.art ?? nv.label} emoji={nv.icon} />
              </span>
              <small>{nv.label}</small>
              {nv.screen === 'shop' && goalsReady(state) > 0 && <i className="badge">{goalsReady(state)}</i>}
            </button>
          ))}
        </nav>
      ) : (
        <nav className="bottom five">
          {NAV5.map((nv) => {
            const badge = nv.screen === 'shop' ? goalsReady(state) : nv.screen === 'tree' ? todoCount(state) : 0;
            if (nv.center)
              return (
                <button key={nv.screen} className={['center', screen === nv.screen || nv.also?.includes(screen) ? 'active' : ''].join(' ').trim()} onClick={() => go(nv.screen)} aria-label={nv.label}>
                  <span className="mid">
                    <span className="ico">
                      <UiIcon label={nv.art} emoji={nv.icon} />
                    </span>
                    <small>{nv.label}</small>
                    {grandCapLeft(state) > 0 && grandCapLeft(state) < 10 && <i className="mid-n">⚔{grandCapLeft(state)}</i>}
                  </span>
                </button>
              );
            return (
              <button key={nv.screen} className={[screen === nv.screen || nv.also?.includes(screen) ? 'active' : '', nv.main ? 'main' : ''].join(' ').trim()} onClick={() => go(nv.screen)} aria-label={nv.label}>
                <span className="ico">
                  <UiIcon label={nv.art} emoji={nv.icon} />
                </span>
                <small>{nv.label}</small>
                {badge > 0 && <i className="badge">{badge}</i>}
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
