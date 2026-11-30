// 11-30 2차 수정안 ③: 메뉴 다시 놓기. 55칸 → 29칸. "누가 맡는 일인가"로 다시 묶는다.
//  화면(기능)은 하나도 없애지 않는다. 한 칸에 합쳐진 화면들은 그 칸 안의 둘째 줄에서 고른다.
//  설정 › "옛 메뉴로 보기"를 켜면 이 묶음은 쓰지 않고 예전 탭 줄 그대로 나온다.
import type { ReactNode } from 'react';
import type { MinistryId } from '../data/cabinet';
import { cabinetOf, ministerOf } from '../game/cabinet';
import { cardOf, councilBadge, runningPlans } from '../game/council';
import type { GameState } from '../game/state';
import { Badge, type TabDef } from './kit';
import { oldMenuOn, routeTo, type Screen } from './nav';
import type { ScreenProps } from './screens';

/** 합쳐진 화면 하나: 화면/탭 + 둘째 줄에 쓸 짧은 이름 */
export interface Member { screen: Screen; tab: string; label: string; icon: string }
export interface Cell { id: string; label: string; icon: string; members: Member[] }
export interface Bundle {
  id: string;
  name: string;
  icon: string;
  /** 국정 허브의 상태 카드·장관 보고에 쓰는 옛 분야 */
  field: 'defense' | 'diplo' | 'society' | 'economy' | 'culture';
  /** 맡는 장관(한마디·성적) */
  min: MinistryId;
  /** 아래 메뉴에서 바로 가는 묶음(작전·사람)은 국정 허브에 안 나온다 */
  nav?: boolean;
  cells: Cell[];
}

const m = (screen: Screen, tab: string, label: string, icon: string): Member => ({ screen, tab, label, icon });

