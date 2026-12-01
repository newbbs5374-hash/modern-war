// 최후 방어선 — 시작점(화면 틀·불러오기·조작·화면 글자)
import { setupFrame } from '../frame';
import './defense.css';
import { loadModels } from './models';
import { View, snapshots, TOWER_MODEL } from './view';
import { DIFFS, ENEMIES, Game, PADS, TOWERS, TOWER_IDS, WAVES, type Difficulty, type EnemyId, type GameEvent, type Tower, type TowerId } from './logic';
import { isMuted, play, setMuted, unlockAudio } from './audio';

const CREDITS: [string, string, string][] = [
  ['기관총 사수', 'Modern tactical soldier · ItsKrish7', 'CC BY 4.0'],
  ['모래주머니 진지', '00amza', 'CC BY 4.0'],
  ['K2 전차', 'jjj0605', 'CC BY 4.0'],
  ['K9 자주포', 'Muhamad Mirza Arrafi', 'CC BY 4.0'],
  ['비호 대공포', '신스의타', 'CC BY 4.0'],
  ['패트리어트', 'Snicks Game Development', 'CC BY 4.0'],
  ['전자전 차량(ZIL-131)', 'Muhamad Mirza Arrafi', 'CC BY 4.0'],
  ['적 보병', 'Kolos Studios', 'CC BY 4.0'],
  ['무인 전투차(Ratel X)', 'FLIGHTCLUB', 'CC BY 4.0'],
  ['장갑차', 'Tom Zimmermann', 'CC BY 4.0'],
  ['탄도미사일 발사차(MAZ-543)', 'Muhamad Mirza Arrafi', 'CC BY 4.0'],
  ['중장갑 돌파 전차', 'zhe_kan', 'CC BY 4.0'],
  ['자폭 드론', 'Chenzoss', 'CC BY 4.0'],
  ['드론 떼', 'Yahor Yurkavets', 'CC BY 4.0'],
  ['정찰 무인기(MQ-9)', 'Tyler V Howell', 'CC BY 4.0'],
  ['공격 헬기(AH-64D)', 'Muhamad Mirza Arrafi', 'CC BY 4.0'],
  ['건쉽(AC-130)', 'SIpriv', 'CC BY 4.0'],
  ['F-35 공습', 'SIpriv', 'CC BY 4.0'],
  ['순항 미사일', 'rickslash', 'CC BY 4.0'],
  ['지휘소 레이더', 'Muhamad Mirza Arrafi', 'CC BY 4.0'],
  ['벙커', 'Golden', 'CC BY 4.0'],
  ['대전차 장애물', 'Gerhald', 'CC BY 4.0'],
  ['바리케이드', 'Kolos Studios', 'CC BY 4.0'],
  ['무너진 건물', 'ribot02 · local.yany · RayznGames', 'CC BY 4.0'],
  ['적 전차·나무·바위·집·소품', 'Quaternius', 'CC0'],
];

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const h = (tag: string, cls = '', html = ''): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* 무시 */
    }
  },
};

if (setupFrame()) start();

