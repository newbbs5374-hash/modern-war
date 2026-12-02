// 등불 원정대 — 화면 틀, 캠프, HUD, 조작
import './lantern.css';
import { setupFrame } from '../frame';
import { applyResult, newSave, ROOM, Run, type Ev, type Input, type Result, type Save } from './logic';
import { FLOOR_NAME, FLOORS, HEROES, REWARD, UPGRADES, upgradeCost, type HeroId } from './data';
import { View } from './view';
import { isMuted, setMuted, sfx, unlockAudio } from './audio';

const KEY = 'lantern-save-v1';
function loadSave(): Save {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return { ...newSave(), ...JSON.parse(s) };
  } catch {
    /* 무시 */
  }
  return newSave();
}
function storeSave(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* 무시 */
  }
}

const ICON = {
  sword: '<svg viewBox="0 0 24 24"><path d="M14.5 3H21v6.5L10 20.5l-2.5.5.5-2.5zM5 15l4 4-2 2-1.5-1.5L3 22l-1-1 2.5-2.5L3 17z" fill="currentColor"/></svg>',
  dash: '<svg viewBox="0 0 24 24"><path d="M13 4l8 8-8 8v-5H3v-6h10z" fill="currentColor"/></svg>',
  spin: '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 1-8.5 6h3.2A6 6 0 1 0 12 6v3L7 4.5 12 0z" fill="currentColor"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.5 9.5-8 11-4.5-1.5-8-6-8-11V5z" fill="currentColor"/></svg>',
  fire: '<svg viewBox="0 0 24 24"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9z" fill="currentColor"/></svg>',
  frost: '<svg viewBox="0 0 24 24"><path d="M11 2h2v5l3-3 1.4 1.4L13 9.8V11h1.2l4.4-4.4L20 8l-3 3h5v2h-5l3 3-1.4 1.4-4.4-4.4H13v1.2l4.4 4.4L16 20l-3-3v5h-2v-5l-3 3-1.4-1.4 4.4-4.4V13H9.8l-4.4 4.4L4 16l3-3H2v-2h5L4 8l1.4-1.4L9.8 11H11V9.8L6.6 5.4 8 4l3 3z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z" fill="currentColor"/></svg>',
  shard: '<svg viewBox="0 0 24 24"><path d="M12 2l6 10-6 10-6-10z" fill="currentColor"/></svg>',
};
const SKILL_ICON: Record<string, [string, string]> = { knight: [ICON.spin, ICON.shield], mage: [ICON.fire, ICON.frost], rogue: [ICON.dash, ICON.dash], barbarian: [ICON.spin, ICON.fire] };

if (setupFrame()) boot();

