// 천년 전선 — 유닛 동작 보기(별도 창). 게임과 똑같은 화면 코드(view.ts)로 유닛 하나씩 불러 움직임을 봄
import { setupFrame } from '../frame';
import './civ.css';
import { ERAS, NATION, TECH, UNIT, UNITS } from './data';
import type { Game, Tile, Unit } from './logic';
import { View } from './view';

const W = 13, H = 9, SEA = 8; // 0~7열은 땅, 8열부터 바다(갤리선용)
const $ = (id: string) => document.getElementById(id)!;
let view: View; let g: Game; let busy = false; let loop = false;
let cur = 'warrior'; let foe = 'warrior'; let nextId = 1;

function makeGame(): Game {
  const tiles: Tile[] = [];
  for (let r = 0; r < H; r++) for (let col = 0; col < W; col++) tiles.push({ i: r * W + col, col, row: r, q: col - Math.floor(r / 2), r, t: col >= SEA ? 'coast' : 'grass', owner: 0, city: -1 });
  const pl = (id: number, nation: string) => ({ id, nation, human: id === 0, alive: true, gold: 0, sci: 0, research: null, goal: null, techs: [], war: [1 - id], seen: tiles.map(t => t.i), capital: -1, kills: 0, lost: 0, warSince: {} });
  return { v: 1, seed: 1, rng: 1, W, H, size: 'small', diff: 'normal', tiles, units: [], cities: [], players: [pl(0, 'korea'), pl(1, 'rome')], turn: 1, maxTurn: 999, nextId: 1, cur: 0, winner: null, log: [], events: [] } as unknown as Game;
}
const tileOf = (col: number, row = 4) => row * W + col;
const naval = (t: string) => !!UNIT[t].naval;
function mkUnit(type: string, owner: number, tile: number): Unit {
  return { id: nextId++, type, owner, tile, hp: 100, moves: 9, xp: 0, promos: [], acted: false, moved: false, fort: false, cd: 0, boost: 0 };
}
// 아군은 왼쪽, 적은 오른쪽(원거리 유닛은 두 칸 떨어져서 쏨)
function homeTile(type: string) { return naval(type) ? tileOf(9) : tileOf(3); }
function foeTile(type: string) { const d = UNIT[type]; if (naval(type)) return tileOf(10); return tileOf(3 + (d.range ? Math.min(3, d.range) : 1)); }
function a() { return g.units.find(u => u.owner === 0)!; }
function d() { return g.units.find(u => u.owner === 1); }

function reset() {
  g.units = [];
  const enemy = naval(cur) ? 'galley' : UNIT[foe].naval ? 'warrior' : foe;
  g.units.push(mkUnit(cur, 0, homeTile(cur)));
  if (!UNIT[cur].civil) g.units.push(mkUnit(enemy, 1, foeTile(cur)));
  view.sync(g);
  const me = view.units.get(a().id); if (me) { me.face = Math.PI / 2; me.root.rotation.y = Math.PI / 2; }
  const en = d() && view.units.get(d()!.id); if (en) { en.face = -Math.PI / 2; en.root.rotation.y = -Math.PI / 2; }
  view.idle(me); if (en) view.idle(en);
  focus();
  renderInfo();
}
function focus(dist0?: number) {
  const t1 = a().tile, t2 = d()?.tile ?? t1; const dist = dist0 ?? 16 + 4 * Math.max(0, Math.abs(g.tiles[t2].col - g.tiles[t1].col) - 1); const p1 = view.hexPos(t1), p2 = view.hexPos(t2);
  view.cam.target.set((p1.x + p2.x) / 2, 0, (p1.z + p2.z) / 2); view.cam.dist = dist; view.camFocus = null;
}

