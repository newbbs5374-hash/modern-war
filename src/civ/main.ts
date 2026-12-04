// 천년 전선(가칭) — 시작점: 화면 틀·메뉴·조작
import { setupFrame } from '../frame';
import './civ.css';
import { BUILDING, DIFFS, PROMO, ERAS, MAPS, NATION, NATIONS, SKILLS, TECH, TECHS, TERRAIN, UNIT, XP_LEVELS, techCost, type Diff, type MapSize } from './data';
import {
  aiAcceptsPeace, atWar, attack, attackTargets, availableTechs, buildCost, buildName, buildOptions, buy, buyCost, canFound, canUpgrade, cityAt, cityById, cityCanStrike,
  cityStrike, cityYield, declareWar, defOf, endTurn, forecast, fortify, foundCity, growNeed, has, level, load, makePeace, maxMoves, moveUnit, newGame, playerYield,
  power, promote, promoChoices, promoReady, rangeOf, reachable, save, score, setBuild, setResearch, techPath, turnsFor, unitAt, unitById, upgrade, upgradeCost, useSkill,
  type City, type Ev, type Game, type Reach, type Unit,
} from './logic';
import { View } from './view';
import * as L from './logic';

const SAVE_KEY = 'civ-millennium-save-v1';
const PREF_KEY = 'civ-millennium-pref-v1';



function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (html) e.innerHTML = html; return e;
}
const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
function yearOf(turn: number): string {
  let y = -4000; for (let t = 1; t < turn; t++) y += t < 60 ? 50 : t < 110 ? 25 : t < 160 ? 10 : t < 210 ? 5 : 2;
  return y < 0 ? `기원전 ${-y}년` : `${y}년`;
}
function storeGet(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function storeSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* 저장 못 해도 계속 */ } }

let g: Game; let view: View; const H = 0;
let sel: { kind: 'unit' | 'city'; id: number } | null = null; let reach: Reach | null = null; let targets: number[] = [];
let strikeCity: number | null = null; let playing = false; const skipped = new Set<number>();
const pref = (() => { try { return JSON.parse(storeGet(PREF_KEY) || '{}'); } catch { return {}; } })() as { fast?: boolean; freeMoves?: boolean };

async function boot() {
  const app = $('app');
  app.innerHTML = `<canvas id="c"></canvas>
  <div id="hud"></div><div id="research"></div>
  <div id="side"><button class="btn" id="b-tech" title="기술">🔬</button><button class="btn" id="b-dip" title="외교">🤝</button><button class="btn" id="b-menu" title="메뉴">☰</button><button class="btn" id="b-test" title="시험 도구">🧪</button></div>
  <div id="toasts"></div>
  <div id="bottom"><div id="panel"></div><button class="btn gold" id="endturn">턴 끝내기</button></div>
  <div class="busy-ind" id="busy">상대 나라 차례…</div>
  <div id="modal"><div class="box"></div></div>
  <div id="load"><div>천년 전선 불러오는 중…</div><div class="bar"><i id="lp"></i></div><div id="lpt" style="font-size:12px;color:#a9bccd">0%</div></div>`;
  view = new View($('c') as HTMLCanvasElement); view.fast = !!pref.fast;
  try { await view.load((n: number, t: number) => { ($('lp') as HTMLElement).style.width = (n / t) * 100 + '%'; $('lpt').textContent = Math.round((n / t) * 100) + '%'; }); }
  catch (e) { $('load').innerHTML = `<div>모델을 불러오지 못했습니다.<br>새로고침 해 주세요.</div><small style="color:#a9bccd">${esc(String(e))}</small>`; return; }
  $('load').remove();
  view.onTap = onTap;
  $('b-tech').onclick = () => openTech(); $('b-dip').onclick = () => openDip(); $('b-menu').onclick = () => openMenu(); $('b-test').onclick = () => openTest();
  $('endturn').onclick = () => onEndTurnButton(); $('research').onclick = () => openTech();
  const qs = new URLSearchParams(location.search);
  if (qs.get('auto')) { startNew({ nation: qs.get('nation') || 'korea', size: (qs.get('size') as MapSize) || 'small', diff: 'normal', seed: Number(qs.get('seed') || 7) }); return; }
  showStart();
}