function boot() {
  const app = document.getElementById('app')!;
  app.innerHTML = `
  <canvas id="gl"></canvas>
  <div id="dmg"></div>
  <div id="hud" hidden>
    <div class="top">
      <div class="hpbox"><div class="hpbar"><i id="hpfill"></i></div><span id="hptxt"></span></div>
      <button class="ibtn" id="pauseBtn" aria-label="멈춤">${ICON.pause}</button>
    </div>
    <div class="row2">
      <div id="floorTag"></div>
      <div id="shardTag">${ICON.shard}<b id="shardNum">0</b></div>
    </div>
    <div id="bonusBox"><b id="bonusPct">직접 조작 보너스 +0%</b><span id="comboTxt"></span></div>
    <button id="autoBtn"><span id="autoTxt">자동 전투 꺼짐</span></button>
    <canvas id="mini" width="88" height="120"></canvas>
    <div id="toast"></div>
    <div id="banner"></div>
    <div id="stick"><div id="knob"></div></div>
    <div id="pad">
      <button class="sk" id="s1Btn"><span class="ic"></span><i class="cd"></i><em></em></button>
      <button class="sk" id="s2Btn"><span class="ic"></span><i class="cd"></i><em></em></button>
      <button class="sk dodge" id="dodgeBtn"><span class="ic">${ICON.dash}</span><i class="cd"></i><em>회피</em></button>
      <button class="sk aatk" id="autoAtkBtn"><em>자동<br>공격</em><b>끔</b></button>
      <button class="sk atk" id="atkBtn"><span class="ic">${ICON.sword}</span><em>공격</em></button>
    </div>
  </div>
  <div id="screen"></div>
  `;
  const $ = (id: string) => document.getElementById(id)!;
  const canvas = $('gl') as HTMLCanvasElement;
  const screen = $('screen');
  const hud = $('hud');
  const view = new View(canvas);
  const save = loadSave();
  let run: Run | null = null;
  let mode: 'loading' | 'camp' | 'run' | 'choose' | 'result' | 'pause' = 'loading';
  let preview: Run | null = null;

  const fit = () => {
    const w = app.clientWidth;
    const h = app.clientHeight;
    view.resize(w, h);
  };
  addEventListener('resize', fit);
  fit();

  // ── 불러오기 ──
  screen.innerHTML = `<div class="load"><h1>등불 원정대</h1><p>던전 모형 불러오는 중…</p><div class="lbar"><i id="lfill"></i></div></div>`;
  view
    .load((k) => {
      const f = document.getElementById('lfill');
      if (f) f.style.width = `${Math.round(k * 100)}%`;
    })
    .then(() => showCamp())
    .catch((e) => {
      screen.innerHTML = `<div class="load"><h1>등불 원정대</h1><p>모형을 못 불러왔어요. 새로고침해 주세요.</p><small>${String(e)}</small></div>`;
    });

  // ── 캠프 ──
  function showCamp() {
    mode = 'camp';
    hud.hidden = true;
    preview = new Run(save.hero, save, 1);
    const heroCards = (Object.keys(HEROES) as HeroId[])
      .map((id) => {
        const h = HEROES[id];
        return `<button class="hero ${save.hero === id ? 'on' : ''} ${h.locked ? 'lock' : ''}" data-hero="${id}" ${h.locked ? 'disabled' : ''}>
          <b>${h.name}</b><small>${h.role}</small>${h.locked ? `<em>${h.locked}</em>` : ''}</button>`;
      })
      .join('');
    const ups = UPGRADES.map((u) => {
      const lv = save.up[u.id] ?? 0;
      const cost = upgradeCost(lv);
      const max = lv >= u.max;
      return `<div class="up"><div><b>${u.name}</b> <small>Lv ${lv}/${u.max}</small><p>${u.desc}</p></div>
        <button data-up="${u.id}" ${max || save.shards < cost ? 'disabled' : ''}>${max ? '최대' : `${ICON.shard}${cost}`}</button></div>`;
    }).join('');
    const h = HEROES[save.hero];
    screen.innerHTML = `
    <div class="camp">
      <header>
        <div><small class="eyebrow">LANTERN · 1단계 시험판</small><h1>등불 원정대</h1></div>
        <div class="bank">${ICON.shard}<b>${Math.floor(save.shards)}</b><small>빛 조각</small></div>
      </header>
      <section class="pick">
        <div class="heroes">${heroCards}</div>
        <div class="hinfo"><b>${h.name}</b> · ${h.desc}<br><small>스킬 ① ${h.s1.name}: ${h.s1.desc} · ② ${h.s2.name}: ${h.s2.desc}</small></div>
      </section>
      <section class="rule">
        <div><b>직접 플레이</b><span>보상 100% + 보너스 최대 +${Math.round(REWARD.bonusCap * 100)}%</span><small>콤보·완벽 회피·안 맞고 층 깨기·보스 직접 처치·보스 상자</small></div>
        <div><b>자동 전투</b><span>보상 ${Math.round(REWARD.autoRate * 100)}%</span><small>${save.bestCleared ? `깬 층(${save.bestCleared}층)까지만` : '한 층이라도 깨면 열려요'}</small></div>
      </section>
      <button class="go" id="goBtn">원정 떠나기 <small>던전 ${FLOORS}층 · 보스 해골 기사왕</small></button>
      <section class="ups"><h2>마을 강화</h2>${ups}</section>
      <footer>
        <span>원정 ${save.runs}번 · 보스 처치 ${save.bossKills}번 · 최고 ${save.bestScore}</span>
        <button id="muteBtn">${isMuted() ? '소리 켜기' : '소리 끄기'}</button>
        <button id="helpBtn">조작법</button>
        <button id="credBtn">만든 사람</button>
      </footer>
    </div>`;
    screen.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((b) =>
      b.addEventListener('click', () => {
        unlockAudio();
        sfx.click();
        save.hero = b.dataset.hero as HeroId;
        storeSave(save);
        showCamp();
      }),
    );
    screen.querySelectorAll<HTMLButtonElement>('[data-up]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.up!;
        const lv = save.up[id] ?? 0;
        const cost = upgradeCost(lv);
        if (save.shards < cost) return;
        unlockAudio();
        sfx.bonus();
        save.shards -= cost;
        save.up[id] = lv + 1;
        storeSave(save);
        showCamp();
      }),
    );
    $('goBtn').addEventListener('click', () => {
      unlockAudio();
      startRun();
    });
    $('muteBtn').addEventListener('click', () => {
      setMuted(!isMuted());
      showCamp();
    });
    $('helpBtn').addEventListener('click', () => modal(`<h2>조작법</h2>
      <p><b>휴대폰</b>: 왼쪽 아무 곳이나 눌러 끌면 이동, 오른쪽 버튼으로 공격(누르고 있기)·회피·스킬.</p>
      <p><b>PC</b>: WASD·방향키 이동, J 또는 스페이스 공격, K 또는 Shift 회피, U·I 또는 1·2 스킬, O 자동 공격, P 멈춤.</p>
      <p><b>자동 공격</b>: 켜 두면 적이 가까울 때 알아서 기본 공격을 해요. 움직이고 피하는 건 직접이라 보너스는 그대로예요.</p>
      <p><b>완벽 회피</b>: 바닥의 빨간 예고가 노랗게 바뀔 때 회피하면 느린 화면과 함께 보너스 +3%.</p>`));
    $('credBtn').addEventListener('click', () => modal(`<h2>만든 사람</h2>
      <p>3D 모형: KayKit Adventurers · Skeletons · Dungeon Remastered — Kay Lousberg (kaylousberg.com), CC0.</p>
      <p>게임 기획·코드: 등불 원정대 팀.</p>`));
  }

  function modal(html: string) {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="mbox">${html}<button class="mclose">닫기</button></div>`;
    m.addEventListener('click', (e) => {
      if (e.target === m || (e.target as HTMLElement).classList.contains('mclose')) m.remove();
    });
    app.appendChild(m);
  }

  // ── 원정 ──
  function startRun() {
    run = new Run(save.hero, save);
    preview = null;
    mode = 'run';
    screen.innerHTML = '';
    hud.hidden = false;
    const [i1, i2] = SKILL_ICON[save.hero];
    const h = HEROES[save.hero];
    $('s1Btn').querySelector('.ic')!.innerHTML = i1;
    $('s2Btn').querySelector('.ic')!.innerHTML = i2;
    $('s1Btn').querySelector('em')!.textContent = h.s1.name;
    $('s2Btn').querySelector('em')!.textContent = h.s2.name;
    updateAutoBtn();
  }

  function updateAutoBtn() {
    if (!run) return;
    const b = $('autoBtn');
    b.classList.toggle('on', run.auto);
    b.classList.toggle('locked', !run.autoAllowed());
    $('autoTxt').textContent = run.auto ? '자동 전투 켜짐 (보상 70%)' : run.autoAllowed() ? '자동 전투 꺼짐' : `자동 전투 잠김 · 깬 층까지만`;
  }
  $('autoBtn').addEventListener('click', () => {
    if (!run) return;
    unlockAudio();
    const err = run.setAuto(!run.auto);
    if (err) toast(err);
    else toast(run.auto ? '자동 전투: 보너스가 멈추고 보상 70%' : '직접 조작! 보너스를 모아요');
    updateAutoBtn();
  });
  $('pauseBtn').addEventListener('click', () => pause());

  function pause() {
    if (mode !== 'run' || !run) return;
    mode = 'pause';
    screen.innerHTML = `<div class="modal solid"><div class="mbox"><h2>잠깐 멈춤</h2>
      <p>${run.floor}층 · 지금까지 빛 조각 약 ${Math.round(run.manual * (1 + run.bonus) + run.autoShards)}</p>
      <button class="go" id="resume">계속하기</button>
      <button class="ghost" id="giveup">원정 끝내기(지금까지 보상 받기)</button></div></div>`;
    $('resume').addEventListener('click', () => {
      screen.innerHTML = '';
      mode = 'run';
    });
    $('giveup').addEventListener('click', () => {
      if (!run) return;
      run.phase = 'lost';
      finish();
    });
  }

  function showChoose() {
    if (!run) return;
    mode = 'choose';
    const r = run;
    const cards = r.choices
      .map((c, i) => `<button class="bless ${c.rare ? 'rare' : ''}" data-i="${i}"><b>${c.name}</b><p>${c.desc}</p>${r.bless[c.id] ? `<small>지금 ${r.bless[c.id]}단계</small>` : ''}</button>`)
      .join('');
    screen.innerHTML = `<div class="modal solid"><div class="mbox wide"><small class="eyebrow">${r.floor}층 정복</small><h2>등불의 축복을 하나 고르세요</h2>
      <div class="blessrow">${cards}</div>${r.auto ? '<p class="note">자동 전투 중: 잠시 뒤 알아서 골라요</p>' : ''}</div></div>`;
    screen.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.i))));
    if (r.auto) setTimeout(() => mode === 'choose' && run === r && pick(r.autoChoice()), 1600);
  }
  function pick(i: number) {
    if (!run || mode !== 'choose') return;
    sfx.click();
    run.choose(i);
    screen.innerHTML = '';
    mode = 'run';
    updateAutoBtn();
  }

  function finish() {
    if (!run) return;
    const r = run;
    const res: Result = r.result();
    applyResult(save, res);
    storeSave(save);
    mode = 'result';
    const pct = Math.round(res.bonus * 100);
    const log = res.bonusLog.map((b) => `<li>${b.why} <b>+${Math.round(b.v * 100)}%</b></li>`).join('') || '<li>이번엔 보너스가 없어요</li>';
    const ifManual = Math.round(res.auto / REWARD.autoRate);
    screen.innerHTML = `<div class="modal solid"><div class="mbox wide result ${res.won ? 'won' : ''}">
      <small class="eyebrow">${res.won ? '원정 성공' : '원정 끝'}</small>
      <h2>${res.won ? '해골 기사왕을 쓰러뜨렸어요!' : `${res.floor}층에서 돌아왔어요`}</h2>
      <div class="stats"><span>처치 <b>${res.kills}</b></span><span>최고 콤보 <b>${res.maxCombo}</b></span><span>완벽 회피 <b>${res.perfects}</b></span><span>시간 <b>${Math.floor(res.time / 60)}:${String(Math.floor(res.time % 60)).padStart(2, '0')}</b></span></div>
      <table>
        <tr><td>직접 모은 빛 조각</td><td>${res.manual}</td></tr>
        <tr class="hl"><td>직접 조작 보너스 (+${pct}%)</td><td>+${Math.round(res.manual * res.bonus)}</td></tr>
        <tr><td>자동 전투로 모은 조각 (70%)</td><td>${res.auto}</td></tr>
        ${res.chest ? `<tr class="hl"><td>보스 상자(직접 처치)</td><td>+${res.chest}</td></tr>` : ''}
        <tr class="sum"><td>받은 빛 조각</td><td>${ICON.shard}${res.total}</td></tr>
      </table>
      <ul class="blog">${log}</ul>
      ${res.auto > 0 ? `<p class="note">자동 대신 직접 했다면 자동분이 ${res.auto} → ${ifManual}+보너스였어요.</p>` : ''}
      <button class="go" id="toCamp">마을로 돌아가기</button></div></div>`;
    $('toCamp').addEventListener('click', () => {
      run = null;
      showCamp();
    });
  }

  // ── 알림 ──
  let toastT = 0;
  function toast(msg: string) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    toastT = 2.2;
  }
  let bannerT = 0;
  function banner(big: string, small: string) {
    const b = $('banner');
    b.innerHTML = `<b>${big}</b><small>${small}</small>`;
    b.classList.add('on');
    bannerT = 2.2;
  }
  const dmgLayer = $('dmg');
  const nums: { el: HTMLElement; x: number; y: number; z: number; t: number }[] = [];
  function dmgNum(x: number, z: number, v: number, cls: string) {
    const el = document.createElement('span');
    el.className = 'num ' + cls;
    el.textContent = String(v);
    dmgLayer.appendChild(el);
    nums.push({ el, x: x + (Math.random() - 0.5) * 0.8, y: 2.8, z, t: 0.8 });
    if (nums.length > 40) nums.shift()!.el.remove();
  }
  function floatText(text: string, cls: string) {
    if (!run) return;
    const el = document.createElement('span');
    el.className = 'num ' + cls;
    el.textContent = text;
    dmgLayer.appendChild(el);
    nums.push({ el, x: run.hero.x, y: 3.6, z: run.hero.z, t: 1.1 });
  }

  function handleEvents(evs: Ev[]) {
    if (!run) return;
    for (const ev of evs) {
      switch (ev.t) {
        case 'hit':
          dmgNum(ev.x, ev.z, ev.v, ev.hero ? 'hurt' : ev.crit ? 'crit' : '');
          if (!ev.hero) sfx.hit(ev.crit);
          break;
        case 'heal':
          floatText(`+${ev.v}`, 'heal');
          sfx.bonus();
          break;
        case 'hurt':
          sfx.hurt();
          app.classList.remove('ouch');
          void app.offsetWidth;
          app.classList.add('ouch');
          break;
        case 'swing':
          sfx.swing();
          break;
        case 'fire':
          if (ev.id === run.hero.id) sfx.bolt();
          break;
        case 'dodge':
          sfx.dodge();
          break;
        case 'perfect':
          sfx.perfect();
          floatText('완벽 회피!', 'perfect');
          break;
        case 'bonus':
          sfx.bonus();
          if (ev.why !== '완벽 회피') floatText(`${ev.why} +${Math.round(ev.v * 100)}%`, 'bonus');
          break;
        case 'boom':
          if (ev.kind === 'frost') sfx.frost();
          else if (ev.kind === 'slam') sfx.bossSlam();
          else sfx.boom();
          break;
        case 'orb':
          sfx.orb();
          break;
        case 'die':
          sfx.die();
          if (ev.boss) banner('해골 기사왕 처치!', run.chest ? `보스 상자 +${run.chest}` : '자동 전투로 잡아 상자는 없어요');
          break;
        case 'spawn':
          if (run.enemies.find((e) => e.id === ev.id)?.type === 'boss') {
            sfx.spawn();
            banner('해골 기사왕', '바닥의 빨간 예고를 피하세요');
          }
          break;
        case 'floor':
          sfx.floor();
          banner(`${ev.floor}층`, FLOOR_NAME[ev.floor]);
          updateAutoBtn();
          break;
        case 'autoOff':
          toast(ev.why);
          updateAutoBtn();
          break;
        case 'clear':
          floatText(`${ev.floor}층 정복`, 'bonus');
          break;
        case 'won':
          sfx.win();
          break;
        case 'lost':
          sfx.lose();
          break;
        default:
          break;
      }
    }
  }

  // ── 조작 ──
  const keys = new Set<string>();
  const edge = { dodge: false, s1: false, s2: false };
  let atkHeld = false;
  let autoAtk = false;
  try {
    autoAtk = localStorage.getItem('lantern-autoatk') === '1';
  } catch {
    /* 무시 */
  }
  const paintAutoAtk = () => {
    const b = $('autoAtkBtn');
    b.classList.toggle('on', autoAtk);
    b.querySelector('b')!.textContent = autoAtk ? '켬' : '끔';
  };
  paintAutoAtk();
  $('autoAtkBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    unlockAudio();
    sfx.click();
    autoAtk = !autoAtk;
    paintAutoAtk();
    try {
      localStorage.setItem('lantern-autoatk', autoAtk ? '1' : '0');
    } catch {
      /* 무시 */
    }
    toast(autoAtk ? '자동 공격 켬: 적이 가까우면 알아서 휘둘러요(보너스 그대로)' : '자동 공격 끔');
  });
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (keys.has(k)) return;
    keys.add(k);
    unlockAudio();
    if (k === 'k' || k === 'shift') edge.dodge = true;
    if (k === 'u' || k === '1') edge.s1 = true;
    if (k === 'i' || k === '2') edge.s2 = true;
    if (k === 'p' || k === 'escape') pause();
    if (k === 'o') $('autoAtkBtn').dispatchEvent(new PointerEvent('pointerdown'));
    if (k === ' ') e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0 && mode === 'run') atkHeld = true;
  });
  addEventListener('mouseup', () => (atkHeld = false));

  // 이동 막대(왼쪽 아무 곳)
  const stick = $('stick');
  const knob = $('knob');
  let stickId = -1;
  let sx = 0;
  let sy = 0;
  let smx = 0;
  let smz = 0;
  hud.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const r = app.getBoundingClientRect();
    if (e.clientX - r.left > r.width * 0.6 || stickId !== -1) return;
    unlockAudio();
    stickId = e.pointerId;
    sx = e.clientX;
    sy = e.clientY;
    stick.style.left = `${e.clientX - r.left}px`;
    stick.style.top = `${e.clientY - r.top}px`;
    stick.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  });
  hud.addEventListener('pointermove', (e) => {
    if (e.pointerId !== stickId) return;
    const dx = e.clientX - sx;
    const dy = e.clientY - sy;
    const l = Math.hypot(dx, dy);
    const m = 46;
    const k = l > m ? m / l : 1;
    knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
    smx = l > 6 ? (dx / Math.max(l, m)) : 0;
    smz = l > 6 ? (dy / Math.max(l, m)) : 0;
  });
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = -1;
    smx = smz = 0;
    stick.classList.remove('on');
  };
  hud.addEventListener('pointerup', endStick);
  hud.addEventListener('pointercancel', endStick);
  const hold = (id: string, on: () => void, off?: () => void) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      unlockAudio();
      b.classList.add('down');
      on();
    });
    const up = () => {
      b.classList.remove('down');
      off?.();
    };
    b.addEventListener('pointerup', up);
    b.addEventListener('pointerleave', up);
    b.addEventListener('pointercancel', up);
  };
  hold('atkBtn', () => (atkHeld = true), () => (atkHeld = false));
  hold('dodgeBtn', () => (edge.dodge = true));
  hold('s1Btn', () => (edge.s1 = true));
  hold('s2Btn', () => (edge.s2 = true));

  function readInput(): Input {
    let mx = smx;
    let mz = smz;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    const inp: Input = { mx, mz, attack: atkHeld || keys.has('j') || keys.has(' '), dodge: edge.dodge, s1: edge.s1, s2: edge.s2, autoAtk };
    edge.dodge = edge.s1 = edge.s2 = false;
    return inp;
  }

  // ── 반복 ──
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function loop(now: number) {
    requestAnimationFrame(loop);
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === 'loading') return;
    if (view.slowMo > 0) {
      view.slowMo -= dt;
      dt *= 0.3;
    }
    const evs: Ev[] = [];
    if (run && mode === 'run') {
      acc += dt;
      const inp = readInput();
      let first = true;
      while (acc >= STEP) {
        run.step(STEP, first ? inp : { ...inp, dodge: false, s1: false, s2: false });
        first = false;
        evs.push(...run.events);
        run.events.length = 0;
        acc -= STEP;
      }
      handleEvents(evs);
      if (run.phase === 'choose') showChoose();
      else if (run.phase === 'won' || run.phase === 'lost') {
        const r = run;
        mode = 'result';
        setTimeout(() => run === r && finish(), r.phase === 'won' ? 2200 : 1600);
      }
    } else readInput();
    const shown = run ?? preview;
    if (shown) view.frame(shown, dt, evs);
    if (run) updateHud(run);
    // 숫자 띄우기
    for (const n of nums) {
      n.t -= dt;
      n.y += dt * 1.6;
      const p = view.project(n.x, n.y, n.z);
      n.el.style.transform = `translate(${p.x * app.clientWidth}px, ${p.y * app.clientHeight}px) translate(-50%,-50%)`;
      n.el.style.opacity = String(Math.min(1, n.t * 3));
    }
    while (nums.length && nums[0].t <= 0) nums.shift()!.el.remove();
    if (toastT > 0) {
      toastT -= dt;
      if (toastT <= 0) $('toast').classList.remove('on');
    }
    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) $('banner').classList.remove('on');
    }
  }
  requestAnimationFrame(loop);

  function updateHud(r: Run) {
    const h = r.hero;
    ($('hpfill') as HTMLElement).style.width = `${(h.hp / h.maxHp) * 100}%`;
    $('hptxt').textContent = `${Math.ceil(h.hp)} / ${h.maxHp}`;
    $('floorTag').textContent = `${r.floor} / ${FLOORS}층 · ${FLOOR_NAME[r.floor]}`;
    $('shardNum').textContent = String(Math.round(r.manual * (1 + r.bonus) + r.autoShards));
    $('bonusPct').textContent = r.auto ? '자동 전투 중 · 보너스 멈춤' : `직접 조작 보너스 +${Math.round(r.bonus * 100)}%`;
    $('bonusBox').classList.toggle('auto', r.auto);
    $('bonusBox').classList.toggle('max', r.bonus >= REWARD.bonusCap - 1e-6);
    $('comboTxt').textContent = r.combo >= 2 ? `콤보 ×${r.combo}` : '';
    const cd = (id: string, left: number, total: number) => {
      const el = $(id).querySelector('.cd') as HTMLElement;
      const k = Math.max(0, left / total);
      el.style.background = k > 0 ? `conic-gradient(rgba(5,8,14,.72) ${k * 360}deg, transparent 0)` : 'transparent';
    };
    cd('s1Btn', r.s1T, r.def.s1.cd * r.cdr());
    cd('s2Btn', r.s2T, r.def.s2.cd * r.cdr());
    cd('dodgeBtn', r.dodgeT, r.dodgeCd());
    drawMini(r);
  }

  // 작은 지도(큰 맵에서 적 무리와 출구 보기)
  const mini = $('mini') as HTMLCanvasElement;
  const mg = mini.getContext('2d')!;
  let miniT = 0;
  function drawMini(r: Run) {
    miniT -= 1;
    if (miniT > 0) return;
    miniT = 6;
    const W = mini.width;
    const H = mini.height;
    const sx = W / (ROOM.hw * 2);
    const sz = H / (ROOM.hh * 2);
    const px = (x: number) => (x + ROOM.hw) * sx;
    const pz = (z: number) => (z + ROOM.hh) * sz;
    mg.clearRect(0, 0, W, H);
    mg.fillStyle = 'rgba(8,12,20,0.72)';
    mg.fillRect(0, 0, W, H);
    mg.strokeStyle = 'rgba(255,255,255,0.25)';
    mg.strokeRect(0.5, 0.5, W - 1, H - 1);
    mg.fillStyle = 'rgba(255,255,255,0.18)';
    for (const p of r.props) if (p.kind.startsWith('pillar')) mg.fillRect(px(p.x) - 1.5, pz(p.z) - 1.5, 3, 3);
    const clear = r.phase !== 'fight';
    mg.fillStyle = clear ? '#8fe3ff' : 'rgba(143,227,255,0.35)';
    mg.fillRect(W / 2 - 6, 0, 12, 3);
    for (const e of r.enemies) {
      if (e.state === 'dead') continue;
      mg.fillStyle = e.type === 'boss' ? '#ff4a3a' : '#e06a6a';
      const s = e.type === 'boss' ? 5 : 2.4;
      mg.fillRect(px(e.x) - s / 2, pz(e.z) - s / 2, s, s);
    }
    mg.fillStyle = '#ffd36b';
    mg.beginPath();
    mg.arc(px(r.hero.x), pz(r.hero.z), 3.2, 0, Math.PI * 2);
    mg.fill();
  }
}
