// 11-30 2차 수정안 그림 157장(대장 그림) 이름표: 긴급 지원 · 직업 · 계획 방향 · 플레이 성향 · 판 크기 · 장면
import type { ReactNode } from 'react';
import { ArtIcon } from './iconArt';
import { sceneFile } from './scenes';

const EMG: Record<string, string> = { def: 'defense', shield: 'airdef', mediate: 'truce', pack: 'bundle' };
const DIR: Record<string, string> = { people: 'welfare', guard: 'security' };
const STYLE: Record<string, string> = { speed: 'fast', balanced: 'balance' };
const JOB: Record<string, string> = { startup: 'founder', io: 'intl', journalist: 'reporter' };
/** 계열 → 장면 그림 꼬리 */
export const FAM_ART: Record<string, string> = { mil: 'mil', sec: 'sec', eco: 'econ', tech: 'tech', sci: 'sci', media: 'media', law: 'law', pub: 'gov', life: 'folk' };
/** 놀이 → 표지 그림 꼬리 */
export const PLAY_ART: Record<string, string> = { front: 'frontline', cityDef: 'citydef' };

export const emgKey = (id: string) => `icon-emg-${EMG[id] ?? id}`;
export const dirKey = (id: string) => `icon-dir-${DIR[id] ?? id}`;
export const styleKey = (id: string) => `icon-style-${STYLE[id] ?? id}`;
export const boardKey = (id: string) => `icon-size-${id}`;
export const jobKey = (id: string) => `job-${JOB[id] ?? id}`;
export const Ico = ({ k, emoji, cls = '' }: { k: string; emoji: ReactNode; cls?: string }) => <ArtIcon k={k} emoji={emoji} cls={cls} />;

/** 장면 그림 띠(그림이 없으면 아무것도 안 그림). children은 그림 위에 얹는 글 */
export function SceneBand({ name, children, tall }: { name: string; children?: ReactNode; tall?: boolean }) {
  const url = sceneFile(name);
  if (!url) return children ? <div className="scene-band none">{children}</div> : null;
  return (
    <div className={`scene-band${tall ? ' tall' : ''}`} style={{ backgroundImage: `url(${url})` }}>
      {children && <div className="scene-band-txt">{children}</div>}
    </div>
  );
}
