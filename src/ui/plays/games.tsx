// 11-30 2차 수정안 ⑤: 직접 조작 놀이 10가지(단순 2D). 모두 점수 0~100을 돌려줌(onDone). lv 0 쉬움 · 1 보통 · 2 어려움.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import type { PlayId } from '../../game/plays';

// 11-30 대장이 받은 3D 모형(Sketchfab CC BY)을 위·옆에서 찍은 그림. 만든 사람은 설정 화면 맨 아래
const U3D = import.meta.glob('../../assets/units3d/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const u3d = (k: string): string | undefined => U3D[`../../assets/units3d/${k}.webp`];
/** 3D 모형 그림(없으면 글자 그림) */
const Spr = ({ k, w, e, rot = 0 }: { k: string; w: number; e: string; rot?: number }) => {
  const url = u3d(k);
  return url ? <img className="u3d" src={url} alt="" draggable={false} style={{ width: w, transform: rot ? `rotate(${rot}deg)` : undefined }} /> : <>{e}</>;
};

export interface GameProps {
  lv: number;
  onDone: (score: number) => void;
}
const rnd = (n: number) => Math.floor(Math.random() * n);
const rf = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const pick = <T,>(a: T[]): T => a[rnd(a.length)];

/** 매 프레임 한 번(dt 초). 끝나면 run=false */
function useLoop(step: (dt: number, t: number) => void, run = true) {
  const ref = useRef(step);
  ref.current = step;
  const [, force] = useState(0);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ref.current(dt, (now - t0) / 1000);
      force((n) => (n + 1) % 1e6);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
}
/** 무대 안 좌표(0~100) */
const at = (e: RPE<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
};
function Hud({ items, left, secs }: { items: string[]; left?: number; secs?: number }) {
  return (
    <div className="mg-top">
      <div className="mg-hud">
        {items.map((t, i) => (
          <b key={i}>{t}</b>
        ))}
      </div>
      {left != null && secs != null && (
        <div className="mg-time">
          <i className={left / secs < 0.25 ? 'low' : ''} style={{ width: `${clamp((left / secs) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}
const P = ({ x, y, s = 20, children, o = 1 }: { x: number; y: number; s?: number; children: React.ReactNode; o?: number }) => (
  <span className="mg-at" style={{ left: `${x}%`, top: `${y}%`, fontSize: s, opacity: o }}>
    {children}
  </span>
);

/* ── B1 미사일 요격전 ── */
function Intercept({ lv, onDone }: GameProps) {
  const total = 14 + lv * 5;
  const g = useRef({ list: [] as { id: number; x: number; y: number; vx: number; vy: number; fast: boolean }[], spawned: 0, next: 0.5, shot: 0, hit: 0, boom: [] as { x: number; y: number; t: number }[], done: false, t: 0 });
  useLoop((dt, t) => {
    const s = g.current;
    if (s.done) return;
    s.t = t;
    if (s.spawned < total && t >= s.next) {
      const fast = lv >= 1 && Math.random() < 0.25;
      const x = rf(8, 92);
      const tx = pick([20, 50, 80]);
      const vy = (fast ? 26 : 15) + lv * 3 + rf(0, 4);
      s.list.push({ id: s.spawned++, x, y: -4, vx: ((tx - x) / 88) * vy, vy, fast });
      s.next = t + rf(0.7, 1.5) - lv * 0.15;
    }
    for (const m of s.list) (m.x += m.vx * dt), (m.y += m.vy * dt);
    const landed = s.list.filter((m) => m.y >= 86);
    s.hit += landed.length;
    for (const m of landed) s.boom.push({ x: m.x, y: 86, t: 0.4 });
    s.list = s.list.filter((m) => m.y < 86);
    s.boom = s.boom.filter((b) => (b.t -= dt) > 0);
    if (s.spawned >= total && !s.list.length) {
      s.done = true;
      onDone((s.shot / total) * 100);
    }
  });
  const s = g.current;
  const tap = (e: RPE<HTMLDivElement>) => {
    const p = at(e);
    let best = -1;
    let bd = 11;
    s.list.forEach((m, i) => {
      const d = Math.hypot(m.x - p.x, (m.y - p.y) * 1.3);
      if (d < bd) (bd = d), (best = i);
    });
    s.boom.push({ x: p.x, y: p.y, t: 0.3 });
    if (best >= 0) {
      s.list.splice(best, 1);
      s.shot++;
    }
  };
  return (
    <>
      <Hud items={[`요격 ${s.shot}`, `놓침 ${s.hit}`, `남은 ${total - s.shot - s.hit}발`]} />
      <div className="mg-stage pl-sky" style={{ aspectRatio: '3/4' }} onPointerDown={tap}>
        {[20, 50, 80].map((x) => (
          <P key={x} x={x} y={92} s={26}>🏙️</P>
        ))}
        <P x={6} y={93} s={20}><Spr k="radar" w={30} e="📡" /></P>
        <P x={((s.t * 14) % 150) - 25} y={48} s={20} o={0.85}><Spr k="f2" w={34} e="✈️" rot={90} /></P>
        {s.list.map((m) => (
          <P key={m.id} x={m.x} y={m.y} s={m.fast ? 16 : 22}>{m.fast ? <Spr k="su35" w={30} e="🛸" rot={180} /> : '🚀'}</P>
        ))}
        {s.boom.map((b, i) => (
          <P key={i} x={b.x} y={b.y} s={24} o={b.t * 2.5}>💥</P>
        ))}
        <span className="mg-tip">떨어지는 미사일을 톡 눌러 요격하세요</span>
      </div>
    </>
  );
}

/* ── B2 FPV 드론 돌격 ── */
function Fpv({ lv, onDone }: GameProps) {
  const rows = 12 + lv * 3;
  const g = useRef({ x: 50, y0: 0, hp: 3, passed: 0, list: Array.from({ length: rows }, (_, i) => ({ y: -30 - i * 34, gap: rf(18, 82), w: 30 - lv * 4, hit: false, seen: false })), flash: 0, done: false });
  const speed = 34 + lv * 8;
  useLoop((dt) => {
    const s = g.current;
    if (s.done) return;
    s.flash = Math.max(0, s.flash - dt);
    for (const o of s.list) {
      o.y += speed * dt;
      if (!o.seen && o.y >= 84) {
        o.seen = true;
        if (Math.abs(s.x - o.gap) > o.w / 2) (o.hit = true), s.hp--, (s.flash = 0.3);
        else s.passed++;
      }
    }
    const end = s.list.every((o) => o.seen);
    if (s.hp <= 0 || end) {
      s.done = true;
      onDone(s.hp <= 0 ? (s.passed / rows) * 55 : 55 + s.hp * 15);
    }
  });
  const s = g.current;
  const move = (e: RPE<HTMLDivElement>) => {
    if (e.buttons || e.pointerType === 'touch') s.x = clamp(at(e).x, 6, 94);
  };
  return (
    <>
      <Hud items={[`기체 ${'❤️'.repeat(Math.max(0, s.hp))}`, `통과 ${s.passed}/${rows}`]} />
      <div className={`mg-stage pl-ground${s.flash ? ' pl-flash' : ''}`} style={{ aspectRatio: '3/4' }} onPointerDown={move} onPointerMove={move}>
        {s.list
          .filter((o) => o.y > -6 && o.y < 104)
          .map((o, i) => (
            <span key={i}>
              <i className="pl-wall" style={{ left: 0, width: `${o.gap - o.w / 2}%`, top: `${o.y}%` }} />
              <i className="pl-wall" style={{ left: `${o.gap + o.w / 2}%`, right: 0, top: `${o.y}%` }} />
            </span>
          ))}
        {s.list.every((o) => o.y > 40) && <P x={50} y={10} s={30}>🎯</P>}
        <P x={s.x} y={86} s={26}><Spr k="fpv" w={40} e="🛸" /></P>
        <span className="mg-tip">좌우로 끌어 빈틈으로 지나가세요</span>
      </div>
    </>
  );
}

/* ── B3 잠수함 사냥 ── */
function Sonar({ lv, onDone }: GameProps) {
  const n = 6 + (lv >= 2 ? 1 : 0);
  const [sub, setSub] = useState(() => ({ x: rnd(n), y: rnd(n) }));
  const [pings, setPings] = useState<{ x: number; y: number; d: number }[]>([]);
  const [mode, setMode] = useState<'ping' | 'bomb'>('ping');
  const [bombs, setBombs] = useState<{ x: number; y: number }[]>([]);
  const maxPing = 6 - lv;
  const [over, setOver] = useState(false);
  const tap = (x: number, y: number) => {
    if (over) return;
    if (mode === 'ping') {
      if (pings.length >= maxPing) return;
      const d = Math.abs(sub.x - x) + Math.abs(sub.y - y);
      const np = [...pings, { x, y, d }];
      setPings(np);
      // 보통부터: 핑 세 번마다 잠수함이 한 칸 달아남
      if (lv >= 1 && np.length % 3 === 0) {
        const mv = pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        setSub((s0) => ({ x: clamp(s0.x + mv[0], 0, n - 1), y: clamp(s0.y + mv[1], 0, n - 1) }));
      }
      return;
    }
    const nb = [...bombs, { x, y }];
    setBombs(nb);
    const d = Math.max(Math.abs(sub.x - x), Math.abs(sub.y - y));
    if (d === 0 || nb.length >= 2) {
      setOver(true);
      const sc = d === 0 ? 100 - pings.length * 4 - (nb.length - 1) * 12 : d === 1 ? 45 : 15;
      setTimeout(() => onDone(sc), 900);
    }
  };
  return (
    <>
      <Hud items={[`핑 ${maxPing - pings.length}번`, `폭뢰 ${2 - bombs.length}발`]} />
      <div className="mg-stage pl-sea" style={{ aspectRatio: '1/1' }}>
        <div className="mg-grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` }}>
          {Array.from({ length: n * n }, (_, i) => {
            const x = i % n;
            const y = Math.floor(i / n);
            const p = pings.find((q) => q.x === x && q.y === y);
            const b = bombs.some((q) => q.x === x && q.y === y);
            const here = over && sub.x === x && sub.y === y;
            return (
              <button key={i} className={`mg-cell${p ? ' ping' : ''}${b ? ' fire' : ''}`} onClick={() => tap(x, y)}>
                {here ? '🚢' : b ? '💥' : p ? <b>{p.d}</b> : ''}
              </button>
            );
          })}
        </div>
        <P x={90} y={7} s={20} o={0.9}><Spr k="cargo" w={16} e="🚢" rot={90} /></P>
        {pings.length > 0 && (
          <P x={((pings[pings.length - 1].x + 0.5) / n) * 100} y={((pings[pings.length - 1].y + 0.5) / n) * 100 - 7} s={20}>
            <Spr k="heli" w={30} e="🚁" />
          </P>
        )}
      </div>
      <div className="seg pl-seg">
        <button className={mode === 'ping' ? 'on' : ''} onClick={() => setMode('ping')}>📡 핑(거리 보기)</button>
        <button className={mode === 'bomb' ? 'on' : ''} onClick={() => setMode('bomb')}>💣 폭뢰 떨어뜨리기</button>
      </div>
      <p className="small muted">핑을 쏘면 그 칸에서 잠수함까지 몇 칸(가로+세로)인지 나와요.{lv >= 1 ? ' 핑 세 번마다 잠수함이 한 칸 움직여요.' : ''}</p>
    </>
  );
}

/* ── B9 전선 그리기 ── */
function Front({ lv, onDone }: GameProps) {
  const W = 7;
  const H = 8;
  const map = useMemo(() => {
    const ex = 2 + rnd(3);
    const ey = 2 + rnd(2);
    const enemy = new Set([`${ex},${ey}`, `${ex + (rnd(2) ? 1 : 0)},${ey + 1}`, ...(lv >= 1 ? [`${ex},${ey + 1}`] : [])]);
    const ring = new Set<string>();
    for (const k of enemy) {
      const [x, y] = k.split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const c = `${x + dx},${y + dy}`;
        if (!enemy.has(c) && x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H) ring.add(c);
      }
    }
    const forts = new Set<string>();
    const rk = [...ring];
    for (let i = 0; i < lv; i++) forts.add(rk[rnd(rk.length)]);
    return { enemy, ring, forts, start: `${3},${H - 1}`, budget: ring.size + (H - 1 - ey - 2) + 3 - lv };
  }, [lv]);
  const [path, setPath] = useState<string[]>([map.start]);
  const drawing = useRef(false);
  const add = (c: string | undefined) => {
    if (!c) return;
    setPath((p) => {
      if (p.includes(c) || map.enemy.has(c) || p.length > map.budget) return p;
      const [x, y] = c.split(',').map(Number);
      const [lx, ly] = p[p.length - 1].split(',').map(Number);
      return Math.max(Math.abs(x - lx), Math.abs(y - ly)) === 1 ? [...p, c] : p;
    });
  };
  const over = (e: RPE<HTMLDivElement>) => {
    if (!drawing.current) return;
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    add(el?.dataset.c);
  };
  const covered = [...map.ring].filter((c) => path.includes(c)).length;
  const fortHit = path.filter((c) => map.forts.has(c)).length;
  const score = clamp((covered / map.ring.size) * 100 - fortHit * 12);
  return (
    <>
      <Hud items={[`포위 ${covered}/${map.ring.size}`, `남은 길 ${Math.max(0, map.budget + 1 - path.length)}칸`]} />
      <div className="mg-stage pl-ground" style={{ aspectRatio: `${W}/${H}` }} onPointerDown={(e) => ((drawing.current = true), over(e))} onPointerMove={over} onPointerUp={() => (drawing.current = false)} onPointerLeave={() => (drawing.current = false)}>
        <div className="mg-grid" style={{ gridTemplateColumns: `repeat(${W}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${H}, minmax(0, 1fr))` }}>
          {Array.from({ length: W * H }, (_, i) => {
            const c = `${i % W},${Math.floor(i / W)}`;
            const on = path.includes(c);
            return (
              <div key={i} data-c={c} className={`mg-cell${on ? ' path' : map.ring.has(c) ? ' near' : ''}${map.forts.has(c) ? ' wall' : ''}`}>
                {map.enemy.has(c) ? '🟥' : c === map.start ? '🟦' : map.forts.has(c) ? '🧱' : on ? '·' : ''}
              </div>
            );
          })}
        </div>
      </div>
      <div className="row pl-row">
        <button onClick={() => setPath([map.start])}>↩️ 다시 그리기</button>
        <button className="primary" onClick={() => onDone(score)}>⚔️ 작전 개시 ({Math.round(score)}점)</button>
      </div>
      <p className="small muted">파란 칸에서 손가락으로 길을 그어, 적(빨강) 둘레의 옅은 칸을 되도록 많이 지나가세요.{lv ? ' 🧱 진지를 지나면 점수가 깎여요.' : ''}</p>
    </>
  );
}

/* ── B11 도시 방어 ── */
const FOES = [
  { e: '✈️', n: '공습', by: 0, k: 'su35' },
  { e: '🚜', n: '전차', by: 1, k: undefined as string | undefined },
  { e: '🪖', n: '보병', by: 2, k: undefined as string | undefined },
  { e: '🛸', n: '드론', by: 3, k: 'fpv' },
];
const UNITS = ['🚀 방공', '🎯 대전차', '🔫 기관총', '📡 전파 방해'];
function CityDef({ lv, onDone }: GameProps) {
  const lanes = lv >= 2 ? 4 : 3;
  const waves = 5;
  const secs = 9 - lv * 2;
  const mk = useCallback(() => Array.from({ length: lanes }, () => rnd(lanes)), [lanes]);
  const [w, setW] = useState(0);
  const [foe, setFoe] = useState(mk);
  const [put, setPut] = useState<(number | null)[]>(() => Array(lanes).fill(null));
  const [sel, setSel] = useState<number | null>(null);
  const [ok, setOk] = useState(0);
  const [left, setLeft] = useState(secs);
  const [show, setShow] = useState<boolean[] | null>(null);
  const st = useRef({ put, foe, ok, w });
  st.current = { put, foe, ok, w };
  const settle = useCallback(() => {
    const { put: p, foe: f, ok: o, w: wi } = st.current;
    const res = f.map((x, i) => p[i] === x);
    const no = o + res.filter(Boolean).length;
    setShow(res);
    setOk(no);
    setTimeout(() => {
      if (wi + 1 >= waves) return onDone((no / (waves * lanes)) * 100);
      setW(wi + 1);
      setFoe(mk());
      setPut(Array(lanes).fill(null));
      setShow(null);
      setLeft(secs);
    }, 900);
  }, [lanes, mk, onDone, secs]);
  useEffect(() => {
    if (show) return;
    const id = setInterval(() => setLeft((l) => l - 0.1), 100);
    return () => clearInterval(id);
  }, [show, w]);
  useEffect(() => {
    if (left <= 0 && !show) settle();
  }, [left, show, settle]);
  const place = (lane: number) => {
    if (sel == null || show) return;
    setPut((p) => p.map((u, i) => (i === lane ? sel : u === sel && lv < 1 ? null : u)));
  };
  return (
    <>
      <Hud items={[`물결 ${w + 1}/${waves}`, `막음 ${ok}`]} left={left} secs={secs} />
      <div className="pl-lanes" style={{ gridTemplateColumns: `repeat(${lanes},minmax(0,1fr))` }}>
        {foe.map((f, i) => (
          <button key={i} className={`pl-lane${show ? (show[i] ? ' ok' : ' bad') : ''}`} onClick={() => place(i)}>
            <span className="pl-foe">{lv >= 1 && i === w % lanes && !show ? '❓' : FOES[f].k ? <Spr k={FOES[f].k!} w={34} e={FOES[f].e} rot={180} /> : FOES[f].e}</span>
            <small>{lv >= 1 && i === w % lanes && !show ? '정찰 안 됨' : FOES[f].n}</small>
            <span className="pl-arrow">▼</span>
            <b>{put[i] != null ? UNITS[put[i]!] : '빈 길목'}</b>
            <span>🏙️</span>
          </button>
        ))}
      </div>
      <div className="pl-units">
        {UNITS.slice(0, lanes).map((u, i) => (
          <button key={i} className={sel === i ? 'on' : ''} onClick={() => setSel(i)}>{u}</button>
        ))}
      </div>
      <div className="row pl-row">
        <button className="primary" disabled={!!show} onClick={settle}>🛡️ 이대로 막기</button>
      </div>
      <p className="small muted">부대를 고른 뒤 길목을 누르세요. 공습은 방공, 전차는 대전차, 보병은 기관총{lanes > 3 ? ', 드론은 전파 방해' : ''}로 막아요.</p>
    </>
  );
}

/* ── T1 장애물 코스 ── */
function Obstacle({ lv, onDone }: GameProps) {
  const total = 16 + lv * 4;
  const g = useRef({ list: [] as { x: number; high: boolean; seen: boolean }[], spawned: 0, next: 0.8, act: '' as '' | 'jump' | 'duck', actT: 0, ok: 0, miss: 0, flash: 0, done: false });
  const speed = 55 + lv * 14;
  useLoop((dt, t) => {
    const s = g.current;
    if (s.done) return;
    s.flash = Math.max(0, s.flash - dt);
    if (s.act && (s.actT -= dt) <= 0) s.act = '';
    if (s.spawned < total && t >= s.next) {
      s.list.push({ x: 108, high: Math.random() < 0.45, seen: false });
      s.spawned++;
      s.next = t + rf(0.85, 1.5) - lv * 0.12;
    }
    for (const o of s.list) {
      o.x -= speed * dt;
      if (!o.seen && o.x <= 22) {
        o.seen = true;
        if (s.act === (o.high ? 'duck' : 'jump')) s.ok++;
        else s.miss++, (s.flash = 0.25);
      }
    }
    s.list = s.list.filter((o) => o.x > -8);
    if (s.spawned >= total && !s.list.length) {
      s.done = true;
      onDone((s.ok / total) * 100);
    }
  });
  const s = g.current;
  const act = (a: 'jump' | 'duck') => {
    s.act = a;
    s.actT = 0.5;
  };
  return (
    <>
      <Hud items={[`넘음 ${s.ok}`, `걸림 ${s.miss}`, `남은 ${total - s.ok - s.miss}`]} />
      <div className={`mg-stage pl-track${s.flash ? ' pl-flash' : ''}`} style={{ aspectRatio: '2/1' }}>
        <P x={20} y={s.act === 'jump' ? 42 : s.act === 'duck' ? 76 : 66} s={s.act === 'duck' ? 20 : 30}>🏃</P>
        {s.list.map((o, i) => (
          <P key={i} x={o.x} y={o.high ? 50 : 76} s={24}>{o.high ? '🚧' : '🪵'}</P>
        ))}
        <i className="pl-floor" />
      </div>
      <div className="row pl-row">
        <button className="primary pl-big" onPointerDown={() => act('jump')}>⬆️ 뛰기 (🪵)</button>
        <button className="primary pl-big" onPointerDown={() => act('duck')}>⬇️ 숙이기 (🚧)</button>
      </div>
    </>
  );
}

/* ── T2 낙하산 강하 ── */
function Para({ lv, onDone }: GameProps) {
  const drops = 3;
  const mk = () => ({ x: rf(25, 75), y: 4, wind: rf(-1, 1) * (9 + lv * 5), windT: 2, target: rf(18, 82), steer: 0 });
  const g = useRef({ ...mk(), n: 0, sum: 0, last: -1, wait: 0, done: false });
  useLoop((dt) => {
    const s = g.current;
    if (s.done) return;
    if (s.wait > 0) {
      if ((s.wait -= dt) <= 0) {
        if (s.n >= drops) return (s.done = true), onDone(s.sum / drops);
        Object.assign(s, mk());
      }
      return;
    }
    if ((s.windT -= dt) <= 0) (s.wind = rf(-1, 1) * (9 + lv * 5)), (s.windT = 2);
    s.x = clamp(s.x + (s.wind + s.steer * 22) * dt, 3, 97);
    s.y += (9 + lv * 2) * dt;
    if (s.y >= 88) {
      s.last = clamp(100 - Math.max(0, Math.abs(s.x - s.target) - 3) * 7);
      s.sum += s.last;
      s.n++;
      s.wait = 1;
    }
  });
  const s = g.current;
  const steer = (e: RPE<HTMLDivElement>) => (s.steer = at(e).x < 50 ? -1 : 1);
  return (
    <>
      <Hud items={[`강하 ${Math.min(drops, s.n + (s.wait > 0 ? 0 : 1))}/${drops}`, `바람 ${s.wind < -2 ? '◀' : s.wind > 2 ? '▶' : '·'} ${Math.abs(Math.round(s.wind))}`, s.last >= 0 ? `방금 ${Math.round(s.last)}점` : '']} />
      <div className="mg-stage pl-sky" style={{ aspectRatio: '3/4' }} onPointerDown={steer} onPointerMove={(e) => e.buttons && steer(e)} onPointerUp={() => (s.steer = 0)} onPointerLeave={() => (s.steer = 0)}>
        <i className="pl-zone" style={{ left: `${s.target - 7}%`, width: '14%' }} />
        <P x={s.target} y={93} s={18}>🎯</P>
        {s.y < 40 && <P x={s.x + (s.y - 4) * 2.2} y={6} s={30} o={1 - s.y / 40}><Spr k="c130" w={84} e="✈️" rot={90} /></P>}
        <P x={s.x} y={s.y} s={30}>🪂</P>
        <span className="mg-tip">화면 왼쪽·오른쪽을 누르고 있으면 그쪽으로 가요</span>
      </div>
    </>
  );
}

/* ── T4 저격 ── */
function Sniper({ lv, onDone }: GameProps) {
  const shots = 5;
  const mk = () => ({ tx: rf(25, 75), ty: rf(25, 60), wind: Math.round(rf(-1, 1) * (4 + lv * 2)), dist: 2 + rnd(5 + lv) });
  const g = useRef({ ...mk(), ax: 50, ay: 50, t: 0, n: 0, sum: 0, mark: null as null | { x: number; y: number; sc: number }, done: false });
  useLoop((dt) => {
    g.current.t += dt;
  });
  const s = g.current;
  const sway = { x: Math.sin(s.t * 1.7) * (1.5 + lv), y: Math.cos(s.t * 2.3) * (1.5 + lv) };
  const aim = (e: RPE<HTMLDivElement>) => {
    if (!(e.buttons || e.pointerType === 'touch')) return;
    const p = at(e);
    s.ax = p.x;
    s.ay = p.y;
  };
  const fire = () => {
    if (s.done) return;
    // 바람 1마다 옆으로 2칸, 거리 1(100m)마다 아래로 1.5칸
    const x = s.ax + sway.x + s.wind * 2;
    const y = s.ay + sway.y + s.dist * 1.5;
    const sc = clamp(100 - Math.max(0, Math.hypot(x - s.tx, y - s.ty) - 2) * 9);
    s.sum += sc;
    s.n++;
    s.mark = { x, y, sc };
    if (s.n >= shots) {
      s.done = true;
      setTimeout(() => onDone(s.sum / shots), 800);
    } else Object.assign(s, mk());
  };
  return (
    <>
      <Hud items={[`${Math.min(shots, s.n + 1)}/${shots}발`, `바람 ${s.wind < 0 ? '◀' : s.wind > 0 ? '▶' : '·'} ${Math.abs(s.wind)}`, `거리 ${s.dist * 100}m`, s.mark ? `방금 ${Math.round(s.mark.sc)}점` : '']} />
      <div className="mg-stage pl-range" style={{ aspectRatio: '4/3' }} onPointerDown={aim} onPointerMove={aim}>
        <P x={s.tx} y={s.ty} s={34 - s.dist * 2}>🎯</P>
        {s.mark && <P x={s.mark.x} y={s.mark.y} s={12}>⚫</P>}
        <span className="pl-scope" style={{ left: `${s.ax + sway.x}%`, top: `${s.ay + sway.y}%` }} />
        <span className="mg-tip">바람 1마다 옆으로 2칸, 100m마다 아래로 1.5칸 흘러요. 반대쪽을 겨누세요</span>
      </div>
      <div className="row pl-row">
        <button className="primary pl-big" onClick={fire}>🔫 쏘기</button>
      </div>
    </>
  );
}

/* ── G1 예산 블록 ── */
const SHAPES: number[][][] = [
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [0, 1]],
  [[0, 0], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [3, 0]],
];
const DEPT = ['💰', '🏭', '🚇', '🏥', '🎓', '🛡️'];
function Budget({ lv, onDone }: GameProps) {
  const N = 6;
  const secs = 60 - lv * 12;
  const [grid, setGrid] = useState<(number | null)[]>(() => {
    const g0: (number | null)[] = Array(N * N).fill(null);
    for (let i = 0; i < lv * 2; i++) g0[rnd(N * N)] = -1;
    return g0;
  });
  const [cur, setCur] = useState(() => rnd(SHAPES.length));
  const [nxt, setNxt] = useState(() => rnd(SHAPES.length));
  const [skips, setSkips] = useState(3);
  const [left, setLeft] = useState(secs);
  const [k, setK] = useState(0);
  const free = grid.filter((c) => c !== -1).length;
  const filled = grid.filter((c) => c != null && c >= 0).length;
  const score = clamp((filled / (free * 0.9)) * 100);
  const end = useRef(false);
  const finish = useCallback((sc: number) => {
    if (end.current) return;
    end.current = true;
    onDone(sc);
  }, [onDone]);
  const scoreRef = useRef(score);
  scoreRef.current = score;
  useEffect(() => {
    const id = setInterval(() => setLeft((l) => l - 0.2), 200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (left <= 0) finish(scoreRef.current);
  }, [left, finish]);
  const fits = (g0: (number | null)[], sh: number, x: number, y: number) => SHAPES[sh].every(([dx, dy]) => x + dx < N && y + dy < N && g0[(y + dy) * N + x + dx] == null);
  const put = (x: number, y: number) => {
    if (!fits(grid, cur, x, y)) return;
    const g1 = [...grid];
    for (const [dx, dy] of SHAPES[cur]) g1[(y + dy) * N + x + dx] = k % DEPT.length;
    setGrid(g1);
    setK(k + 1);
    setCur(nxt);
    setNxt(rnd(SHAPES.length));
  };
  const Shape = ({ sh }: { sh: number }) => (
    <span className="pl-shape" style={{ gridTemplateColumns: 'repeat(4,10px)', gridTemplateRows: 'repeat(3,10px)' }}>
      {SHAPES[sh].map(([x, y], i) => (
        <i key={i} style={{ gridColumn: x + 1, gridRow: y + 1 }} />
      ))}
    </span>
  );
  return (
    <>
      <Hud items={[`채움 ${filled}/${free}`, `${Math.round(score)}점`]} left={left} secs={secs} />
      <div className="mg-stage" style={{ aspectRatio: '1/1' }}>
        <div className="mg-grid" style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${N}, minmax(0, 1fr))` }}>
          {grid.map((c, i) => (
            <button key={i} className={`mg-cell${c === -1 ? ' wall' : c != null ? ' path' : fits(grid, cur, i % N, Math.floor(i / N)) ? ' near' : ''}`} onClick={() => put(i % N, Math.floor(i / N))}>
              {c === -1 ? '🔒' : c != null ? DEPT[c] : ''}
            </button>
          ))}
        </div>
      </div>
      <div className="row pl-row pl-next">
        <span>지금 <Shape sh={cur} /></span>
        <span className="muted">다음 <Shape sh={nxt} /></span>
        <button disabled={!skips} onClick={() => (setSkips(skips - 1), setCur(nxt), setNxt(rnd(SHAPES.length)))}>넘기기 {skips}</button>
        <button className="primary" onClick={() => finish(score)}>마치기</button>
      </div>
      <p className="small muted">옅게 빛나는 칸을 누르면 블록의 왼쪽 위가 그 칸에 놓여요. 빈칸 없이 채울수록 점수가 높아요.</p>
    </>
  );
}

/* ── G2 재난 지휘 ── */
const CALLS = [
  { e: '🔥', n: '산불', u: 0 },
  { e: '🌊', n: '홍수', u: 1 },
  { e: '🏚️', n: '붕괴', u: 2 },
];
const CREWS = ['🚁 소방 헬기', '🚤 구조 보트', '🚑 구조대'];
function Disaster({ lv, onDone }: GameProps) {
  const total = 12 + lv * 3;
  const life = 6.5 - lv;
  const g = useRef({ list: [] as { id: number; x: number; y: number; k: number; t: number }[], spawned: 0, next: 0.6, saved: 0, lost: 0, cd: [0, 0, 0], sel: -1, done: false });
  useLoop((dt, t) => {
    const s = g.current;
    if (s.done) return;
    s.cd = s.cd.map((c) => Math.max(0, c - dt));
    if (s.spawned < total && t >= s.next) {
      s.list.push({ id: s.spawned++, x: rf(12, 88), y: rf(14, 84), k: rnd(3), t: life });
      s.next = t + rf(1.4, 2.4) - lv * 0.3;
    }
    for (const c of s.list) c.t -= dt;
    const dead = s.list.filter((c) => c.t <= 0);
    s.lost += dead.length;
    if (dead.some((c) => c.id === s.sel)) s.sel = -1;
    s.list = s.list.filter((c) => c.t > 0);
    if (s.spawned >= total && !s.list.length) {
      s.done = true;
      onDone((s.saved / total) * 100);
    }
  });
  const s = g.current;
  const send = (u: number) => {
    const c = s.list.find((x) => x.id === s.sel);
    if (!c || s.cd[u] > 0) return;
    s.cd[u] = 1.6 + lv * 0.4;
    if (c.k === u) {
      s.saved++;
      s.list = s.list.filter((x) => x !== c);
    } else c.t -= 1.5;
    s.sel = -1;
  };
  return (
    <>
      <Hud items={[`구조 ${s.saved}`, `놓침 ${s.lost}`, `남은 ${total - s.saved - s.lost}`]} />
      <div className="mg-stage pl-ground" style={{ aspectRatio: '4/3' }}>
        {s.list.map((c) => (
          <button key={c.id} className={`pl-call${s.sel === c.id ? ' on' : ''}${c.t < 2 ? ' hot' : ''}`} style={{ left: `${c.x}%`, top: `${c.y}%` }} onPointerDown={() => (s.sel = c.id)}>
            {CALLS[c.k].e}
            <i style={{ width: `${clamp((c.t / life) * 100)}%` }} />
          </button>
        ))}
        <span className="mg-tip">급한 곳을 누르고, 맞는 구조대를 보내세요</span>
      </div>
      <div className="pl-units">
        {CREWS.map((u, i) => (
          <button key={i} disabled={s.cd[i] > 0 || s.sel < 0} onClick={() => send(i)}>
            {i === 0 && u3d('heli') ? <span className="u3d-row"><Spr k="heli" w={26} e="🚁" />{u.slice(u.indexOf(' ') + 1)}</span> : i === 2 ? u : i === 1 && u3d('lcvp') ? <span className="u3d-row"><Spr k="lcvp" w={34} e="🚤" />{u.slice(u.indexOf(' ') + 1)}</span> : u}
            <small>{CALLS[i].e} {CALLS[i].n}{s.cd[i] > 0 ? ` · ${s.cd[i].toFixed(1)}초` : ''}</small>
          </button>
        ))}
      </div>
    </>
  );
}

const GAMES: Record<PlayId, (p: GameProps) => React.ReactNode> = { intercept: Intercept, fpv: Fpv, sonar: Sonar, front: Front, cityDef: CityDef, obstacle: Obstacle, para: Para, sniper: Sniper, budget: Budget, disaster: Disaster };

export function PlayGame({ id, lv, onDone: done0 }: { id: PlayId } & GameProps) {
  // 부모가 다시 그려도 게임이 처음부터 돌지 않게 고정된 onDone, 두 번 부르지 않게 막음
  const ref = useRef(done0);
  ref.current = done0;
  const fired = useRef(false);
  const onDone = useCallback((sc: number) => {
    if (fired.current) return;
    fired.current = true;
    ref.current(clamp(Math.round(sc)));
  }, []);
  const G = GAMES[id];
  return (
    <div className="pl-game">
      <G lv={lv} onDone={onDone} />
    </div>
  );
}
