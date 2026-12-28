/* Groma — the surveyor: walking (or being let wander), counting paces,
   looking about, and carrying the plan to the assessor. */
(function () {
  'use strict';
  const G = window.G, Wd = G.world;
  const $ = function (id) { return document.getElementById(id); };
  const SAVE = 'groma.v1', BASE = 2.5, NPEGS = 9, NCHAINS = 6, PITCH = 1.38;
  const ROSE = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const READINGS = 3;                  // how many times the assessor will read the plan
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

  /* ---------- what is kept between sittings ---------- */
  function fresh() {
    return {
      v: 1, map: { cells: [], mouths: [], pegs: [], notes: [], seq: 0 },
      ex: { x: Wd.start.x + 0.5, z: Wd.start.y + 0.5, L: Wd.start.L, heading: 0 },
      seen: [], done: [], found: [], told: [], legs: [], pegs: [], assays: [],
      glass: false, chains: NCHAINS, broken: false, helped: false, mute: false
    };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(SAVE)); } catch (e) { S = null; }
  if (!S || S.v !== 1) S = fresh();
  // a plan begun when readings were not counted keeps one in hand
  if (!S.counted) { S.counted = true; if (S.assays.length >= READINGS) S.assays = S.assays.slice(-(READINGS - 1)); }
  const seen = new Set(S.seen), done = new Set(S.done), found = new Set(S.found), told = new Set(S.told);
  let saveTimer = null;
  function save() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () {
      saveTimer = null;
      S.ex = { x: ex.x, z: ex.z, L: ex.L, heading: ex.heading };
      S.seen = Array.from(seen); S.done = Array.from(done); S.found = Array.from(found); S.told = Array.from(told);
      try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch (e) { /* a full or absent store loses nothing but the sitting */ }
    }, 400);
  }

  const ex = { x: S.ex.x, z: S.ex.z, L: S.ex.L, heading: S.ex.heading, y: 0, auto: false, speed: 1, path: [], goal: null, peer: null, moving: false, firstPerson: false,
    pitch: 0, gaze: null, one: false, run: null, dest: null, destName: '' };
  ex.y = Wd.floorY(ex.L, ex.x, ex.z);
  const keys = {};
  let leg = null, lastKey = '', lastCell = null, cardOpen = false, msgTimer = null;

  const view = new G.View($('view'));
  const ed = new G.MapEd($('paper'), S.map, {
    change: save, ui: ui, focus: function () { $('noteIn').blur(); },
    menu: function (d, at) { openMenu(d, at); }, dismiss: function () { return closeMenu(); },
    note: function (p, commit) {
      const el = $('noteIn');
      el.style.left = p.x + 'px'; el.style.top = (p.y - 12) + 'px'; el.style.display = 'block'; el.value = '';
      el.onkeydown = function (e) {
        e.stopPropagation();
        if (e.key === 'Enter') { el.style.display = 'none'; commit(el.value.trim()); }
        else if (e.key === 'Escape') el.style.display = 'none';
      };
      el.onblur = function () { el.style.display = 'none'; };
      setTimeout(function () { el.focus(); }, 0);
    }
  });
  view.setPegs(S.pegs);
  found.forEach(function (id) { view.setFound(id, true); });
  if (S.broken) ed.setReveal({ walker: walker });
  function walker() { return { L: ex.L, x: ex.x, z: ex.z, heading: ex.heading }; }

  /* ---------- saying things ---------- */
  function say(text) {
    const el = $('msg');
    el.textContent = text; el.classList.add('on');
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { el.classList.remove('on'); }, 8000);
  }
  function tell(id, text) { if (told.has(id)) return false; told.add(id); say(text); save(); return true; }

  /* ---------- the ground underfoot ---------- */
  function curCell() { return Wd.cell(ex.L, Math.floor(ex.x), Math.floor(ex.z)); }
  const poiAt = new Map();
  Wd.pois.forEach(function (p) { const k = Wd.key(p.cell); if (!poiAt.has(k)) poiAt.set(k, []); poiAt.get(k).push(p); });
  function poisAt(c) { return poiAt.get(Wd.key(c)) || []; }
  function owed(c) { return poisAt(c).find(function (p) { return !done.has(p.id); }); }

  function overhead(c) { const up = Wd.cell(c.L - 1, c.x, c.y); return !!up && (up.hole || up.grate); }
  function brinkOf(c) {
    for (const dn of Wd.DIRN) { const n = Wd.cell(c.L, c.x + Wd.DIRS[dn][0], c.y + Wd.DIRS[dn][1]); if (n && n.hole) return true; }
    return false;
  }
  function lookAbout(c) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const n = Wd.cell(c.L, c.x + dx, c.y + dy);
      if (n && Wd.los(c.L, c.x, c.y, n.x, n.y)) seen.add(Wd.key(n));
    }
  }
  function onCell(c, prev) {
    lookAbout(c);
    const F = Wd.FAULT_X;
    if (prev && prev.L === c.L && ((prev.x === F - 1 && c.x === F) || (prev.x === F && c.x === F - 1)) &&
      tell('breach', 'The passage does not end; it breaks. Across a seam of polished rock the floor is suddenly another floor.')) return;
    if (((c.x === F - 1 && !Wd.cell(c.L, F, c.y)) || (c.x === F && !Wd.cell(c.L, F - 1, c.y))) && !c.ramp &&
      tell('scored', 'This wall was never built. It is one face of stone, polished, and scored with grooves that all slant the same way.')) return;
    for (const dn of Wd.DIRN) {
      const d = Wd.DIRS[dn];
      if (Wd.isChoke(c.L, c.x + d[0], c.y + d[1]) && tell('choke', 'A way through, choked to the lintel with fallen rock.')) return;
      const n = Wd.cell(c.L, c.x + d[0], c.y + d[1]);
      if (n && n.hole && tell('brink', 'The floor has fallen in. Stand at the brink and look down (F).')) return;
    }
    if (c.floor === 'rubble' && tell('rubble', 'Loose rubble. The stride shortens, and the count of paces runs long.')) return;
    if (c.floor === 'water' && tell('water', 'Standing water, knee-deep. Wading is not pacing; the count here is worth little.')) return;
    if (c.ramp && tell('stair', 'A stair. Paces counted on a slope overstate the ground they cover.')) return;
    if (c.grate && tell('grate', 'An iron grate underfoot. Look down (F) through it.')) return;
    if (overhead(c) && tell('above', 'The roof is open overhead. Look up (R).')) return;
    if (c.mouth && c.mouth !== 'q' && tell('mouth', 'A fissure at the foot of the wall, too tight for shoulders. Press E to get down and put an eye to it.')) return;
    const f = poisAt(c).find(function (p) { return p.kind === 'find' && !found.has(p.find.id); });
    if (f) tell('find', 'Something here catches the lantern. Press E to examine it.');
  }

  /* ---------- footfalls: one to the pace, so the count can be heard as well as read ---------- */
  let audio = null, noise = null, paceSum = 0, lastTick = 0;
  function wake() {
    if (audio || S.mute) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audio = new AC();
      noise = audio.createBuffer(1, audio.sampleRate * 0.25, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { audio = null; }
  }
  function footfall(c) {
    if (!audio || S.mute || audio.state !== 'running') return;
    const now = audio.currentTime;
    if (now - lastTick < 0.05) return;
    lastTick = now;
    const kind = c ? c.floor : 'bare';
    const src = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    src.buffer = noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = kind === 'water' ? 'lowpass' : 'bandpass';
    f.frequency.value = kind === 'water' ? 520 : kind === 'rubble' ? 2300 : kind === 'flag' ? 900 : 620;
    f.Q.value = kind === 'rubble' ? 0.7 : 1.4;
    const len = kind === 'water' ? 0.2 : kind === 'rubble' ? 0.09 : 0.06, vol = kind === 'water' ? 0.16 : kind === 'rubble' ? 0.12 : 0.1;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + len);
    src.connect(f); f.connect(g); g.connect(audio.destination);
    src.start(now, Math.random() * 0.04, len + 0.02);
  }
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);

  /* ---------- the field-book: paces, leg by leg ---------- */
  function legAdd(paces, dx, dz) {
    const b = ROSE[((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8];
    if (!leg) leg = { dir: b, paces: 0, off: 0 };
    if (b !== leg.dir) {
      leg.off += Math.hypot(dx, dz);
      if (leg.off > 0.35) { closeLeg(); leg = { dir: b, paces: 0, off: 0 }; }
    } else leg.off = 0;
    leg.paces += paces;
  }
  function closeLeg() {
    if (leg && leg.paces >= 0.5) { S.legs.unshift({ d: leg.dir, p: Math.round(leg.paces) }); if (S.legs.length > 9) S.legs.length = 9; }
    leg = null; book();
  }
  function book() {
    $('legNow').textContent = leg ? leg.dir + ' ' + Math.round(leg.paces) : '—';
    const ol = $('legs');
    ol.textContent = '';
    S.legs.forEach(function (l) {
      const li = document.createElement('li');
      li.textContent = l.d + ' ' + l.p;
      if (l.d === 'chain') li.className = 'chain';
      ol.appendChild(li);
    });
  }
  function moved(ox, oz) {
    const dx = ex.x - ox, dz = ex.z - oz, ds = Math.hypot(dx, dz);
    if (ds < 1e-7) return;
    const c = curCell();
    const d3 = (c && c.ramp) ? ds * Math.hypot(1, Wd.LEVEL_H / c.ramp.n) : ds;
    const paces = d3 * (c ? c.pace : 1);
    legAdd(paces, dx, dz);
    if (Math.floor(paceSum + paces) > Math.floor(paceSum)) footfall(c);
    paceSum += paces;
    ex.moving = true;
    const k = c ? Wd.key(c) : '';
    if (k !== lastKey) { lastKey = k; if (c) onCell(c, lastCell); lastCell = c; beckon(); save(); }
  }
  // the looking buttons light when there is something here worth an eye
  function beckon() {
    const c = curCell();
    $('bLook').classList.toggle('hint', !!c && poisAt(c).some(function (p) { return p.kind === 'find' || p.kind === 'mouth'; }));
    $('bDown').classList.toggle('hint', !!c && (c.grate || brinkOf(c)));
    $('bUp').classList.toggle('hint', !!c && overhead(c));
  }

  /* ---------- walking by hand ---------- */
  function free(x, z, cur) {
    const r = 0.2;
    return Wd.locate(ex.L, x - r, z - r, cur) >= 0 && Wd.locate(ex.L, x + r, z - r, cur) >= 0 &&
      Wd.locate(ex.L, x - r, z + r, cur) >= 0 && Wd.locate(ex.L, x + r, z + r, cur) >= 0;
  }
  function relocate(cur) { const nl = Wd.locate(ex.L, ex.x, ex.z, cur); if (nl >= 0) ex.L = nl; }
  function byHand(dt) {
    const turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), go = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    if (!turn && !go) return;
    if (ex.peer) endPeer();
    ex.gaze = null;
    ex.heading += turn * 2.6 * dt;
    if (!go) return;
    const cur = curCell(), sp = BASE * (cur ? cur.speed : 1) * (go < 0 ? 0.6 : 1) * dt * go;
    const dx = Math.sin(ex.heading) * sp, dz = -Math.cos(ex.heading) * sp, ox = ex.x, oz = ex.z;
    if (free(ex.x + dx, ex.z, cur)) ex.x += dx;
    if (free(ex.x, ex.z + dz, cur)) ex.z += dz;
    relocate(cur);
    moved(ox, oz);
  }

  /* ---------- letting the surveyor wander ---------- */
  function plan() {
    const cur = curCell();
    const here = owed(cur);
    if (here) { ex.goal = here; ex.path = [cur]; return true; }
    const path = Wd.bfs(cur, function (c) { return !seen.has(Wd.key(c)) || !!owed(c); });
    if (!path) return false;
    ex.path = [cur].concat(path);
    ex.goal = owed(path[path.length - 1]) || null;
    return true;
  }
  function turnToward(want, dt) {
    const d = Math.atan2(Math.sin(want - ex.heading), Math.cos(want - ex.heading)), st = 5.5 * dt;
    if (Math.abs(d) <= st) { ex.heading = want; return true; }
    ex.heading += Math.sign(d) * st;
    return false;
  }
  function wander(dt) {
    if (ex.peer) {
      ex.peer.t += dt;
      if (ex.peer.auto && ex.peer.t > 3.8) { endPeer(); if (ex.one) setAuto(false); }
      return;
    }
    if (ex.gaze) {
      ex.gaze.t += dt;
      if (ex.gaze.t > 3.4) { done.add(ex.gaze.poi.id); ex.gaze = null; save(); if (ex.one) setAuto(false); }
      return;
    }
    if (!ex.path.length && !ex.goal) {
      if (ex.dest) {
        const cur = curCell(), dest = ex.dest, path = cur === dest ? null : Wd.bfs(cur, function (c) { return c === dest; });
        if (!path) { const name = ex.destName; setAuto(false); say(cur === dest ? 'You are at ' + name + '.' : 'There is no way from here to ' + name + '.'); return; }
        ex.path = [cur].concat(path);
      } else if (!plan()) { setAuto(false); say('Nothing more within reach that has not been seen. The rest is for you to work out.'); return; }
    }
    if (ex.path.length) {
      const c = ex.path[0], dx = c.x + 0.5 - ex.x, dz = c.y + 0.5 - ex.z, dist = Math.hypot(dx, dz);
      if (dist < 1e-3) {
        ex.path.shift();
        const last = ex.path[ex.path.length - 1];
        if (!ex.goal && !ex.dest && last && seen.has(Wd.key(last))) ex.path = [];
        return;
      }
      // leg by leg: at the next turn, stop and let the paper catch up
      const way = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'E' : 'W') : (dz > 0 ? 'S' : 'N');
      if (ex.one && ex.run.dir && way !== ex.run.dir && ex.run.moved > 0.5) { setAuto(false); return; }
      if (!turnToward(Math.atan2(dx, -dz), dt)) return;
      const cur = curCell(), m = Math.min(dist, BASE * (cur ? cur.speed : 1) * dt), ox = ex.x, oz = ex.z;
      ex.x += dx / dist * m; ex.z += dz / dist * m;
      relocate(cur);
      moved(ox, oz);
      ex.run.dir = way; ex.run.moved += m;
    } else if (ex.goal) {
      const d = Wd.DIRS[ex.goal.dir];
      if (turnToward(Math.atan2(d[0], -d[1]), dt)) {
        const g = ex.goal; ex.goal = null; inspect(g, true);
        if (ex.one && !ex.peer && !ex.gaze) setAuto(false);
      }
    }
  }
  function setAuto(on, one) {
    ex.auto = on; ex.path = []; ex.goal = null; ex.dest = null; ex.gaze = null;
    ex.one = !!(on && one); ex.run = { dir: null, moved: 0 };
    if (on && ex.peer) endPeer();
    closeLeg(); ui();
  }
  function walkTo(cell, name) {
    if (cardOpen || !cell) return;
    setAuto(true);
    ex.dest = cell; ex.destName = name;
    say('The surveyor sets off for ' + name + '.');
  }

  /* ---------- looking ---------- */
  // Up and down are the walker's own neck: R and F, or a drag on the view. A fissure is
  // at the foot of the wall, so that one thing needs getting down to: E.
  function inspect(poi, auto) {
    closeLeg();
    if (poi.kind === 'find') { done.add(poi.id); read(poi.find); save(); return; }
    if (poi.kind !== 'mouth') { ex.gaze = { poi: poi, pitch: poi.kind === 'grate' ? -1.34 : -1.08, t: 0 }; return; }
    ex.peer = { poi: poi, pose: Wd.peerPose(poi), t: 0, auto: auto };
    say(poi.mouth.glyph ? 'You put an eye to the fissure marked ' + poi.mouth.glyph + '.' : 'A crack a hand wide, and unmarked. You put an eye to it.');
    ui();
  }
  function endPeer() { if (!ex.peer) return; done.add(ex.peer.poi.id); ex.peer = null; save(); ui(); }
  function look() {
    if (cardOpen) return;
    if (ex.peer) { endPeer(); return; }
    const c = curCell();
    if (!c) return;
    const cands = poisAt(c).filter(function (p) { return p.kind === 'find' || p.kind === 'mouth'; });
    if (!cands.length) { say('Nothing here to examine. R and F look up and down.'); return; }
    let best = null, bs = -9;
    cands.forEach(function (p) {
      const d = Wd.DIRS[p.dir], s = Math.sin(ex.heading) * d[0] - Math.cos(ex.heading) * d[1];
      if (s > bs) { bs = s; best = p; }
    });
    if (ex.auto) setAuto(false);
    inspect(best, false);
  }
  function tilt(dt) {
    const lk = (keys.lookUp ? 1 : 0) - (keys.lookDown ? 1 : 0);
    if (lk && !cardOpen) {
      if (ex.peer) endPeer();
      ex.gaze = null;
      ex.pitch = Math.max(-PITCH, Math.min(PITCH, ex.pitch + lk * 1.7 * dt));
    } else if (ex.gaze) ex.pitch += (ex.gaze.pitch - ex.pitch) * Math.min(1, dt * 5);
    else if (ex.moving && !viewDrag) { ex.pitch *= Math.max(0, 1 - dt * 4.5); if (Math.abs(ex.pitch) < 0.004) ex.pitch = 0; }
    // what has been looked down at needs no second visit from the wanderer
    if (ex.pitch < -0.75) {
      const c = curCell();
      if (c) poisAt(c).forEach(function (p) { if ((p.kind === 'grate' || p.kind === 'brink') && !done.has(p.id)) { done.add(p.id); save(); } });
    }
  }
  // a drag on the view turns the head: sideways to turn about, up and down to tip the gaze
  let viewDrag = null;
  (function () {
    const el = $('view');
    el.addEventListener('pointerdown', function (e) {
      if (cardOpen || e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      viewDrag = { x: e.clientX, y: e.clientY };
      el.classList.add('held');
    });
    el.addEventListener('pointermove', function (e) {
      if (!viewDrag) return;
      const dx = e.clientX - viewDrag.x, dy = e.clientY - viewDrag.y;
      viewDrag.x = e.clientX; viewDrag.y = e.clientY;
      if (ex.peer) endPeer();
      ex.gaze = null;
      if (!ex.auto) ex.heading += dx * 0.0052;
      ex.pitch = Math.max(-PITCH, Math.min(PITCH, ex.pitch - dy * 0.0045));
    });
    const end = function () { viewDrag = null; el.classList.remove('held'); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  })();

  /* ---------- cards: things read, the satchel, the assessor ---------- */
  function card(html, onClose) {
    $('card').innerHTML = html;
    $('veil').classList.add('on');
    cardOpen = true; card.onClose = onClose || null;
    Object.keys(keys).forEach(function (k) { keys[k] = false; });
  }
  function closeCard() {
    if (!cardOpen) return;
    $('veil').classList.remove('on'); cardOpen = false;
    const f = card.onClose; card.onClose = null; if (f) f();
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function read(f) {
    const dim = f.lens && !S.glass;
    if (!dim) {
      found.add(f.id); view.setFound(f.id, true);
      if (f.kind === 'glass') S.glass = true;
    }
    card('<h2>' + esc(f.title) + '</h2><div class="leaf ' + f.kind + '">' + esc(dim ? f.dim : f.text) + '</div>' +
      (f.plan && !dim ? '<canvas id="planCanvas" width="440" height="330"></canvas>' : '') +
      '<div class="row"><button data-act="close">Put it away</button></div>');
    if (f.plan && !dim) drawPlan($('planCanvas'));
    ui(); save();
  }
  // the founder's panel: the upper works as built, less the corner that has spalled off
  function drawPlan(cv) {
    const g = cv.getContext('2d'), s = 13, ox = 4, oy = 5, X = function (x) { return (x - ox) * s + 16; }, Y = function (y) { return (y - oy) * s + 12; };
    g.fillStyle = '#b3aa98'; g.fillRect(0, 0, cv.width, cv.height);
    const set = new Set();
    Wd.origA.forEach(function (c) { set.add(c.x + ',' + c.y); });
    g.fillStyle = '#ddd5c2';
    Wd.origA.forEach(function (c) { g.fillRect(X(c.x), Y(c.y), s, s); });
    g.strokeStyle = '#3d342a'; g.lineWidth = 1.6; g.beginPath();
    Wd.origA.forEach(function (c) {
      const x = c.x, y = c.y;
      if (!set.has(x + ',' + (y - 1))) { g.moveTo(X(x), Y(y)); g.lineTo(X(x + 1), Y(y)); }
      if (!set.has(x + ',' + (y + 1))) { g.moveTo(X(x), Y(y + 1)); g.lineTo(X(x + 1), Y(y + 1)); }
      if (!set.has((x - 1) + ',' + y)) { g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y + 1)); }
      if (!set.has((x + 1) + ',' + y)) { g.moveTo(X(x + 1), Y(y)); g.lineTo(X(x + 1), Y(y + 1)); }
      if (c.ch === 'v') { g.moveTo(X(x) + 2, Y(y) + s / 2); g.lineTo(X(x + 1) - 2, Y(y) + s / 2); }
    });
    g.stroke();
    // the spalled corner
    g.fillStyle = '#857c6c'; g.beginPath();
    g.moveTo(0, Y(15.6)); g.lineTo(X(6.5), Y(16.2)); g.lineTo(X(8), Y(15.7)); g.lineTo(X(10.5), Y(16.4)); g.lineTo(X(12.6), Y(16));
    g.lineTo(X(13.2), Y(18)); g.lineTo(X(12.5), Y(20.5)); g.lineTo(X(13.4), Y(22)); g.lineTo(X(12.8), cv.height); g.lineTo(0, cv.height);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(40,32,24,0.5)'; g.lineWidth = 1; g.stroke();
  }
  function satchel() {
    const list = Wd.finds.filter(function (f) { return found.has(f.id); });
    card('<h2>The satchel</h2>' + (list.length ? '<div class="list">' + list.map(function (f) {
      return '<button data-read="' + f.id + '">' + esc(f.title) + '</button>';
    }).join('') + '</div>' : '<div class="leaf">Chain, pegs, candle-ends, squared paper. Nothing yet that was not issued to you.</div>') +
      '<div class="row"><button data-act="close">Close it</button></div>');
  }
  // What has to be known before the first step, and no more.
  function brief() {
    card('<h2>Groma</h2><div class="leaf help">' +
      '<p>You have been sent down to survey a ruin. Nothing will tell you where you are, and the paper on the right stays blank until you draw on it.</p>' +
      '<p><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk and turn; or press <kbd>Space</kbd> and let the surveyor wander while you draw. The field-book counts the paces of each straight leg, and a pace is one square of the paper.</p>' +
      '<p><b>Drag</b> on the paper to draw floor. <b>Right-click</b> it for anything else.</p>' +
      '<p>When the plan is as true as you can make it, carry it back here. The assessor will read it ' + NUM[READINGS] + ' times, and the last reading stands.</p>' +
      '</div><div class="row"><button data-act="close">Go down</button><button data-act="help" class="quiet">The rest of it</button></div>', function () { S.helped = true; save(); });
  }
  function help() {
    card('<h2>How it goes</h2><div class="leaf help">' +
      '<p>You have been sent down to survey a ruin. Nobody will tell you where you are. The paper on the right is blank, and stays blank until you draw on it.</p>' +
      '<p><b>Walking.</b> <kbd>W</kbd><kbd>S</kbd> go, <kbd>A</kbd><kbd>D</kbd> turn (or the arrows). Or press <kbd>Space</kbd> and let the surveyor wander while you draw; <kbd>N</kbd> has them walk one straight leg and stop, so the paper can keep up. Any walking key takes the reins back.</p>' +
      '<p><b>Measuring.</b> The field-book counts paces for each straight leg. On good floor a pace is one square of the paper. On rubble, in water and on stairs it is not. <kbd>C</kbd> throws the chain for an exact measure to the wall ahead — you have six throws.</p>' +
      '<p><b>Looking.</b> <kbd>R</kbd> looks up and <kbd>F</kbd> looks down; or drag on the view to turn your head. Down is how you see through a grate or over a brink; up, what is open above you. <kbd>E</kbd> examines what is at hand: reads a thing left behind, or gets down to put an eye to a fissure. <kbd>M</kbd> drives a numbered peg with a candle-end where you stand, or pulls the one at your feet. A peg is the only proof that a place is the place you think it is, and the surveyor can be sent back to any peg, or to the way in, with <i>Walk to</i>.</p>' +
      '<p><b>Drawing.</b> The paper is squares, one to the pace. <b>Click</b> a square to make it floor; click it again to clear it. <b>Drag</b> to draw floor along the way the pointer goes; the paces it has run show beside it. <b>Right-click</b> a square — or right-drag over several — and say from the little menu what is there: floor, a column, a chasm, a grate, water, rubble, a stair, a fissure\'s mark, a peg, a note. Marks and pegs are dragged to move them; so is anything you have just right-dragged over. <kbd>Shift</kbd>-drag rubs floor out, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes, the wheel zooms.</p>' +
      '<p><b>Sheets.</b> One sheet per level, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>. <i>Stack</i> shows all three at once, one above another, to be turned about by dragging.</p>' +
      '<p><b>Fissures.</b> Each has a mark daubed over it. Put the mark on your paper where the mouth is; then right-click the mark and say which other mark it joins, or that it is blind.</p>' +
      '<p><b>The assay.</b> Carry the plan back to the way in and send it up. The assessor returns a figure for the whole, one for each sheet, and how many fissures are rightly joined — no reasons. He will read it ' + NUM[READINGS] + ' times, and the last reading stands.</p>' +
      '<p><b>What he marks.</b> Where there is floor, and what the fissures join. Floor drawn where there is none counts against the plan as surely as floor left out, so a guess is a wager; ground you could not walk to, but have placed rightly, counts double. What kind of floor it is — water, rubble, a grate — he does not mark: that is for your own reasoning.</p>' +
      '</div><div class="row"><button data-act="close">Go down</button></div>', function () { S.helped = true; save(); });
  }
  // The assessor does not come down. The plan goes up to him, by the way it came in,
  // and comes back with one figure on it and nothing else.
  function atWayIn() {
    const c = curCell(), st = Wd.start;
    return !!c && c.L === st.L && Math.abs(c.x - st.x) <= 2 && Math.abs(c.y - st.y) <= 2 && c.floor === 'flag';
  }
  function left() { return Math.max(0, READINGS - S.assays.length); }
  function rank(t) { return t < 30 ? 'not yet a plan' : t < 55 ? 'a sketch' : t < 75 ? 'a working plan' : t < 90 ? 'a fair plan' : t < 100 ? 'a true plan' : 'a plan to build from'; }
  function assay() {
    if (!left()) { sealCard(); return; }
    if (!atWayIn()) { say('The assessor waits at the head of the stair. The plan has to be carried back to the way in.'); return; }
    const sc = Wd.score(S.map), q = function (v) { return Math.round(v * 20) * 5; };
    const a = { t: q(sc.total), s: sc.sheets.map(q), j: sc.joined };
    S.assays.push(a); save(); ui();
    const n = S.assays.length, t = a.t, more = left();
    const remark = t < 30 ? 'He hands it back without comment.'
      : t < 55 ? '“There is a house in here somewhere,” he allows.'
      : t < 75 ? '“Sound in parts. Not the parts you would wish.”'
      : t < 90 ? '“Close work. Something still does not sit.”'
      : t < 100 ? '“I could find fault with it. I would have to look.”'
      : '“I have nothing to add.” He signs it.';
    const earlier = S.assays.slice(0, -1).map(function (x) { return x.t + '%'; }).join(', ');
    card('<h2>The ' + (ORD[n - 1] || n + 'th') + ' reading</h2>' +
      '<div class="leaf">The assessor walks your plan against the ground and finds it</div>' +
      '<div class="figure">' + t + '<small>% true</small></div>' +
      '<div class="rank">' + rank(t) + '</div>' +
      '<div class="parts">' + a.s.map(function (v, i) { return '<span>sheet ' + G.LAYER_NAME[i] + ' <b>' + v + '</b></span>'; }).join('') +
      '<span>fissures <b>' + a.j + '</b> of ' + Wd.GLYPHS.length + '</span></div>' +
      '<div class="leaf">' + remark + '<br><br><i>' +
      (more ? 'He will read it ' + (more === 1 ? 'once more' : more === 2 ? 'twice more' : NUM[more] + ' times more') + '.' : 'That was the last reading, and it stands.') +
      (earlier ? ' Earlier: ' + earlier + '.' : '') + '</i></div>' +
      '<div class="row"><button data-act="close">Back down</button>' +
      (S.broken ? '' : '<button data-act="seal" class="quiet">Break the seal</button>') + '</div>');
  }
  function sealCard() {
    card('<h2>Break the seal?</h2><div class="leaf">The assessor keeps the true plan under seal. Broken, it is laid over yours: what you drew that is not there, what is there that you did not draw, and where you are standing.<br><br>There is no surveying a ground you have been shown.</div>' +
      '<div class="row"><button data-act="close">Leave it sealed</button><button data-act="break" class="quiet">Break it</button></div>');
  }
  $('card').addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b) return;
    const act = b.getAttribute('data-act'), rd = b.getAttribute('data-read');
    if (rd) { read(Wd.finds.find(function (f) { return f.id === rd; })); return; }
    if (act === 'seal') { sealCard(); return; }
    if (act === 'help') { S.helped = true; save(); help(); return; }
    if (act === 'break') { S.broken = true; ed.setReveal({ walker: walker }); save(); ui(); }
    closeCard();
  });

  /* ---------- chain and pegs ---------- */
  function chain() {
    if (cardOpen) return;
    if (S.chains <= 0) { say('The chain has been thrown six times; the chainman has gone up for his dinner.'); return; }
    const r = Math.round(Wd.chain(ex.L, ex.x, ex.z, ex.heading) * 2) / 2, whole = Math.floor(r);
    S.chains--;
    closeLeg();
    S.legs.unshift({ d: 'chain', p: (whole || (r ? '' : '0')) + (r > whole ? '½' : '') }); if (S.legs.length > 9) S.legs.length = 9;
    book();
    say('The chain runs out ' + (whole || (r ? '' : '0')) + (r > whole ? '½' : '') + ' pace' + (r === 1 ? '' : 's') + ' to the wall ahead. ' + S.chains + ' throw' + (S.chains === 1 ? '' : 's') + ' left.');
    ui(); save();
  }
  function peg() {
    if (cardOpen) return;
    const i = S.pegs.findIndex(function (p) { return p.L === ex.L && Math.hypot(p.x - ex.x, p.z - ex.z) < 0.8; });
    if (i >= 0) { say('You pull peg ' + S.pegs[i].n + ' and pinch out its candle.'); S.pegs.splice(i, 1); }
    else {
      let n = 1;
      while (n <= NPEGS && S.pegs.some(function (p) { return p.n === n; })) n++;
      if (n > NPEGS) { say('All nine pegs are driven. Pull one to use it elsewhere.'); return; }
      const cx = Math.floor(ex.x), cz = Math.floor(ex.z);
      const px = Math.max(cx + 0.16, Math.min(cx + 0.84, ex.x + Math.cos(ex.heading) * 0.3));
      const pz = Math.max(cz + 0.16, Math.min(cz + 0.84, ex.z + Math.sin(ex.heading) * 0.3));
      S.pegs.push({ n: n, L: ex.L, x: px, z: pz, y: Wd.floorY(ex.L, px, pz) });
      say('You drive peg ' + n + ' and light its candle-end.');
    }
    view.setPegs(S.pegs); ui(); save();
  }

  /* ---------- the bench: buttons and keys ---------- */
  function ui() {
    $('bAuto').firstChild.nodeValue = ex.auto && !ex.one ? '❚❚ Hold' : '▶ Wander';
    $('bAuto').classList.toggle('on', ex.auto && !ex.one);
    $('bLeg').classList.toggle('on', ex.auto && ex.one);
    $('bSpeed').textContent = (ex.speed < 1 ? '½' : ex.speed) + '× pace';
    $('bSound').textContent = S.mute ? 'Sound off' : 'Sound on';
    const go = $('goTo'), want = ['', 'in'].concat(S.pegs.map(function (p) { return String(p.n); }).sort()).join(',');
    if (go.getAttribute('data-has') !== want) {
      go.setAttribute('data-has', want);
      go.textContent = '';
      [['', 'Walk to…'], ['in', 'the way in']].concat(S.pegs.slice().sort(function (a, b) { return a.n - b.n; }).map(function (p) { return [String(p.n), 'peg ' + p.n]; }))
        .forEach(function (o) { const el = document.createElement('option'); el.value = o[0]; el.textContent = o[1]; go.appendChild(el); });
    }
    $('bChain').textContent = 'Chain · ' + S.chains;
    $('bPeg').textContent = 'Peg · ' + (NPEGS - S.pegs.length);
    $('bSatchel').textContent = 'Satchel · ' + found.size;
    $('bLook').classList.toggle('on', !!ex.peer);
    const stk = ed.stack();
    document.querySelectorAll('#tools [data-sheet]').forEach(function (b) { b.classList.toggle('on', !stk && +b.getAttribute('data-sheet') === ed.layer()); });
    $('bStack').classList.toggle('on', stk);
    $('bAssay').textContent = S.broken ? 'Seal broken' : left() ? 'Assay · ' + left() : 'Break the seal';
    $('bAssay').title = left() ? 'Send the plan up to the assessor, from the way in. He will read it ' + left() + ' more time' + (left() === 1 ? '' : 's') + '.' : 'The readings are spent. Lay the true plan over yours.';
    $('tip').textContent = stk ? 'Drag to turn the stack about; the wheel zooms, Shift+wheel spreads the sheets.'
      : ed.hasSelection() ? 'Drag what is picked up to move it; right-click it for more; click elsewhere to put it down.'
      : 'Click a square to make it floor, again to clear it; drag to draw floor.  Right-click, or right-drag over several, for everything else.';
  }

  /* ---------- the menu at the pointer ---------- */
  const menuEl = $('menu');
  let menuOpen = false;
  function closeMenu() {
    if (!menuOpen) return false;
    menuOpen = false; menuEl.classList.remove('on');
    ed.closeMenu();
    return true;
  }
  function openMenu(d, at) {
    const btn = function (act, v, html, title, on) {
      return '<button data-m="' + act + '" data-v="' + v + '"' + (title ? ' title="' + title + '"' : '') + (on ? ' class="on"' : '') + '>' + html + '</button>';
    };
    const row = function (label, items) {
      items = items.filter(Boolean);
      return items.length ? '<div class="mrow"><span class="ml">' + label + '</span><span class="mb">' + items.join('') + '</span></div>' : '';
    };
    const sw = function (k) { return '<i class="sw ' + k + '"></i>'; };
    let html = '';
    if (d.kind === 'square' || d.kind === 'region') {
      const one = d.kind === 'square';
      html += '<div class="mh">' + (one ? 'What is here?' : 'What is here? <small>' + d.w + ' × ' + d.h + '</small>') + '</div>';
      // a single square is not offered what it already is
      html += row('ground', [['f', 'Floor', 'Plain floor'], ['x', one ? 'Column' : 'Rock', one ? 'Solid rock: a column, if it stands in a room' : 'Cut back to solid rock'],
        ['c', 'Chasm', 'Floor that has fallen in'], ['g', 'Grate', 'Iron grating in the floor'], ['w', 'Water', 'Standing water'], ['r', 'Rubble', 'Rubble underfoot']]
        .map(function (t) { return one && d.cur === t[0] ? '' : btn('ground', t[0], sw(t[0]) + t[1], t[2]); }));
      html += row('stair down', [['N', '↑'], ['E', '→'], ['S', '↓'], ['W', '←']].map(function (t) { return btn('ground', 's' + t[0], t[1] + ' ' + t[0], 'A stair that goes down toward the ' + t[0]); }));
      if (one) {
        html += row('fissure', Wd.GLYPHS.filter(function (g) { return d.placed.indexOf(g) < 0; }).map(function (g) { return btn('mouth', g, '<b>' + g + '</b>', 'The mouth of the fissure marked ' + g); }));
        html += row('peg', S.pegs.map(function (q) { return q.n; }).filter(function (n) { return d.pegs.indexOf(n) < 0; }).sort().map(function (n) { return btn('peg', n, '▲ ' + n, 'Where you drove peg ' + n); }));
        html += row('', [btn('note', '', 'Write a note…')]);
      } else if (d.hasSel) {
        html += row('these', [btn('dup', '', 'Copy'), btn('flip', 'h', 'Flip ↔'), btn('flip', 'v', 'Flip ↕'),
          d.layer > 0 ? btn('shift', -1, 'To sheet ' + G.LAYER_NAME[d.layer - 1]) : '', d.layer < Wd.NLEV - 1 ? btn('shift', 1, 'To sheet ' + G.LAYER_NAME[d.layer + 1]) : '']);
        html += '<div class="mf">or drag them to move them</div>';
      }
    } else if (d.kind === 'mouth') {
      html += '<div class="mh">Fissure ' + d.g + '</div>';
      html += row('joins', d.placed.filter(function (g) { return g !== d.g; }).map(function (g) { return btn('claim', g, '<b>' + g + '</b>', '', d.claim === g); })
        .concat([btn('claim', 'blind', 'nothing — it is blind', '', d.claim === 'blind'), d.claim ? btn('claim', '', 'unsay') : '']));
      html += row('', [btn('remove', '', 'Take the mark off')]);
    } else {
      html += '<div class="mh">' + (d.kind === 'peg' ? 'Peg ' + d.n : 'Note') + '</div>' + row('', [btn('remove', '', 'Take it off the sheet')]);
    }
    menuEl.innerHTML = html;
    menuEl.classList.add('on'); menuOpen = true;
    const r = menuEl.getBoundingClientRect();
    menuEl.style.left = Math.max(6, Math.min(window.innerWidth - r.width - 6, at.x + 6)) + 'px';
    menuEl.style.top = Math.max(6, Math.min(window.innerHeight - r.height - 6, at.y + 6)) + 'px';
  }
  menuEl.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  menuEl.addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b) return;
    const m = b.getAttribute('data-m'), v = b.getAttribute('data-v');
    menuOpen = false; menuEl.classList.remove('on');
    if (m === 'ground') ed.ground(v);
    else if (m === 'mouth') ed.mark('mouth', v);
    else if (m === 'peg') ed.mark('peg', +v);
    else if (m === 'note') ed.note();
    else if (m === 'claim') ed.claim(v);
    else if (m === 'remove') ed.removeTarget();
    else {
      ed.closeMenu();
      if (m === 'dup') ed.duplicateSelection(); else if (m === 'flip') ed.flipSelection(v); else if (m === 'shift') ed.shiftSelection(+v);
    }
  });
  window.addEventListener('pointerdown', function (e) {
    if (menuOpen && !menuEl.contains(e.target) && e.target !== $('paper')) closeMenu();
  }, true);

  $('tools').addEventListener('click', function (e) {
    const b = e.target.closest('button');
    if (!b) return;
    const sh = b.getAttribute('data-sheet'), act = b.getAttribute('data-act');
    if (sh !== null) { if (ed.stack()) ed.setStack(false); ed.setLayer(+sh); }
    else if (act === 'stack') ed.setStack(!ed.stack());
    else if (act === 'undo') ed.undo();
    else if (act === 'assay') { if (!S.broken) assay(); }
    b.blur();
  });
  $('bAuto').onclick = function () { setAuto(!(ex.auto && !ex.one)); this.blur(); };
  $('bLeg').onclick = function () { nextLeg(); this.blur(); };
  $('bSpeed').onclick = function () { ex.speed = ex.speed === 0.5 ? 1 : ex.speed === 1 ? 2 : ex.speed === 2 ? 4 : 0.5; ui(); this.blur(); };
  $('bSound').onclick = function () { S.mute = !S.mute; if (!S.mute) wake(); save(); ui(); this.blur(); };
  $('goTo').addEventListener('change', function () {
    const v = this.value;
    this.value = ''; this.blur();
    if (v === 'in') walkTo(Wd.start, 'the way in');
    else if (v) { const pg = S.pegs.find(function (q) { return q.n === +v; }); if (pg) walkTo(Wd.cell(pg.L, Math.floor(pg.x), Math.floor(pg.z)), 'peg ' + pg.n); }
  });
  function nextLeg() { if (!cardOpen) setAuto(true, true); }
  $('bLook').onclick = function () { look(); this.blur(); };
  [['bUp', 'lookUp'], ['bDown', 'lookDown']].forEach(function (t) {
    const b = $(t[0]), off = function () { keys[t[1]] = false; };
    b.addEventListener('pointerdown', function (e) { b.setPointerCapture(e.pointerId); keys[t[1]] = true; });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
    b.addEventListener('click', function () { b.blur(); });
  });
  $('bChain').onclick = function () { chain(); this.blur(); };
  $('bPeg').onclick = function () { peg(); this.blur(); };
  $('bEye').onclick = function () { ex.firstPerson = !ex.firstPerson; this.blur(); };
  $('bSatchel').onclick = function () { satchel(); this.blur(); };
  $('bHelp').onclick = function () { help(); this.blur(); };
  $('bNew').onclick = function () {
    card('<h2>Begin again?</h2><div class="leaf">The paper is burned, the pegs pulled, and you go down as if for the first time.</div>' +
      '<div class="row"><button data-act="close">Keep this survey</button><button id="reallyNew" class="quiet">Begin again</button></div>');
    $('reallyNew').onclick = function (e) { e.stopPropagation(); clearTimeout(saveTimer); saveTimer = 1; try { localStorage.removeItem(SAVE); } catch (err) { /* nothing was kept */ } location.reload(); };
    this.blur();
  };

  const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const LOOKMAP = { KeyR: 'lookUp', PageUp: 'lookUp', KeyF: 'lookDown', PageDown: 'lookDown' };
  window.addEventListener('keydown', function (e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (cardOpen) { if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'KeyE') { e.preventDefault(); closeCard(); } return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyZ') { e.preventDefault(); ed.undo(); return; }
    if (mod && e.code === 'KeyA') { e.preventDefault(); ed.selectAllOnLayer(); return; }
    if (mod && e.code === 'KeyD') { e.preventDefault(); ed.duplicateSelection(); return; }
    if (mod) return;
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; if (ex.auto) setAuto(false); e.preventDefault(); return; }
    if (LOOKMAP[e.code]) { keys[LOOKMAP[e.code]] = true; e.preventDefault(); return; }
    switch (e.code) {
      case 'Space': e.preventDefault(); if (!e.repeat) setAuto(!ex.auto); break;
      case 'KeyN': if (!e.repeat) nextLeg(); break;
      case 'KeyX': ed.flipSelection(e.shiftKey ? 'v' : 'h'); break;
      case 'KeyE': if (!e.repeat) look(); break;
      case 'KeyC': if (!e.repeat) chain(); break;
      case 'KeyM': if (!e.repeat) peg(); break;
      case 'KeyV': ex.firstPerson = !ex.firstPerson; break;
      case 'Delete': case 'Backspace': e.preventDefault(); ed.deleteSelection(); break;
      case 'Escape': if (closeMenu()) break; if (ex.peer) endPeer(); else if (ed.stack()) ed.setStack(false); else ed.clearSelection(); break;
      case 'Digit1': case 'Digit2': case 'Digit3': if (ed.stack()) ed.setStack(false); ed.setLayer(+e.code.slice(5) - 1); break;
      case 'KeyT': ed.setStack(!ed.stack()); break;
      case 'BracketLeft': ed.shiftSelection(-1); break;
      case 'BracketRight': ed.shiftSelection(1); break;
      case 'KeyH': case 'Slash': help(); break;
    }
  });
  window.addEventListener('keyup', function (e) { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; if (LOOKMAP[e.code]) keys[LOOKMAP[e.code]] = false; });
  window.addEventListener('blur', function () { Object.keys(keys).forEach(function (k) { keys[k] = false; }); });
  window.addEventListener('resize', function () { view.resize(); ed.draw(); });

  /* ---------- the compass ---------- */
  const cvC = $('compass'), gC = cvC.getContext('2d');
  function compass() {
    const w = cvC.width, h = cvC.height, deg = ((ex.heading * 180 / Math.PI) % 360 + 360) % 360, k = 2.1;
    gC.clearRect(0, 0, w, h);
    gC.textAlign = 'center'; gC.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 15) {
      let d = a - deg; if (d > 180) d -= 360; if (d < -180) d += 360;
      const x = w / 2 + d * k;
      if (x < 6 || x > w - 6) continue;
      const fade = 1 - Math.abs(d) * k / (w / 2);
      gC.globalAlpha = Math.max(0, fade) * 0.95;
      if (a % 45 === 0) {
        gC.fillStyle = a === 0 ? '#f4c95d' : '#efe6d0';
        gC.font = (a % 90 === 0 ? 'bold 15px' : '11px') + ' Georgia, serif';
        gC.fillText(ROSE[a / 45], x, h / 2 - 1);
      } else { gC.fillStyle = '#efe6d0'; gC.fillRect(x - 0.5, h / 2 - 4, 1, 8); }
    }
    gC.globalAlpha = 1; gC.fillStyle = '#f4c95d';
    gC.beginPath(); gC.moveTo(w / 2 - 5, h); gC.lineTo(w / 2 + 5, h); gC.lineTo(w / 2, h - 6); gC.closePath(); gC.fill();
  }

  /* ---------- time ---------- */
  let last = performance.now(), revealTick = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ex.moving = false;
    if (!cardOpen) {
      if (ex.auto) { for (let i = 0; i < Math.max(1, ex.speed); i++) wander(ex.speed < 1 ? dt * ex.speed : dt); }
      else {
        byHand(dt);
        if (ex.peer) ex.peer.t += dt;
      }
    }
    tilt(dt);
    const c = curCell();
    const ty = Wd.floorY(ex.L, ex.x, ex.z) - (c && c.floor === 'water' ? 0.13 : 0);
    ex.y += (ty - ex.y) * Math.min(1, dt * 16);
    view.update(dt, { x: ex.x, y: ex.y, z: ex.z, L: ex.L, heading: ex.heading, pitch: ex.pitch, moving: ex.moving, peer: ex.peer ? ex.peer.pose : null, firstPerson: ex.firstPerson });
    compass();
    $('legNow').textContent = leg ? leg.dir + ' ' + Math.round(leg.paces) : '—';
    if (S.broken && (revealTick += dt) > 0.2) { revealTick = 0; ed.draw(); }
    requestAnimationFrame(frame);
  }

  lastCell = curCell(); lastKey = lastCell ? Wd.key(lastCell) : '';
  if (lastCell) lookAbout(lastCell);
  book(); ui(); beckon();
  if (!S.helped) brief();
  requestAnimationFrame(frame);

  // a handle for the bench tests
  G.dbg = { ex: ex, S: S, ed: ed, seen: seen, done: done, found: found, setAuto: setAuto, look: look, assay: assay, closeCard: closeCard, walkTo: walkTo, nextLeg: nextLeg };
})();
