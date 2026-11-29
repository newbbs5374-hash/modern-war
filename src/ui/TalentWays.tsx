// 11-29 인물 개편 3: 인재 얻는 길 8가지 한 화면(공채 고르기 · 다음 추천·졸업 시각 · 초빙 · 고향 발굴 · 스카우트 안내)
import { GRADES, PERSON_ORIGINS } from '../data/cabinet';
import { cabinetOf, type Person } from '../game/cabinet';
import { statTotal } from '../game/cabinetOps';
import type { GameState } from '../game/state';
import { EXAM_PICK, GRAD_N, POACH_INTEL, canExam, poachChance, takeExam, talentOf } from '../game/talent';
import { foundCities } from '../game/tour';
import { CITIES } from '../data/cities';
import { PersonFace } from './CabinetUI';
import { PoolRefreshButton } from './PoolRefresh';
import { timeLeft } from './officerScreens';
import type { ScreenProps } from './screens';

function ExamCard({ p, onPick }: { p: Person; onPick: () => void }) {
  const o = PERSON_ORIGINS[p.origin];
  return (
    <div className="tw-exam">
      <span className="tw-exam-face">
        <PersonFace p={p} size={48} />
      </span>
      <b>
        {GRADES[p.grade].icon} {p.name} <small>{p.age}</small>
      </b>
      <small>
        {o.icon}
        {o.name} · {p.spec}
      </small>
      <small className="muted">Σ{statTotal(p)}</small>
      <button className="primary" onClick={onPick}>
        뽑기
      </button>
    </div>
  );
}

export function TalentWays({ state, actions }: Pick<ScreenProps, 'state' | 'actions'>) {
  const t = talentOf(state);
  const now = state.worldMs;
  const me = state.player.countryId;
  const myCities = CITIES.filter((c) => c.home === me).length;
  const found = foundCities(state).length;
  const mins = cabinetOf(state).people.filter((p) => p.group === '내각' && p.seat?.kind === 'min').length;
  return (
    <div className="tw">
      <section className="tw-box">
        <h4>📝 공채 · 하루 2번 · 무료</h4>
        {t.exam.length ? (
          <>
            <p className="small muted">{EXAM_PICK}명 중 한 분을 바로 내 사람으로 뽑아요. 안 뽑으면 다음 공고 때 돌아가요({timeLeft(t.examMs - now)} 뒤).</p>
            <div className="tw-exams">
              {t.exam.map((p, i) => (
                <ExamCard key={p.id} p={p} onPick={() => !canExam(state, i) && actions.apply((s: GameState) => takeExam(s, i))} />
              ))}
            </div>
          </>
        ) : (
          <p className="small muted">다음 공채 공고까지 {timeLeft(t.examMs - now)}</p>
        )}
      </section>
      <section className="tw-box">
        <h4>💎 인재 초빙</h4>
        <PoolRefreshButton state={state} actions={actions} className="wide" label="💎 인재 초빙(성향·분야 고르기)" />
      </section>
      <ul className="tw-ways small">
        <li>
          🤝 <b>장관 추천</b> 6시간마다 1명 · 장관 {mins}명 중 한 분이 자기 분야 사람을 데려와요 · 다음 {timeLeft(t.recMs - now)}
        </li>
        <li>
          🎓 <b>사관학교·대학 졸업</b> 7일마다 {GRAD_N}명(교육부·국방부 힘이 크면 등급↑) · {t.gradN}기까지 · 다음 {timeLeft(t.gradMs - now)}
        </li>
        <li>
          🚌 <b>고향 발굴</b> 도시마다 숨은 인재 1명 · 순방을 마치면 우수 이상 확정 · {found}/{myCities}곳 발굴
        </li>
        <li>
          🌐 <b>스카우트</b> 도감 → 외국 장관을 눌러 정보 {POACH_INTEL}·예산으로 시도 · 성공 {Math.round(poachChance(state) * 100)}%
        </li>
        <li>
          📒 <b>인맥·정적 포섭</b> 인연 100이면 내 사람
        </li>
        <li>
          🏆 <b>장 보상</b> 장을 처음 넘길 때 영웅 이상 1명
        </li>
        <li>
          📋 <b>인재 명단</b> 3시간마다 1명 · 12칸 · 72시간 뒤 떠남
        </li>
      </ul>
    </div>
  );
}
