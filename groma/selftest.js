/* node groma/selftest.js — checks the ground is sound: stairs are flanked by rock,
   fissures run through rock, the explorer can see all there is to reach, and a
   perfect plan scores as one. */
'use strict';
const Wd = require('./world.js');
const { W, H, NLEV, DIRS, DIRN, cell, key } = Wd;
let fails = 0;
function ok(cond, msg) { if (!cond) { fails++; console.log('FAIL  ' + msg); } }

// present-day plans
for (let L = 0; L < NLEV; L++) {
  console.log('--- level ' + (L + 1) + ' ---');
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const c = cell(L, x, y);
      row += !c ? (Wd.isChoke(L, x, y) ? 'x' : (x === Wd.FAULT_X ? '|' : ' '))
        : c.mouth ? c.mouth : c.sealed ? '$' : c.ramp ? 'v' : c.hole ? '_' : c.grate ? 'G' : c.lamp ? c.lamp
        : c.start ? 'S' : c.floor === 'water' ? '~' : c.floor === 'rubble' ? ':' : c.floor === 'bare' ? ',' : '.';
    }
    console.log(row.replace(/\s+$/, ''));
  }
}

// stairs: rock on both flanks on both levels, open at top and bottom
for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = cell(L, x, y);
  if (!c || !c.ramp) continue;
  const d = DIRS[c.ramp.dir];
  ok(!cell(L + 1, x, y), 'ground under stair at ' + key(c));
  for (const dn of DIRN) {
    const e = DIRS[dn], nx = x + e[0], ny = y + e[1];
    const down = e[0] === d[0] && e[1] === d[1], up = e[0] === -d[0] && e[1] === -d[1];
    const same = cell(L, nx, ny), below = cell(L + 1, nx, ny);
    if (up && c.ramp.i === 0) ok(same && same.walk && !same.ramp, 'stair top opens at ' + key(c));
    else if (up || (down && c.ramp.i < c.ramp.n - 1)) ok(same && same.ramp, 'stair continues at ' + key(c));
    else if (down) ok(!same && below && below.walk, 'stair foot lands at ' + key(c));
    else ok(!same, 'stair flank is rock at ' + key(c) + ' ' + dn);
    if (!(down && c.ramp.i === c.ramp.n - 1)) ok(!below, 'stair flank below is rock at ' + key(c) + ' ' + dn);
  }
}

// fallen floors and grates have open ground beneath
for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = cell(L, x, y);
  if (c && (c.hole || c.grate)) ok(cell(L + 1, x, y), 'open ground under ' + key(c));
}

// fissures: every cell the tube crosses is rock on the level(s) it runs through
Wd.crawls.forEach(function (cr) {
  for (let i = 0; i + 1 < cr.pts.length; i++) {
    const a = cr.pts[i], b = cr.pts[i + 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 10);
    for (let k = 1; k < n; k++) {
      const x = a[0] + (b[0] - a[0]) * k / n, z = a[2] + (b[2] - a[2]) * k / n, yv = a[1] + (b[1] - a[1]) * k / n;
      const L = Math.round((-yv + 0.17) / Wd.LEVEL_H - 0.001);
      for (const lv of [Math.floor(-yv / Wd.LEVEL_H + 0.1), Math.ceil(-yv / Wd.LEVEL_H - 0.1), L]) {
        ok(!cell(lv, Math.floor(x), Math.floor(z)), 'fissure ' + cr.ids.join('') + ' cuts open ground at L' + lv + ' ' + x.toFixed(1) + ',' + z.toFixed(1));
      }
    }
  }
});
ok(Object.keys(Wd.truthClaims).length === Wd.GLYPHS.length, 'every marked mouth has a truth');

// counts
let open = 0, sealed = 0, reach = Wd.reachable.size;
for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = cell(L, x, y);
  if (!c) continue;
  open++; if (c.sealed) sealed++;
  if (c.walk && !c.sealed) ok(Wd.reachable.has(key(c)), 'walkable but unreachable: ' + key(c));
}
console.log('open cells', open, ' reachable', reach, ' sealed', sealed);
Wd.pois.forEach(function (p) { ok(Wd.reachable.has(key(p.cell)), 'poi out of reach: ' + p.id); });

// the explorer: nearest-unseen wandering sees all reachable ground
(function () {
  const seen = new Set(), done = new Set();
  let cur = Wd.start, steps = 0;
  function look(c) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const n = cell(c.L, c.x + dx, c.y + dy);
      if (n && Wd.los(c.L, c.x, c.y, n.x, n.y)) seen.add(key(n));
    }
  }
  look(cur);
  const poiAt = new Map();
  Wd.pois.forEach(function (p) { const k = key(p.cell); if (!poiAt.has(k)) poiAt.set(k, []); poiAt.get(k).push(p); });
  const todo = function (c) { return (poiAt.get(key(c)) || []).some(function (p) { return !done.has(p.id); }); };
  for (;;) {
    (poiAt.get(key(cur)) || []).forEach(function (p) { done.add(p.id); });
    const path = Wd.bfs(cur, function (c) { return !seen.has(key(c)) || todo(c); });
    if (!path) break;
    for (const c of path) { cur = c; steps++; look(c); if (seen.has(key(path[path.length - 1])) && !todo(path[path.length - 1])) break; }
  }
  let missed = 0;
  Wd.reachable.forEach(function (k) { if (!seen.has(k)) missed++; });
  ok(missed === 0, 'explorer missed ' + missed + ' cells');
  ok(done.size === Wd.pois.length, 'explorer inspected ' + done.size + ' of ' + Wd.pois.length);
  console.log('explorer walked', steps, 'paces');
})();

// scoring
(function () {
  const blank = function () { const c = []; for (let L = 0; L < NLEV; L++) c.push({}); return c; };
  const empty = Wd.score({ cells: blank(), mouths: [] });
  ok(empty.total === 0, 'empty plan scores nothing');
  const all = blank(), walked = blank(), off = blank();
  for (let L = 0; L < NLEV; L++) Wd.truth[L].cells.forEach(function (w, k) {
    const xy = k.split(','), x = +xy[0] - Wd.start.x, y = +xy[1] - Wd.start.y;
    all[L][x + ',' + y] = 'f';
    if (w === 1) { walked[L][x + ',' + y] = 'f'; off[L][(x + 2) + ',' + y] = 'f'; }
  });
  const mouthsOk = Wd.GLYPHS.map(function (g) { return { g: g, claim: Wd.truthClaims[g] }; });
  const perfect = Wd.score({ cells: all, mouths: mouthsOk });
  ok(Math.abs(perfect.total - 1) < 1e-9, 'perfect plan scores one, got ' + perfect.total);
  const w = Wd.score({ cells: walked, mouths: [] });
  console.log('all walked ground, no fissures, nothing inferred:', (w.total * 100).toFixed(1) + '%', '(plan ' + (w.plan * 100).toFixed(1) + '%)');
  const shifted = Wd.score({ cells: off, mouths: [] });
  console.log('the same, two paces off throughout:', (shifted.plan * 100).toFixed(1) + '% plan');
})();

console.log(fails ? fails + ' FAILED' : 'ground is sound');
process.exit(fails ? 1 : 0);