// ---------- 시작 화면 ----------
function showStart() {
  const saved = storeGet(SAVE_KEY);
  let nat = 'korea', size: MapSize = 'normal', diff: Diff = 'normal';
  const s = el('div', { id: 'start' }); $('app').appendChild(s);
  const draw = () => {
    s.innerHTML = `<h1>천년 전선</h1><div class="sub">고대부터 근미래까지 · 나라를 골라 세계를 이끄세요 (시험판)</div>
    ${saved ? `<button class="btn gold" id="cont" style="width:100%;padding:13px;font-size:16px;margin-bottom:6px">이어 하기</button>` : ''}
    <h3>나라</h3><div class="nat-grid">${NATIONS.map(n => `<div class="natc ${n.id === nat ? 'on' : ''}" data-n="${n.id}"><span class="dot" style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${n.css};margin-right:6px"></span><b>${n.name}</b><small>${n.leader}</small><small style="color:#ffd54a">${n.bonus}</small></div>`).join('')}</div>
    <h3>지도 크기</h3><div class="seg">${(Object.keys(MAPS) as MapSize[]).map(k => `<button class="btn ${k === size ? 'on' : ''}" data-s="${k}">${MAPS[k].name}<br><small style="font-weight:400">상대 ${MAPS[k].ais}나라</small></button>`).join('')}</div>
    <h3>난이도</h3><div class="seg">${(Object.keys(DIFFS) as Diff[]).map(k => `<button class="btn ${k === diff ? 'on' : ''}" data-d="${k}">${DIFFS[k].name}</button>`).join('')}</div>
    <button class="btn gold" id="go" style="width:100%;padding:14px;font-size:17px;margin-top:6px">새 게임 시작</button>
    <a class="btn" href="units.html" target="_top" style="display:block;text-align:center;margin-top:8px;text-decoration:none">🎬 유닛 동작 보기</a>
    <div class="sub" style="margin-top:12px">승리: 정복(다른 나라 수도 모두 차지) · 과학(이주선 발사) · 점수(${MAPS[size].turns}턴 끝)</div>`;
    s.querySelectorAll<HTMLElement>('[data-n]').forEach(b => b.onclick = () => { nat = b.dataset.n!; draw(); });
    s.querySelectorAll<HTMLElement>('[data-s]').forEach(b => b.onclick = () => { size = b.dataset.s as MapSize; draw(); });
    s.querySelectorAll<HTMLElement>('[data-d]').forEach(b => b.onclick = () => { diff = b.dataset.d as Diff; draw(); });
    ($('go') as HTMLElement).onclick = () => { s.remove(); startNew({ nation: nat, size, diff }); };
    const c = document.getElementById('cont'); if (c && saved) c.onclick = () => { try { const gg = load(saved); s.remove(); startGame(gg); } catch { toast('저장한 판을 읽지 못했습니다'); } };
  };
  draw();
}
function startNew(o: { nation: string; size: MapSize; diff: Diff; seed?: number }) {
  const gg = newGame({ nation: o.nation, size: o.size, diff: o.diff, seed: o.seed });
  startGame(gg);
  toast(`${NATION[o.nation].name}의 지도자가 되었습니다. 개척자를 눌러 첫 도시를 세우세요.`, 'good', 5000);
}
function startGame(gg: Game) {
  g = gg; sel = null; skipped.clear(); view.build(g, H); view.sync(g);
  (window as unknown as { __G: unknown }).__G = { get g() { return g; }, get playing() { return playing; }, view, L, refresh, sync: () => view.sync(g), endTurn: () => doEndTurn(), select: (id: number) => { const u = unitById(g, id); if (u) selectUnit(u); }, tap: onTap };
  refresh(); autoSelect();
}

// ---------- 화면 갱신 ----------
function refresh() {
  const p = g.players[H]; const nat = NATION[p.nation]; const y = playerYield(g, p);
  const era = Math.max(0, ...p.techs.map(t => TECH[t].era));
  $('hud').innerHTML = `<span class="nat"><span class="dot" style="background:${nat.css}"></span>${nat.name}</span>
    <span>턴 <b>${g.turn}</b> · ${yearOf(g.turn)}</span><span>${ERAS[era]} 시대</span>
    <span class="res"><span>💰 ${Math.floor(p.gold)} <small>(${y.gold >= 0 ? '+' : ''}${y.gold.toFixed(0)})</small></span><span>🔬 +${y.sci.toFixed(0)}</span></span>`;
  const r = p.research;
  $('research').innerHTML = r ? `🔬 <b>${TECH[r].name}</b> · ${Math.max(1, Math.ceil((techCost(r) - p.sci) / Math.max(1, y.sci)))}턴${p.goal && p.goal !== r ? ` → 목표 ${TECH[p.goal].name}` : ''}<div class="bar"><i style="width:${Math.min(100, (p.sci / techCost(r)) * 100)}%"></i></div>` : (availableTechs(p).length ? '🔬 <b style="color:#ffd54a">연구할 기술을 고르세요</b>' : '🔬 모든 기술 완료');
  updateEndTurn(); drawPanel();
}
function nextPending() {
  const p = g.players[H];
  if (!p.research && availableTechs(p).length) return { kind: 'research' as const };
  const c = g.cities.find(c => c.owner === H && !c.build); if (c) return { kind: 'build' as const, id: c.id };
  const pu = g.units.find(u => u.owner === H && promoReady(u)); if (pu) return { kind: 'promote' as const, id: pu.id };
  const u = g.units.find(u => u.owner === H && u.moves > 0 && !u.acted && !u.fort && !u.sleep && !skipped.has(u.id)); if (u) return { kind: 'unit' as const, id: u.id };
  return null;
}
function updateEndTurn() {
  const b = $('endturn'); const n = nextPending();
  if (g.winner) { b.textContent = '결과 보기'; return; }
  b.textContent = !n ? '턴 끝내기 ▶' : n.kind === 'research' ? '연구 선택' : n.kind === 'build' ? '생산 선택' : n.kind === 'promote' ? '진급 선택 ★' : '다음 유닛';
  b.classList.toggle('gold', !n || n.kind !== 'unit'); b.classList.toggle('blue', !!n && n.kind === 'unit');
}
function onEndTurnButton() {
  if (playing) return; if (g.winner) { showEnd(); return; }
  const n = nextPending();
  if (!n) { doEndTurn(); return; }
  if (n.kind === 'research') openTech();
  else if (n.kind === 'build') { const c = cityById(g, n.id!)!; selectCity(c); view.lookAt(c.tile); }
  else if (n.kind === 'promote') { const u = unitById(g, n.id!)!; selectUnit(u); view.lookAt(u.tile); openPromo(u); }
  else { const u = unitById(g, n.id!)!; selectUnit(u); view.lookAt(u.tile); }
}
function autoSelect() { const n = nextPending(); if (n && n.kind === 'unit') { const u = unitById(g, n.id!)!; selectUnit(u); view.lookAt(u.tile); } }

// ---------- 고르기 ----------
function clearSel() { sel = null; reach = null; targets = []; strikeCity = null; view.mark([]); drawPanel(); }
function selectUnit(u: Unit) {
  sel = { kind: 'unit', id: u.id }; strikeCity = null;
  if (u.owner === H) { reach = u.moves > 0 ? reachable(g, u) : null; targets = attackTargets(g, u).filter(i => view.vis?.has(i) || !!cityAt(g, i)); } else { reach = null; targets = []; }
  const marks: { i: number; color: number; a?: number }[] = [];
  if (reach) for (const i of reach.cost.keys()) marks.push({ i, color: 0x4aa3ff, a: 0.32 });
  for (const i of targets) marks.push({ i, color: 0xff4a3a, a: 0.5 });
  // 전쟁 중이 아닌 상대도 붉은 테두리 대신 주황(공격하면 전쟁 선포)
  if (u.owner === H && u.moves > 0 && !u.acted && !defOf(u).civil) {
    const rad = defOf(u).rcs ? rangeOf(u) : 1;
    for (const o of g.units) if (o.owner !== H && !atWar(g, H, o.owner) && view.vis?.has(o.tile) && hexD(u.tile, o.tile) <= rad && hexD(u.tile, o.tile) > 0) marks.push({ i: o.tile, color: 0xff9a2a, a: 0.35 });
    for (const c of g.cities) if (c.owner !== H && !atWar(g, H, c.owner) && hexD(u.tile, c.tile) <= rad) marks.push({ i: c.tile, color: 0xff9a2a, a: 0.35 });
  }
  view.mark(marks, u.tile); drawPanel();
}
const hexD = (a: number, b: number) => { const A = g.tiles[a], B = g.tiles[b]; return (Math.abs(A.q - B.q) + Math.abs(A.q + A.r - B.q - B.r) + Math.abs(A.r - B.r)) / 2; };
function selectCity(c: City) { sel = { kind: 'city', id: c.id }; reach = null; targets = []; strikeCity = null; view.mark([], c.tile); drawPanel(); }

function onTap(i: number) {
  if (playing || $('modal').classList.contains('on')) return;
  const t = g.tiles[i]; const seen = g.players[H].seen.includes(i);
  const u = unitAt(g, i); const c = cityAt(g, i); const visible = view.vis?.has(i);
  // 도시 원거리 공격
  if (strikeCity !== null) { const sc = cityById(g, strikeCity); if (sc && cityCanStrike(g, sc).includes(i)) { cityStrike(g, sc, i); strikeCity = null; afterAction(); return; } strikeCity = null; }
  const su = sel && sel.kind === 'unit' ? unitById(g, sel.id) : undefined;
  if (su && su.owner === H) {
    // 공격
    const enemyHere = (u && u.owner !== H && visible) || (c && c.owner !== H);
    if (enemyHere && hexD(su.tile, i) <= (defOf(su).rcs ? rangeOf(su) : 1) && su.moves > 0 && !su.acted && !defOf(su).civil) {
      const owner = c && c.owner !== H ? c.owner : u!.owner;
      if (!atWar(g, H, owner)) { confirmWar(owner, () => { selectUnit(su); showPreview(su, i); }); return; }
      if (targets.includes(i)) { showPreview(su, i); return; }
    }
    if (reach && reach.cost.has(i)) { skipped.delete(su.id); moveUnit(g, su, i); afterAction(su.id); return; }
  }
  if (u && u.owner === H && !(sel && sel.kind === 'unit' && sel.id === u.id)) { selectUnit(u); return; }
  if (c && c.owner === H) { selectCity(c); return; }
  if (u && visible) { selectUnit(u); return; }
  if (c && seen) { sel = { kind: 'city', id: c.id }; view.mark([], c.tile); drawPanel(); return; }
  if (seen) { toastOnce(`${TERRAIN[t.t].name}${t.owner >= 0 ? ' · ' + NATION[g.players[t.owner].nation].name + ' 땅' : ''}${t.hut ? ' · 고대 유적(보상)' : ''}`); }
  clearSel();
}
let lastToast = ''; function toastOnce(s: string) { if (s !== lastToast) { lastToast = s; toast(s); setTimeout(() => (lastToast = ''), 1500); } }

// ---------- 사건 재생 ----------
async function drain() {
  playing = true; $('busy').classList.toggle('on', true); $('busy').textContent = '진행 중…';
  while (g.events.length) {
    const ev = g.events.shift()!; noteEvent(ev);
    try { await view.playEvent(ev); } catch (e) { console.error(e); }
  }
  view.sync(g); playing = false; $('busy').classList.remove('on');
}
function noteEvent(ev: Ev) {
  const nm = (p: number) => NATION[g.players[p].nation].name;
  const me = (p: number) => p === H;
  switch (ev.k) {
    case 'tech': if (me(ev.p)) { toast(`🔬 ${TECH[ev.tech].name} 완료! ${TECH[ev.tech].desc}`, 'tech', 4000); } break;
    case 'war': if (me(ev.a) || me(ev.b)) toast(`⚔️ ${nm(ev.a)}이(가) ${nm(ev.b)}에 전쟁을 선포했습니다`, 'war', 5000); else if (g.players[H].seen.length) toast(`${nm(ev.a)} ↔ ${nm(ev.b)} 전쟁`, 'war'); break;
    case 'peace': toast(`🕊 ${nm(ev.a)}와(과) ${nm(ev.b)} 평화`, 'good'); break;
    case 'capture': { const c = cityById(g, ev.city); if (c && (me(ev.from) || me(ev.to))) toast(me(ev.to) ? `🏰 ${c.name}을(를) 점령했습니다!` : `💔 ${c.name}을(를) 빼앗겼습니다`, me(ev.to) ? 'good' : 'war', 5000); break; }
    case 'hut': if (me(ev.owner)) toast(`🏛 고대 유적: ${ev.text}`, 'good', 3500); break;
    case 'dead': toast(me(ev.p) ? '나라가 무너졌습니다' : `☠️ ${nm(ev.p)}이(가) 멸망했습니다`, 'war', 5000); break;
    case 'built': if (me(ev.owner)) { const c = cityById(g, ev.city); if (c) toast(`🏗 ${c.name}: ${buildName(ev.what)} 완성`, 'good'); } break;
    case 'found': if (me(ev.owner)) { const c = cityById(g, ev.city); if (c) toast(`🏘 ${c.name} 세움`, 'good'); } break;
    default: break;
  }
}
async function afterAction(keepUnit?: number) {
  await drain(); applyFreeMoves(); refresh(); save_();
  if (g.winner) { showEnd(); return; }
  const u = keepUnit !== undefined ? unitById(g, keepUnit) : undefined;
  if (u && u.owner === H && (u.moves > 0 && !u.acted) ) selectUnit(u);
  else if (u && u.owner === H) { selectUnit(u); }
  else if (sel && sel.kind === 'city') { const c = cityById(g, sel.id); if (c && c.owner === H) selectCity(c); else clearSel(); }
  else clearSel();
}
async function doEndTurn() {
  if (playing) return; clearSel(); playing = true; $('busy').classList.add('on'); $('busy').textContent = '다른 나라 차례…';
  await new Promise(r => setTimeout(r, 30));
  endTurn(g); skipped.clear();
  await drain();
  applyFreeMoves(); refresh(); save_();
  if (g.winner || !g.players[H].alive) { showEnd(); return; }
  toast(`턴 ${g.turn} · ${yearOf(g.turn)}`);
  autoSelect();
}
function save_() { storeSet(SAVE_KEY, save(g)); }

// ---------- 아래 창 ----------
function drawPanel() {
  const P = $('panel'); P.innerHTML = '';
  if (!sel) return;
  if (sel.kind === 'unit') { const u = unitById(g, sel.id); if (u) P.appendChild(unitCard(u)); return; }
  const c = cityById(g, sel.id); if (c) P.appendChild(c.owner === H ? cityCard(c) : enemyCityCard(c));
}
function unitCard(u: Unit): HTMLElement {
  const d = defOf(u); const p = g.players[u.owner]; const nat = NATION[p.nation]; const mine = u.owner === H;
  const next = XP_LEVELS[u.promos.length];
  const card = el('div', { class: 'card rel', id: 'ucard' });
  const skill = SKILLS[d.cls];
  card.innerHTML = `<button class="close">×</button><div class="uhead"><div class="uicon" style="background:${nat.css}">${d.icon}</div><div><div class="uname">${d.name} <span class="tag">Lv.${level(u)}</span> ${mine ? '' : `<span class="tag">${nat.name}</span>`}</div>
    <div class="ustat">${d.civil ? '' : `<span>⚔ ${d.cs}${d.rcs ? ` · 🏹 ${d.rcs} (사거리 ${rangeOf(u)})` : ''}</span>`}<span>👣 ${u.moves}/${maxMoves(g, u)}</span>${d.civil ? '' : `<span>경험 ${u.xp}${next ? '/' + next : ''}</span>`}${u.promos.length ? `<span>★ ${u.promos.map(id => promoChoicesName(id)).join(', ')}</span>` : ''}</div></div></div>
    ${d.civil ? '' : `<div class="hpbar"><i style="width:${u.hp}%;background:${u.hp > 50 ? '#3fbf6a' : u.hp > 25 ? '#e0a020' : '#e04030'}"></i></div>${next ? `<div class="xpbar"><i style="width:${Math.min(100, (u.xp / next) * 100)}%"></i></div>` : ''}`}
    <div class="acts"></div>`;
  (card.querySelector('.close') as HTMLElement).onclick = () => clearSel();
  const acts = card.querySelector('.acts')!;
  const add = (label: string, fn: () => void, cls = '', off = false) => { const b = el('button', { class: `btn sm ${cls} ${off ? 'off' : ''}` }, label); b.onclick = fn; acts.appendChild(b); };
  if (!mine) return card;
  if (u.type === 'settler') add('🏘 도시 세우기', () => { if (canFound(g, u)) { foundCity(g, u); afterAction(); } else toast('여기에는 도시를 세울 수 없습니다(다른 도시와 4칸 이상 떨어져야 함)'); }, 'gold', !canFound(g, u));
  if (promoReady(u)) add('★ 진급', () => openPromo(u), 'gold');
  if (!d.civil) add(u.fort ? '🛡 경계 중' : '🛡 경계', () => { fortify(u); afterAction(); }, '', u.fort || u.moves <= 0);
  if (skill) add(`✨ ${skill.name}${u.cd ? ` (${u.cd}턴)` : ''}`, () => { if (useSkill(u)) { toast(`${skill.name}: ${skill.desc}`, 'good'); selectUnit(u); } }, 'blue', u.cd > 0 || u.acted);
  if (d.up) { const up = UNIT[d.up]; if (has(p, up.tech)) add(`⬆ ${up.name} (💰${upgradeCost(u)})`, () => { if (upgrade(g, u)) afterAction(u.id); else toast('우리 땅 안에서, 금이 충분하고 아직 움직이지 않았을 때 바꿀 수 있습니다'); }, '', !canUpgrade(g, u)); }
  add('⏭ 건너뛰기', () => { skipped.add(u.id); clearSel(); autoSelect(); refresh(); });
  return card;
}
function promoChoicesName(id: string) { return PROMO[id]?.name ?? id; }

function cityCard(c: City): HTMLElement {
  const y = cityYield(g, c); const card = el('div', { class: 'card rel', id: 'city' });
  const opts = buildOptions(g, c); const p = g.players[H];
  const grow = y.food > 0 ? Math.ceil((growNeed(c.pop) - c.food) / y.food) : 0;
  const strike = cityCanStrike(g, c);
  card.innerHTML = `<button class="close">×</button><div class="uhead"><div class="uicon" style="background:${NATION[p.nation].css}">${c.pop}</div><div><div class="uname">${c.capital ? '★ ' : ''}${esc(c.name)}</div>
    <div class="ustat"><span>체력 ${c.hp}/${200 + (c.buildings.includes('walls') ? 100 : 0)}</span><span>${y.food > 0 ? `${grow}턴 뒤 인구 +1` : y.food < 0 ? '굶주림!' : '성장 멈춤'}</span></div></div></div>
    <div class="yields"><span>🌾 ${y.food >= 0 ? '+' : ''}${y.food.toFixed(1)}</span><span>⚒ ${y.prod.toFixed(1)}</span><span>💰 ${y.gold.toFixed(1)}</span><span>🔬 ${y.sci.toFixed(1)}</span></div>
    ${c.buildings.length ? `<div class="ustat">건물: ${c.buildings.map(b => BUILDING[b].name).join(' · ')}</div>` : ''}
    ${c.build ? `<div style="margin-top:6px;font-size:13px">지금 만드는 것: <b>${buildName(c.build)}</b> · ${turnsFor(g, c, c.build)}턴 <span class="tag">${Math.floor(c.prodStore)}/${buildCost(g, c, c.build)}</span></div>` : `<div style="margin-top:6px;font-size:13px;color:#ffd54a">만들 것을 고르세요</div>`}
    <div class="acts"></div><div class="list"></div>`;
  (card.querySelector('.close') as HTMLElement).onclick = () => clearSel();
  const acts = card.querySelector('.acts')!;
  if (strike.length) { const b = el('button', { class: 'btn sm red' }, '🏹 도시 공격'); b.onclick = () => { strikeCity = c.id; view.mark(strike.map(i => ({ i, color: 0xff4a3a, a: 0.5 })), c.tile); toast('공격할 적을 누르세요'); }; acts.appendChild(b); }
  if (c.build && c.build !== 'spaceship') { const cost = buyCost(g, c, c.build); const b = el('button', { class: `btn sm ${p.gold >= cost ? 'gold' : 'off'}` }, `💰 ${cost}로 바로 사기`); b.onclick = () => { if (buy(g, c, c.build!)) afterAction(); else toast('금이 모자라거나 놓을 자리가 없습니다'); }; acts.appendChild(b); }
  const list = card.querySelector('.list')!;
  for (const o of opts) {
    const isUnit = !o.startsWith('b:') && o !== 'spaceship'; const d = isUnit ? UNIT[o] : null;
    const desc = o === 'spaceship' ? '과학 승리' : o.startsWith('b:') ? BUILDING[o.slice(2)].desc : d!.civil ? '새 도시를 세움(인구 -1)' : `⚔ ${d!.cs}${d!.rcs ? ` · 🏹 ${d!.rcs}` : ''} · 👣 ${d!.moves}`;
    const row = el('div', { class: `opt ${c.build === o ? 'on' : ''}` }, `<span class="n">${buildName(o)}<br><span class="d">${desc}</span></span><span class="t">${turnsFor(g, c, o)}턴</span>`);
    row.onclick = () => { setBuild(g, c, o); refresh(); selectCity(c); };
    list.appendChild(row);
  }
  return card;
}
function enemyCityCard(c: City): HTMLElement {
  const p = g.players[c.owner]; const card = el('div', { class: 'card rel' });
  card.innerHTML = `<button class="close">×</button><div class="uhead"><div class="uicon" style="background:${NATION[p.nation].css}">${c.pop}</div><div><div class="uname">${c.capital ? '★ ' : ''}${esc(c.name)} <span class="tag">${NATION[p.nation].name}</span></div><div class="ustat"><span>체력 ${c.hp}</span><span>${atWar(g, H, c.owner) ? '⚔ 전쟁 중' : '평화'}</span></div></div></div>`;
  (card.querySelector('.close') as HTMLElement).onclick = () => clearSel(); return card;
}

// ---------- 전투 예상 ----------
function showPreview(a: Unit, tile: number) {
  const f = forecast(g, a, tile); if (!f) return;
  const P = $('panel'); const card = el('div', { class: 'card rel', id: 'preview' });
  const dName = f.city ? f.city.name : defOf(f.target!).name; const dHp = f.city ? f.city.hp : f.target!.hp; const dMax = f.city ? 200 + (f.city.buildings.includes('walls') ? 100 : 0) : 100;
  const pct = (v: number) => (v / dMax) * 100;
  card.innerHTML = `<button class="close">×</button><div class="row"><b>${defOf(a).name}</b><b>${esc(dName)}</b></div>
    <div class="row"><span style="font-size:20px;font-weight:900;color:#9fd0ff">${f.sa}</span><span class="vs">VS</span><span style="font-size:20px;font-weight:900;color:#ffb0a0">${f.city || !defOf(f.target!).civil ? f.sd : '-'}</span></div>
    <div style="display:flex;gap:10px"><div class="hp2"><i style="width:${a.hp}%"></i><s style="left:${a.hp - f.dmgA}%;width:${f.dmgA}%"></s></div><div class="hp2"><i style="width:${pct(dHp)}%"></i><s style="left:${pct(dHp - f.dmgD)}%;width:${pct(f.dmgD)}%"></s></div></div>
    <div class="row" style="font-size:13px"><span>${f.ranged ? '반격 없음(원거리)' : `받는 피해 약 -${f.dmgA}`}</span><span>주는 피해 약 -${f.dmgD}${f.killD ? ' 💀' : ''}</span></div>
    <div class="mods">${f.mods.join(' · ') || '보정 없음'}</div>
    <button class="btn red" style="width:100%;padding:12px;font-size:16px" id="go-atk">⚔ 공격</button>`;
  (card.querySelector('.close') as HTMLElement).onclick = () => selectUnit(a);
  (card.querySelector('#go-atk') as HTMLElement).onclick = () => { if (attack(g, a, tile)) afterAction(a.id); };
  P.innerHTML = ''; P.appendChild(card);
}

// ---------- 창(모달) ----------
function modal(html: string, onMount?: (box: HTMLElement) => void) {
  const m = $('modal'); const box = m.querySelector('.box') as HTMLElement; box.innerHTML = `<button class="close" id="mclose">×</button>` + html; m.classList.add('on');
  ($('mclose') as HTMLElement).onclick = closeModal; if (onMount) onMount(box);
}
function closeModal() { $('modal').classList.remove('on'); }
function openTech() {
  const p = g.players[H]; const y = playerYield(g, p);
  const path = p.goal ? techPath(p, p.goal) : [];
  const cols = ERAS.map((e, ei) => `<div class="era"><h4>${e}</h4>${TECHS.filter(t => t.era === ei).map(t => {
    const done = p.techs.includes(t.id); const cur = p.research === t.id; const avail = t.req.every(r => p.techs.includes(r));
    const turns = Math.max(1, Math.ceil((techCost(t.id) - (cur ? p.sci : 0)) / Math.max(1, y.sci)));
    return `<div class="tech ${done ? 'done' : cur ? 'cur' : path.includes(t.id) ? 'path' : avail ? '' : 'lock'}" data-t="${t.id}"><b>${done ? '✔ ' : ''}${t.name}</b><small>${t.desc}</small><br><small>${done ? '완료' : `${turns}턴`}${t.req.length && !avail && !done ? ' · 필요: ' + t.req.map(r => TECH[r].name).join(', ') : ''}</small></div>`;
  }).join('')}</div>`).join('');
  modal(`<h2>🔬 기술 나무</h2><div style="font-size:12px;color:#a9bccd;margin-bottom:8px">누르면 그 기술까지 필요한 기술을 차례로 연구합니다. 과학 +${y.sci.toFixed(0)}/턴</div><div class="tree">${cols}</div>`, box => {
    box.querySelectorAll<HTMLElement>('[data-t]').forEach(b => b.onclick = () => { const id = b.dataset.t!; if (p.techs.includes(id)) return; setResearch(p, id); closeModal(); refresh(); toast(`연구: ${TECH[p.research!].name}${p.goal !== p.research ? ` → ${TECH[id].name}` : ''}`, 'tech'); });
    const cur = box.querySelector('.tech.cur, .tech:not(.done)'); cur?.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
}
function metPlayers() { const seen = new Set(g.players[H].seen); return g.players.filter(o => o.id !== H && (g.cities.some(c => c.owner === o.id && seen.has(c.tile)) || g.units.some(u => u.owner === o.id && seen.has(u.tile)))); }
function openDip() {
  const met = metPlayers();
  const rows = g.players.filter(o => o.id !== H).map(o => {
    const n = NATION[o.nation]; const isMet = met.includes(o);
    if (!o.alive) return `<div class="dip"><div class="uicon" style="background:#444">☠</div><div class="info"><b>${n.name}</b><br>멸망</div></div>`;
    if (!isMet) return `<div class="dip"><div class="uicon" style="background:#333">?</div><div class="info"><b>만나지 못한 나라</b><br>탐험해서 찾으세요</div></div>`;
    const war = atWar(g, H, o.id);
    return `<div class="dip"><div class="uicon" style="background:${n.css}">${n.name[0]}</div><div class="info"><b>${n.name}</b> · ${n.leader}<br>도시 ${g.cities.filter(c => c.owner === o.id).length} · 군사력 ${Math.round(power(g, o.id))} (우리 ${Math.round(power(g, H))}) · 점수 ${score(g, o)}<br>${war ? '<span style="color:#ff8a7a">⚔ 전쟁 중</span>' : '🕊 평화'}</div>${war ? `<button class="btn sm" data-peace="${o.id}">평화 제안</button>` : `<button class="btn sm red" data-war="${o.id}">전쟁 선포</button>`}</div>`;
  }).join('');
  modal(`<h2>🤝 외교</h2>${rows}<div style="font-size:12px;color:#a9bccd">우리 점수 ${score(g, g.players[H])} · 승리: 다른 나라 수도를 모두 차지 / 우주 개척 뒤 이주선 / ${g.maxTurn}턴에 점수 1등</div>`, box => {
    box.querySelectorAll<HTMLElement>('[data-war]').forEach(b => b.onclick = () => { declareWar(g, H, Number(b.dataset.war)); closeModal(); afterAction(); });
    box.querySelectorAll<HTMLElement>('[data-peace]').forEach(b => b.onclick = () => { const o = Number(b.dataset.peace); if (aiAcceptsPeace(g, o, H)) { makePeace(g, H, o); closeModal(); afterAction(); } else { toast(`${NATION[g.players[o].nation].name}: "아직은 싸울 만하다." (전쟁 8턴 뒤, 우리가 더 강할 때 받아들임)`, 'war', 4000); } });
  });
}
function confirmWar(owner: number, then: () => void) {
  const n = NATION[g.players[owner].nation];
  modal(`<h2>⚔ 전쟁 선포</h2><p style="font-size:15px">${n.name}와(과)는 평화 상태입니다.<br>공격하면 전쟁이 시작됩니다.</p><div class="acts" style="display:flex;gap:8px"><button class="btn red" id="yes" style="flex:1;padding:12px">전쟁 선포</button><button class="btn" id="no" style="flex:1;padding:12px">그만두기</button></div>`, () => {
    ($('yes') as HTMLElement).onclick = () => { declareWar(g, H, owner); closeModal(); g.events = g.events.filter(e => e.k !== 'war'); toast(`⚔️ ${n.name}에 전쟁을 선포했습니다`, 'war'); refresh(); then(); };
    ($('no') as HTMLElement).onclick = closeModal;
  });
}
function openPromo(u: Unit) {
  const ch = promoChoices(u);
  modal(`<h2>★ 진급 — ${defOf(u).name} Lv.${level(u)} → ${level(u) + 1}</h2><div style="font-size:12px;color:#a9bccd;margin-bottom:8px">하나를 고르세요. 진급하면 체력도 50 회복합니다.</div><div class="promo">${ch.map(p => `<div class="opt" data-p="${p.id}"><span class="n">${p.name}<br><span class="d">${p.desc}</span></span></div>`).join('')}</div>`, box => {
    box.querySelectorAll<HTMLElement>('[data-p]').forEach(b => b.onclick = () => { promote(g, u, b.dataset.p!); closeModal(); afterAction(u.id); });
  });
}
function openMenu() {
  modal(`<h2>☰ 메뉴</h2><div style="display:flex;flex-direction:column;gap:8px">
    <button class="btn" id="m-fast">연출 속도: ${view.fast ? '빠르게 (상대 이동 생략)' : '보통'}</button>
    <button class="btn" id="m-help">게임 방법</button>
    <button class="btn" id="m-save">지금 저장 (자동 저장도 됨)</button>
    <button class="btn red" id="m-new">새 게임</button></div>
    <div style="font-size:12px;color:#a9bccd;margin-top:10px">시험판 · 모델은 Meshy로 만든 것 · 진행은 이 기기에 저장됩니다.</div>`, () => {
    ($('m-fast') as HTMLElement).onclick = () => { view.fast = !view.fast; pref.fast = view.fast; storeSet(PREF_KEY, JSON.stringify(pref)); openMenu(); };
    ($('m-help') as HTMLElement).onclick = () => openHelp();
    ($('m-save') as HTMLElement).onclick = () => { save_(); toast('저장했습니다', 'good'); closeModal(); };
    ($('m-new') as HTMLElement).onclick = () => { closeModal(); showStart(); };
  });
}
// ---------- 시험 도구(대장 요청 12/03): 자원·기술·이동 넉넉히, 턴 건너뛰기 ----------
function applyFreeMoves() {
  if (!pref.freeMoves || !g) return;
  for (const u of g.units) if (u.owner === H) { u.moves = 30; u.acted = false; u.cd = 0; }
}
function openTest() {
  const p = g.players[H];
  modal(`<h2>🧪 시험 도구</h2><div style="font-size:12px;color:#a9bccd;margin-bottom:8px">시험용입니다. 본 게임에서는 뺍니다.</div>
    <div style="display:flex;flex-direction:column;gap:8px">
    <button class="btn gold" id="t-gold">💰 금 +5,000 (지금 ${Math.floor(p.gold)})</button>
    <button class="btn gold" id="t-prod">⚒ 모든 우리 도시: 만드는 것 바로 완성 + 인구 +3</button>
    <button class="btn blue" id="t-sci">🔬 기술 포인트 +2,000 (연구 중인 것부터 바로 끝남)</button>
    <button class="btn blue" id="t-sciall">🔬 지금 시대 기술 모두 끝내기</button>
    <button class="btn ${pref.freeMoves ? 'gold' : ''}" id="t-move">👣 넉넉한 이동·행동: ${pref.freeMoves ? '켜짐 (이동 30, 공격·스킬 계속 가능)' : '꺼짐'}</button>
    <button class="btn" id="t-map">🗺 지도 모두 보기</button>
    <div style="font-size:13px;color:#ffd54a;margin-top:6px">⏩ 턴 건너뛰기 (상대 나라 발전 보기 · 우리 나라는 쉬며 연구만 자동)</div>
    <div class="seg" style="margin:0">${[10, 50, 100, 150, 200].map(n => `<button class="btn" data-skip="${n}">${n}턴</button>`).join('')}</div>
    <button class="btn" id="t-stat">📊 나라별 발전 상태 보기</button></div>`, () => {
    ($('t-gold') as HTMLElement).onclick = () => { p.gold += 5000; afterTest('금 +5,000'); };
    ($('t-prod') as HTMLElement).onclick = () => {
      let n = 0;
      for (const c of g.cities.filter(c => c.owner === H)) { c.pop += 3; c.food = 0; if (c.build && c.build !== 'spaceship') { const cost = buyCost(g, c, c.build); p.gold += cost; if (buy(g, c, c.build)) n++; else p.gold -= cost; } else if (c.build === 'spaceship') c.prodStore = buildCost(g, c, 'spaceship'); }
      afterTest(`도시 ${n}곳 완성 · 인구 +3`);
    };
    ($('t-sci') as HTMLElement).onclick = () => { p.sci += 2000; finishResearch(); afterTest('기술 포인트 +2,000'); };
    ($('t-sciall') as HTMLElement).onclick = () => {
      const era = Math.min(...TECHS.filter(t => !p.techs.includes(t.id)).map(t => t.era));
      if (!isFinite(era)) { toast('모든 기술을 끝냈습니다'); return; }
      for (const t of TECHS) if (t.era <= era && !p.techs.includes(t.id)) p.techs.push(t.id);
      if (p.research && p.techs.includes(p.research)) p.research = null; if (p.goal && p.techs.includes(p.goal)) p.goal = null;
      afterTest(`${ERAS[era]} 시대 기술 모두 완료`);
    };
    ($('t-move') as HTMLElement).onclick = () => { pref.freeMoves = !pref.freeMoves; storeSet(PREF_KEY, JSON.stringify(pref)); applyFreeMoves(); refresh(); openTest(); };
    ($('t-map') as HTMLElement).onclick = () => { p.seen = g.tiles.map(t => t.i); afterTest('지도를 모두 밝혔습니다'); };
    document.querySelectorAll<HTMLElement>('[data-skip]').forEach(b => b.onclick = () => skipTurns(Number(b.dataset.skip)));
    ($('t-stat') as HTMLElement).onclick = () => openStats();
  });
}
function finishResearch() {
  const p = g.players[H];
  for (let guard = 0; guard < 40; guard++) {
    if (!p.research) { const av = availableTechs(p); if (!av.length) break; av.sort((a, b) => techCost(a.id) - techCost(b.id)); p.research = av[0].id; }
    const cost = techCost(p.research); if (p.sci < cost) break;
    p.sci -= cost; p.techs.push(p.research); toast(`🔬 ${TECH[p.research].name} 완료`, 'tech');
    if (p.goal === p.research) p.goal = null; p.research = p.goal ? techPath(p, p.goal)[0] : null;
  }
}
function afterTest(msg: string) { closeModal(); g.events = []; view.sync(g); refresh(); save_(); toast('🧪 ' + msg, 'good'); if (sel && sel.kind === 'unit') { const u = unitById(g, sel.id); if (u) selectUnit(u); } }
async function skipTurns(n: number) {
  if (playing) return; closeModal(); clearSel(); playing = true; const bi = $('busy'); bi.classList.add('on');
  const p = g.players[H]; const start = g.turn;
  for (let k = 0; k < n; k++) {
    if (!p.research) { const av = availableTechs(p); if (av.length) { av.sort((a, b) => techCost(a.id) - techCost(b.id)); p.research = av[0].id; } }
    endTurn(g); g.events = [];
    if (g.winner || !p.alive) break;
    if (k % 5 === 4) { bi.textContent = `턴 건너뛰는 중… ${k + 1}/${n}`; await new Promise(r => setTimeout(r, 0)); }
  }
  view.sync(g); playing = false; bi.classList.remove('on'); applyFreeMoves(); refresh(); save_();
  toast(`⏩ ${g.turn - start}턴 건너뜀 · 지금 ${g.turn}턴 ${yearOf(g.turn)}`, 'good', 4000);
  if (g.winner || !p.alive) { showEnd(); return; }
  openStats();
}
function openStats() {
  const rows = [...g.players].sort((a, b) => score(g, b) - score(g, a)).map(o => {
    const n = NATION[o.nation]; const cs = g.cities.filter(c => c.owner === o.id); const era = Math.max(0, ...o.techs.map(t => TECH[t].era));
    const units = g.units.filter(u => u.owner === o.id && !defOf(u).civil); const best = units.reduce((b, u) => (defOf(u).cs > (b ? defOf(b).cs : 0) ? u : b), undefined as Unit | undefined);
    return `<tr><td><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${n.css}"></span> ${n.name}${o.id === H ? ' (나)' : ''}${o.alive ? '' : ' ☠'}</td><td>${ERAS[era]}</td><td>${o.techs.length}</td><td>${cs.length}</td><td>${cs.reduce((s, c) => s + c.pop, 0)}</td><td>${units.length}${best ? '<br><small>' + defOf(best).name + '</small>' : ''}</td><td>${Math.round(power(g, o.id))}</td><td>${score(g, o)}</td><td>${o.war.map(w => NATION[g.players[w].nation].name).join(', ') || '-'}</td></tr>`;
  }).join('');
  modal(`<h2>📊 나라별 발전 상태 · ${g.turn}턴</h2><div style="overflow-x:auto;touch-action:pan-x pan-y"><table style="width:100%;border-collapse:collapse;font-size:12px;white-space:nowrap">
    <tr style="color:#ffd54a;text-align:left"><th>나라</th><th>시대</th><th>기술</th><th>도시</th><th>인구</th><th>군대</th><th>군사력</th><th>점수</th><th>전쟁 상대</th></tr>${rows}</table></div>
    <style>#modal td,#modal th{padding:6px 5px;border-bottom:1px solid #2a3a4c;vertical-align:top}</style>`);
}
function openHelp() {
  modal(`<h2>게임 방법</h2><div class="help">
  <b>1. 도시</b> — 개척자를 누르고 '도시 세우기'. 도시를 누르면 만들 것(유닛·건물)을 고릅니다. 인구가 늘면 마을이 커지고(3단계), 일하는 땅에 농장·광산이 생깁니다.<br>
  <b>2. 기술</b> — 🔬에서 목표 기술을 고르면 필요한 기술을 차례로 연구합니다. 새 기술로 새 유닛·건물이 열립니다(고대 → 정보 시대 8시대).<br>
  <b>3. 이동</b> — 유닛을 누르면 파란 칸으로 갈 수 있습니다. 숲·언덕은 이동력 2. 적 옆 칸에 들어가면 멈춥니다(통제 구역).<br>
  <b>4. 전투</b> — 빨간 칸의 적을 누르면 전투 예상이 나옵니다. 전투력 차이가 클수록 피해가 커집니다. 원거리 유닛은 반격을 받지 않습니다. 옆에 우리 편이 있으면 +2씩(측면 지원), 숲·언덕은 방어 +3.<br>
  <b>5. 진급·스킬</b> — 싸우면 경험치가 쌓이고 ★진급에서 능력을 고릅니다(Lv 최대 4). 갈래마다 스킬(돌격 함성·일제 사격·질주 등)이 있습니다. 금으로 다음 세대 유닛으로 업그레이드할 수 있습니다.<br>
  <b>6. 도시 공격</b> — 도시는 체력이 있고 스스로 활·포를 쏩니다. 체력을 0으로 만든 뒤 근접 유닛이 들어가면 점령합니다.<br>
  <b>7. 승리</b> — 정복(다른 나라 첫 수도 모두 차지) · 과학(우주 개척 뒤 이주선 발사) · 점수(마지막 턴에 1등).</div>`);
}
function showEnd() {
  const w = g.winner; const p = g.players[H];
  const won = !!w && w.p === H; const how = !w ? '' : w.how === 'domination' ? '정복 승리' : w.how === 'science' ? '과학 승리' : '점수 승리';
  const rank = [...g.players].sort((a, b) => score(g, b) - score(g, a)).map((o, i) => `${i + 1}. ${NATION[o.nation].name} ${score(g, o)}점${o.alive ? '' : ' (멸망)'}`).join('<br>');
  modal(`<h2>${won ? '🏆 승리!' : p.alive ? '패배' : '나라가 무너졌습니다'}</h2><p style="font-size:16px">${w ? `${NATION[g.players[w.p].nation].name} — ${how}` : ''}</p><p style="font-size:13px;color:#a9bccd">${rank}</p><p style="font-size:13px">턴 ${g.turn} · 우리가 무찌른 유닛 ${p.kills} · 잃은 유닛 ${p.lost}</p><button class="btn gold" id="again" style="width:100%;padding:12px">새 게임</button>`, () => { ($('again') as HTMLElement).onclick = () => { closeModal(); try { localStorage.removeItem(SAVE_KEY); } catch { /* 무시 */ } showStart(); }; });
}
function toast(text: string, kind = '', ms = 2600) {
  const t = el('div', { class: `toast ${kind}` }); t.textContent = text; const box = $('toasts'); box.appendChild(t);
  while (box.children.length > 4) box.firstChild!.remove();
  setTimeout(() => t.remove(), ms);
}
if (setupFrame()) boot();
