// 11-30 2차 수정안 ①: 후반 큰 사업 6개(경제 > 큰 국정 맨 위)
import { SceneBand } from './art1130';
import type { GameState } from '../game/state';
import { LATE_FROM_ACT, LATE_WORKS, canLate, doLate, lateCost, lateCount, lateOf } from '../game/lateWorks';
import { actOf } from '../game/balance';
import { Card, fmt } from './common';
import { Fold } from './kit';
import type { GameActions } from './screens';

export function LateWorksCard({ state, actions }: { state: GameState; actions: GameActions }) {
  const locked = !!state.world.act && actOf(state.world) < LATE_FROM_ACT;
  const log = lateOf(state).log;
  return (
    <Card title="🏗️ 후반 큰 사업" right={<small className="muted">{locked ? `${LATE_FROM_ACT}장부터 열려요` : '할 때마다 1.5배'}</small>}>
      <p className="small muted">금고에 쌓인 돈을 크게 쓰는 곳이에요. 하고 싶을 때만 하면 되고, 민심·영향력·국방비·연구로 돌아와요. 한꺼번에 많이 쓰면 물가가 조금 올라요.</p>
      {LATE_WORKS.map((w) => {
        const why = canLate(state, w.id);
        const n = lateCount(state, w.id);
        return (
          <div key={w.id} className={`emg-row${locked ? ' off' : ''}`}>
            <SceneBand name={`scene-mega-${w.id}`} />
            <div className="emg-head">
              <span>
                {w.icon} <b>{w.name}</b>
              </span>
              <small className="muted">하루 수입 {w.days}일치{n ? ` · ${n}번 함` : ''}</small>
            </div>
            <div className="emg-one">
              <small className="muted">
                {w.text}
                <br />
                돌아오는 것: {w.gain}
              </small>
              <button disabled={!!why} title={why ?? ''} onClick={() => actions.apply((s) => doLate(s, w.id))}>
                💰 {fmt(lateCost(state, w.id))}
              </button>
            </div>
          </div>
        );
      })}
      {log.length > 0 && (
        <Fold title="📋 지금까지 한 사업">
          {log.map((t, i) => (
            <p key={i} className="small">{t}</p>
          ))}
        </Fold>
      )}
    </Card>
  );
}
