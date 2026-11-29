// 본부 배경: 살아 있는 우리나라 지도. 땅은 수도 둘레 실제 해안선(homeTerrain.ts).
// - 두 손가락/휠로 확대·축소, 끌어서 이동, 도시를 누르면 가까이 가서 정보 팝업
// - 평소: (11-29 도로·차량·건물 무리 지움, 행정구역 경계선·실제 주요 고속도로·랜드마크만) 구름 그림자, 흐르는 강, 실제 시각에 맞춘 낮·밤과 불빛
// - 전쟁 때만: 공격받는 도시에 연기·불꽃 / 빼앗긴 도시에는 상대 깃발
// 꾸밈 그림: src/assets/field/land-*.png 가 있으면 건물·나무·산을 그 그림으로 그림(명령문 src/assets/field/LAND.md). 도로·강·차량·날씨·전쟁 연출은 그대로 코드로 그림.
import { MapMotionButton, useMapMotion } from './mapMotion';
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type WheelEvent as RWheelEvent } from 'react';
import { CITIES, type City } from '../data/cities';
import { CITY_DEFENSE_MAX } from '../game/balance';
import { FLAG_DEF } from './flag';
import { CITY_LANDMARK, LAND_ART, fieldArt } from './fieldArt';
import type { WorldState } from '../game/world';
import { homeAnnex, homeTerrain } from './homeTerrain';
import worldMapImg from '../assets/world/world-map.webp';
import { WEATHER_ICON, weatherAt } from '../game/weather';
import { landOwners } from '../game/territory';
import { COUNTRY_COLORS } from './WorldMap';
// 바닥 그림(11-23 대장 결정 "코드 실사화"): 이음새 없는 풀·들판·모래·바다 그림을 깔고 햇빛·그림자를 코드로 더함.
// 11-24: 대장이 만든 바닥 그림 4장(home-ground-*, 이음새 없는 항공사진풍)으로 바꿈. 땅·먼 바다·해안 얕은 바다·도시 둘레.
import groundLand from '../assets/field/home-ground-land.webp';
import groundSea from '../assets/field/home-ground-sea.webp';
import groundShallow from '../assets/field/home-ground-shallow.webp';
import groundUrban from '../assets/field/home-ground-urban.webp';
import groundSand from '../assets/city/city-ground-beach.webp';
// 실사 자료(11/24 C2): 나라마다 NASA 야간 불빛·지형 음영 그림 + Natural Earth 실제 도로·철도·강(scripts/gen_homegeo.py)
import HOME_BOUNDS from '../assets/home/bounds.json';
import { GEO } from '../data/realGeo';
import { useHomeGeo } from './homeGeo';
import { geoRect, satUrl, sunMix, useHomeSat } from './homeSat';
export type { HomeGeo } from './homeGeo';

const HOME_IMG = import.meta.glob('../assets/home/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const homeImg = (kind: 'night' | 'relief', id: string): string | null => HOME_IMG[`../assets/home/${kind}-${id}.webp`] ?? null;
/** 그림 범위(경도·위도) → 세계 좌표 사각형 */
function boundsRect(id: string): { x: number; y: number; w: number; h: number } | null {
  const b = (HOME_BOUNDS as Record<string, number[]>)[id];
  if (!b) return null;
  const [lon0, lat0, lon1, lat1] = b;
  const l = lon0 < GEO.L0 ? lon0 + 360 : lon0;
  return { x: (l - GEO.L0) * GEO.PX, y: (GEO.B1 - lat1) * GEO.PX, w: (lon1 - lon0) * GEO.PX, h: (lat1 - lat0) * GEO.PX };
}
const W = 390;
const H = 640;
const MAX_K = 3.5;

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export type DayMode = '자동' | '낮' | '밤';
/** 실제 시각(이 기기)으로 낮·밤: 0 = 한낮, 1 = 한밤 */
export function nightLevel(mode: DayMode, d = new Date()): number {
  if (mode === '낮') return 0;
  if (mode === '밤') return 1;
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 7 && h < 17) return 0;
  if (h >= 20 || h < 5) return 1;
  if (h >= 17) return (h - 17) / 3; // 저녁노을
  return 1 - (h - 5) / 2; // 새벽
}

export type CityStatus = '평화' | '전시' | '공격받음' | '점령당함';
export function cityStatus(c: City, world: WorldState, me: string, atWar: boolean): CityStatus {
  if (world.owner[c.id] !== me) return '점령당함';
  if (world.defense[c.id] < CITY_DEFENSE_MAX - 2) return '공격받음';
  return atWar ? '전시' : '평화';
}

interface View {
  k: number;
  x: number;
  y: number;
}
const clampView = (v: View): View => {
  const k = Math.max(1, Math.min(MAX_K, v.k));
  return { k, x: Math.min(0, Math.max(W - W * k, v.x)), y: Math.min(0, Math.max(H - H * k, v.y)) };
};

