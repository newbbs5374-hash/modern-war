// 11-30 2차 수정안 ④: 새 판 시작 · 판 크기 고르기(대륙 판 · 강대국 판 · 두 대륙 판 · 전 세계 판 · 직접 고르기)
import { Ico, boardKey } from './art1130';
import { COUNTRIES } from '../data/world';
import { CITIES } from '../data/cities';
import { BOARDS, BOARD_GROUPS, BOARD_KINDS, BOARD_MIN, boardGroupOf, boardLocked, boardNations, groupName, outsidePowers, type BoardPick } from '../game/board';
import { Flag } from './flag';

/** 정복 승리에 드는 거점 몫(victory.ts ALONE_SHARE와 같은 값을 보여 주기만) */
const cityCount = (ids: string[]) => CITIES.filter((c) => ids.includes(c.home)).length;

export function BoardPickUI({ me, pick, onPick }: { me: string; pick: BoardPick; onPick: (p: BoardPick) => void }) {
  const ids = boardNations(me, pick);
  const g = boardGroupOf(me);
  const locked = boardLocked(me);
  const outs = outsidePowers(me);
  const second = pick.second && pick.second !== g ? pick.second : BOARD_GROUPS.find((x) => x.id !== g)!.id;
  const toggle = (id: string) => {
    if (locked.includes(id)) return;
    const cur = new Set(pick.kind === 'custom' ? (pick.ids ?? ids) : ids);
    if (cur.has(id)) {
      if (cur.size <= BOARD_MIN) return;
      cur.delete(id);
    } else cur.add(id);
    onPick({ kind: 'custom', ids: [...cur] });
  };
  return (
    <>
      <div className="board-grid">
        {BOARD_KINDS.map((k) => {
          const b = BOARDS[k];
          const n = boardNations(me, k === pick.kind ? pick : { kind: k, ids: k === 'custom' ? ids : undefined }).length;
          return (
            <button key={k} className={`board-tile ${pick.kind === k ? 'on' : ''}`} onClick={() => onPick(k === 'custom' ? { kind: 'custom', ids } : { kind: k, outside: pick.outside, second: pick.second })}>
              <span className="bt-ico"><Ico k={boardKey(k)} emoji={b.icon} cls="ico-big" /></span>
              <b>{k === 'region' ? `${groupName(g)} 판` : b.name}</b>
              <i className="bt-n">{k === 'custom' && pick.kind !== 'custom' ? `${BOARD_MIN}~${COUNTRIES.length}` : n}개국</i>
              <small>{b.text}</small>
              <small className="muted">
                {b.weeks} · 가벼움 {'●'.repeat(b.light)}
                {'○'.repeat(5 - b.light)}
              </small>
            </button>
          );
        })}
      </div>
      <section className="card board-detail">
        {pick.kind === 'region' && outs.length > 0 && (
          <label className="board-opt">
            <input type="checkbox" checked={!!pick.outside} onChange={(e) => onPick({ ...pick, outside: e.target.checked })} />
            <span>바깥 강대국 넣기 ({outs.map((id) => COUNTRIES.find((c) => c.id === id)!.name).join(' · ')})</span>
          </label>
        )}
        {pick.kind === 'two' && (
          <div className="style-knob">
            <span>둘째 대륙</span>
            <div className="seg">
              {BOARD_GROUPS.filter((x) => x.id !== g).map((x) => (
                <button key={x.id} className={second === x.id ? 'on' : ''} onClick={() => onPick({ ...pick, second: x.id })}>
                  {x.icon} {x.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <b>
          함께하는 나라 {ids.length}곳 · 도시 {cityCount(ids)}곳
        </b>
        <div className="board-chips">
          {COUNTRIES.filter((c) => pick.kind === 'custom' || ids.includes(c.id)).map((c) => (
            <button key={c.id} className={`${ids.includes(c.id) ? 'on' : ''} ${locked.includes(c.id) && pick.kind === 'custom' ? 'fixed' : ''}`} disabled={pick.kind !== 'custom'} onClick={() => toggle(c.id)}>
              <Flag id={c.id} size={0.55} /> {c.name}
            </button>
          ))}
        </div>
        <small className="muted">
          {pick.kind === 'world'
            ? '모든 나라가 함께해요.'
            : `빠진 나라 ${COUNTRIES.length - ids.length}곳은 지도에 회색 "관망국"으로 남아요. 전쟁·외교·무역 상대가 아니고, 승리 조건은 함께하는 나라에 맞춰 줄어요.`}
          {pick.kind === 'custom' ? ` 내 나라와 가까운 이웃 2곳은 끌 수 없고, ${BOARD_MIN}곳 아래로는 줄일 수 없어요.` : ''} 판을 시작한 뒤에는 바꿀 수 없어요.
        </small>
      </section>
    </>
  );
}
