// 11-29 대장 "새 게임을 할 때마다 인물 이름과 얼굴이 절대로 중복되면 안 돼. 고정된 이미지면 안 되니까"
// - 한 판 안: 내각·인재(cabinet)가 먼저 얼굴을 갖고, 시·도지사·점령 행정관은 남은 얼굴에서 받음 → 판 안 어디서도 같은 얼굴 없음(그림이 모자랄 때만 가장 적게 쓴 얼굴)
// - 판마다: 얼굴 섞는 순서에 판 씨앗(faceSalt)을 섞음 → 새 판이면 같은 자리 사람도 다른 얼굴
// - 이름: 내각·지사·행정관·요원 이름을 모두 모아 새 이름이 겹치지 않게(allNames)
import { assignFaces, faceTag, type FacePerson } from '../data/faces';
import { ethOfName } from '../data/names';
import type { GameState } from './state';

interface Folk {
  key: string;
  sex: 'm' | 'f';
  age: number;
  /** 원래 받은 번호(지사 id, 행정관 face): 섞는 값으로만 씀 */
  n: number;
  name: string;
}
/** 내각 밖 사람(얼굴을 따로 저장하지 않는 무리) */
function otherFolks(s: GameState): Folk[] {
  const out: Folk[] = [];
  for (const [id, g] of Object.entries(s.polity?.governors ?? {})) out.push({ key: `g${g.id}`, sex: g.sex, age: g.age, n: g.id + id.length, name: g.name });
  const a = s.occAdmin;
  if (a) {
    out.push({ key: `o${a.chief.face}`, sex: a.chief.sex, age: a.chief.age, n: a.chief.face, name: a.chief.name });
    for (const t of a.teams) out.push({ key: `o${t.face}`, sex: t.sex, age: t.age, n: t.face, name: t.name });
  }
  return out;
}

export interface FolkFace {
  face: number;
  /** 미국은 이름에 맞는 얼굴 묶음(백인·흑인·히스패닉·아시아계) */
  eth?: string;
}
let memo: { people: unknown; gov: unknown; occ: unknown; map: Map<string, FolkFace> } | null = null;
/** 내각 밖 사람의 얼굴 번호(내각이 쓰는 얼굴은 피함). 같은 판·같은 사람 목록이면 늘 같은 답 */
export function folkFaces(s: GameState): Map<string, FolkFace> {
  const people = s.cabinet?.people;
  const gov = s.polity?.governors;
  const occ = s.occAdmin;
  if (memo && memo.people === people && memo.gov === gov && memo.occ === occ) return memo.map;
  const me = s.player.countryId;
  const reserved = new Map<string, Set<number>>();
  for (const p of people ?? []) {
    if (p.face === undefined) continue;
    const k = `${faceTag(p.country, p.eth)}-${p.sex}`;
    const set = reserved.get(k) ?? new Set<number>();
    set.add(p.face);
    reserved.set(k, set);
  }
  const folks = otherFolks(s);
  const ids = new Map<number, { key: string; eth?: string }>();
  const list: FacePerson[] = folks.map((f, i) => {
    const eth = ethOfName(me, f.name);
    ids.set(i + 1, { key: f.key, eth });
    return { id: i + 1, sex: f.sex, age: f.age, country: me, eth, rank: 0, screen: 'all' };
  });
  const salt = ((s.cabinet?.faceSalt ?? s.world.seed ?? 0) ^ 0x51f7) >>> 0;
  const got = assignFaces(list, salt, reserved);
  const map = new Map<string, FolkFace>();
  for (const [id, face] of got) map.set(ids.get(id)!.key, { face, eth: ids.get(id)!.eth });
  memo = { people, gov, occ, map };
  return map;
}
export const govFace = (s: GameState, g: { id: number }) => folkFaces(s).get(`g${g.id}`);
export const occFace = (s: GameState, p: { face: number }) => folkFaces(s).get(`o${p.face}`);

/** 이 판에 이미 있는 모든 이름(새 사람 이름이 겹치지 않게) */
export function allNames(s: Pick<GameState, 'cabinet' | 'polity' | 'occAdmin' | 'agents'>): Set<string> {
  const out = new Set<string>();
  for (const p of s.cabinet?.people ?? []) out.add(p.name);
  for (const g of Object.values(s.polity?.governors ?? {})) out.add(g.name);
  if (s.occAdmin) {
    out.add(s.occAdmin.chief.name);
    for (const t of s.occAdmin.teams) out.add(t.name);
  }
  for (const a of s.agents?.list ?? []) out.add(a.name);
  return out;
}