export function HomeLand(props: {
  countryId: string;
  world: WorldState;
  atWar: boolean;
  dayMode: DayMode;
  onDayMode: (m: DayMode) => void;
  onCity: (id: string) => void;
  focus?: string | null;
  /** 도시 크기(0~1): 인구·건물 단계가 클수록 불빛이 넓고 밝음 */
  cityGrowth?: Record<string, number>;
  /** 도시 위 표시: 특구·대형 사업 공사(🏗️) 아이콘 */
  cityTags?: Record<string, string>;
  /** 11/28 개편: 도시 위 경보(붉은 원 + 글). 누르면 onAlert */
  alerts?: Record<string, string>;
  onAlert?: (cityId: string) => void;
  /** 11-29 점령도시 보기: 보는 사람(내 나라). countryId 는 점령한 나라 */
  viewer?: string;
}) {
  const { countryId, world, atWar, dayMode, onDayMode, onCity, focus, cityGrowth, cityTags, alerts, onAlert, viewer } = props;
  /** 점령도시 보기(남의 나라 지도에서 내가 가진 도시·땅을 내 색으로) */
  const occView = !!viewer && viewer !== countryId;
  const geo = useHomeGeo(countryId);
  // 11-25 실제 위성 바탕·정밀 해안선·바다 깊이·해 방향 그림자(없으면 예전 그림 바닥)
  const sat = useHomeSat(countryId);
  // 11-29 대장 요청: 도시를 모두 정복한 이웃 나라(예: 북한)는 본부 지도에서 우리 땅으로 합쳐 그림(나라 경계 없이 시·도 경계만, 화면도 그만큼 넓게)
  const capC = CITIES.find((c) => c.home === countryId && c.capital);
  const mergedIds = occView
    ? []
    : [...new Set(CITIES.filter((c) => c.home !== countryId && world.owner[c.id] === countryId).map((c) => c.home))]
        .filter((k) => CITIES.every((c) => c.home !== k || world.owner[c.id] === countryId))
        // 바로 옆 나라만(그 나라 수도가 우리 수도에서 10도 안)
        .filter((k) => {
          const kc = CITIES.find((c) => c.home === k && c.capital);
          return !!capC && !!kc && Math.hypot(kc.x - capC.x, kc.y - capC.y) < 60;
        })
        .sort();
  const vw = homeTerrain(countryId, mergedIds).view;
  const worldT = `translate(${(-vw.tx * vw.s).toFixed(2)},${(-vw.ty * vw.s).toFixed(2)}) scale(${vw.s.toFixed(4)})`;
  const imgRect = boundsRect(countryId);
  const nightImg = homeImg('night', countryId);
  const reliefImg = homeImg('relief', countryId);
  const r = rng(hash(countryId));
  // 땅 = 수도 둘레 실제 해안선(homeTerrain.ts)
  const terrain = homeTerrain(countryId, mergedIds);
  // 정밀 해안선(세계 좌표) → 본부 좌표. 없으면 예전 해안선
  const coastH = useMemo(
    () =>
      sat?.coast
        ? sat.coast.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_m, a, b) => `${((+a - vw.tx) * vw.s).toFixed(1)},${((+b - vw.ty) * vw.s).toFixed(1)}`)
        : null,
    [sat, vw.tx, vw.ty, vw.s],
  );
  const land = coastH ?? terrain.land;
  const flag = FLAG_DEF[countryId];
  const mine = flag?.color ?? '#3b82f6';
  // 본부 지도 = 우리나라 전체(11/24 대장 결정 2안). 내 도시 모두 실제 위치, 수도가 맨 앞
  const merged = mergedIds.map((k) => homeAnnex(countryId, k, mergedIds));
  const allPos: Record<string, [number, number]> = Object.assign({}, terrain.cityPos, ...merged.map((a) => a.cityPos));
  const allProvs = [...terrain.provs, ...merged.flatMap((a) => a.provs)];
  const allInner = [terrain.inner, ...merged.map((a) => a.inner)].join('');
  const homeCities = [
    ...CITIES.filter((c) => c.home === countryId).sort((a, b) => Number(b.capital) - Number(a.capital)),
    ...CITIES.filter((c) => c.home !== countryId && merged.some((a) => a.cityPos[c.id])).map((c) => ({ ...c, capital: false })),
  ];
  const pos = (i: number): [number, number] => allPos[homeCities[i].id];
  const CAP: [number, number] = pos(0);
  /** 도시 크기(건물 무리 배율): 수도 0.5, 다른 도시 0.34 */
  const citySc = (i: number) => (homeCities[i].capital ? 0.5 : 0.34);
  // 11-25 산·숲 그림은 지웠지만, 뒤 도시 배치가 그대로이도록 같은 수만큼 난수를 씀
  for (let k = 0; k < 190; k++) r();
  const riverY = 260 + r() * 120;
  // 11-29 대장 요청: 도시 건물 무리·가짜 도로(수도에서 뻗는 길)·차량은 지움. 실제 주요 고속도로와 행정구역 경계선만
  // 랜드마크 그림(있을 때만). 공용 수도 랜드마크는 내 나라 본부에서만
  const art = { landmark: occView ? null : fieldArt(LAND_ART.landmark) };
  const lands = landOwners(world);
  const status = homeCities.map((c): CityStatus => (occView && world.owner[c.id] === viewer ? '평화' : cityStatus(c, world, countryId, atWar)));
  const [moving] = useMapMotion();
  const [night, setNight] = useState(() => nightLevel(dayMode));
  useEffect(() => {
    setNight(nightLevel(dayMode));
    const t = setInterval(() => setNight(nightLevel(dayMode)), 60_000);
    return () => clearInterval(t);
  }, [dayMode]);

  // ── 확대·축소·이동 ──
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ k: 1, x: 0, y: 0 });
  const [smooth, setSmooth] = useState(false);
  const [dive, setDive] = useState(false);
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const toSvg = (cx: number, cy: number) => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (!svg || !m) return { x: cx, y: cy };
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const zoomAt = (px: number, py: number, f: number, v: View) => {
    const k = Math.max(1, Math.min(MAX_K, v.k * f));
    const s = k / v.k;
    return clampView({ k, x: px - (px - v.x) * s, y: py - (py - v.y) * s });
  };
  const flyTo = (x: number, y: number, k: number) => {
    setSmooth(true);
    setView(clampView({ k, x: W / 2 - x * k, y: H * 0.45 - y * k }));
    setTimeout(() => setSmooth(false), 520);
  };
  useEffect(() => {
    if (!focus) return;
    const i = homeCities.findIndex((c) => c.id === focus);
    if (i >= 0) flyTo(pos(i)[0], pos(i)[1], 2.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const onDown = (e: RPointerEvent) => {
    pts.current.set(e.pointerId, toSvg(e.clientX, e.clientY));
    if (pts.current.size === 1) moved.current = 0;
  };
  const onMove = (e: RPointerEvent) => {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    const cur = toSvg(e.clientX, e.clientY);
    if (pts.current.size === 1) {
      moved.current += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
      // 끄는 중일 때만 잡음(그냥 누르면 도시 클릭이 그대로 감)
      if (moved.current > 8 && !(e.currentTarget as Element).hasPointerCapture?.(e.pointerId)) (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      setView((v) => clampView({ ...v, x: v.x + (cur.x - prev.x), y: v.y + (cur.y - prev.y) }));
    } else if (pts.current.size === 2) {
      const [a, b] = [...pts.current.entries()];
      const other = a[0] === e.pointerId ? b[1] : a[1];
      const d0 = Math.hypot(prev.x - other.x, prev.y - other.y);
      const d1 = Math.hypot(cur.x - other.x, cur.y - other.y);
      moved.current += 99;
      if (d0 > 4) setView((v) => zoomAt((cur.x + other.x) / 2, (cur.y + other.y) / 2, d1 / d0, v));
    }
    pts.current.set(e.pointerId, cur);
  };
  const onUp = (e: RPointerEvent) => {
    pts.current.delete(e.pointerId);
  };
  const onWheel = (e: RWheelEvent) => {
    const p = toSvg(e.clientX, e.clientY);
    setView((v) => zoomAt(p.x, p.y, e.deltaY < 0 ? 1.15 : 1 / 1.15, v));
  };
  const tapCity = (id: string, x: number, y: number) => {
    if (moved.current > 8) return;
    // 11-27 본부 2: 도시로 빨려 들어가기 — 깊이 당겨 들어간 뒤 도시 창을 엶
    setSmooth(true);
    setDive(true);
    const k = 9;
    setView({ k, x: W / 2 - x * k, y: H * 0.45 - y * k });
    window.setTimeout(() => onCity(id), 430);
    window.setTimeout(() => {
      setDive(false);
      setView(clampView({ k: 2.4, x: W / 2 - x * 2.4, y: H * 0.45 - y * 2.4 }));
      window.setTimeout(() => setSmooth(false), 520);
    }, 650);
  };

  // 11-29 대장 요청: 확대해도 도시 이름·점·깃발·랜드마크는 화면 기준 크기 그대로(확대 배율만큼 거꾸로 줄임)
  const inv = 1 / view.k;
  const fix = (x: number, y: number) => (inv === 1 ? undefined : `translate(${x},${y}) scale(${inv.toFixed(4)}) translate(${-x},${-y})`);
  // 도시 이름이 화면에서 겹치면 작은 도시 이름은 숨김(점은 남김, 확대하면 다시 보임). 수도·큰 도시 먼저
  const hideName = new Set<string>();
  const cityRects: Array<[number, number, number, number]> = [];
  {
    const placed = cityRects;
    const order = homeCities.map((c, i) => ({ c, i })).sort((a, b) => Number(b.c.capital) - Number(a.c.capital) || a.i - b.i);
    for (const { c, i } of order) {
      const [x, y] = pos(i);
      const sx = x * view.k + view.x;
      const sy = y * view.k + view.y + (c.capital ? 16 : terrain.far.includes(c.id) ? 13 : 9);
      const w = (c.name.length + (c.capital ? 1 : 0)) * (c.capital ? 11.5 : 9.6) + 4;
      const r: [number, number, number, number] = [sx - w / 2, sy - 7, sx + w / 2, sy + 6];
      if (!c.capital && placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) hideName.add(c.id);
      else placed.push(r);
    }
  }
  // 도 이름: 본부는 넓은 도만(도시 자리와 가까우면 뺌), 점령도시 보기는 모든 지역(점령한 곳·남은 곳). 화면에서 서로 겹치면 작은 도부터 뺌
  const provLabels: Array<(typeof allProvs)[number] & { mine: boolean }> = [];
  {
    const placed: Array<[number, number, number, number]> = [...cityRects];
    const cand = allProvs
      .filter((p) => {
        const sx = p.x * view.k + view.x;
        const sy = p.y * view.k + view.y;
        if (sx < 0 || sx > W || sy < 0 || sy > H) return false;
        if (occView) return p.a * view.k * view.k > 120;
        return p.a > 700 && !Object.values(allPos).some(([cx, cy]) => Math.hypot(cx - p.x, cy - p.y) < 30) && !terrain.marks.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 24);
      })
      .sort((a, b) => b.a - a.a);
    for (const p of cand) {
      const sx = p.x * view.k + view.x;
      const sy = p.y * view.k + view.y;
      const w = p.name.length * 9 + 4;
      const r: [number, number, number, number] = [sx - w / 2, sy - 8, sx + w / 2, sy + 3];
      if (placed.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
      placed.push(r);
      provLabels.push({ ...p, mine: occView && lands[p.id] === viewer });
    }
  }
  const nightOn = night > 0.05;
  // 위성 사진: 확대 1배는 한 장, 1.5배 넘게 확대하면 화면에 보이는 고해상 조각만 더 불러옴
  const satRect = sat ? geoRect(sat.b) : null;
  const reliefRect = sat?.rb ? geoRect(sat.rb) : null;
  const satTiles =
    sat && satRect && view.k >= 1.5
      ? sat.tiles.filter(([tx, ty]) => {
          const wx0 = satRect.x + ((tx * sat.tile) / sat.w1) * satRect.w;
          const wy0 = satRect.y + ((ty * sat.tile) / sat.h1) * satRect.h;
          const wx1 = satRect.x + (Math.min(sat.w1, (tx + 1) * sat.tile) / sat.w1) * satRect.w;
          const wy1 = satRect.y + (Math.min(sat.h1, (ty + 1) * sat.tile) / sat.h1) * satRect.h;
          const sx0 = (wx0 - vw.tx) * vw.s * view.k + view.x;
          const sx1 = (wx1 - vw.tx) * vw.s * view.k + view.x;
          const sy0 = (wy0 - vw.ty) * vw.s * view.k + view.y;
          const sy1 = (wy1 - vw.ty) * vw.s * view.k + view.y;
          return sx1 > -40 && sx0 < W + 40 && sy1 > -40 && sy0 < H + 40;
        })
      : [];
  // 해 방향 그림자: 실제 시각(낮 고정이면 한낮), 밤에는 사라짐
  // 11-27 날씨: 실제 시각 기준(3시간마다 바뀜). night 가 1분마다 갱신되므로 함께 갱신됨
  const wx = weatherAt(countryId, new Date());
  const sm = sunMix();
  const sun = dayMode === '낮' && sm.am + sm.noon + sm.pm === 0 ? { am: 0, noon: 1, pm: 0 } : sm;
  return (
    <div className="homeland-wrap">
      <svg
        ref={svgRef}
        className="homeland"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid slice"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <defs>
          <pattern id="g-grass" patternUnits="userSpaceOnUse" width="240" height="240"><image href={groundLand} width="240" height="240" /></pattern>
          <pattern id="g-sea" patternUnits="userSpaceOnUse" width="240" height="240"><image href={groundSea} width="240" height="240" /></pattern>
          <pattern id="g-shoal" patternUnits="userSpaceOnUse" width="160" height="160"><image href={groundShallow} width="160" height="160" /></pattern>
          <pattern id="g-urban" patternUnits="userSpaceOnUse" width="120" height="120"><image href={groundUrban} width="120" height="120" /></pattern>
          <radialGradient id="g-urban-fade">
            <stop offset="55%" stopColor="#fff" stopOpacity="1" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="g-urban-mask" maskContentUnits="objectBoundingBox">
            <rect width="1" height="1" fill="url(#g-urban-fade)" />
          </mask>
          <pattern id="g-sand" patternUnits="userSpaceOnUse" width="60" height="60"><image href={groundSand} width="60" height="60" /></pattern>
          {/* 햇빛: 왼쪽 위가 밝고 가장자리는 살짝 어둡게 */}
          <radialGradient id="g-sun" cx="20%" cy="10%" r="95%">
            <stop offset="0%" stopColor="#fff6d8" stopOpacity="0.3" />
            <stop offset="55%" stopColor="#fff6d8" stopOpacity="0" />
            <stop offset="100%" stopColor="#0b1d33" stopOpacity="0.35" />
          </radialGradient>
          <radialGradient id="g-shallow" cx="50%" cy="50%" r="50%">
            <stop offset="70%" stopColor="#3fb6c9" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#3fb6c9" stopOpacity="0" />
          </radialGradient>
          {/* 땅 높낮이 얼룩 */}
          <filter id="g-relief" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="7" />
            <feColorMatrix type="matrix" values="0 0 0 0 .2  0 0 0 0 .25  0 0 0 0 .1  0 0 0 .9 -.3" />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
          <filter id="plane-shadow" x="-50%" y="-50%" width="220%" height="220%">
            <feDropShadow dx="5" dy="9" stdDeviation="1.6" floodColor="#0b1a10" floodOpacity="0.35" />
          </filter>
          {/* 11-25 흐르는 물결(바다 그림을 두 겹으로 반대로 천천히 움직임) */}
          <pattern id="g-ripple1" patternUnits="userSpaceOnUse" width="200" height="200">
            <image href={groundSea} width="200" height="200" />
            {moving && <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="200 100" dur="60s" repeatCount="indefinite" />}
          </pattern>
          <pattern id="g-ripple2" patternUnits="userSpaceOnUse" width="140" height="140" patternTransform="rotate(30)">
            <image href={groundSea} width="140" height="140" />
            {moving && <animateTransform attributeName="patternTransform" type="translate" from="140 0" to="0 70" dur="45s" repeatCount="indefinite" additive="sum" />}
          </pattern>
          <filter id="g-soft2">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <filter id="g-soft">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <radialGradient id="glow">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="cloud">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="smoke">
            <stop offset="0%" stopColor="#1f2937" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#374151" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`home-land-${countryId}`}>
            <path d={land} />
          </clipPath>
        </defs>
        <g style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformOrigin: '0 0', transition: smooth ? 'transform .5s ease' : 'none' }}>
          {/* 바다 */}
          <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#g-sea)" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} className="wave" d={`M${-20 + (i % 3) * 40},${30 + i * 52} q20,-6 40,0 t40,0`} fill="none" stroke="#ffffff22" strokeWidth="2" style={{ animationDelay: `${-i * 0.7}s` }} />
          ))}
          {sat && satRect ? (
            <>
              {/* 11-29 이웃 나라를 합쳐 넓게 볼 때: 위성 사진 범위 밖은 세계지도 바탕(경도 -15~330, 위도 80~-56)으로 메움 */}
              {merged.length > 0 && (
                <g transform={worldT} pointerEvents="none">
                  <image href={worldMapImg} x={0} y={0} width={345 * 6} height={136 * 6} preserveAspectRatio="none" />
                </g>
              )}
              {/* 11-25 실제 바다 깊이 색(얕은 청록 → 깊은 남색) + 흐르는 물결 */}
              {reliefRect && (
                <g transform={worldT} pointerEvents="none">
                  <image href={satUrl(`${countryId}-depth.webp`)} x={reliefRect.x} y={reliefRect.y} width={reliefRect.w} height={reliefRect.h} preserveAspectRatio="none" />
                </g>
              )}
              <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#g-ripple1)" opacity="0.22" style={{ mixBlendMode: 'soft-light' }} pointerEvents="none" />
              <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="url(#g-ripple2)" opacity="0.16" style={{ mixBlendMode: 'screen' }} pointerEvents="none" />
              {/* 해안 얕은 물빛(선 없이 번짐) */}
              <path d={land} fill="none" stroke="#7fe3e0" strokeOpacity="0.22" strokeWidth="9" strokeLinejoin="round" filter="url(#g-soft2)" pointerEvents="none" />
              <path d={land} fill="#7d8a5a" pointerEvents="none" />
              {/* 실제 위성 사진(1배 한 장 + 확대 조각) */}
              <g transform={worldT} pointerEvents="none">
                <image href={satUrl(`${countryId}-0.webp`)} x={satRect.x} y={satRect.y} width={satRect.w} height={satRect.h} preserveAspectRatio="none" />
                {satTiles.map(([tx, ty]) => {
                  const x = satRect.x + ((tx * sat.tile) / sat.w1) * satRect.w;
                  const y = satRect.y + ((ty * sat.tile) / sat.h1) * satRect.h;
                  const w = (Math.min(sat.tile, sat.w1 - tx * sat.tile) / sat.w1) * satRect.w;
                  const h = (Math.min(sat.tile, sat.h1 - ty * sat.tile) / sat.h1) * satRect.h;
                  // 조각 사이 실금 방지: 아주 조금 겹침
                  const e = (0.6 / sat.tile) * (satRect.w / sat.w1) * sat.tile;
                  return <image key={`${tx}-${ty}`} href={satUrl(`${countryId}/1-${tx}-${ty}.webp`)} x={x} y={y} width={w + e} height={h + e} preserveAspectRatio="none" />;
                })}
                {/* 해 방향 산 그림자(아침 동쪽 해 → 저녁 서쪽 해) */}
                {reliefRect &&
                  (['am', 'noon', 'pm'] as const).map((k) =>
                    sun[k] * (1 - night) > 0.02 ? (
                      <image key={k} href={satUrl(`${countryId}-sh-${k}.webp`)} x={reliefRect.x} y={reliefRect.y} width={reliefRect.w} height={reliefRect.h} preserveAspectRatio="none" opacity={(sun[k] * (1 - night) * 0.42).toFixed(2)} />
                    ) : null,
                  )}
              </g>
            </>
          ) : (
            <>
          {/* 땅 층(나중에 제작 이미지로 바꿀 자리) */}
          {/* 얕은 바다 띠 → 모래 해안 → 풀밭 + 들판 + 높낮이 얼룩 + 파도 거품 */}
          <path d={land} fill="none" stroke="url(#g-shoal)" strokeWidth="40" strokeLinejoin="round" />
          <path d={land} fill="url(#g-shallow)" stroke="#5fd0dc" strokeWidth="34" strokeOpacity="0.15" filter="url(#g-soft)" />
          <path d={land} fill="url(#g-sand)" stroke="url(#g-sand)" strokeWidth="12" />
          <path d={land} fill="url(#g-grass)" />
          {reliefImg && imgRect ? (
            <g clipPath={`url(#home-land-${countryId})`} pointerEvents="none">
              <path d={land} fill="#000" filter="url(#g-relief)" opacity="0.12" />
              <g transform={worldT}>
                <image href={reliefImg} x={imgRect.x} y={imgRect.y} width={imgRect.w} height={imgRect.h} preserveAspectRatio="none" opacity="0.95" />
              </g>
            </g>
          ) : (
            <path d={land} fill="#000" filter="url(#g-relief)" opacity="0.3" />
          )}
            </>
          )}
          {/* 빼앗긴 도: 점령한 나라 색(11-29 대장 요청: 빗금 없앰) */}
          {terrain.provs
            .filter((p) => (lands[p.id] ?? countryId) !== countryId)
            .map((p) => (
              <path key={p.id} d={p.d} fill={COUNTRY_COLORS[lands[p.id]] ?? '#ef4444'} fillOpacity={occView && lands[p.id] === viewer ? 0.38 : 0.45} pointerEvents="none" />
            ))}
          {/* 11-25 대장 요청: 나라·도 윤곽선(흰 점선) 없앰 */}
          {geo ? (
            <g clipPath={`url(#home-land-${countryId})`} pointerEvents="none">
              <g transform={worldT}>
                {/* 실제 강 */}
                <path d={geo.river} fill="none" stroke="#2b7fa3" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <path className="river-flow" d={geo.river} fill="none" stroke="#e0f2fe" strokeWidth="0.9" strokeDasharray="3 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                {/* 11-29 대장 요청: 국도·철도는 빼고 주요 고속도로만 */}
                <path d={geo.road} fill="none" stroke="#3a3d42" strokeOpacity="0.55" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <path d={geo.road} fill="none" stroke="#f3c969" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </g>
            </g>
          ) : (
            <g clipPath={`url(#home-land-${countryId})`}>
              <path d={`M120,${riverY} C190,${riverY - 40} 240,${riverY + 60} 400,${riverY + 10}`} fill="none" stroke="#2b7fa3" strokeWidth="4" strokeLinecap="round" />
              <path className="river-flow" d={`M120,${riverY} C190,${riverY - 40} 240,${riverY + 60} 400,${riverY + 10}`} fill="none" stroke="#e0f2fe" strokeWidth="1.4" strokeDasharray="3 9" strokeLinecap="round" />
            </g>
          )}
          {/* 11-25 대장 요청: 나무·산 그림 지움(위성 사진이 실제 숲·산을 보여 줌) */}
          {/* 밤: 땅과 바다를 어둡게(불빛·차량은 그 위) */}
          <rect x={-W} y={-H} width={W * 3} height={H * 3} fill="#0b1638" opacity={night * (nightImg ? 0.72 : 0.55)} pointerEvents="none" />
          {/* 밤: 실제 야간 위성 불빛(NASA) + 고속도로 가로등 */}
          {nightOn && geo && geo.dots[0] ? (
            <g pointerEvents="none" opacity={night} transform={worldT}>
              <path d={geo.road} fill="none" stroke="#ffb54a" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <path d={geo.dots[0]} stroke="#ffcf7a" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={geo.dots[1]} stroke="#ffd98f" strokeOpacity="0.85" strokeWidth="1.7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={geo.dots[2]} stroke="#fff3d1" strokeWidth="2.1" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={geo.dots[2]} stroke="#ffb347" strokeOpacity="0.18" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          ) : nightOn && nightImg && imgRect && (
            <g pointerEvents="none" opacity={night}>
              <image href={nightImg} transform={worldT} x={imgRect.x} y={imgRect.y} width={imgRect.w} height={imgRect.h} preserveAspectRatio="none" filter="url(#g-soft)" opacity="0.8" style={{ mixBlendMode: 'screen' }} />
              <g transform={worldT}>
                <image href={nightImg} x={imgRect.x} y={imgRect.y} width={imgRect.w} height={imgRect.h} preserveAspectRatio="none" />
                {geo && <path d={geo.road} fill="none" stroke="#ffb54a" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
              </g>
            </g>
          )}

          {/* 11-29 대장 요청: 행정구역(시·도) 경계선 + 이름(도시 이름과 겹치면 뺌) */}
          {allInner && (
            <g pointerEvents="none" clipPath={`url(#home-land-${countryId})`}>
              <path d={allInner} fill="none" stroke="#0b1220" strokeOpacity="0.45" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              <path d={allInner} fill="none" stroke="#e6eef6" strokeOpacity="0.78" strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </g>
          )}
          {provLabels.map((p) => (
            <text key={p.id} x={p.x} y={p.y} transform={fix(p.x, p.y)} textAnchor="middle" className={p.mine ? 'homeland-prov mine' : 'homeland-prov'} pointerEvents="none">
              {p.name}
            </text>
          ))}
          {/* 도시: 랜드마크(없으면 점) · 밤 불빛 */}
          {homeCities.map((c, i) => {
            const [x, y] = pos(i);
            const st = status[i];
            if (terrain.far.includes(c.id)) {
              // 먼 도시: 화면 가장자리 표지판(누르면 도시 정보)
              const [qx, qy] = CAP;
              const ang = (Math.atan2(y - qy, x - qx) * 180) / Math.PI;
              return (
                <g key={c.id} className="city" transform={fix(x, y)} onClick={() => tapCity(c.id, x, y)}>
                  <g transform={`translate(${x},${y}) rotate(${ang})`}>
                    <path d="M4,-6 L14,0 L4,6Z" fill="#f8fafc" stroke="#3b4855" strokeWidth="1" />
                  </g>
                  <circle cx={x} cy={y} r="5" fill={st === '점령당함' ? '#ef4444' : mine} stroke="#f8fafc" strokeWidth="1.4" />
                  {!hideName.has(c.id) && <text x={x} y={y + 16} textAnchor="middle" className="homeland-city small">
                    {c.name}
                    {st === '공격받음' ? ' 🔥' : st === '점령당함' && !occView ? ' (빼앗김)' : ''}
                  </text>}
                  <circle cx={x} cy={y} r="16" fill="transparent" />
                </g>
              );
            }
            // 도시별 랜드마크 그림(있으면), 수도는 없으면 공용 랜드마크. 없으면 도시 점(주인 나라 색)
            const lm = (CITY_LANDMARK[c.name] && fieldArt(CITY_LANDMARK[c.name])) || (c.capital ? art.landmark : null);
            const own = world.owner[c.id] ?? c.home;
            const occMine = occView && own === viewer;
            const dotCol = COUNTRY_COLORS[own] ?? FLAG_DEF[own]?.color ?? '#ef4444';
            return (
              <g key={c.id} className="city" transform={fix(x, y)} onClick={() => tapCity(c.id, x, y)}>
                <g transform={`translate(${x},${y}) scale(${citySc(i)}) translate(${-x},${-y})`}>
                {lm && <image href={lm} x={x - (c.capital ? 32 : 42)} y={y - (c.capital ? 66 : 92)} width={c.capital ? 64 : 84} height={c.capital ? 64 : 84} />}
                {nightOn && st !== '공격받음' && st !== '점령당함' && (
                  <circle cx={x} cy={y - 4} r={(c.capital ? 110 : 24) * (0.7 + 0.8 * (cityGrowth?.[c.id] ?? 0.4))} fill="url(#glow)" opacity={night * (0.45 + 0.5 * (cityGrowth?.[c.id] ?? 0.4))} />
                )}
                {/* 전쟁: 공격받거나 빼앗긴 도시는 불이 꺼짐(등화관제) */}
                {nightOn && (st === '공격받음' || st === '점령당함') && <circle cx={x} cy={y} r={c.capital ? 120 : 40} fill="#020617" opacity={night * 0.55} />}
                {st === '점령당함' || occMine ? (
                  <g transform={`translate(${x + 8},${y - 34})`}>
                    <line x1="0" y1="0" x2="0" y2="26" stroke="#e5e7eb" strokeWidth="1.2" />
                    <g className="flag-wave">
                      {(FLAG_DEF[world.owner[c.id]]?.bands ?? ['#ef4444']).map((col, k, arr) => (
                        <rect key={k} x="0.6" y={(12 / arr.length) * k} width="17" height={12 / arr.length + 0.1} fill={col} />
                      ))}
                    </g>
                  </g>
                ) : (
                  c.capital && (
                    <g transform={`translate(${x + 10},${y - 32})`}>
                      <line x1="0" y1="0" x2="0" y2="22" stroke="#e5e7eb" strokeWidth="1" />
                      <rect className="flag-wave" x="0.5" y="0" width="13" height="8" fill={mine} stroke="#0b1220" strokeWidth="0.4" />
                    </g>
                  )
                )}
                {(st === '공격받음' || st === '점령당함') && (
                  <g>
                    {[0, 1, 2, 3].map((k) => (
                      <circle key={k} className="smoke" cx={x - 6 + k * 5} cy={y - 12} r="10" fill="url(#smoke)" style={{ animationDelay: `${-k * 0.8}s` }} />
                    ))}
                    <circle className="fire" cx={x - 3} cy={y - 6} r="3.4" fill="#f97316" />
                    <circle className="fire" cx={x + 4} cy={y - 4} r="2.4" fill="#facc15" style={{ animationDelay: '-.3s' }} />
                  </g>
                )}
                </g>
                {/* 랜드마크가 없는 도시: 점(점령도시 보기에서 내 도시는 내 나라 색) */}
                {(!lm || occView) && <circle cx={x} cy={y} r={c.capital ? 4.4 : 3.4} fill={dotCol} stroke={occMine ? '#fff' : '#0b1220'} strokeWidth={occMine ? 1.6 : 1} />}
                {cityTags?.[c.id] && (
                  <text x={x} y={y - (c.capital ? 44 : 22)} textAnchor="middle" className="homeland-city small homeland-tag">
                    {cityTags[c.id]}
                  </text>
                )}
                {alerts?.[c.id] && (
                  <g
                    className="hl-alert"
                    transform={`translate(${x},${y - (c.capital ? 56 : 34)})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAlert?.(c.id);
                    }}
                  >
                    <circle r="15" className="hl-alert-ring gx-pulse" />
                    <circle r="11" fill="rgba(70,10,10,.85)" stroke="#ff5d5d" strokeWidth="1.6" />
                    <text y="4.5" textAnchor="middle" fontSize="12" fill="#fff">⚠</text>
                    <g transform="translate(0,22)">
                      <rect x={-alerts[c.id].length * 5.4 - 6} y="-8" width={alerts[c.id].length * 10.8 + 12} height="15" rx="7.5" fill="rgba(40,8,8,.88)" stroke="#ff5d5d" strokeWidth="0.8" />
                      <text y="3.4" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#ff8a8a">{alerts[c.id]}</text>
                    </g>
                  </g>
                )}
                {!hideName.has(c.id) && <text x={x} y={y + (c.capital ? 20 : 12)} textAnchor="middle" className={c.capital ? 'homeland-city' : 'homeland-city small'}>
                  {c.capital ? '★ ' : ''}
                  {c.name}
                  {st === '공격받음' ? ' 🔥' : st === '점령당함' && !occView ? ' (빼앗김)' : ''}
                </text>}
                <circle cx={x} cy={y - 4} r={c.capital ? 22 : 14} fill="transparent" />
              </g>
            );
          })}

          {/* 표기만 하는 지명(여수 등): 도시 기능 없음 */}
          {terrain.marks.map((m) => (
            <g key={m.name} pointerEvents="none" transform={fix(m.x, m.y)}>
              <circle cx={m.x} cy={m.y} r="2.2" fill="#f8fafc" stroke="#3b4855" strokeWidth="1" />
              <text x={m.x} y={m.y + 11} textAnchor="middle" className="homeland-mark">
                {m.name}
              </text>
            </g>
          ))}
          {/* 11-29 대장 요청: 바다의 배·함대와 하늘의 비행기는 지움 */}
        </g>

        {/* 하늘 층(확대와 상관없이 위를 지나감) */}
        <g className="sky" pointerEvents="none">
          {[0, 1, 2].map((j) => (
            <g key={`cl${j}`} className="cloud" style={{ animationDuration: `${70 + j * 25}s`, animationDelay: `${-j * 30}s` }}>
              <ellipse cx={40} cy={120 + j * 170} rx="46" ry="16" fill="#00000022" transform="translate(14,26)" />
              <ellipse cx={40} cy={120 + j * 170} rx="46" ry="16" fill="url(#cloud)" opacity={0.75 - night * 0.45} />
              <ellipse cx={66} cy={112 + j * 170} rx="30" ry="13" fill="url(#cloud)" opacity={0.75 - night * 0.45} />
            </g>
          ))}
          {/* 낮·밤 */}
          {night > 0 && night < 1 && <rect x="0" y="0" width={W} height={H} fill="#fb923c" opacity={(1 - Math.abs(night - 0.5) * 2) * 0.12} />}
          <rect x="0" y="0" width={W} height={H} fill="url(#g-sun)" pointerEvents="none" />
        </g>
      </svg>
      {/* 11-29 대장 요청: 날씨(비·눈 줄무늬) 화면 덮개 없앰 */}
      {dive && <div className="hl-dive" aria-hidden />}
      <div className="map-zoom">
        <button aria-label="확대" onClick={() => setView((v) => zoomAt(W / 2, H / 2, 1.4, v))}>
          ＋
        </button>
        <button aria-label="축소" onClick={() => setView((v) => zoomAt(W / 2, H / 2, 1 / 1.4, v))}>
          －
        </button>
        <button aria-label="전체 보기" onClick={() => flyTo(W / 2, H / 2 / 0.9, 1)}>
          ⤢
        </button>
        <button aria-label={`낮·밤: ${dayMode}`} title={`낮·밤: ${dayMode}(누르면 바뀜) · 날씨 ${WEATHER_ICON[wx]} ${wx}`} onClick={() => onDayMode(dayMode === '자동' ? '낮' : dayMode === '낮' ? '밤' : '자동')}>
          {dayMode === '자동' ? '🕒' : dayMode === '낮' ? '☀️' : '🌙'}
        </button>
        <MapMotionButton />
      </div>
    </div>
  );
}
