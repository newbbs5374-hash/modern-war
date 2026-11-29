// 11-29 인물 개편 4: 사람 화면 ⬆️ 키우기(특기·승진·이야기·팀) · 📖 도감(부관·장군·요원·지사도 같은 카드 모양으로)
import { GRADES, ministryById, type Grade } from '../data/cabinet';
import { postById } from '../data/staff';
import { cabinetOf, lvCap, lvOf, type Person } from '../game/cabinet';
import { PROMO_LV, canPromote, canSkill, canStory, playStory, promote, skillOf, storyNext, teams, useSkill } from '../game/peopleGrow';
import type { GameState } from '../game/state';
import { agentsOf } from '../game/agents';
import { polityOf } from '../game/polity';
import { govFace } from '../game/identity';
import { LOOK } from '../data/names';
import { cityById } from '../data/cities';
import { Meter } from './kit';
import { PersonFace } from './CabinetUI';
import { Face, aideKeys, countryFaceUrl } from './Portrait';
import { agentPhotoUrl } from './SpyPanel';
import { useOpenPerson } from './People';
import type { ScreenProps } from './screens';

const seatName = (p: Person) => (p.seat ? `${ministryById(p.seat.id).short} ${p.seat.kind === 'min' ? '장관' : '차관'}` : p.post ? postById(p.post).name : '');

