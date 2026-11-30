// 11-29 성장 과정 미니게임 13종. 모두 점수 0~100을 돌려줌(onDone).
// 후반 콘텐츠(기업 경영·언론·외교·재판·연구)에서도 같은 게임을 다시 쓸 수 있게 lv(0~2)와 점수만 주고받음.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MiniId } from '../game/prelude';

export interface GameProps {
  lv: number;
  onDone: (score: number) => void;
}
const rnd = (n: number) => Math.floor(Math.random() * n);
const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** 남은 시간(초). 0이 되면 onEnd 한 번 */
function useTimer(secs: number, onEnd: () => void, run = true) {
  const [left, setLeft] = useState(secs);
  const ended = useRef(false);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useEffect(() => {
    if (!run) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const l = Math.max(0, secs - (Date.now() - t0) / 1000);
      setLeft(l);
      if (l <= 0 && !ended.current) {
        ended.current = true;
        clearInterval(id);
        endRef.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [secs, run]);
  return left;
}
function TimeBar({ left, secs }: { left: number; secs: number }) {
  return (
    <div className="mg-time">
      <i style={{ width: `${(left / secs) * 100}%` }} />
      <small>{Math.ceil(left)}초</small>
    </div>
  );
}

// ── 1. 암산 경주 ──
function MathGame({ lv, onDone }: GameProps) {
  const mk = () => {
    const big = lv >= 1;
    const op = rnd(lv >= 2 ? 4 : 3);
    let a = 2 + rnd(big ? 40 : 15);
    let b = 2 + rnd(big ? 30 : 12);
    let ans: number;
    let txt: string;
    if (op === 0) (ans = a + b), (txt = `${a} + ${b}`);
    else if (op === 1) {
      if (b > a) [a, b] = [b, a];
      ans = a - b;
      txt = `${a} − ${b}`;
    } else if (op === 2) {
      a = 2 + rnd(big ? 15 : 9);
      b = 2 + rnd(9);
      ans = a * b;
      txt = `${a} × ${b}`;
    } else {
      b = 2 + rnd(9);
      ans = 2 + rnd(12);
      a = ans * b;
      txt = `${a} ÷ ${b}`;
    }
    const opts = new Set([ans]);
    while (opts.size < 4) opts.add(Math.max(0, ans + (rnd(2) ? 1 : -1) * (1 + rnd(big ? 12 : 6))));
    return { txt, ans, opts: shuffle([...opts]) };
  };
  const [q, setQ] = useState(mk);
  const [ok, setOk] = useState(0);
  const [bad, setBad] = useState(0);
  const res = useRef({ ok: 0, bad: 0 });
  const left = useTimer(30, () => onDone(clamp(res.current.ok * 9 - res.current.bad * 4)));
  const pick = (v: number) => {
    if (v === q.ans) (res.current.ok++, setOk(res.current.ok));
    else (res.current.bad++, setBad(res.current.bad));
    setQ(mk());
  };
  return (
    <div className="mg">
      <TimeBar left={left} secs={30} />
      <div className="mg-big">{q.txt} = ?</div>
      <div className="mg-opts">
        {q.opts.map((v) => (
          <button key={v} className="mg-opt" onClick={() => pick(v)}>
            {v}
          </button>
        ))}
      </div>
      <small className="muted">
        ✅ {ok} · ❌ {bad} (11개 맞히면 100점)
      </small>
    </div>
  );
}

// ── 2. 주식 타이밍 ──
function StockGame({ lv, onDone }: GameProps) {
  const N = 60;
  const series = useMemo(() => {
    const out = [100];
    let drift = 0;
    for (let i = 1; i < N; i++) {
      if (i % 12 === 0) drift = (Math.random() - 0.5) * (lv >= 1 ? 5 : 4);
      out.push(Math.max(30, out[i - 1] + drift + (Math.random() - 0.5) * (lv >= 2 ? 9 : 6)));
    }
    return out;
  }, [lv]);
  const [t, setT] = useState(0);
  const [buy, setBuy] = useState<number | null>(null);
  const [ret, setRet] = useState(0);
  const [trades, setTrades] = useState(0);
  const st = useRef({ buy: null as number | null, ret: 0, trades: 0 });
  useEffect(() => {
    const id = setInterval(() => {
      setT((x) => {
        if (x + 1 >= N) {
          clearInterval(id);
          const s = st.current;
          let r = s.ret;
          if (s.buy != null) r += (series[N - 1] - s.buy) / s.buy;
          onDone(s.trades === 0 && s.buy == null ? 0 : clamp(35 + r * 260));
          return x;
        }
        return x + 1;
      });
    }, 330);
    return () => clearInterval(id);
  }, [series, onDone]);
  const price = series[t];
  const act = () => {
    if (st.current.buy == null) {
      st.current.buy = price;
      setBuy(price);
    } else {
      st.current.ret += (price - st.current.buy) / st.current.buy;
      st.current.buy = null;
      st.current.trades++;
      setBuy(null);
      setRet(st.current.ret);
      setTrades(st.current.trades);
    }
  };
  const lo = Math.min(...series) - 5;
  const hi = Math.max(...series) + 5;
  const pts = series
    .slice(0, t + 1)
    .map((v, i) => `${(i / (N - 1)) * 300},${100 - ((v - lo) / (hi - lo)) * 100}`)
    .join(' ');
  return (
    <div className="mg">
      <svg viewBox="0 0 300 100" className="mg-chart" preserveAspectRatio="none">
        <polyline points={pts} fill="none" stroke="#5fd08a" strokeWidth="2" />
        {buy != null && <line x1="0" x2="300" y1={100 - ((buy - lo) / (hi - lo)) * 100} y2={100 - ((buy - lo) / (hi - lo)) * 100} stroke="#ffb020" strokeDasharray="4 3" />}
      </svg>
      <div className="mg-big">{price.toFixed(0)}원</div>
      <button className={`mg-opt wide ${buy == null ? 'buy' : 'sell'}`} onClick={act}>
        {buy == null ? '📥 사기' : `📤 팔기 (${(((price - buy) / buy) * 100).toFixed(1)}%)`}
      </button>
      <small className="muted">
        거래 {trades}번 · 누적 {(ret * 100).toFixed(1)}% · {N - 1 - t}틱 남음
      </small>
    </div>
  );
}

// ── 3. 협상 테이블 ──
function DealGame({ lv, onDone }: GameProps) {
  const line = useMemo(() => 45 + rnd(lv >= 1 ? 50 : 40), [lv]);
  const [offer, setOffer] = useState(80);
  const [round, setRound] = useState(1);
  const [msg, setMsg] = useState('상대가 받아들일 가장 높은 값을 찾아요. 너무 높으면 거절해요.');
  const [done, setDone] = useState<number | null>(null);
  const R = lv >= 2 ? 3 : 4;
  const send = () => {
    if (done != null) return;
    if (offer <= line) {
      const sc = clamp(100 * Math.pow(offer / line, 2));
      setDone(sc);
      setMsg(`🤝 타결! ${offer}에 합의 (상대 한계 ${line})`);
      setTimeout(() => onDone(sc), 1200);
      return;
    }
    const gap = offer - line;
    if (round >= R) {
      const sc = 25;
      setDone(sc);
      setMsg(`😓 결렬 직전, 상대 값 ${line}에 겨우 합의했어요`);
      setTimeout(() => onDone(sc), 1400);
      return;
    }
    setMsg(gap > 25 ? '😠 "말도 안 돼요!" (한참 높아요)' : gap > 10 ? '😒 "조금 더 생각해 보세요" (꽤 높아요)' : '🤔 "음… 거의 됐는데요" (조금 높아요)');
    setRound(round + 1);
  };
  return (
    <div className="mg">
      <div className="mg-big">
        {round}/{R}번째 제안
      </div>
      <p className="small">{msg}</p>
      <input type="range" min={30} max={130} value={offer} onChange={(e) => setOffer(Number(e.target.value))} className="wide" />
      <button className="mg-opt wide" disabled={done != null} onClick={send}>
        💬 {offer} 제안하기
      </button>
    </div>
  );
}

// ── 퀴즈 엔진(헤드라인·팩트 체크·법안·토론) ──
interface Q {
  q: string;
  opts: string[];
  a: number;
}
function QuizTimed(props: { items: Q[]; secs: number; onDone: (s: number) => void; title: string }) {
  // 문제마다 타이머를 새로 돌리려고 key로 다시 만듦
  return <QuizInner {...props} />;
}
function QuizInner({ items, secs, onDone, title }: { items: Q[]; secs: number; onDone: (s: number) => void; title: string }) {
  const [i, setI] = useState(0);
  const okRef = useRef(0);
  const [ok, setOk] = useState(0);
  const qs = useMemo(() => items, [items]);
  return (
    <QuizStep
      key={i}
      q={qs[i]}
      idx={i}
      n={qs.length}
      ok={ok}
      secs={secs}
      title={title}
      onAnswer={(right) => {
        if (right) okRef.current++;
        setOk(okRef.current);
        if (i + 1 >= qs.length) onDone(clamp((okRef.current / qs.length) * 100));
        else setI(i + 1);
      }}
    />
  );
}
function QuizStep({ q, idx, n, ok, secs, title, onAnswer }: { q: Q; idx: number; n: number; ok: number; secs: number; title: string; onAnswer: (right: boolean) => void }) {
  const opts = useMemo(() => {
    const order = shuffle(q.opts.map((_, i) => i));
    return { list: order.map((i) => q.opts[i]), a: order.indexOf(q.a) };
  }, [q]);
  const [flash, setFlash] = useState<null | boolean>(null);
  const go = (right: boolean) => {
    if (flash != null) return;
    setFlash(right);
    setTimeout(() => onAnswer(right), 550);
  };
  const left = useTimer(secs, () => go(false), flash == null);
  return (
    <div className={`mg ${flash === true ? 'mg-ok' : flash === false ? 'mg-bad' : ''}`}>
      <TimeBar left={left} secs={secs} />
      <small className="muted">
        {title} {idx + 1}/{n} · 맞힘 {ok}
      </small>
      <p className="mg-q">{q.q}</p>
      <div className="mg-opts col">
        {opts.list.map((o, k) => (
          <button key={k} className={`mg-opt ${flash != null && k === opts.a ? 'right' : ''}`} disabled={flash != null} onClick={() => go(k === opts.a)}>
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

const HEADLINES: Q[] = [
  { q: '시청 앞 광장에서 주말 내내 시민 3만 명이 물가 대책을 요구했다.', opts: ['"장바구니가 무겁다" 3만 명 광장에', '시청 광장 주말 공연 성황', '정부, 물가 잡았다 자신'], a: 0 },
  { q: '중앙은행이 기준금리를 0.5%p 올렸다. 시장 예상보다 큰 폭이다.', opts: ['중앙은행 "깜짝" 0.5%p 인상', '금리 그대로… 시장 안도', '은행 대출 이자 내린다'], a: 0 },
  { q: '국가대표 축구팀이 월드컵 예선에서 강호를 3대0으로 꺾었다.', opts: ['대표팀, 강호에 3대0 완승', '대표팀 예선 탈락 위기', '축구협회 감독 교체'], a: 0 },
  { q: '항구 도시에 태풍이 상륙해 배 200척이 피해를 입었다. 사망자는 없다.', opts: ['태풍 할퀸 항구, 배 200척 피해', '태풍 비켜가 항구 무사', '어민 사망 속출'], a: 0 },
  { q: '반도체 수출이 6개월 연속 늘어 사상 최대를 기록했다.', opts: ['반도체 수출 반년째 쑥쑥, 사상 최대', '반도체 수출 급감 비상', '반도체 공장 문 닫아'], a: 0 },
  { q: '야당 대표가 장관 후보자의 세금 체납을 폭로했다. 후보자는 "곧 해명"이라 했다.', opts: ['장관 후보자 세금 체납 의혹… "곧 해명"', '장관 후보자 자진 사퇴', '야당 대표 사과'], a: 0 },
  { q: '새로 연 고속철도 덕에 두 도시 사이가 4시간에서 1시간 반으로 줄었다.', opts: ['4시간→1시간 반, 고속철 개통', '고속철 공사 무기한 연기', '철도 요금 두 배로'], a: 0 },
  { q: '국내 연구진이 항암 신약 임상 3상을 통과했다. 출시는 내년 예정.', opts: ['국산 항암 신약 임상 3상 통과', '신약 임상 실패로 주가 폭락', '연구진 해외 이직'], a: 0 },
  { q: '이웃 나라와 정상 회담이 열렸지만 국경 문제는 합의하지 못했다.', opts: ['정상 만났지만 국경은 평행선', '국경 문제 전격 타결', '정상 회담 취소'], a: 0 },
  { q: '청년 실업률이 2년 만에 가장 낮은 6%로 떨어졌다.', opts: ['청년 실업률 6%, 2년 만에 최저', '청년 실업 사상 최악', '청년 일자리 예산 삭감'], a: 0 },
  { q: '수도권 아파트값이 한 달 새 3% 뛰었다. 정부는 대책을 검토 중이다.', opts: ['수도권 집값 한 달 3% 껑충… 정부 대책 검토', '집값 안정세 뚜렷', '아파트 분양 전면 중단'], a: 0 },
  { q: '해군 구축함이 해적에 납치된 화물선 선원 20명을 구출했다.', opts: ['해군, 해적 손에서 선원 20명 구출', '화물선 침몰 선원 실종', '해군 훈련 중 사고'], a: 0 },
];
const FACTS: Q[] = [
  { q: '"한국의 수도는 부산이다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"물은 섭씨 100도에서 끓는다(1기압)"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"지구는 태양 둘레를 1년에 한 번 돈다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"일본의 수도는 오사카다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"한 달 물가가 2% 올랐다 = 1년에 2% 오른 것과 같다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"사람 몸의 뼈는 약 206개다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"태평양은 세계에서 가장 큰 바다다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"달은 스스로 빛을 낸다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"금리를 올리면 보통 대출 이자도 오른다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"호주의 수도는 시드니다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"빛은 소리보다 빠르다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"에베레스트는 세계에서 가장 높은 산이다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"인구 절반이 1%씩 늘면 전체 인구는 1% 는다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"캐나다의 수도는 오타와다"', opts: ['✅ 맞음', '❌ 틀림'], a: 0 },
  { q: '"환율이 오르면 수입품 값이 보통 싸진다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
  { q: '"남극에는 북극곰이 산다"', opts: ['❌ 틀림', '✅ 맞음'], a: 0 },
];
const LAWS: Q[] = [
  { q: '공장이 몰래 폐수를 강에 버렸어요.', opts: ['환경보전법 위반', '도로교통법 위반', '저작권법 위반', '선거법 위반'], a: 0 },
  { q: '후보가 유권자에게 돈 봉투를 돌렸어요.', opts: ['선거법 위반', '식품위생법 위반', '건축법 위반', '해운법 위반'], a: 0 },
  { q: '식당이 유통기한 지난 고기를 팔았어요.', opts: ['식품위생법 위반', '병역법 위반', '전파법 위반', '항공법 위반'], a: 0 },
  { q: '회사가 남의 노래를 광고에 허락 없이 썼어요.', opts: ['저작권법 위반', '산림법 위반', '선거법 위반', '관세법 위반'], a: 0 },
  { q: '상인이 수입품을 신고하지 않고 들여왔어요.', opts: ['관세법 위반', '도로교통법 위반', '의료법 위반', '병역법 위반'], a: 0 },
  { q: '사장이 일한 사람에게 석 달째 월급을 안 줬어요.', opts: ['근로기준법 위반', '건축법 위반', '전파법 위반', '저작권법 위반'], a: 0 },
  { q: '허가 없이 5층 건물을 7층으로 올렸어요.', opts: ['건축법 위반', '식품위생법 위반', '해운법 위반', '선거법 위반'], a: 0 },
  { q: '면허 없는 사람이 환자를 수술했어요.', opts: ['의료법 위반', '관세법 위반', '도로교통법 위반', '산림법 위반'], a: 0 },
  { q: '대기업 세 곳이 짜고 같은 값으로 올렸어요.', opts: ['공정거래법 위반(담합)', '병역법 위반', '항공법 위반', '의료법 위반'], a: 0 },
  { q: '공무원이 업체에서 뇌물을 받았어요.', opts: ['부패방지법 위반', '저작권법 위반', '식품위생법 위반', '전파법 위반'], a: 0 },
  { q: '회사가 고객 개인정보 100만 건을 팔았어요.', opts: ['개인정보보호법 위반', '건축법 위반', '산림법 위반', '해운법 위반'], a: 0 },
  { q: '드론을 공항 근처에서 허가 없이 날렸어요.', opts: ['항공안전법 위반', '근로기준법 위반', '관세법 위반', '선거법 위반'], a: 0 },
];
const DEBATES: Q[] = [
  { q: '라이벌: "세금을 깎으면 나라 살림이 망합니다!"', opts: ['"깎은 만큼 기업이 투자해 세금이 다시 늘어요. 이웃 나라가 그랬어요."', '"그건 당신 생각이고요."', '"저는 세금 얘기 안 했는데요?"'], a: 0 },
  { q: '라이벌: "국방비를 늘리면 복지가 줄어요!"', opts: ['"국방 산업이 일자리를 만들고, 안보가 있어야 복지도 지켜요."', '"복지는 원래 필요 없어요."', '"국방비 얘기는 다음에 해요."'], a: 0 },
  { q: '라이벌: "당신은 경험이 없잖아요!"', opts: ['"현장에서 10년, 제가 해낸 결과로 말씀드릴게요."', '"당신은 나이가 많잖아요!"', '"……"'], a: 0 },
  { q: '라이벌: "최저임금을 올리면 가게가 다 망합니다."', opts: ['"작은 가게는 세금을 덜어 주고, 손님 지갑이 두꺼워지면 매출도 늘어요."', '"가게는 망해도 돼요."', '"최저임금이 뭐죠?"'], a: 0 },
  { q: '라이벌: "외국과 손잡으면 우리 산업이 무너져요."', opts: ['"수출 길이 넓어지고, 약한 산업은 따로 지원책을 준비했어요."', '"외국은 다 나빠요."', '"저도 사실 걱정이에요."'], a: 0 },
  { q: '라이벌: "원전은 위험합니다!"', opts: ['"안전 기준을 세계 최고로 올리고, 재생 에너지도 같이 늘려요."', '"위험해도 돈이 되잖아요."', '"원전은 하나도 안 위험해요."'], a: 0 },
  { q: '라이벌: "당신 공약은 돈이 어디서 나옵니까?"', opts: ['"쓸모없는 사업 3개를 줄여 마련했어요. 표로 보여 드릴게요."', '"그건 나중에 생각해요."', '"돈은 찍으면 돼요."'], a: 0 },
  { q: '라이벌: "집값은 시장에 맡겨야죠!"', opts: ['"시장도 살리고, 공공 주택을 늘려 청년 내 집 마련을 돕겠어요."', '"집은 다 나라가 사야 해요."', '"저는 집이 없어서 몰라요."'], a: 0 },
  { q: '라이벌: "군대 기간을 늘려야 안보가 섭니다."', opts: ['"사람 수보다 첨단 장비와 정예 훈련이 안보를 지켜요."', '"군대는 없애야죠."', '"그럼 10년으로 해요."'], a: 0 },
  { q: '라이벌: "지방에 돈을 쓰는 건 낭비예요."', opts: ['"지방이 살아야 수도권 집값도 안정돼요. 균형 발전은 투자예요."', '"지방은 원래 낭비예요."', '"수도권은 관심 없어요."'], a: 0 },
];

function pickN<T>(a: T[], n: number) {
  return shuffle(a).slice(0, n);
}

// ── 6. 연설 리듬 ──
function SpeechGame({ lv, onDone }: GameProps) {
  const N = 8;
  const zone = lv >= 2 ? 12 : lv >= 1 ? 16 : 20;
  const speed = lv >= 2 ? 1.6 : lv >= 1 ? 1.3 : 1.05;
  const [pos, setPos] = useState(0);
  const [hits, setHits] = useState<number[]>([]);
  const [z, setZ] = useState(() => 30 + rnd(40));
  const t0 = useRef(Date.now());
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const t = (Date.now() - t0.current) / 1000;
      setPos(50 + 50 * Math.sin(t * speed * Math.PI));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [speed]);
  const press = () => {
    if (hits.length >= N) return;
    const d = Math.abs(pos - (z + zone / 2));
    const sc = d <= zone / 2 ? 100 - (d / (zone / 2)) * 30 : Math.max(0, 50 - (d - zone / 2) * 3);
    const nh = [...hits, sc];
    setHits(nh);
    setZ(25 + rnd(50));
    if (nh.length >= N) setTimeout(() => onDone(clamp(nh.reduce((a, b) => a + b, 0) / N)), 500);
  };
  const last = hits[hits.length - 1];
  return (
    <div className="mg">
      <small className="muted">
        문장 {Math.min(N, hits.length + 1)}/{N} · 막대가 초록 칸에 왔을 때 누르세요
      </small>
      <div className="mg-rhythm">
        <span className="zone" style={{ left: `${z}%`, width: `${zone}%` }} />
        <span className="cursor" style={{ left: `${pos}%` }} />
      </div>
      <div className="mg-big">{last == null ? '🎤' : last >= 85 ? '👏 박수 갈채!' : last >= 60 ? '🙂 좋아요' : last >= 30 ? '😐 웅성웅성' : '😬 야유'}</div>
      <button className="mg-opt wide" onClick={press} disabled={hits.length >= N}>
        🎤 말하기
      </button>
    </div>
  );
}

// ── 7. 사격장 ──
function ShootGame({ lv, onDone }: GameProps) {
  const life = lv >= 2 ? 700 : lv >= 1 ? 900 : 1100;
  const [tg, setTg] = useState<{ x: number; y: number; id: number } | null>(null);
  const [hits, setHits] = useState(0);
  const [miss, setMiss] = useState(0);
  const r = useRef({ hits: 0, miss: 0, id: 0 });
  const left = useTimer(20, () => onDone(clamp(r.current.hits * 6.5 - r.current.miss * 2)));
  useEffect(() => {
    const spawn = () => {
      r.current.id++;
      setTg({ x: 6 + rnd(80), y: 8 + rnd(74), id: r.current.id });
    };
    spawn();
    const id = setInterval(spawn, life);
    return () => clearInterval(id);
  }, [life]);
  return (
    <div className="mg">
      <TimeBar left={left} secs={20} />
      <div
        className="mg-range"
        onClick={() => {
          r.current.miss++;
          setMiss(r.current.miss);
        }}
      >
        {tg && left > 0 && (
          <button
            key={tg.id}
            className="mg-target"
            style={{ left: `${tg.x}%`, top: `${tg.y}%` }}
            onClick={(e) => {
              e.stopPropagation();
              r.current.hits++;
              setHits(r.current.hits);
              setTg(null);
            }}
          >
            🎯
          </button>
        )}
      </div>
      <small className="muted">
        명중 {hits} · 빗나감 {miss} (16발이면 100점)
      </small>
    </div>
  );
}

// ── 8. 작전 지도 암기 ──
function MemoryGame({ lv, onDone }: GameProps) {
  const ROUNDS = 6;
  const start = lv >= 2 ? 4 : 3;
  const [round, setRound] = useState(0);
  const [seq, setSeq] = useState<number[]>(() => Array.from({ length: start }, () => rnd(9)));
  const [show, setShow] = useState<number | null>(null);
  const [input, setInput] = useState<number[]>([]);
  const [playing, setPlaying] = useState(true);
  const [fail, setFail] = useState(false);
  useEffect(() => {
    setPlaying(true);
    let i = 0;
    const id = setInterval(() => {
      if (i >= seq.length * 2) {
        clearInterval(id);
        setShow(null);
        setPlaying(false);
        return;
      }
      setShow(i % 2 === 0 ? seq[i / 2] : null);
      i++;
    }, lv >= 1 ? 380 : 480);
    return () => clearInterval(id);
  }, [seq, lv]);
  const tap = (k: number) => {
    if (playing || fail) return;
    const ni = [...input, k];
    if (seq[ni.length - 1] !== k) {
      setFail(true);
      setTimeout(() => onDone(clamp((round / ROUNDS) * 100)), 900);
      return;
    }
    if (ni.length === seq.length) {
      if (round + 1 >= ROUNDS) {
        setTimeout(() => onDone(100), 400);
        setInput(ni);
        return;
      }
      setRound(round + 1);
      setInput([]);
      setTimeout(() => setSeq([...seq, rnd(9)]), 400);
      return;
    }
    setInput(ni);
  };
  return (
    <div className="mg">
      <small className="muted">
        {round + 1}/{ROUNDS}단계 · {playing ? '👀 잘 보세요' : fail ? '❌ 틀렸어요' : `눌러요 ${input.length}/${seq.length}`}
      </small>
      <div className="mg-grid">
        {Array.from({ length: 9 }, (_, k) => (
          <button key={k} className={`mg-cell ${show === k ? 'lit' : ''} ${input[input.length - 1] === k && !playing ? 'tap' : ''}`} onClick={() => tap(k)}>
            {['🏔️', '🌉', '🏭', '🛤️', '🏰', '⛽', '🌲', '🏘️', '⚓'][k]}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── 10. 실험실 조합 ──
const COLORS = ['🔴', '🟡', '🟢', '🔵', '🟣', '🟠'];
function LabGame({ lv, onDone }: GameProps) {
  const TRIES = lv >= 2 ? 6 : 7;
  const secret = useMemo(() => Array.from({ length: 4 }, () => rnd(COLORS.length)), []);
  const [cur, setCur] = useState<number[]>([]);
  const [rows, setRows] = useState<Array<{ g: number[]; exact: number; part: number }>>([]);
  const [end, setEnd] = useState(false);
  const check = () => {
    if (cur.length < 4 || end) return;
    let exact = 0;
    const a: number[] = [];
    const b: number[] = [];
    cur.forEach((c, i) => (c === secret[i] ? exact++ : (a.push(c), b.push(secret[i]))));
    let part = 0;
    for (const c of a) {
      const j = b.indexOf(c);
      if (j >= 0) (part++, b.splice(j, 1));
    }
    const nr = [...rows, { g: cur, exact, part }];
    setRows(nr);
    setCur([]);
    if (exact === 4) {
      setEnd(true);
      setTimeout(() => onDone(clamp(100 - (nr.length - 1) * 11)), 900);
    } else if (nr.length >= TRIES) {
      setEnd(true);
      const best = Math.max(...nr.map((r) => r.exact * 2 + r.part));
      setTimeout(() => onDone(clamp(best * 6)), 1200);
    }
  };
  return (
    <div className="mg">
      <small className="muted">
        시약 4칸 비밀 조합 · {TRIES - rows.length}번 남음 · ⚫자리·색 맞음 ⚪색만 맞음
      </small>
      <div className="mg-lab">
        {rows.map((r, i) => (
          <div key={i} className="mg-lab-row">
            <span>{r.g.map((c) => COLORS[c]).join('')}</span>
            <small>
              {'⚫'.repeat(r.exact)}
              {'⚪'.repeat(r.part)}
            </small>
          </div>
        ))}
        {end && <div className="mg-lab-row">정답 {secret.map((c) => COLORS[c]).join('')}</div>}
        {!end && (
          <div className="mg-lab-row cur">
            <span>{[0, 1, 2, 3].map((i) => (cur[i] != null ? COLORS[cur[i]] : '◻️')).join('')}</span>
            <button className="small" onClick={() => setCur(cur.slice(0, -1))}>
              ⌫
            </button>
          </div>
        )}
      </div>
      <div className="mg-opts">
        {COLORS.map((c, i) => (
          <button key={c} className="mg-opt" disabled={end || cur.length >= 4} onClick={() => setCur([...cur, i])}>
            {c}
          </button>
        ))}
      </div>
      <button className="mg-opt wide" disabled={end || cur.length < 4} onClick={check}>
        🧪 섞어 보기
      </button>
    </div>
  );
}

// ── 11. 진료·민원 분류 ──
const CASES: Array<[string, number]> = [
  ['💔 심장이 멈췄어요', 0],
  ['🩸 피가 많이 나요', 0],
  ['🔥 집에 불이 났어요', 0],
  ['🌊 마을에 물이 차올라요', 0],
  ['😮‍💨 숨을 못 쉬어요', 0],
  ['🦴 다리가 부러졌어요', 1],
  ['🤒 열이 39도예요', 1],
  ['💡 동네 가로등이 다 꺼졌어요', 1],
  ['🚰 수돗물이 안 나와요', 1],
  ['🐕 개에게 물렸어요', 1],
  ['🤧 감기 기운이 있어요', 2],
  ['🧾 서류를 다시 떼 주세요', 2],
  ['🌳 공원 벤치가 낡았어요', 2],
  ['🦷 이가 조금 시려요', 2],
  ['🚲 자전거 거치대가 모자라요', 2],
];
function TriageGame({ lv, onDone }: GameProps) {
  const N = 12;
  const list = useMemo(() => pickN(CASES, N), []);
  const [i, setI] = useState(0);
  const [ok, setOk] = useState(0);
  const okRef = useRef(0);
  const iRef = useRef(0);
  const secs = lv >= 2 ? 18 : lv >= 1 ? 22 : 26;
  const finish = () => onDone(clamp((okRef.current / N) * 100 + (iRef.current >= N ? left * 1.2 : 0)));
  const left = useTimer(secs, finish, i < N);
  const pick = (k: number) => {
    if (i >= N) return;
    if (list[i][1] === k) (okRef.current++, setOk(okRef.current));
    iRef.current = i + 1;
    setI(i + 1);
    if (i + 1 >= N) setTimeout(finish, 300);
  };
  return (
    <div className="mg">
      <TimeBar left={left} secs={secs} />
      <small className="muted">
        {Math.min(N, i + 1)}/{N} · 맞힘 {ok}
      </small>
      <div className="mg-big">{list[Math.min(i, N - 1)][0]}</div>
      <div className="mg-opts">
        <button className="mg-opt red" onClick={() => pick(0)}>
          🔴 지금 바로
        </button>
        <button className="mg-opt yellow" onClick={() => pick(1)}>
          🟡 오늘 안에
        </button>
        <button className="mg-opt green" onClick={() => pick(2)}>
          🟢 나중에
        </button>
      </div>
    </div>
  );
}

// ── 13. 유세 동선 ──
function RallyGame({ lv, onDone }: GameProps) {
  const S = 4;
  const cells = useMemo(() => Array.from({ length: S * S }, () => 1 + rnd(lv >= 1 ? 9 : 7)), [lv]);
  const BUDGET = 12;
  const [at, setAt] = useState(0);
  const [used, setUsed] = useState(0);
  const [got, setGot] = useState(0);
  const [seen, setSeen] = useState<number[]>([]);
  const dist = (a: number, b: number) => Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));
  const target = useMemo(() => {
    // 욕심 경로로 기준 점수 계산(목표 = 욕심 경로의 1.1배)
    let pos = 0;
    let budget = BUDGET;
    let sum = 0;
    const vis = new Set<number>();
    for (;;) {
      let best = -1;
      let bv = 0;
      for (let k = 0; k < S * S; k++) {
        if (vis.has(k)) continue;
        const c = dist(pos, k) + 1;
        if (c > budget) continue;
        const v = cells[k] / c;
        if (v > bv) (bv = v), (best = k);
      }
      if (best < 0) break;
      budget -= dist(pos, best) + 1;
      sum += cells[best];
      vis.add(best);
      pos = best;
    }
    return sum * 1.05;
  }, [cells]);
  const go = (k: number) => {
    if (seen.includes(k)) return;
    const c = dist(at, k) + 1;
    if (used + c > BUDGET) return;
    setUsed(used + c);
    setGot(got + cells[k]);
    setSeen([...seen, k]);
    setAt(k);
  };
  const canAny = cells.some((_, k) => !seen.includes(k) && used + dist(at, k) + 1 <= BUDGET);
  useEffect(() => {
    if (!canAny) setTimeout(() => onDone(clamp((got / target) * 100)), 700);
  }, [canAny]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="mg">
      <small className="muted">
        남은 시간 {BUDGET - used}시간 · 모은 표 {got}천 · 한 칸 이동 1시간 + 유세 1시간
      </small>
      <div className="mg-grid four">
        {cells.map((v, k) => {
          const c = dist(at, k) + 1;
          const can = !seen.includes(k) && used + c <= BUDGET;
          return (
            <button key={k} className={`mg-cell ${k === at ? 'lit' : ''} ${seen.includes(k) ? 'done' : ''}`} disabled={!can && k !== at} onClick={() => go(k)}>
              {k === at ? '🚌' : seen.includes(k) ? '✔' : `🗳️${v}`}
              {can && <small>{c}h</small>}
            </button>
          );
        })}
      </div>
      <button className="mg-opt wide" onClick={() => onDone(clamp((got / target) * 100))}>
        유세 마치기
      </button>
    </div>
  );
}

// ── 14. 3일 계획 쓰기(6막 장관) ── 한도 안에서 값진 일을 골라 대통령께 올림. 대통령 성향에 안 맞는 큰 건은 돌려보냄
const PLAN_ITEMS = [
  { n: '수도권 철도', k: 0 }, { n: '주택 공급', k: 1 }, { n: '신공항', k: 0 }, { n: '도로 정비', k: 1 }, { n: '방공망 보강', k: 2 }, { n: '연구 단지', k: 0 },
  { n: '의료원 확충', k: 1 }, { n: '항만 확장', k: 0 }, { n: '예비군 장비', k: 2 }, { n: '농어촌 지원', k: 1 }, { n: '반도체 공장', k: 0 }, { n: '국경 감시', k: 2 },
];
const PLAN_KIND = ['성장', '안정', '안보'];
function PlanGame({ lv, onDone }: GameProps) {
  const g = useMemo(() => {
    const like = rnd(3);
    const items = shuffle(PLAN_ITEMS).slice(0, 5 + lv).map((it) => {
      const cost = (2 + rnd(9)) * 1000;
      return { ...it, cost, val: Math.round((cost / 1000) * (0.8 + Math.random() * 0.7) * (it.k === like ? 1.4 : 1)) };
    });
    const cap = Math.round((items.reduce((a, x) => a + x.cost, 0) * (0.55 - lv * 0.05)) / 1000) * 1000;
    // 가장 좋은 조합(전부 따져 봄)
    let best = 1;
    for (let mask = 0; mask < 1 << items.length; mask++) {
      let c = 0;
      let v = 0;
      items.forEach((x, i) => mask & (1 << i) && ((c += x.cost), (v += x.val)));
      if (c <= cap && v > best) best = v;
    }
    return { like, items, cap, best };
  }, [lv]);
  const [on, setOn] = useState<number[]>([]);
  const cost = on.reduce((a, i) => a + g.items[i].cost, 0);
  const val = on.reduce((a, i) => a + g.items[i].val, 0);
  const [msg, setMsg] = useState('');
  const send = () => {
    if (cost > g.cap) return setMsg('한도를 넘었어요. 대통령이 돌려보냈어요.');
    onDone(clamp((val / g.best) * 100));
  };
  return (
    <div className="mg">
      <p className="small">
        대통령 성향: <b>{PLAN_KIND[g.like]} 우선</b>. 이 성향의 일은 값을 1.4배로 쳐 줘요. 한도 안에서 효과가 가장 크게 골라 올리세요.
      </p>
      {g.items.map((it, i) => (
        <button key={i} className={`mg-opt wide${on.includes(i) ? ' on' : ''}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }} onClick={() => (setMsg(''), setOn((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i])))}>
          <span>
            {on.includes(i) ? '☑' : '☐'} {it.n} <small className="muted">{PLAN_KIND[it.k]}</small>
          </span>
          <span>
            <small>효과 {it.val}</small> · {it.cost.toLocaleString('ko-KR')}
          </span>
        </button>
      ))}
      <p className="small" style={{ color: cost > g.cap ? '#f87171' : undefined }}>
        합 {cost.toLocaleString('ko-KR')} / 한도 {g.cap.toLocaleString('ko-KR')} · 효과 {val}
      </p>
      {msg && <p className="small result">{msg}</p>}
      <button className="mg-opt wide" disabled={!on.length} onClick={send}>
        📝 계획 올리기
      </button>
    </div>
  );
}

export function MiniGame({ id, lv, onDone: done0 }: { id: MiniId } & GameProps) {
  // 부모가 매초 다시 그려도 게임이 처음부터 돌지 않게 고정된 onDone, 두 번 부르지 않게 막음
  const ref = useRef(done0);
  ref.current = done0;
  const fired = useRef(false);
  const onDone = useCallback((sc: number) => {
    if (fired.current) return;
    fired.current = true;
    ref.current(sc);
  }, []);
  const items = useMemo(() => {
    if (id === 'headline') return pickN(HEADLINES, 5);
    if (id === 'fact') return pickN(FACTS, 10);
    if (id === 'law') return pickN(LAWS, 5);
    if (id === 'debate') return pickN(DEBATES, 5);
    return [];
  }, [id]);
  switch (id) {
    case 'plan':
      return <PlanGame lv={lv} onDone={onDone} />;
    case 'math':
      return <MathGame lv={lv} onDone={onDone} />;
    case 'stock':
      return <StockGame lv={lv} onDone={onDone} />;
    case 'deal':
      return <DealGame lv={lv} onDone={onDone} />;
    case 'headline':
      return <QuizTimed items={items} secs={lv >= 1 ? 9 : 12} title="📰 기사" onDone={onDone} />;
    case 'fact':
      return <QuizTimed items={items} secs={lv >= 1 ? 4 : 5} title="✅ 발언" onDone={onDone} />;
    case 'law':
      return <QuizTimed items={items} secs={lv >= 1 ? 8 : 10} title="⚖️ 사건" onDone={onDone} />;
    case 'debate':
      return <QuizTimed items={items} secs={lv >= 1 ? 9 : 12} title="🗣️ 반박" onDone={onDone} />;
    case 'speech':
      return <SpeechGame lv={lv} onDone={onDone} />;
    case 'shoot':
      return <ShootGame lv={lv} onDone={onDone} />;
    case 'memory':
      return <MemoryGame lv={lv} onDone={onDone} />;
    case 'lab':
      return <LabGame lv={lv} onDone={onDone} />;
    case 'triage':
      return <TriageGame lv={lv} onDone={onDone} />;
    case 'rally':
      return <RallyGame lv={lv} onDone={onDone} />;
  }
}