async function run(fn: () => Promise<void>) {
  if (busy) return; busy = true; document.body.classList.add('busy');
  try { do { await fn(); if (loop) await view.wait(0.6); } while (loop && document.visibilityState === 'visible'); }
  finally { busy = false; document.body.classList.remove('busy'); }
}
function attackEv(att: Unit, def: Unit, kill: boolean) {
  const ranged = !!UNIT[att.type].range;
  return { k: 'attack', a: att.id, d: def.id, from: att.tile, to: def.tile, dmgA: ranged ? 0 : 12, dmgD: kill ? def.hp : 28, killA: false, killD: kill, ranged, advance: false, owner: att.owner, hpD0: def.hp, hpA0: att.hp };
}
const ACTS: { id: string; name: string; ok?: (t: string) => boolean; go: () => Promise<void> }[] = [
  { id: 'walk', name: '🚶 걷기', go: async () => { const u = a(); const s = u.tile; const path = naval(u.type) ? [s, s - W, s - 2 * W, s - W, s] : [s, s - 1, s - 2, s - 1, s]; await view.playEvent({ k: 'move', u: u.id, path, owner: 0 }); const v = view.units.get(u.id); v.face = Math.PI / 2; v.root.rotation.y = Math.PI / 2; } },
  { id: 'atk', name: '⚔️ 공격', ok: t => !UNIT[t].civil, go: async () => { const u = a(), e = d(); if (!e) return; if (e.hp <= 30) { reset(); await view.wait(0.3); return ACTS[1].go(); } const ev = attackEv(u, e, false); await view.playEvent(ev); e.hp -= ev.dmgD; u.hp = Math.max(40, u.hp - ev.dmgA); } },
  { id: 'kill', name: '💀 공격해서 쓰러뜨리기', ok: t => !UNIT[t].civil, go: async () => { const u = a(), e = d(); if (!e) { reset(); await view.wait(0.3); } const e2 = d()!; await view.playEvent(attackEv(a(), e2, true)); g.units = g.units.filter(x => x !== e2); await view.wait(1.2); reset(); void u; } },
  { id: 'hit', name: '🛡️ 적에게 맞기', ok: t => !UNIT[t].civil, go: async () => { const u = a(), e = d(); if (!e) return; if (u.hp <= 30) { reset(); await view.wait(0.3); } const att = d()!, me = a(); const ev = attackEv(att, me, false); ev.ranged = ev.ranged || false; await view.playEvent(ev); me.hp -= ev.dmgD; att.hp = Math.max(40, att.hp - ev.dmgA); } },
  { id: 'die', name: '☠️ 쓰러지는 모습', go: async () => { const v = view.units.get(a().id); view.killVisual(v); await view.wait(2.2); reset(); } },
];

function renderList() {
  const byEra = new Map<number, string[]>();
  for (const u of UNITS) { const era = u.tech ? TECH[u.tech].era : 0; if (!byEra.has(era)) byEra.set(era, []); byEra.get(era)!.push(u.id); }
  $('ulist').innerHTML = [...byEra.entries()].sort((x, y) => x[0] - y[0]).map(([era, ids]) => `<div class="ue"><b>${ERAS[era]}</b><div>${ids.map(id => `<button class="btn sm ${id === cur ? 'gold' : ''}" data-u="${id}">${UNIT[id].name}</button>`).join('')}</div></div>`).join('');
  $('ulist').querySelectorAll<HTMLElement>('[data-u]').forEach(b => b.onclick = () => { if (busy) return; cur = b.dataset.u!; const x = $('ulist').scrollLeft; renderList(); $('ulist').scrollLeft = x; reset(); });
  const foes = UNITS.filter(u => !u.civil && !u.naval);
  $('foe').innerHTML = foes.map(u => `<option value="${u.id}" ${u.id === foe ? 'selected' : ''}>${UNIT[u.id].name}</option>`).join('');
}
function renderInfo() {
  const d0 = UNIT[cur];
  $('uinfo').innerHTML = `<b>${d0.name}</b> <span class="tag">${d0.tech ? TECH[d0.tech].name : '처음부터'}</span> <span class="tag">힘 ${d0.cs}${d0.rcs ? ' · 원거리 ' + d0.rcs : ''}</span>`;
  $('acts').innerHTML = ACTS.filter(x => !x.ok || x.ok(cur)).map(x => `<button class="btn sm blue" data-a="${x.id}">${x.name}</button>`).join('');
  $('acts').querySelectorAll<HTMLElement>('[data-a]').forEach(b => b.onclick = () => { const act = ACTS.find(x => x.id === b.dataset.a)!; run(act.go); });
}

