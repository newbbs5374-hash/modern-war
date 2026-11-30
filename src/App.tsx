import { claimPay } from './game/payday';
import { applyNation } from './game/nation';
import { checkVictory, loadHall } from './game/victory';
import { applyLegacy } from './game/unlock';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import * as G from './game/state';
import { autoOn, setAuto } from './game/tradeAdvice';
import { deleteSave, exportCode, importCode, loadGame, saveGame } from './game/save';
import { SCREENS, preloadScreens, type GameActions } from './ui/screens';
import { Shell } from './ui/Shell';
import { parseScreen, routeTo, type Screen } from './ui/nav';
import { AideReport } from './ui/AideReport';
import { PeopleProvider } from './ui/People';
import { addReports as addReports0, dismissReport } from './game/report';
import { trackGoals } from './game/goals';
import { trackMeet } from './game/meet';
import { MeetModal } from './ui/MeetUI';
import { summarizeAway, type AwaySummary } from './game/orders';
import { AwayModal, OrdersModal } from './ui/OrdersModal';
import { useCloudSync } from './ui/useCloud';
import { CloudAskModal } from './ui/CloudUI';
import { Safe, logError } from './ui/Safe';
import { IcbmVideo } from './ui/IcbmVideo';
import { dropClip } from './game/strat';
const StartScreen = lazy(() => import('./ui/StartScreen').then((m) => ({ default: m.StartScreen })));
const PreludeScreen = lazy(() => import('./ui/PreludeScreen').then((m) => ({ default: m.PreludeScreen })));
/** 화면 파일을 받는 동안 잠깐 보이는 자리 */
const Loading = () => <div className="screen-loading">불러오는 중…</div>;
import { inPrelude, startPrelude } from './game/prelude';
import { familyOf } from './game/origin';
import { preludeVeteran } from './ui/preludeVeteran';
import { startStyle } from './game/playStyle';
import { HiringQuiz } from './ui/HiringUI';

/** 이만큼 넘게 비웠다 오면 '자리 비운 동안' 보고 창 */
const AWAY_REPORT_MS = 20 * 60e3;

/** 바뀌기 전·후 비교: 부관 보고 + 매일 할 일·업적 */
const addReports = (b: G.GameState | null, a: G.GameState) => trackMeet(b, trackGoals(b, addReports0(b, a)));

const TICK_MS = 250;
const AUTOSAVE_MS = 5000;
const SEEN_KEY = 'modern-war-herald-seen';

function readSeen(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
}
function writeSeen(t: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(t));
  } catch {
    /* 무시 */
  }
}

type Resumed = { state: G.GameState; notice: string; away?: AwaySummary };
/** 따라잡은 뒤: 부관 보고·알림 글·'자리 비운 동안' 보고 */
function finishResume(saved: G.GameState, caught: G.GameState, now: number): Resumed {
  const away = now - saved.lastRealTime;
  const before = saved.player.pendingSalary;
  let state: G.GameState;
  try {
    state = addReports(saved, caught);
    // 11/28 대장: 다시 접속하면 무역 맡기기는 꺼진 상태로
    if (autoOn(state)) state = setAuto(state, false);
  } catch (e) {
    logError('이어하기 계산', e);
    return { state: { ...saved, lastRealTime: now }, notice: '' };
  }
  if (away < 60 * 1000) return { state, notice: '' };
  const sum = away >= AWAY_REPORT_MS ? summarizeAway(saved, state, away) : undefined;
  const hours = away / (60 * 60 * 1000);
  const got = Math.floor(state.player.pendingSalary - before);
  const capped = state.player.pendingSalary >= G.pendingCap(state) - 0.001;
  return {
    state,
    notice:
      `자리를 비운 ${hours < 1 ? `${Math.round(hours * 60)}분` : `${hours.toFixed(1)}시간`} 동안 ` +
      `세계가 ${hours.toFixed(1)}일 흘렀어요. 봉급 +${got.toLocaleString('ko-KR')}` +
      (capped ? ' (12시간 한도까지 찼어요)' : ''),
    away: sum,
  };
}
/** 꺼 둔 사이 흐른 시간을 반영하고, 알림 글을 만든다 */
function resume(saved: G.GameState, now: number): Resumed {
  try {
    return finishResume(saved, G.catchUp(saved, now), now);
  } catch (e) {
    // 흐른 시간 계산에서 오류가 나도 게임은 열리게(저장 그대로)
    logError('이어하기 계산', e);
    return { state: { ...saved, lastRealTime: now }, notice: '' };
  }
}
/** 11-30 입장 속도: 이만큼 넘게 비웠으면 본부를 먼저 보여 주고 계산은 조금씩 나눠서(진행 막대) */
const SLOW_RESUME_MS = 45 * 60e3;
const RESUME_SLICE_MS = 2 * 60 * 60e3;
const needsSlowResume = (saved: G.GameState, now: number) => now - saved.lastRealTime > SLOW_RESUME_MS && !(saved.prelude && !saved.prelude.done);