export const BUNDLES: Bundle[] = [
  {
    id: 'council', name: '국무회의', icon: '🗂️', field: 'society', min: 'mois',
    cells: [
      { id: 'inbox', label: '결재함', icon: '📥', members: [m('council', 'inbox', '결재함', '📥')] },
      { id: 'run', label: '진행 중', icon: '⚙️', members: [m('council', 'run', '장관 계획', '⚙️'), m('society', 'nation', '국정 운영', '📋'), m('personal', 'agenda', '국정 과제', '🏁')] },
      { id: 'card', label: '성적표', icon: '📊', members: [m('council', 'card', '성적표', '📊')] },
      { id: 'guide', label: '지침', icon: '🧭', members: [m('council', 'guide', '지침', '🧭')] },
    ],
  },
  {
    id: 'money', name: '재정·경제', icon: '💰', field: 'economy', min: 'mof',
    cells: [
      { id: 'vault', label: '금고·예산', icon: '💰', members: [m('economy', 'vault', '금고', '💰'), m('economy', 'tax', '예산·세금', '📊')] },
      { id: 'macro', label: '경기·위기', icon: '📈', members: [m('economy', 'macro', '경기', '📈'), m('economy', 'risk', '경제 위기', '🚨')] },
      { id: 'res', label: '자원·무역', icon: '🚢', members: [m('economy', 'res', '자원', '⛏️'), m('economy', 'trade', '무역', '🚢')] },
      {
        id: 'big', label: '국가 대사업', icon: '🌟',
        members: [m('economy', 'big', '경제', '💰'), m('economy', 'proj', '국가 사업', '🚄'), m('society', 'big', '내정', '🏛️'), m('defense', 'big', '국방', '🛡️'), m('diplo', 'big', '외교', '🌐'), m('culture', 'big', '문화', '🎭')],
      },
    ],
  },
  {
    id: 'land', name: '국토·건설', icon: '🏗️', field: 'society', min: 'molit',
    cells: [
      { id: 'city', label: '도시', icon: '🏘️', members: [m('society', 'city', '도시', '🏘️')] },
      { id: 'land', label: '국토관리부', icon: '🏢', members: [m('society', 'land', '국토관리부', '🏢')] },
      {
        id: 'fac', label: '시설·공사', icon: '🏭',
        members: [m('economy', 'facall', '공사 관리', '🏗️'), m('economy', 'ind', '산업', '🏭'), m('defense', 'fac', '국방', '🛡️'), m('society', 'mins', '부처', '🏛️'), m('culture', 'venue', '문화', '🎭')],
      },
    ],
  },
  {
    id: 'people', name: '민심·정치', icon: '🗳️', field: 'society', min: 'mois',
    cells: [
      { id: 'gov', label: '체제·정책', icon: '🃏', members: [m('society', 'gov', '체제·정책', '🃏')] },
      { id: 'politics', label: '정계', icon: '🗳️', members: [m('society', 'politics', '정계', '🗳️')] },
      { id: 'opinion', label: '민심', icon: '👥', members: [m('society', 'press', '언론·청원', '🎙️'), m('society', 'opinion', '여론', '👥')] },
    ],
  },
  {
    id: 'science', name: '연구', icon: '🔬', field: 'society', min: 'msit',
    cells: [{ id: 'tech', label: '연구', icon: '🔬', members: [m('defense', 'tech', '군사 연구', '⚙️'), m('society', 'tech', '사회 연구', '📜')] }],
  },
  {
    id: 'diplo', name: '외교', icon: '🌐', field: 'diplo', min: 'mofa',
    cells: [
      { id: 'nations', label: '나라·관계', icon: '🗂️', members: [m('diplo', 'mofa', '외교부', '🌐'), m('diplo', 'nations', '나라', '🗂️'), m('diplo', 'rel', '관계', '🕸️'), m('diplo', 'camp', '진영', '🌐'), m('diplo', 'heg', '패권', '👑')] },
      { id: 'agree', label: '협정·안보리', icon: '🤝', members: [m('diplo', 'agree', '호감·협정', '🤝'), m('diplo', 'council', '국제 회의', '🏛️'), m('diplo', 'deploy', '파병', '🪖')] },
      { id: 'isle', label: '섬·해협', icon: '🏝️', members: [m('diplo', 'isle', '분쟁 지역', '🏝️')] },
    ],
  },
  {
    id: 'culture', name: '문화', icon: '🎭', field: 'culture', min: 'mcst',
    cells: [
      { id: 'works', label: '걸작·스타', icon: '🏺', members: [m('culture', 'works', '걸작', '🏺'), m('culture', 'stars', '스타', '🌟')] },
      { id: 'tour', label: '관광·행사', icon: '✈️', members: [m('culture', 'tour', '관광', '✈️'), m('culture', 'event', '행사', '🎉')] },
      { id: 'faith', label: '신앙·세계', icon: '🕯️', members: [m('culture', 'faith', '신앙', '🕯️'), m('culture', 'world', '세계', '🌏')] },
    ],
  },
  {
    id: 'ops', name: '작전', icon: '⚔️', field: 'defense', min: 'mnd', nav: true,
    cells: [
      { id: 'ops', label: '작전', icon: '🗺️', members: [m('defense', 'ops', '작전', '🗺️')] },
      { id: 'train', label: '훈련·도전', icon: '🎯', members: [m('defense', 'train', '훈련', '🎯')] },
      { id: 'forces', label: '부대·지휘부', icon: '🪖', members: [m('defense', 'forces', '부대', '🪖'), m('defense', 'command', '지휘부', '⭐')] },
      { id: 'spy', label: '정보전', icon: '🕵️', members: [m('defense', 'spy', '정보전', '🕵️'), m('personal', 'shadow', '그림자실', '🕶️')] },
      { id: 'strat', label: '전략군', icon: '☢️', members: [m('defense', 'strat', '전략군', '☢️')] },
    ],
  },
  {
    id: 'me', name: '사람', icon: '👥', field: 'society', min: 'mpm', nav: true,
    cells: [
      { id: 'profile', label: '프로필·승리', icon: '🪪', members: [m('personal', 'profile', '프로필', '🪪'), m('personal', 'win', '승리', '🏆')] },
      { id: 'talent', label: '인재·등용', icon: '👥', members: [m('personal', 'talent', '인재', '👥'), m('personal', 'aides', '참모·부관', '🏢'), m('personal', 'meet', '인맥', '📒')] },
      { id: 'plan', label: '일정', icon: '📅', members: [m('personal', 'plan', '일정', '📅')] },
    ],
  },
];
export const CELL_COUNT = BUNDLES.reduce((a, b) => a + b.cells.length, 0);

/** 화면/탭 → 들어 있는 묶음과 칸 */
export function findCell(screen: string, tab: string): { bundle: Bundle; cell: Cell; member: Member } | null {
  for (const bundle of BUNDLES) for (const cell of bundle.cells) for (const member of cell.members) if (member.screen === screen && member.tab === tab) return { bundle, cell, member };
  return null;
}

/* ── 화면마다 자기 탭 목록(배지·잠금·그림 아이콘)을 맡겨 둔다. 아직 안 열린 화면은 위의 이름·이모지로 대신 ── */
type TabsFn = (p: ScreenProps) => Array<TabDef<string>>;
const REG: Partial<Record<Screen, TabsFn>> = {};
export const regTabs = (screen: Screen, fn: TabsFn) => void (REG[screen] = fn);

type Live = { icon: ReactNode; badge?: number | string | null; locked?: boolean };
function liveOf(p: ScreenProps): (mb: Member) => Live {
  const memo: Partial<Record<Screen, Array<TabDef<string>>>> = {};
  return (mb) => {
    if (mb.screen === 'council') {
      const n = mb.tab === 'inbox' ? councilBadge(p.state) : mb.tab === 'run' ? runningPlans(p.state).length : 0;
      return { icon: mb.icon, badge: n || null };
    }
    let list = memo[mb.screen];
    if (!list) {
      try {
        list = REG[mb.screen]?.(p) ?? [];
      } catch {
        list = [];
      }
      memo[mb.screen] = list;
    }
    const t = list.find((x) => x.id === mb.tab);
    return t ? { icon: t.icon, badge: t.badge, locked: t.locked } : { icon: mb.icon };
  };
}
/** 숫자 배지인데 '할 일'로 치는 탭(TreeScreen과 같은 규칙) */
const NUM_TODO = new Set(['personal/aides', 'personal/talent', 'personal/meet', 'personal/agenda', 'personal/plan', 'personal/win', 'society/press', 'council/inbox']);
export const memberTodo = (mb: Member, b?: number | string | null) => {
  if (b == null || b === '' || b === 0 || b === '●') return false;
  if (typeof b === 'number' || /^\d+$/.test(String(b))) return NUM_TODO.has(`${mb.screen}/${mb.tab}`);
  return true;
};