function start(): void {
  document.title = '최후 방어선 — 현대전 기지 방어 (시험판)';
  const app = $('#app');
  app.innerHTML = `
  <canvas id="cv"></canvas>
  <div id="floats"></div>
  <div id="hud" class="hide">
    <div class="hud-row">
      <div class="chip base"><i class="ico shield"></i><div class="hpbar"><b></b></div><span id="baseTxt">20</span></div>
      <div class="chip gold"><i class="ico coin"></i><span id="goldTxt">0</span></div>
      <div class="chip wave"><small>공격</small><span id="waveTxt">0/15</span></div>
      <button class="rbtn" id="speedBtn" aria-label="빠르기">▶</button>
      <button class="rbtn" id="pauseBtn" aria-label="멈춤">❚❚</button>
    </div>
  </div>
  <div id="hint" class="hide"></div>
  <div id="banner" class="hide"></div>
  <div id="bottom" class="hide">
    <div class="supports">
      <button class="sup" id="sup-strike"><span class="sup-ico">✈</span><b>공습</b><i class="cd"></i></button>
      <button class="sup" id="sup-cruise"><span class="sup-ico">🚀</span><b>미사일</b><i class="cd"></i></button>
    </div>
    <div class="next glass">
      <div class="next-top"><b id="nextTitle"></b><span id="nextSub"></span></div>
      <div class="next-row"><div id="nextFoes" class="foes"></div><button id="goBtn" class="go">공격 개시</button></div>
    </div>
  </div>
  <div id="sheet" class="hide"></div>
  <div id="modal" class="hide"></div>
  <div id="title">
    <div class="t-top">
      <div class="t-kicker">현대전 기지 방어 · 시험판</div>
      <h1>최후 방어선</h1>
      <div class="t-sub">LAST LINE</div>
    </div>
    <div class="t-box glass">
      <div id="loadBox"><div class="load-bar"><b id="loadBar"></b></div><small id="loadTxt">3D 모형 불러오는 중…</small></div>
      <div id="menuBox" class="hide">
        <div class="t-diff" id="diffs"></div>
        <button class="go big" id="startBtn">작전 시작</button>
        <div class="t-links"><button id="helpBtn">조작법</button><button id="credBtn">만든 사람</button><button id="muteBtn"></button></div>
        <small id="bestTxt" class="best"></small>
      </div>
    </div>
  </div>`;

  const cv = $<HTMLCanvasElement>('#cv');
  const view = new View(cv);
  let game: Game | null = null;
  let diff: Difficulty = DIFFS[Number(store.get('ll-diff') ?? 1)] ?? DIFFS[1];
  let speed = 1;
  let paused = false;
  let thumbs: Record<string, string> = {};
  let selPad = -1;
  let selTower: Tower | null = null;
  let pick: TowerId | null = null;
  let built = 0;
  const tutorial = store.get('ll-tut') !== '1';

  const resize = () => {
    const w = app.clientWidth,
      hh = app.clientHeight;
    view.margins.top = 64;
    view.margins.bottom = 150;
    view.resize(w, hh);
  };
  addEventListener('resize', resize);
  resize();

  // 떠오르는 글자(+돈, -체력)
  const floats = $('#floats');
  view.onFloat = (x, y, z, text, cls) => {
    const p = view.toScreen(x, y, z);
    const el = h('div', 'float ' + cls, text);
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    floats.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  };

  // 불러오기
  loadModels((k) => ($('#loadBar').style.width = Math.round(k * 100) + '%')).then(() => {
    view.buildWorld();
    view.attach(new Game(diff));
    const keys = [...TOWER_IDS.map((t) => TOWER_MODEL[t]), ...Object.keys(ENEMIES).map((e) => 'e_' + e)];
    thumbs = snapshots(keys);
    // 배경 장면(제목 화면 뒤): 부대 몇 개를 미리 세워 보여 줌
    const demo = new Game({ ...DIFFS[0], gold: 9999 });
    [
      [5, 'mg'],
      [6, 'tank'],
      [2, 'arty'],
      [9, 'aa'],
      [10, 'sam'],
      [13, 'ew'],
      [14, 'tank'],
    ].forEach(([p, t]) => demo.build(p as number, t as TowerId));
    demo.events.length = 0;
    demo.startWave();
    game = demo;
    view.attach(demo);
    $('#loadBox').classList.add('hide');
    $('#menuBox').classList.remove('hide');
    renderMenu();
  });

  function renderMenu(): void {
    const box = $('#diffs');
    box.innerHTML = '';
    DIFFS.forEach((d, i) => {
      const b = h('button', 'dchip' + (d === diff ? ' on' : ''), `<b>${d.name}</b><small>기지 ${d.base} · 보급 ${d.gold}</small>`);
      b.onclick = () => {
        unlockAudio();
        play('click');
        diff = d;
        store.set('ll-diff', String(i));
        renderMenu();
      };
      box.appendChild(b);
    });
    $('#muteBtn').textContent = isMuted() ? '🔇 소리 꺼짐' : '🔊 소리 켜짐';
    const best = JSON.parse(store.get('ll-best') ?? '{}') as Record<string, number>;
    const bt = DIFFS.filter((d) => best[d.id]).map((d) => `${d.name} ${'★'.repeat(best[d.id])}`);
    $('#bestTxt').textContent = bt.length ? '최고 기록 · ' + bt.join('  ') : '';
  }
  $('#muteBtn').onclick = () => {
    unlockAudio();
    setMuted(!isMuted());
    renderMenu();
  };
  $('#helpBtn').onclick = () => {
    unlockAudio();
    play('click');
    showHelp();
  };
  $('#credBtn').onclick = () => {
    unlockAudio();
    play('click');
    showCredits();
  };
  $('#startBtn').onclick = () => {
    unlockAudio();
    play('build');
    newGame();
  };

  function newGame(): void {
    game = new Game(diff, (Math.random() * 1e9) | 0);
    view.attach(game);
    view.mode = 'play';
    view.zoom = 1;
    view.pan.set(0, 0, 0);
    view.fitCamera();
    paused = false;
    speed = 1;
    built = 0;
    closeSheet();
    $('#title').classList.add('hide');
    $('#hud').classList.remove('hide');
    $('#bottom').classList.remove('hide');
    $('#modal').classList.add('hide');
    $('#speedBtn').textContent = '▶';
    updateHud(true);
    if (tutorial) showHint('빛나는 <b>육각 자리</b>를 눌러 부대를 세우세요', 0);
  }

  /* ───────── 화면 글자 ───────── */
  let lastGold = -1,
    lastBase = -1,
    lastWave = -1,
    lastIn = false;
  function updateHud(force = false): void {
    if (!game || view.mode !== 'play') return;
    const g = game;
    if (force || g.gold !== lastGold) {
      $('#goldTxt').textContent = String(g.gold);
      lastGold = g.gold;
      if (!$('#sheet').classList.contains('hide')) refreshSheet();
    }
    if (force || g.baseHp !== lastBase) {
      $('#baseTxt').textContent = String(g.baseHp);
      ($('.hpbar b') as HTMLElement).style.width = (g.baseHp / g.baseMax) * 100 + '%';
      $('.chip.base').classList.toggle('low', g.baseHp / g.baseMax < 0.35);
      if (!force && lastBase > g.baseHp) {
        $('.chip.base').classList.remove('bump');
        void $('.chip.base').offsetWidth;
        $('.chip.base').classList.add('bump');
      }
      lastBase = g.baseHp;
    }
    if (force || g.wave !== lastWave || g.inWave !== lastIn) {
      lastWave = g.wave;
      lastIn = g.inWave;
      $('#waveTxt').textContent = `${g.wave}/${g.totalWaves}`;
      const nw = g.nextWave();
      const go = $<HTMLButtonElement>('#goBtn');
      if (g.inWave) {
        $('#nextTitle').textContent = `${g.wave}번째 공격 막는 중`;
        $('#nextSub').textContent = WAVES[g.wave - 1].title;
        renderFoes(WAVES[g.wave - 1].groups);
        go.disabled = true;
        go.textContent = '교전 중';
        go.classList.remove('pulse');
      } else if (nw) {
        $('#nextTitle').textContent = `다음 ${g.wave + 1}번째 공격`;
        $('#nextSub').textContent = nw.title;
        renderFoes(nw.groups);
        go.disabled = false;
        go.classList.toggle('pulse', g.wave === 0 ? built > 0 : true);
      }
    }
    // 쉬는 시간 카운트
    const go = $<HTMLButtonElement>('#goBtn');
    if (!g.inWave && g.nextWave()) {
      if (g.nextAuto > 0) go.innerHTML = `지금 출격 <small>+${Math.round(g.nextAuto * 1.5)} · ${Math.ceil(g.nextAuto)}초</small>`;
      else go.innerHTML = '공격 개시';
    }
    for (const s of g.support) {
      const b = $<HTMLButtonElement>('#sup-' + s.id);
      const k = s.left / s.cd;
      (b.querySelector('.cd') as HTMLElement).style.height = k * 100 + '%';
      const ready = s.left <= 0 && g.enemies.some((e) => s.id === 'cruise' || !e.def.air);
      b.classList.toggle('ready', ready);
      b.disabled = !ready;
    }
  }
  function renderFoes(groups: { e: EnemyId; n: number }[]): void {
    const m = new Map<EnemyId, number>();
    for (const gr of groups) m.set(gr.e, (m.get(gr.e) ?? 0) + gr.n);
    const box = $('#nextFoes');
    box.innerHTML = '';
    for (const [e, n] of m) {
      const d = ENEMIES[e];
      const el = h('div', 'foe' + (d.air ? ' air' : '') + (d.boss ? ' boss' : ''), `<img src="${thumbs['e_' + e] ?? ''}" alt=""><span>×${n}</span>`);
      el.title = d.name;
      box.appendChild(el);
    }
  }

  let hintTimer = 0;
  function showHint(html: string, ms: number): void {
    const el = $('#hint');
    el.innerHTML = html;
    el.classList.remove('hide');
    clearTimeout(hintTimer);
    if (ms) hintTimer = window.setTimeout(() => el.classList.add('hide'), ms);
  }
  function hideHint(): void {
    $('#hint').classList.add('hide');
  }
  let bannerTimer = 0;
  function banner(big: string, small: string, img?: string, cls = ''): void {
    const el = $('#banner');
    el.className = 'banner ' + cls;
    el.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}<div><b>${big}</b><small>${small}</small></div>`;
    clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => el.classList.add('hide'), 2600);
  }

  /* ───────── 아래 판(짓기·부대 정보) ───────── */
  function closeSheet(): void {
    $('#sheet').classList.add('hide');
    selPad = -1;
    selTower = null;
    pick = null;
    view.selPad = -1;
    view.hideRange();
  }
  function openBuild(pad: number): void {
    selPad = pad;
    selTower = null;
    pick = null;
    view.selPad = pad;
    view.hideRange();
    refreshSheet();
    $('#sheet').classList.remove('hide');
  }
  function openTower(t: Tower): void {
    selTower = t;
    selPad = t.pad;
    view.selPad = -1;
    refreshSheet();
    $('#sheet').classList.remove('hide');
    view.showRange(t.x, t.z, t.def.lv[t.lv].range);
  }
  const hitsTag = (x: string) => (x === 'ground' ? '<em class="tg g">지상</em>' : x === 'air' ? '<em class="tg a">공중</em>' : '<em class="tg g">지상</em><em class="tg a">공중</em>');
  function refreshSheet(): void {
    if (!game) return;
    const g = game;
    const sh = $('#sheet');
    if (selTower) {
      const t = selTower,
        L = t.def.lv[t.lv],
        N = t.def.lv[t.lv + 1];
      const stat = (name: string, v: number, max: number, nv?: number) =>
        `<div class="st"><span>${name}</span><div class="sb"><b style="width:${Math.min(100, (v / max) * 100)}%"></b>${nv ? `<i style="width:${Math.min(100, (nv / max) * 100)}%"></i>` : ''}</div></div>`;
      const dps = (l: typeof L) => l.dmg * l.rate;
      const cost = g.upgradeCost(t);
      sh.innerHTML = `<div class="sheet-in glass tower">
        <button class="x" id="shx">✕</button>
        <div class="tw-head"><img src="${thumbs[TOWER_MODEL[t.def.id]] ?? ''}" alt=""><div><b>${t.def.name}</b><div class="lv">${'★'.repeat(t.lv + 1)}${'<s>★</s>'.repeat(2 - t.lv)}</div><small>${t.def.role} ${hitsTag(t.def.hits)} · 격파 ${t.kills}</small></div></div>
        <div class="stats">
          ${stat(t.def.proj === 'aura' ? '감속' : '화력', t.def.proj === 'aura' ? (L.slow ?? 0) * 100 : dps(L), t.def.proj === 'aura' ? 60 : 200, N ? (t.def.proj === 'aura' ? (N.slow ?? 0) * 100 : dps(N)) : undefined)}
          ${stat('사거리', L.range, 11.5, N?.range)}
        </div>
        <div class="acts">
          ${N ? `<button class="up" id="upBtn" ${g.gold < cost ? 'disabled' : ''}><b>강화</b><small><i class="ico coin"></i>${cost}</small></button>` : `<button class="up" disabled><b>최고 단계</b></button>`}
          <button class="sell" id="sellBtn"><b>판매</b><small>+${g.refund(t)}</small></button>
        </div></div>`;
      $('#shx').onclick = closeSheet;
      const ub = document.getElementById('upBtn');
      if (ub)
        ub.onclick = () => {
          if (g.upgrade(t)) {
            refreshSheet();
            view.showRange(t.x, t.z, t.def.lv[t.lv].range);
          }
        };
      $('#sellBtn').onclick = () => {
        g.sell(t);
        closeSheet();
      };
      return;
    }
    if (selPad < 0) return;
    const cards = TOWER_IDS.map((id) => {
      const d = TOWERS[id],
        c = d.lv[0].cost,
        ok = g.gold >= c;
      return `<button class="card ${ok ? '' : 'poor'} ${pick === id ? 'pick' : ''}" data-id="${id}">
        <img src="${thumbs[TOWER_MODEL[id]] ?? ''}" alt=""><b>${d.name}</b><small class="cost"><i class="ico coin"></i>${c}</small><div class="tags">${hitsTag(d.hits)}</div>
        ${pick === id ? `<div class="confirm">${ok ? '한 번 더 눌러 건설' : '보급 부족'}</div>` : ''}</button>`;
    }).join('');
    const pd = pick ? TOWERS[pick] : null;
    sh.innerHTML = `<div class="sheet-in glass build"><button class="x" id="shx">✕</button>
      <div class="sheet-title">${pd ? `<b>${pd.name}</b> · ${pd.desc}` : '<b>부대 세우기</b> · 카드를 눌러 살펴보고, 한 번 더 누르면 세워요'}</div>
      <div class="cards">${cards}</div></div>`;
    $('#shx').onclick = closeSheet;
    sh.querySelectorAll<HTMLButtonElement>('.card').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.id as TowerId;
        play('click');
        if (pick === id) {
          if (g.build(selPad, id)) {
            built++;
            if (tutorial && built === 1) showHint('좋아요! 준비되면 아래 <b>공격 개시</b>를 누르세요', 5000);
            else hideHint();
            closeSheet();
            updateHud(true);
          }
          return;
        }
        pick = id;
        const p = PADS[selPad];
        view.showRange(p.x, p.z, TOWERS[id].lv[0].range, g.gold >= TOWERS[id].lv[0].cost);
        refreshSheet();
      };
    });
  }

  /* ───────── 누르기 ───────── */
  // 한 손가락: 누르기(짓기) · 끌기(확대했을 때 옮기기) / 두 손가락·휠: 확대
  const ptrs = new Map<number, { x: number; y: number }>();
  let down: { x: number; y: number } | null = null;
  let gesture = false;
  let pinch0 = 0,
    zoom0 = 1;
  cv.addEventListener('pointerdown', (e) => {
    unlockAudio();
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) {
      down = { x: e.clientX, y: e.clientY };
      gesture = false;
    } else if (ptrs.size === 2) {
      gesture = true;
      const [a, b] = [...ptrs.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      zoom0 = view.zoom;
    }
  });
  cv.addEventListener('pointermove', (e) => {
    const prev = ptrs.get(e.pointerId);
    if (!prev || view.mode !== 'play') return;
    const cur = { x: e.clientX, y: e.clientY };
    if (ptrs.size === 2) {
      ptrs.set(e.pointerId, cur);
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) view.setView(zoom0 * (d / pinch0), view.pan.clone());
      return;
    }
    if (down && Math.hypot(cur.x - down.x, cur.y - down.y) > 14) gesture = true;
    if (gesture && view.zoom > 1.01) {
      const p0 = view.groundAt(prev.x, prev.y),
        p1 = view.groundAt(cur.x, cur.y);
      if (p0 && p1) view.setView(view.zoom, view.pan.clone().add(p0.sub(p1)));
    }
    ptrs.set(e.pointerId, cur);
  });
  const endPtr = (e: PointerEvent) => {
    const had = ptrs.has(e.pointerId);
    ptrs.delete(e.pointerId);
    if (!had || ptrs.size > 0) return;
    const wasGesture = gesture;
    down = null;
    if (wasGesture || !game || view.mode !== 'play') return;
    tapAt(e.clientX, e.clientY);
  };
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', (e) => {
    ptrs.delete(e.pointerId);
    gesture = true;
  });
  cv.addEventListener(
    'wheel',
    (e) => {
      if (view.mode !== 'play') return;
      e.preventDefault();
      view.setView(view.zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), view.pan.clone());
    },
    { passive: false },
  );
  function tapAt(x: number, y: number): void {
    if (!game) return;
    const p = view.groundAt(x, y);
    if (!p) return closeSheet();
    let best = -1,
      bd = 2.0;
    PADS.forEach((q, i) => {
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best < 0) return closeSheet();
    play('click');
    const t = game.towers[best];
    if (t) openTower(t);
    else openBuild(best);
  }

  $('#goBtn').onclick = () => {
    if (!game) return;
    unlockAudio();
    const bonus = game.startWave();
    if (bonus) view.onFloat(0, 2, 10, `조기 출격 +${bonus}`, 'gold');
    if (tutorial) {
      store.set('ll-tut', '1');
      hideHint();
    }
  };
  for (const id of ['strike', 'cruise'] as const)
    $('#sup-' + id).onclick = () => {
      if (game?.useSupport(id)) play('click');
    };
  $('#speedBtn').onclick = () => {
    speed = speed === 1 ? 2 : speed === 2 ? 3 : 1;
    $('#speedBtn').textContent = speed === 1 ? '▶' : speed === 2 ? '▶▶' : '▶▶▶';
    $('#speedBtn').classList.toggle('on', speed > 1);
    play('click');
  };
  $('#pauseBtn').onclick = () => {
    play('click');
    showPause();
  };

  /* ───────── 창(멈춤·끝·도움말·출처) ───────── */
  function modal(html: string): HTMLElement {
    const m = $('#modal');
    m.innerHTML = `<div class="modal-in glass">${html}</div>`;
    m.classList.remove('hide');
    return m;
  }
  function closeModal(): void {
    $('#modal').classList.add('hide');
  }
  function showPause(): void {
    paused = true;
    const m = modal(`<h2>작전 멈춤</h2>
      <button class="go big" id="mResume">계속하기</button>
      <div class="m-row"><button id="mRestart">처음부터 다시</button><button id="mHelp">조작법</button></div>
      <div class="m-row"><button id="mMute">${isMuted() ? '🔇 소리 켜기' : '🔊 소리 끄기'}</button><button id="mQuit">제목 화면</button></div>`);
    m.querySelector<HTMLElement>('#mResume')!.onclick = () => {
      paused = false;
      closeModal();
    };
    m.querySelector<HTMLElement>('#mRestart')!.onclick = () => newGame();
    m.querySelector<HTMLElement>('#mHelp')!.onclick = () => showHelp(true);
    m.querySelector<HTMLElement>('#mMute')!.onclick = () => {
      setMuted(!isMuted());
      showPause();
    };
    m.querySelector<HTMLElement>('#mQuit')!.onclick = () => location.reload();
  }
  function showHelp(fromPause = false): void {
    const t = (k: string) => `<img src="${thumbs[k] ?? ''}" alt="">`;
    const m = modal(`<h2>조작법</h2>
      <div class="help">
        <div class="hp"><span class="n">1</span><p>빛나는 <b>육각 자리</b>를 누르고, 부대 카드를 <b>두 번</b> 눌러 세워요.</p></div>
        <div class="hp"><span class="n">2</span><p><b>공격 개시</b>를 누르면 적이 길과 하늘로 몰려와요. 일찍 부르면 보급 보너스!</p></div>
        <div class="hp"><span class="n">3</span><p>세운 부대를 누르면 <b>강화·판매</b>. 급할 땐 <b>공습·미사일</b> 버튼.</p></div>
        <div class="hp"><span class="n">+</span><p>두 손가락(PC는 마우스 휠)으로 <b>확대</b>, 한 손가락으로 끌어 옮겨요. 오른쪽 위 ▶로 <b>2·3배 빠르게</b>.</p></div>
      </div>
      <div class="help-units">
        <div>${t('t_mg')}<b>기관총</b><small>보병·드론</small></div>
        <div>${t('t_tank')}<b>K2</b><small>장갑</small></div>
        <div>${t('t_arty')}<b>K9</b><small>무리</small></div>
        <div>${t('t_aa')}<b>비호</b><small>드론·헬기</small></div>
        <div>${t('t_sam')}<b>패트리어트</b><small>헬기·대형기</small></div>
        <div>${t('t_ew')}<b>전자전</b><small>감속</small></div>
      </div>
      <p class="tip">💡 땅 부대는 하늘 적을 못 쏴요. 공중 적(파란 테두리)이 나오면 <b>비호·패트리어트</b>를 세우세요.</p>
      <button class="go big" id="mOk">알겠어요</button>`);
    m.querySelector<HTMLElement>('#mOk')!.onclick = () => (fromPause ? showPause() : closeModal());
  }
  function showCredits(): void {
    const rows = CREDITS.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('');
    const m = modal(`<h2>만든 사람</h2><p class="tip">게임 기획·코드: 현대전 사령관 팀 · 3D 모형은 아래 분들이 Sketchfab·Quaternius에 공개한 것을 게임용으로 가볍게 줄여 썼어요.</p>
      <div class="cred"><table>${rows}</table></div><button class="go big" id="mOk">닫기</button>`);
    m.querySelector<HTMLElement>('#mOk')!.onclick = closeModal;
  }
  function showEnd(win: boolean): void {
    if (!game) return;
    const g = game;
    const stars = g.stars();
    if (win) {
      const best = JSON.parse(store.get('ll-best') ?? '{}') as Record<string, number>;
      best[g.diff.id] = Math.max(best[g.diff.id] ?? 0, stars);
      store.set('ll-best', JSON.stringify(best));
    }
    const m = modal(`<div class="end ${win ? 'win' : 'lose'}">
      <div class="end-kicker">${win ? '작전 성공' : '작전 실패'}</div>
      <h2>${win ? '기지를 지켜냈어요!' : '기지가 무너졌어요'}</h2>
      ${win ? `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${0.2 + i * 0.25}s">★</span>`).join('')}</div>` : ''}
      <div class="end-stats"><div><b>${g.wave}</b><small>막은 공격</small></div><div><b>${g.kills}</b><small>격파</small></div><div><b>${g.baseHp}/${g.baseMax}</b><small>남은 기지</small></div></div>
      <button class="go big" id="mAgain">${win ? '다시 하기' : '다시 도전'}</button>
      <div class="m-row"><button id="mQuit">제목 화면</button></div></div>`);
    m.querySelector<HTMLElement>('#mAgain')!.onclick = () => newGame();
    m.querySelector<HTMLElement>('#mQuit')!.onclick = () => location.reload();
  }

  /* ───────── 사건 ───────── */
  function onEvent(ev: GameEvent): void {
    view.handle(ev);
    if (view.mode !== 'play') return;
    if (ev.t === 'wave') {
      const w = WAVES[ev.n - 1];
      const main = w.groups.reduce((a, b) => (ENEMIES[b.e].hp * b.n > ENEMIES[a.e].hp * a.n ? b : a)).e;
      banner(`${ev.n}번째 공격`, w.title, thumbs['e_' + main], ev.n === WAVES.length || w.title.startsWith('⚠') ? 'boss' : '');
      closeSheetIfBuild();
    } else if (ev.t === 'clear' && ev.n < WAVES.length) {
      banner(`${ev.n}번째 공격 막음`, `보급 +${ev.bonus}`, undefined, 'good');
    } else if (ev.t === 'end') {
      setTimeout(() => showEnd(ev.win), ev.win ? 1800 : 1400);
    }
  }
  function closeSheetIfBuild(): void {
    /* 짓는 중이면 그대로 둠 */
  }

  /* ───────── 돌리기 ───────── */
  let last = performance.now(),
    acc = 0;
  const STEP = 1 / 30;
  (window as unknown as { __ll: unknown }).__ll = { view, get game() { return game; }, openBuild, openTower };
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let gdt = 0;
    if (game && !paused) {
      const sp = view.mode === 'play' ? speed : 0.6;
      acc += dt * sp;
      let n = 0;
      while (acc >= STEP && n < 8) {
        game.update(STEP);
        acc -= STEP;
        gdt += STEP;
        n++;
        for (const ev of game.events) onEvent(ev);
        game.events.length = 0;
      }
      // 제목 화면 배경 전투는 끝없이 돎
      if (view.mode === 'title' && !game.inWave && !game.over && game.nextAuto > 0) game.nextAuto = Math.min(game.nextAuto, 2);
      if (view.mode === 'title' && (game.over || game.wave >= 6)) {
        const d = new Game({ ...DIFFS[0], gold: 9999 });
        game.towers.forEach((t, i) => t && d.build(i, t.def.id));
        d.events.length = 0;
        d.startWave();
        game = d;
        view.attach(d);
      }
    }
    view.frame(dt, gdt);
    if (game && view.mode === 'play') {
      updateHud();
      if (built === 0 && game.towers.some((t) => t)) {
        built = 1;
        hideHint();
      }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && view.mode === 'play' && game && !game.over && !paused) showPause();
  });
}