async function boot() {
  $('app').innerHTML = `<canvas id="c"></canvas>
  <div id="uv-top" class="card"><div class="uhead" style="justify-content:space-between"><b style="font-size:16px">🎬 유닛 동작 보기</b><a class="btn sm" href="./" target="_top" style="text-decoration:none">게임으로</a></div><div id="ulist"></div></div>
  <div id="uv-bot" class="card"><div id="uinfo"></div><div class="acts" id="acts"></div>
   <div class="acts"><button class="btn sm" id="loop">🔁 반복 꺼짐</button><button class="btn sm" id="slow">🐢 느리게</button><button class="btn sm" id="near">🔍 가까이</button><button class="btn sm" id="rl">↺</button><button class="btn sm" id="rr">↻</button>
   <label style="font-size:12px;display:flex;align-items:center;gap:4px">상대 <select id="foe" style="font:inherit;font-size:12px;background:#13233a;color:#eef3f8;border:1px solid #3a5068;border-radius:6px;padding:3px"></select></label></div></div>
  <div id="load"><div>모델 불러오는 중… <span id="lpt">0%</span></div><div class="bar"><i id="lp"></i></div></div>`;
  const st = document.createElement('style');
  st.textContent = `#uv-top{position:absolute;left:6px;right:6px;top:calc(6px + env(safe-area-inset-top));padding:8px 10px}
  #ulist{display:flex;gap:10px;margin-top:6px;overflow-x:auto;touch-action:pan-x;padding-bottom:4px}
  .ue{display:flex;flex-direction:column;gap:3px;flex:0 0 auto}.ue b{font-size:11px;color:var(--gold)}.ue div{display:flex;gap:4px}
  #uv-bot{position:absolute;left:6px;right:6px;bottom:calc(6px + env(safe-area-inset-bottom));padding:8px 10px}
  #uinfo{font-size:13px;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  body.busy #acts .btn{opacity:.5}`;
  document.head.appendChild(st);
  view = new View($('c') as HTMLCanvasElement);
  await view.load((n: number, t: number) => { ($('lp') as HTMLElement).style.width = (n / t) * 100 + '%'; $('lpt').textContent = Math.round((n / t) * 100) + '%'; });
  $('load').remove();
  g = makeGame(); view.build(g, 0); view.clampCam = () => {};
  renderList(); reset();
  ($('foe') as HTMLSelectElement).onchange = e => { if (busy) return; foe = (e.target as HTMLSelectElement).value; reset(); };
  $('loop').onclick = () => { loop = !loop; $('loop').textContent = loop ? '🔁 반복 켜짐' : '🔁 반복 꺼짐'; $('loop').classList.toggle('gold', loop); };
  $('slow').onclick = () => { view.speed = view.speed === 1 ? 0.4 : 1; $('slow').classList.toggle('gold', view.speed !== 1); };
  let near = false; $('near').onclick = () => { near = !near; if (near) { const p = view.hexPos(a().tile); view.cam.target.set(p.x, 0, p.z); view.cam.dist = 9; } else focus(); $('near').classList.toggle('gold', near); };
  $('rl').onclick = () => { view.cam.yaw -= Math.PI / 6; };
  $('rr').onclick = () => { view.cam.yaw += Math.PI / 6; };
  (window as unknown as { __U: unknown }).__U = { view, get g() { return g; }, reset, NATION };
}
if (setupFrame()) boot();