/** ⬆️ 키우기: 자리에 앉은 내 사람마다 특기·승진·이야기 */
export function GrowPanel({ state, actions, onOpen }: Pick<ScreenProps, 'state' | 'actions'> & { onOpen: (id: number) => void }) {
  const c = cabinetOf(state);
  const list = c.people.filter((p) => p.group === '내각' && (p.seat || p.post)).sort((a, b) => lvOf(b) - lvOf(a));
  const tm = teams(c);
  const apply = actions.apply;
  return (
    <div className="grow">
      <p className="small muted">자리에 앉은 사람은 일할수록 레벨이 올라요(최대 Lv30, 힘 ×1.29). ⚡특기는 하루 1번, ⬆️차관은 Lv{PROMO_LV}부터 장관으로 승진(레벨 상한 +2), 📖영웅·전설은 3장짜리 이야기를 끝내면 특기가 각성해요.</p>
      {tm.length > 0 && (
        <p className="small grow-teams">
          🤝 팀 궁합 {tm.length}팀: {tm.map((t) => t.map((p) => p.name).join('·')).join(' / ')} <small className="muted">(같이 앉은 친한 사람 2명 이상이면 힘 ×1.2)</small>
        </p>
      )}
      {list.length === 0 && <p className="small muted">아직 자리에 앉힌 사람이 없어요.</p>}
      <div className="grow-list">
        {list.map((p) => {
          const sk = skillOf(p);
          const skWhy = canSkill(state, p.id);
          const prWhy = canPromote(state, p.id);
          const st = storyNext(p);
          const stWhy = canStory(state, p.id);
          return (
            <div key={p.id} className="grow-row">
              <button className="grow-face" onClick={() => onOpen(p.id)}>
                <PersonFace p={p} size={40} />
              </button>
              <div className="grow-main">
                <b>
                  {GRADES[p.grade].icon} {p.name} <small>{seatName(p)}</small>
                </b>
                <span className="grow-lv">
                  <small>
                    Lv{lvOf(p)}/{lvCap(p)}
                  </small>
                  <Meter value={lvOf(p)} max={lvCap(p)} tone="gold" />
                </span>
                <span className="grow-acts">
                  <button disabled={!!skWhy} title={skWhy ?? sk.text} onClick={() => apply((s: GameState) => useSkill(s, p.id))}>
                    {sk.icon} {sk.name}
                    {(p.story ?? 0) >= 3 ? '✨' : ''}
                  </button>
                  {p.seat?.kind === 'vice' && (
                    <button disabled={!!prWhy} title={prWhy ?? '같은 부처 장관으로'} onClick={() => apply((s: GameState) => promote(s, p.id))}>
                      ⬆️ 승진
                    </button>
                  )}
                  {st && (
                    <button disabled={!!stWhy} title={stWhy ?? st.text} onClick={() => apply((s: GameState) => playStory(s, p.id))}>
                      📖 {st.ch}장
                    </button>
                  )}
                </span>
                {skWhy && <small className="muted">{skWhy === '오늘은 이미 썼어요(하루 1번)' ? '⚡ 내일 다시' : ''}</small>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────── 📖 도감: 모든 사람을 같은 카드 모양으로 ───────── */
interface Folk {
  key: string;
  face: React.ReactNode;
  name: string;
  grade: Grade;
  lv: number;
  role: string;
  line: string;
  open?: () => void;
}
const gradeOf10 = (v: number): Grade => (v >= 10 ? '전설' : v >= 8 ? '영웅' : v >= 5 ? '우수' : '일반');
function FolkCard({ f }: { f: Folk }) {
  const rare = f.grade === '전설' ? 'gold' : f.grade === '영웅' ? 'purple' : f.grade === '우수' ? 'blue' : 'grey';
  return (
    <button className={`pcard rare-${rare}`} onClick={f.open} disabled={!f.open}>
      <span className="rare-tag">{f.grade}</span>
      <span className="pcard-face">
        {f.face}
        <span className="pcard-grade">{GRADES[f.grade].icon}</span>
        <span className="pcard-lv">Lv{f.lv}</span>
      </span>
      <span className="pcard-main">
        <b className="pcard-name">{f.name}</b>
        <small className="pcard-seat">{f.role}</small>
        <small className="pcard-org">{f.line}</small>
      </span>
    </button>
  );
}
const faceBox = (node: React.ReactNode) => <span className="cab-face" style={{ width: 52, height: 52, fontSize: 26 }}>{node}</span>;

export type FolkKind = '부관' | '장군' | '요원' | '지사';
export const FOLK_KINDS: FolkKind[] = ['부관', '장군', '요원', '지사'];
export function FolkGrid({ state, kind }: { state: GameState; kind: FolkKind }) {
  const openRef = useOpenPerson();
  const me = state.player.countryId;
  let list: Folk[] = [];
  if (kind === '부관')
    list = state.officer.aides.map((a) => ({
      key: `a${a.id}`,
      face: faceBox(<Face keys={aideKeys(a)} fallback="🧑‍✈️" />),
      name: a.name,
      grade: gradeOf10(Math.round(a.level / 2)),
      lv: a.level,
      role: `수행 부관 · ${a.specialty}`,
      line: `🤝 인연 ${Math.round(a.bond)}`,
      open: () => openRef({ kind: 'aide', id: a.id }),
    }));
  if (kind === '장군')
    list = state.officer.generals.map((g) => ({
      key: `g${g.id}`,
      face: faceBox(<Face keys={aideKeys(g.faceKey ? { name: g.name, specialty: g.specialty ?? '', faceKey: g.faceKey } : null)} fallback="⭐" />),
      name: g.name,
      grade: gradeOf10(g.skill),
      lv: g.skill * 3,
      role: `장군 · ${g.field} · ${g.style}`,
      line: `충성 ${Math.round(g.loyalty)} · ${g.from}`,
      open: () => openRef({ kind: 'general', id: g.id }),
    }));
  if (kind === '요원')
    list = agentsOf(state).list.map((a) => {
      const avg = a.stats ? (a.stats.infil + a.stats.ops + a.stats.hush) / 3 : 50;
      const url = agentPhotoUrl(a, state);
      return {
        key: `s${a.id}`,
        face: faceBox(url ? <img className="face-img" src={url} alt="" draggable={false} /> : '🕵️'),
        name: `${a.name} "${a.code}"`,
        grade: a.legend ? '전설' : gradeOf10(Math.round(avg / 10)),
        lv: Math.max(1, Math.round(avg / 3.4)),
        role: `그림자실 요원${a.legend ? ' · 전설' : ''}`,
        line: a.skills.join(' · '),
      };
    });
  if (kind === '지사')
    list = Object.entries(polityOf(state).governors).map(([cid, g]) => {
      const f = govFace(state, g);
      const url = countryFaceUrl({ country: me, sex: g.sex, age: g.age, id: g.id, face: f?.face, eth: f?.eth }, LOOK[me] ?? 'we');
      return {
        key: `v${cid}`,
        face: faceBox(url ? <img className="face-img" src={url} alt="" draggable={false} /> : '🧑‍💼'),
        name: g.name,
        grade: g.coop >= 70 ? '우수' : '일반',
        lv: Math.max(1, Math.round(g.coop / 4)),
        role: `${cityById(cid)?.name ?? cid} 시·도지사`,
        line: `${g.party === 'ruling' ? '여당' : '야당'} · 협조 ${Math.round(g.coop)}`,
      };
    });
  if (!list.length) return <p className="small muted">아직 없어요.</p>;
  return (
    <div className="pgrid">
      {list.map((f) => (
        <FolkCard key={f.key} f={f} />
      ))}
    </div>
  );
}