export function App() {
  const [init] = useState(() => {
    const saved = loadGame();
    if (!saved) return { state: null, notice: '', away: undefined, slow: null as G.GameState | null };
    // 오래 비웠으면 저장된 모습 그대로 먼저 그리고, 흐른 시간은 아래에서 나눠 계산
    if (needsSlowResume(saved, Date.now())) return { state: saved, notice: '', away: undefined, slow: saved };
    return { ...resume(saved, Date.now()), slow: null as G.GameState | null };
  });
  /** 자리 비운 시간을 계산하는 중(0~1). 이 동안 시계·저장·버튼은 쉼 */
  const [catching, setCatching] = useState<boolean>(!!init.slow);
  /** 진행 막대는 화면 전체를 다시 그리지 않고 이 두 곳만 직접 고침(본부를 다시 그리면 계산이 몇 배 느려짐) */
  const barRef = useRef<HTMLElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);
  const busyRef = useRef(!!init.slow);
  const [state, setState] = useState<G.GameState | null>(init.state);
  if (state) applyNation(state.player.countryId); // 11-25 나라별 부처·참모 이름
  const [away, setAway] = useState<AwaySummary | null>(init.away ?? null);
  /** 닫은 만남 카드(같은 카드는 다시 안 띄움, 인맥 수첩에서 다시 열 수 있음) */
  const [meetSeen, setMeetSeen] = useState(-1);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [notices, setNotices] = useState<string[]>(init.notice ? [init.notice] : []);
  const setNotice = (t: string) => {
    if (t) setNotices((l) => [t, ...l].slice(0, 20));
  };
  const [screen, setScreen] = useState<Screen>(() => parseScreen(location.hash));
  const history = useRef<Screen[]>([]);

  // 주소의 #화면 이름 = 지금 화면(새로고침해도 같은 화면)
  useEffect(() => {
    const onHash = () => setScreen(parseScreen(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // 같은 화면 안에서 다른 작은 탭으로 갈 때도 다시 그리도록(작은 탭은 화면을 열 때 읽음)
  const [visit, setVisit] = useState(0);
  const go = (to: Screen) => {
    const s = routeTo(to);
    setVisit((v) => v + 1);
    if (s === screen) return;
    history.current.push(screen);
    location.hash = s === 'home' ? '' : s;
    setScreen(s);
  };
  const back = () => {
    const prev = history.current.pop() ?? 'home';
    location.hash = prev === 'home' ? '' : prev;
    setScreen(prev);
  };
  const [speed, setSpeedState] = useState(1);
  // 전령을 마지막으로 본 시각(세계 시간). 그 뒤의 내 나라 소식 + 새 알림이 있으면 빨간 점
  const [seenT, setSeenT] = useState(readSeen);
  const [noticesSeen, setNoticesSeen] = useState(0);
  useEffect(() => {
    if (screen !== 'herald' || !state) return;
    const t = state.world.events[0]?.t ?? 0;
    if (t > seenT) {
      setSeenT(t);
      writeSeen(t);
    }
    if (noticesSeen !== notices.length) setNoticesSeen(notices.length);
  }, [screen, state, seenT, notices.length, noticesSeen]);
  const speedRef = useRef(1);
  const stateRef = useRef(state);
  stateRef.current = state;

  // 카카오 서버 저장: 다른 기기에서 더 나중에 했으면 그 판으로 바꿈
  const cloud = useCloudSync({
    stateRef,
    adopt: (saved, note) => {
      const r = resume(saved, Date.now());
      stateRef.current = r.state;
      setState(r.state);
      saveGame(r.state);
      setNotice(note);
      setNotice(r.notice);
      setAway(r.away ?? null);
    },
    notice: (t) => setNotice(t),
  });

  // 오래 비운 뒤 이어하기: 2시간어치씩 나눠 계산(화면이 멈춘 것처럼 보이지 않게)
  useEffect(() => {
    const saved = init.slow;
    if (!saved) return;
    let cur = saved;
    let stop = false;
    const from = saved.lastRealTime;
    const step = () => {
      if (stop) return;
      const now = Date.now();
      const t0 = performance.now();
      let r: Resumed | null = null;
      try {
        // 한 번에 80ms쯤만 일하고 화면에 차례를 넘김
        while (cur.lastRealTime < now && performance.now() - t0 < 80) cur = G.catchUp(cur, Math.min(now, cur.lastRealTime + RESUME_SLICE_MS));
        if (cur.lastRealTime >= now) r = finishResume(saved, cur, now);
      } catch (e) {
        logError('이어하기 계산', e);
        r = { state: { ...saved, lastRealTime: now }, notice: '' };
      }
      if (!r) {
        const pct = `${Math.min(99, Math.round(((cur.lastRealTime - from) / Math.max(1, now - from)) * 100))}%`;
        if (barRef.current) barRef.current.style.width = pct;
        if (pctRef.current) pctRef.current.textContent = pct;
        setTimeout(step, 0);
        return;
      }
      stateRef.current = r.state;
      setState(r.state);
      setNotice(r.notice);
      setAway(r.away ?? null);
      busyRef.current = false;
      setCatching(false);
    };
    // 본부를 한 번 그린 뒤 시작(그림이 화면에 나간 다음 차례)
    let t = 0;
    const raf = requestAnimationFrame(() => (t = window.setTimeout(step, 0)));
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, []);

  // 본부가 뜨고 2초 뒤 다른 화면 파일을 미리 받아 둠
  useEffect(() => {
    const t = setTimeout(preloadScreens, 2000);
    return () => clearTimeout(t);
  }, []);

  // 실시간 시계
  useEffect(() => {
    const t = setInterval(() => {
      setState((s) => {
        if (!s || busyRef.current) return s;
        try {
          return addReports(s, G.catchUp(s, Date.now(), speedRef.current));
        } catch (e) {
          // 시계 한 번이 실패해도 화면은 그대로(다음 번에 다시 계산)
          logError('시계', e);
          return s;
        }
      });
    }, TICK_MS);
    return () => clearInterval(t);
  }, []);

  // 창을 오래 숨겼다가 돌아오면(휴대폰 화면 끄기 등) '자리 비운 동안' 보고
  useEffect(() => {
    let snap: { s: G.GameState; t: number } | null = null;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        if (stateRef.current) snap = { s: stateRef.current, t: Date.now() };
        return;
      }
      if (!snap || !stateRef.current || busyRef.current) return;
      const ms = Date.now() - snap.t;
      const b = snap.s;
      snap = null;
      if (ms < AWAY_REPORT_MS) return;
      const now = addReports(stateRef.current, G.catchUp(stateRef.current, Date.now(), speedRef.current));
      stateRef.current = now;
      setState(now);
      setAway(summarizeAway(b, now, ms));
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // 자동 저장
  useEffect(() => {
    const save = () => {
      if (stateRef.current && !busyRef.current) saveGame(G.catchUp(stateRef.current, Date.now(), speedRef.current));
    };
    const t = setInterval(save, AUTOSAVE_MS);
    const onHide = () => document.visibilityState === 'hidden' && save();
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(t);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  const doImport = useCallback((code: string): string | null => {
    const s = importCode(code);
    if (!s) return '저장 코드가 올바르지 않아요.';
    const r = resume(s, Date.now());
    setState(r.state);
    setNotice(r.notice);
    setAway(r.away ?? null);
    saveGame(r.state);
    cloud.markDirty(true);
    return null;
  }, [cloud.markDirty]);

  if (!state) {
    return (
      <Suspense fallback={<Loading />}>
      <StartScreen
        onStart={(name, countryId, pick) => {
          let s = applyLegacy(G.newGame(name, countryId, Date.now(), { ...pick, acts: true, council: true }), loadHall()); // 11-26 난이도: 새 판은 시험판 자원 지급 없이 적게 시작
          if (pick.style) s = startStyle(s, pick.style, pick.pace, pick.mood); // 11-30 플레이 성향
          if (pick.prelude) s = startPrelude(s, Date.now(), pick.prelude, preludeVeteran(familyOf(pick.origin))); // 11-30 성장 7막(전부 하기 · 요약 진행)
          saveGame(s);
          stateRef.current = s;
          setState(s);
          setNotices([]);
          cloud.markDirty(true);
        }}
        onImport={doImport}
        onCloud={() => void cloud.sync(true)}
      />
      </Suspense>
    );
  }

  // 버튼으로 바꾼 것은 바로 저장(창을 금방 닫아도 남도록)
  const dropClipNow = () => update(dropClip);
  const update = (f: (s: G.GameState) => G.GameState) => {
    if (!stateRef.current || busyRef.current) return;
    let next: G.GameState;
    try {
      next = addReports(stateRef.current, checkVictory(f(G.catchUp(stateRef.current, Date.now(), speedRef.current))));
    } catch (e) {
      // 버튼 하나가 실패해도 게임은 그대로(바뀐 것 없이 취소)
      logError('버튼', e);
      setNotice('⚠️ 방금 누른 것을 처리하다 문제가 생겨 취소했어요. 게임은 그대로예요.');
      return;
    }
    stateRef.current = next;
    setState(next);
    saveGame(next);
    cloud.markDirty();
  };

  const actions: GameActions = {
    claim: () => update(claimPay),
    save: () => {
      saveGame(G.catchUp(state, Date.now(), speedRef.current));
      cloud.markDirty(true);
    },
    cloudSync: () => void cloud.sync(),
    load: () => {
      const saved = loadGame();
      if (saved) {
        const r = resume(saved, Date.now());
        setState(r.state);
        setNotice(r.notice);
        setAway(r.away ?? null);
      }
    },
    exportCode: () => exportCode(G.catchUp(state, Date.now(), speedRef.current)),
    importCode: doImport,
    reset: () => {
      deleteSave();
      setState(null);
      setNotices([]);
      setNoticesSeen(0);
      setSeenT(0);
      writeSeen(0);
      history.current = [];
      location.hash = '';
      setScreen('home');
      speedRef.current = 1;
      setSpeedState(1);
    },
    skip: (ms) => update((s) => G.skip(s, ms)),
    setSpeed: (x) => {
      update((s) => s); // 지금까지를 옛 속도로 정리
      speedRef.current = x;
      setSpeedState(x);
    },
    setRank: (i) => update((s) => G.setRank(s, i)),
    apply: (f) => update(f),
    applyWith: (f) => {
      let out;
      update((s) => {
        const r = f(s);
        out = r.out;
        return r.state;
      });
      return out;
    },
  };

  if (inPrelude(state)) {
    return (
      <Safe where="성장 과정">
        <Suspense fallback={<Loading />}><PreludeScreen state={state} apply={update} /></Suspense>
      </Safe>
    );
  }
  const View = SCREENS[screen];
  return (
    <PeopleProvider state={state} actions={actions} go={go}>
    <Shell
      state={state}
      screen={screen}
      speed={speed}
      go={go}
      back={back}
      overlay={
        catching ? (
          <div className="catching" role="status">
            <div className="catching-box">
              <b>자리 비운 동안을 계산하는 중이에요</b>
              <div className="catching-bar"><i ref={barRef} /></div>
              <span ref={pctRef}>0%</span>
            </div>
          </div>
        ) : screen !== 'battle' && (
          <Safe where="알림 창" small>
            {!!state.strat?.clips?.length && <IcbmVideo state={state} onDone={dropClipNow} />}
            <AideReport state={state} onNext={() => update(dismissReport)} />
            {away && <AwayModal sum={away} onClose={() => setAway(null)} onOrders={() => (setAway(null), setOrdersOpen(true))} />}
            {cloud.ask && <CloudAskModal ask={cloud.ask} local={state} onPick={(p) => void cloud.choose(p)} onClose={cloud.dismiss} />}
            {!away && <HiringQuiz state={state} apply={update} />}
            {ordersOpen && <OrdersModal state={state} apply={update} onClose={() => setOrdersOpen(false)} />}
            {state.meet?.card && state.meet.card.atMs !== meetSeen && !away && <MeetModal state={state} apply={update} onClose={() => setMeetSeen(state.meet?.card?.atMs ?? -1)} />}
          </Safe>
        )
      }
    >
      <Safe key={`${screen}-${visit}`} where={`화면 ${screen}`} onExit={screen === 'home' ? undefined : () => go('home')}>
      <Suspense fallback={<Loading />}>
      <View
        state={state}
        speed={speed}
        notices={notices}
        unread={state.world.events.filter((e) => e.mine && e.t > seenT).length + (notices.length - noticesSeen)}
        actions={actions}
        go={go}
      />
      </Suspense>
      </Safe>
    </Shell>
    </PeopleProvider>
  );
}
