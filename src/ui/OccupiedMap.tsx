// 11-29 대장 요청: 본부 레이더 밑 "점령도시" 버튼 → 내가 점령한 나라 지도.
// 본부 지도(HomeLand)를 그 나라로 그대로 띄움: 위성 바탕 · 행정구역 경계선 · 주요 고속도로 · 랜드마크(있을 때만).
// 내가 가진 도시와 땅은 내 나라 색, 아직 그 나라 것은 그 나라 색.
import { useState } from 'react';
import { CITIES } from '../data/cities';
import { COUNTRIES } from '../data/world';
import type { WorldState } from '../game/world';
import { Flag } from './flag';
import { HomeLand, type DayMode } from './HomeLand';

/** 내가 점령한 도시가 있는 나라(많이 점령한 순) */
export function occupiedLands(world: WorldState, me: string): Array<{ id: string; name: string; mine: number; total: number }> {
  const out = new Map<string, { mine: number; total: number }>();
  for (const c of CITIES) {
    if (c.home === me) continue;
    const o = out.get(c.home) ?? { mine: 0, total: 0 };
    o.total++;
    if (world.owner[c.id] === me) o.mine++;
    out.set(c.home, o);
  }
  return [...out.entries()]
    .filter(([, v]) => v.mine > 0)
    .map(([id, v]) => ({ id, name: COUNTRIES.find((k) => k.id === id)?.name ?? id, ...v }))
    .sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name));
}

export function OccupiedMap(props: { world: WorldState; me: string; atWar: boolean; dayMode: DayMode; onDayMode: (m: DayMode) => void; onCity: (id: string) => void; onClose: () => void }) {
  const { world, me, atWar, dayMode, onDayMode, onCity, onClose } = props;
  const list = occupiedLands(world, me);
  const [sel, setSel] = useState<string | null>(list[0]?.id ?? null);
  const cur = list.find((l) => l.id === sel) ?? list[0];
  return (
    <div className="occ-map" role="dialog" aria-label="점령도시">
      <div className="occ-head">
        <b>🏴 점령도시</b>
        <span className="occ-sum">{list.length ? `${list.length}개국 · ${list.reduce((s, l) => s + l.mine, 0)}곳` : ''}</span>
        <button className="occ-x" onClick={onClose} aria-label="닫기">
          ✕
        </button>
      </div>
      {list.length > 0 && (
        <div className="occ-tabs">
          {list.map((l) => (
            <button key={l.id} className={l.id === cur?.id ? 'on' : ''} onClick={() => setSel(l.id)}>
              <Flag id={l.id} size={0.8} />
              <span>{l.name}</span>
              <em>
                {l.mine}/{l.total}
              </em>
            </button>
          ))}
        </div>
      )}
      <div className="occ-body">
        {cur ? (
          <HomeLand key={cur.id} countryId={cur.id} viewer={me} world={world} atWar={atWar} dayMode={dayMode} onDayMode={onDayMode} onCity={onCity} />
        ) : (
          <div className="occ-empty">
            <span>🗺️</span>
            <p>아직 점령한 도시가 없어요.</p>
            <small>다른 나라 도시를 점령하면 여기에서 그 나라 지도로 볼 수 있어요. 점령한 도시는 우리나라 색으로 칠해져요.</small>
          </div>
        )}
      </div>
    </div>
  );
}
