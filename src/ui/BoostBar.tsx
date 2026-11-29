// 가속 버튼: ⏩ 30분(가속권 1장) · ⚡ 바로 끝내기(필요한 만큼). 가속권이 모자라면 루비로(1장 = 💎5)
import { boostOn, boostCapLeft, boostLeft, boostPrice, boostsAffordable, boostsOf, boostsToFinish, useBoost, type BoostTarget } from '../game/boost';
import { rubyOf } from '../game/goals';
import type { GameState } from '../game/state';

export const priceText = (p: { boosts: number; ruby: number }) => [p.boosts ? `🎫${p.boosts}` : '', p.ruby ? `💎${p.ruby}` : ''].filter(Boolean).join('+');

export function BoostBar({ state, apply, target, compact }: { state: GameState; apply: (f: (s: GameState) => GameState) => void; target: BoostTarget; compact?: boolean }) {
  if (!boostOn() || boostLeft(state, target) <= 0) return null;
  const cap = boostCapLeft(state, target);
  const can = Math.min(boostsAffordable(state), cap);
  const need = boostsToFinish(state, target);
  const one = boostPrice(state, 1);
  const all = boostPrice(state, need);
  if (cap <= 0) return <div className="boost-bar"><small className="muted">🎫 오늘 대전투 가속권 하루 24장을 다 썼어요. 내일 다시 쓸 수 있어요</small></div>;
  return (
    <div className={`boost-bar ${compact ? 'compact' : ''}`}>
      <button disabled={can < 1} onClick={() => apply((s) => useBoost(s, target, 1))} title={one.ruby ? '가속권이 없어 루비로 30분 줄이기' : '가속권 1장으로 30분 줄이기'}>
        ⏩ 30분 <small>{priceText(one)}</small>
      </button>
      <button className="gold" disabled={can < need} onClick={() => apply((s) => useBoost(s, target, need))} title={can < need ? '가속권·루비가 모자라요' : all.ruby ? '모자란 가속권은 루비로 내고 바로 끝내기' : '가속권으로 바로 끝내기'}>
        ⚡ 바로 <small>{priceText(all)}</small>
      </button>
      {!compact && (
        <small className="muted">
          보유 🎫{boostsOf(state)} 💎{rubyOf(state)}{cap < Infinity ? ` · 오늘 대전투 가속 ${cap}장 남음` : ''}
        </small>
      )}
    </div>
  );
}

/** 카드 안에 넣는 작은 가속 버튼(11-24): 시설·연구·체제 카드. 카드 누르기와 겹치지 않게 막음 */
export function BoostMini({ state, apply, target, cls }: { state: GameState; apply: (f: (s: GameState) => GameState) => void; target: BoostTarget; cls?: string }) {
  if (!boostOn() || boostLeft(state, target) <= 0) return null;
  const can = Math.min(boostsAffordable(state), boostCapLeft(state, target));
  const need = boostsToFinish(state, target);
  const one = boostPrice(state, 1);
  const all = boostPrice(state, need);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  return (
    <span className={`boost-mini ${cls ?? ''}`} onClick={stop} onPointerDown={stop}>
      <button disabled={can < 1} onClick={() => apply((s) => useBoost(s, target, 1))} title={`30분 줄이기 · ${priceText(one)}`} aria-label="30분 가속">
        ⏩<small>{priceText(one)}</small>
      </button>
      <button className="gold" disabled={can < need} onClick={() => apply((s) => useBoost(s, target, need))} title={`바로 끝내기 · ${priceText(all)}`} aria-label="바로 끝내기">
        ⚡<small>{priceText(all)}</small>
      </button>
    </span>
  );
}

/**
 * 아직 시작 안 한 카드 안의 가속 버튼(11-25): ⚡ 누르면 시작하고 바로 끝냄.
 * need = 바로 끝내는 데 드는 가속권 수. why가 있으면(돈·경험치 모자람 등) 누를 수 없음.
 */
export function BoostStart({ state, apply, need, why, run, label = '바로', cls }: { state: GameState; apply: (f: (s: GameState) => GameState) => void; need: number; why?: string | null; run: (s: GameState) => GameState; label?: string; cls?: string }) {
  if (!boostOn() || need <= 0) return null;
  const can = boostsAffordable(state);
  const all = boostPrice(state, need);
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation();
  const block = why ?? (can < need ? '가속권·루비가 모자라요' : null);
  return (
    <span className={`boost-mini boost-start ${cls ?? ''}`} onClick={stop} onPointerDown={stop}>
      <button className="gold" disabled={!!block} onClick={() => apply(run)} title={block ?? `시작하고 바로 끝내기 · ${priceText(all)}`} aria-label={`${label} 끝내기`}>
        ⚡{label}<small>{priceText(all)}</small>
      </button>
    </span>
  );
}