export interface CellView { cell: Cell; icon: ReactNode; badge?: number | string | null; locked: boolean; todo: boolean; target: Member }
/** 칸 하나의 지금 모습: 할 일이 있는 화면을 먼저, 없으면 열린 첫 화면으로 간다 */
export function cellViews(p: ScreenProps, bundle: Bundle): CellView[] {
  const live = liveOf(p);
  return bundle.cells.map((cell) => {
    const ls = cell.members.map((mb) => ({ mb, ...live(mb) }));
    const open = ls.filter((x) => !x.locked);
    const hot = open.filter((x) => memberTodo(x.mb, x.badge));
    const first = hot[0] ?? open[0] ?? ls[0];
    const badge = hot.length > 1 ? hot.length : hot.length === 1 ? hot[0].badge : (open.find((x) => x.badge)?.badge ?? null);
    return { cell, icon: cell.members.length === 1 ? first.icon : ls[0].icon, badge, locked: !open.length, todo: hot.length > 0, target: first.mb };
  });
}
export const bundleTodo = (p: ScreenProps, b: Bundle) => cellViews(p, b).filter((c) => c.todo).length;
/** 국정 허브에 나오는 묶음(국무회의는 맨 위 카드, 작전·사람은 아래 메뉴) */
export const hubBundles = () => BUNDLES.filter((b) => !b.nav && b.id !== 'council');

/** 묶음 장관의 이름과 성적(없으면 null) */
export function bundleBoss(s: GameState, b: Bundle): { name: string; grade: string | null } | null {
  const p = ministerOf(cabinetOf(s), b.min);
  return p ? { name: p.name, grade: cardOf(s, b.min)?.grade ?? null } : null;
}

/** 화면 맨 위 탭 줄(새 메뉴): 첫 줄 = 이 묶음의 칸, 둘째 줄 = 이 칸에 합쳐진 화면 */
export function MenuTabs<T extends string>({ props, screen, tabs, value, onChange }: { props: ScreenProps; screen: Screen; tabs: TabDef<T>[]; value: T; onChange: (t: T) => void }) {
  const at = oldMenuOn() ? null : findCell(screen, value);
  if (!at) {
    return (
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" className={`${value === t.id ? 'on' : ''} ${t.locked ? 'locked' : ''}`} onClick={() => onChange(t.id)}>
            <span className="tab-ico">{t.locked ? '🔒' : t.icon}</span>
            <small>{t.label}</small>
            {t.badge ? <Badge v={t.badge} /> : null}
          </button>
        ))}
      </div>
    );
  }
  const { bundle, cell } = at;
  const live = liveOf(props);
  const jump = (mb: Member) => (mb.screen === screen ? onChange(mb.tab as T) : props.go(routeTo(mb.screen, mb.screen, mb.tab)));
  const views = cellViews(props, bundle);
  const boss = bundleBoss(props.state, bundle);
  return (
    <div className="mt">
      {!bundle.nav && (
        <div className="mt-head">
          <button className="mini" onClick={() => props.go('tree')}>
            ‹ 국정
          </button>
          <b>
            {bundle.icon} {bundle.name}
          </b>
          <small className="muted">{boss ? `${boss.name} 장관${boss.grade ? ` · 성적 ${boss.grade}` : ''}` : '장관 자리가 비었어요'}</small>
        </div>
      )}
      {views.length > 1 && (
        <div className="tabs mt-cells" role="tablist">
          {views.map((v) => (
            <button key={v.cell.id} role="tab" className={`${v.cell.id === cell.id ? 'on' : ''} ${v.locked ? 'locked' : ''}`} onClick={() => v.cell.id !== cell.id && jump(v.target)}>
              <span className="tab-ico">{v.locked ? '🔒' : v.icon}</span>
              <small>{v.cell.label}</small>
              {v.badge && v.cell.id !== cell.id ? <Badge v={v.badge} /> : null}
            </button>
          ))}
        </div>
      )}
      {cell.members.length > 1 && (
        <div className="mt-sub" role="tablist">
          {cell.members.map((mb) => {
            const l = live(mb);
            const on = mb.screen === screen && mb.tab === value;
            return (
              <button key={`${mb.screen}/${mb.tab}`} role="tab" className={`${on ? 'on' : ''} ${l.locked ? 'locked' : ''}`} onClick={() => !on && jump(mb)}>
                {l.locked ? '🔒 ' : ''}
                {mb.label}
                {l.badge && !on ? <Badge v={l.badge} /> : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
