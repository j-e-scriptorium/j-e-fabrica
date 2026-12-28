/* Groma — the ground itself: the works as built, the slip that broke them,
   and everything that can be asked of the result (walking, seeing, scoring).
   Pure logic; runs in the browser and under node (see selftest.js). */
(function (root) {
  'use strict';
  const G = root.G = root.G || {};

  const W = 40, H = 28, NLEV = 3;
  const LEVEL_H = 2.4, CEIL = 1.5;
  // The slip: everything east of this line went north by three paces and down one flight.
  const FAULT_X = 26, SLIP_Y = -3, SLIP_L = 1;

  const DIRS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
  const DIRN = ['N', 'E', 'S', 'W'];

  /* The works as the founder built them. Two storeys, each the mirror of itself
     about the column x = 19.
       .  paved floor      ,  bare passage    : ;  rubble (light, heavy)
       ~  standing water   _  fallen floor    G    grate over the storey below
       v  stair, descending south             x    passage choked by roof-fall
       #  pillar           1-4 lamps          S    the way in
       a-i fissure mouths  p,q a peep-crack   */
  const STOREY_A = [
    '', '', '', '', '', '',
    '                 4....',
    '                 .....',
    '        1......  .....  i.....1',
    '        ..G....,,.....,,....G..',
    '        .......  .....  .......',
    '        .......    ,    .......',
    '        ......a  b....  .......',
    '        .......  .....  .......',
    '         ,   ,   .#.#.   ,   ,',
    '     ,,,,,,,,,,,,.....::::,,,,,,,,',
    '     v   x       .__..       ,   v',
    '     v 2....     .__..     ....2 v',
    '     v ....q     p#.#.     h.... v',
    '     v .....     .....     ..... v',
    '     v .....       ,       ..... v',
    '     v             ,             v',
    '                   ,',
    '                 c....',
    '                 .....',
    '                 ..S..',
    '                 .....',
    ''
  ];
  const STOREY_B = [
    '', '', '', '', '',
    '       3....               ....3',
    '       .....               .....',
    '       .....,,,,,,,,,;;;;;,.....',
    '       .....       ,       .....',
    '       ....e       ,       .....',
    '         ,         ,         ,',
    '         ,         f         ,',
    '         ,         ,         x',
    '         ,         ,         x',
    '         ,      ~~~~~~~      ,',
    '         ,      ~~~~~~g      ,',
    '         ,      ~~~~~~~      ,',
    '         ,,,,~~~~~~~~~~,,,,,,,',
    '         ,      ~~~~~~~      ,',
    '         ,      ~~~~~~~      ,',
    '         ,      ~d~~~~~      ,',
    '         ,                   ,',
    '     ,,,,,                   ,,,,,',
    '', '', '', '', ''
  ];

  // Fissure mouths: which wall they open in, what floor they stand on, the mark daubed over them.
  const MOUTHS = {
    a: { dir: 'E', t: '.', glyph: 'δ' }, b: { dir: 'W', t: '.', glyph: 'η' },
    c: { dir: 'N', t: '.', glyph: 'α' }, d: { dir: 'S', t: '~', glyph: 'ζ' },
    e: { dir: 'S', t: '.', glyph: 'θ' }, f: { dir: 'W', t: ',', glyph: 'β' },
    g: { dir: 'E', t: '~', glyph: 'ι' }, h: { dir: 'W', t: '.', glyph: 'γ' },
    i: { dir: 'N', t: '.', glyph: 'ε' },
    p: { dir: 'W', t: '.' }, q: { dir: 'E', t: '.' }
  };
  const GLYPHS = ['α', 'β', 'γ', 'δ', 'ε', 'ζ', 'η', 'θ', 'ι'];
  const CRAWLS = [
    { ids: ['a', 'b'] },
    { ids: ['c', 'd'] },
    { ids: ['e', 'f'], bend: { s: 1, x: 11, y: 11 } },
    { ids: ['g', 'h'] },
    { ids: ['i'], blind: 1.5 },
    { ids: ['p', 'q'], peep: true }
  ];

  const LAMP = {
    1: { color: [1.0, 0.30, 0.20], name: 'red' },
    2: { color: [0.30, 0.95, 0.40], name: 'green' },
    3: { color: [0.30, 0.50, 1.0], name: 'blue' },
    4: { color: [1.0, 0.78, 0.30], name: 'gold' }
  };
  // Paving, by room, in as-built coordinates: [storey, x0, y0, x1, y1, rgb].
  const PAVING = [
    [0, 8, 8, 14, 13, [1.0, 0.8, 0.74]], [0, 24, 8, 30, 13, [1.0, 0.8, 0.74]],
    [0, 7, 17, 11, 20, [0.8, 0.98, 0.82]], [0, 27, 17, 31, 20, [0.8, 0.98, 0.82]],
    [0, 17, 6, 21, 10, [1.0, 0.94, 0.78]],
    [1, 7, 5, 11, 9, [0.8, 0.88, 1.0]], [1, 27, 5, 31, 9, [0.8, 0.88, 1.0]]
  ];

  // Things to be found. Coordinates are as-built; the slip carries them with their block.
  const FINDS = [
    { id: 'leaf', s: 0, x: 21, y: 25, dir: 'E', kind: 'letter',
      title: 'A leaf torn from a field-book',
      text: 'Whoever carries the chain after me —\n\nI paced the east walk four times, and four times it ended at that wall. No mason dressed it. It is one face of stone, smooth as a blade, and scored from top to bottom, every groove slanting the same way.\n\nThe Guild will say I miscounted. Count it yourself.\n\n— T.' },
    { id: 'motto', s: 0, x: 19, y: 6, dir: 'N', kind: 'carving',
      title: 'Cut above the altar-place',
      text: 'AS THE RIGHT HAND · SO THE LEFT\n\nThe letters stand a hand high and are cut deep. Whoever ordered them meant them to outlast him.' },
    { id: 'plaque', s: 0, x: 21, y: 8, dir: 'E', kind: 'carving', lens: true, plan: true,
      title: 'A panel of fine lines',
      dim: 'A panel of lines as shallow as the scratches on a worn coin. It is a drawing of something — passages, perhaps — but by lantern-light the lines swim and will not hold still.\n\nIt wants a glass.',
      text: 'Under the glass the lines stand up sharp: the upper works, as the founder meant them. One corner of the panel has spalled away.' },
    { id: 'cellarer', s: 1, x: 7, y: 9, dir: 'W', kind: 'letter',
      title: "A cellarer's tally, written on the back",
      text: '…Since the night the mountain turned in its sleep, nothing in this house is where it was left. The east door of the lower passage gives on a hall that has no business being there.\n\nAnd the brothers who sleep over the cistern swear they can hear the east fountain running — not beside them, as it always did, but under the floor, and somewhat toward the north.\n\nI have stopped correcting them.' },
    { id: 'nine', s: 0, x: 30, y: 13, dir: 'E', kind: 'letter',
      title: 'A letter, never sent',
      text: 'We are nine, in what was the upper house, though the stair that climbed to daylight now climbs to nothing.\n\nThe lamps hold. Brother Anselm has chalked the scored wall wherever one of our old thresholds ought to meet it. Not one of them does — and they all miss by the same measure.\n\nIf any come down seeking us, let them not trust the plan.' },
    { id: 'glass', s: 0, x: 27, y: 20, dir: 'S', kind: 'glass',
      title: 'A reading-glass',
      text: 'A reading-glass in a horn frame, on a rotted cord. Whoever wore it has no more use for it.\n\nFine work can be read now.' },
    { id: 'tally', s: 1, x: 29, y: 14, dir: 'N', kind: 'carving',
      title: 'Scratched into the fallen stone',
      text: 'Tally-strokes, in fives, cut with the point of a knife. They stop at forty-three.\n\nBeyond the fall, by any honest reckoning, the passage runs on.' }
  ];
  // A brink worth leaning over (as-built): stand at [x,y], look down into the cell to the south.
  const BRINKS = [{ s: 0, x: 19, y: 15, dir: 'S' }];

  /* ---------- building the present-day ground ---------- */

  const grid = [], choke = [];
  for (let L = 0; L < NLEV; L++) {
    grid.push([]); choke.push([]);
    for (let y = 0; y < H; y++) { grid[L].push(new Array(W).fill(null)); choke[L].push(new Array(W).fill(false)); }
  }
  const lights = [], mouths = {}, finds = [], pois = [], origA = [];
  let start = null;

  function present(s, x, y) {
    const east = x >= FAULT_X;
    return { L: s + (east ? SLIP_L : 0), x: x, y: y + (east ? SLIP_Y : 0) };
  }
  function paving(s, x, y) {
    for (const p of PAVING) if (p[0] === s && x >= p[1] && x <= p[3] && y >= p[2] && y <= p[4]) return p[5];
    return null;
  }
  function makeCell(ch, L, x, y, s, ox, oy) {
    const c = { L, x, y, s, ox, oy, ch, walk: true, floor: 'flag', pace: 1, speed: 1, pave: paving(s, ox, oy) };
    if (MOUTHS[ch]) { c.mouth = ch; ch = c.ch = MOUTHS[ch].t; }
    switch (ch) {
      case '.': break;
      case 'S': c.ch = '.'; c.start = true; break;
      case ',': c.floor = 'bare'; break;
      case ':': c.floor = 'rubble'; c.pace = 1.45; c.speed = 0.72; break;
      case ';': c.floor = 'rubble'; c.heavy = true; c.pace = 1.7; c.speed = 0.62; break;
      case '~': c.floor = 'water'; c.pace = 1.8; c.speed = 0.55; break;
      case '_': c.floor = null; c.walk = false; c.hole = true; break;
      case 'G': c.grate = true; break;
      case 'v': c.floor = 'bare'; c.ramp = { dir: 'S' }; c.pace = 1.25; c.speed = 0.8; break;
      default:
        if (LAMP[ch]) { c.lamp = +ch; c.walk = false; }
        else throw new Error('unknown cell ' + ch + ' at ' + ox + ',' + oy);
    }
    return c;
  }
  function cell(L, x, y) {
    if (L < 0 || L >= NLEV || x < 0 || y < 0 || x >= W || y >= H) return null;
    return grid[L][y][x];
  }
  function isChoke(L, x, y) {
    if (L < 0 || L >= NLEV || x < 0 || y < 0 || x >= W || y >= H) return false;
    return choke[L][y][x];
  }
  function key(c) { return c.L + ',' + c.x + ',' + c.y; }
  function floorBase(L) { return -L * LEVEL_H; }

  (function build() {
    [STOREY_A, STOREY_B].forEach(function (rows, s) {
      if (rows.length !== H) throw new Error('storey ' + s + ' has ' + rows.length + ' rows');
      for (let y = 0; y < H; y++) {
        const row = rows[y];
        if (row.length > W) throw new Error('row too long');
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === ' ' || ch === '#') continue;
          if (s === 0) origA.push({ x, y, ch });
          const p = present(s, x, y);
          if (ch === 'x') { choke[p.L][p.y][p.x] = true; continue; }
          if (grid[p.L][p.y][p.x]) throw new Error('two cells in one place');
          const c = grid[p.L][p.y][p.x] = makeCell(ch, p.L, p.x, p.y, s, x, y);
          if (c.start) start = c;
          if (c.lamp) lights.push({ L: c.L, x: c.x + 0.5, z: c.y + 0.5, y: floorBase(c.L) + 0.62, color: LAMP[c.lamp].color, k: 0.6, cell: c, lamp: true });
          if (c.mouth) {
            const m = MOUTHS[c.mouth];
            mouths[c.mouth] = { id: c.mouth, glyph: m.glyph || null, dir: m.dir, cell: c, L: c.L, x: c.x, y: c.y };
          }
        }
      }
    });
    // daylight falls down the stair at the walker's back
    let back = start;
    while (cell(start.L, back.x, back.y + 1)) back = cell(start.L, back.x, back.y + 1);
    lights.push({ L: start.L, x: back.x + 0.5, z: back.y + 0.92, y: floorBase(start.L) + 1.0, color: [0.8, 0.9, 1.0], k: 0.7, cell: back, day: true });

    // stairs: number each run from the top
    for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[L][y][x];
      if (!c || !c.ramp || c.ramp.n) continue;
      const d = DIRS[c.ramp.dir];
      let tx = x, ty = y;
      while (cell(L, tx - d[0], ty - d[1]) && cell(L, tx - d[0], ty - d[1]).ramp) { tx -= d[0]; ty -= d[1]; }
      const run = [];
      let cx = tx, cy = ty;
      while (cell(L, cx, cy) && cell(L, cx, cy).ramp) { run.push(cell(L, cx, cy)); cx += d[0]; cy += d[1]; }
      run.forEach(function (r, i) { r.ramp = { dir: c.ramp.dir, i: i, n: run.length, x0: tx, y0: ty }; });
    }

    FINDS.forEach(function (f) {
      const p = present(f.s, f.x, f.y), c = cell(p.L, p.x, p.y);
      if (!c || !c.walk) throw new Error('find ' + f.id + ' is not on walkable ground');
      const o = Object.assign({}, f, { cell: c, L: p.L, x: p.x, y: p.y });
      finds.push(o);
      pois.push({ id: 'find:' + f.id, kind: 'find', cell: c, dir: f.dir, find: o });
    });
    Object.keys(mouths).forEach(function (id) {
      if (id === 'q') return;
      const m = mouths[id];
      pois.push({ id: 'mouth:' + id, kind: 'mouth', cell: m.cell, dir: m.dir, mouth: m });
    });
    for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[L][y][x];
      if (c && c.grate) pois.push({ id: 'grate:' + key(c), kind: 'grate', cell: c, dir: 'N' });
    }
    BRINKS.forEach(function (b) {
      const p = present(b.s, b.x, b.y), c = cell(p.L, p.x, p.y), d = DIRS[b.dir];
      pois.push({ id: 'brink:' + key(c), kind: 'brink', cell: c, dir: b.dir, hole: cell(p.L, p.x + d[0], p.y + d[1]) });
    });
  })();

  /* ---------- fissures as solid geometry ---------- */

  function mouthPoint(m) {
    const d = DIRS[m.dir];
    return [m.cell.x + 0.5 + d[0] * 0.5, floorBase(m.cell.L) + 0.17, m.cell.y + 0.5 + d[1] * 0.5];
  }
  const crawls = CRAWLS.map(function (cr) {
    const a = mouths[cr.ids[0]], pa = mouthPoint(a), pts = [pa];
    if (cr.blind) {
      const d = DIRS[a.dir];
      pts.push([pa[0] + d[0] * cr.blind, pa[1], pa[2] + d[1] * cr.blind]);
    } else {
      const b = mouths[cr.ids[1]], pb = mouthPoint(b);
      if (cr.bend) {
        const p = present(cr.bend.s, cr.bend.x, cr.bend.y);
        pts.push([p.x + 0.5, pa[1], p.y + 0.5]);
      } else if (Math.abs(pa[0] - pb[0]) > 1e-6 && Math.abs(pa[2] - pb[2]) > 1e-6) {
        throw new Error('fissure ' + cr.ids.join('') + ' is not straight');
      }
      pts.push(pb);
    }
    return { ids: cr.ids, pts: pts, blind: !!cr.blind, peep: !!cr.peep };
  });
  // What is true of each marked mouth: the mark at its other end, or that it pinches out.
  const truthClaims = {};
  CRAWLS.forEach(function (cr) {
    if (cr.peep) return;
    if (cr.blind) truthClaims[mouths[cr.ids[0]].glyph] = 'blind';
    else {
      truthClaims[mouths[cr.ids[0]].glyph] = mouths[cr.ids[1]].glyph;
      truthClaims[mouths[cr.ids[1]].glyph] = mouths[cr.ids[0]].glyph;
    }
  });

  /* ---------- standing, walking, seeing ---------- */

  function floorY(L, x, z) {
    const c = cell(L, Math.floor(x), Math.floor(z));
    const base = floorBase(L);
    if (!c) return base;
    if (c.ramp) {
      const r = c.ramp;
      let s;
      if (r.dir === 'S') s = (z - r.y0) / r.n;
      else if (r.dir === 'N') s = (r.y0 + 1 - z) / r.n;
      else if (r.dir === 'E') s = (x - r.x0) / r.n;
      else s = (r.x0 + 1 - x) / r.n;
      return base - LEVEL_H * Math.max(0, Math.min(1, s));
    }
    return base;
  }
  // Which level a walker on level L, standing on `cur`, would be on at (x,z); -1 if they cannot stand there.
  function locate(L, x, z, cur) {
    const cx = Math.floor(x), cy = Math.floor(z);
    let c = cell(L, cx, cy);
    if (c && c.walk) return L;
    if (L > 0) { c = cell(L - 1, cx, cy); if (c && c.ramp) return L - 1; }
    if (cur && cur.ramp && cur.L === L) { c = cell(L + 1, cx, cy); if (c && c.walk) return L + 1; }
    return -1;
  }
  function along(r, dx, dy) {
    const d = DIRS[r.dir];
    return (dx === d[0] && dy === d[1]) || (dx === -d[0] && dy === -d[1]);
  }
  // One step from cell c in direction (dx,dy): the cell arrived at, or null.
  function step(c, dx, dy) {
    if (c.ramp && !along(c.ramp, dx, dy)) return null;
    const nx = c.x + dx, ny = c.y + dy;
    let n = cell(c.L, nx, ny);
    if (n && n.walk) return (n.ramp && !along(n.ramp, dx, dy)) ? null : n;
    if (c.L > 0) { n = cell(c.L - 1, nx, ny); if (n && n.ramp && along(n.ramp, dx, dy)) return n; }
    if (c.ramp) { n = cell(c.L + 1, nx, ny); if (n && n.walk) return n; }
    return null;
  }
  function bfs(from, goal) {
    const prev = new Map(), q = [from];
    prev.set(key(from), null);
    for (let h = 0; h < q.length; h++) {
      const c = q[h];
      if (c !== from && goal(c)) {
        const path = [];
        for (let k = c; k && k !== from; k = prev.get(key(k))) path.push(k);
        return path.reverse();
      }
      for (const dn of DIRN) {
        const n = step(c, DIRS[dn][0], DIRS[dn][1]);
        if (n && !prev.has(key(n))) { prev.set(key(n), c); q.push(n); }
      }
    }
    return null;
  }
  function los(L, x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, n = Math.ceil(Math.hypot(dx, dy) * 4);
    for (let i = 1; i < n; i++) {
      if (!cell(L, Math.floor(x0 + 0.5 + dx * i / n), Math.floor(y0 + 0.5 + dy * i / n))) return false;
    }
    return true;
  }
  // Paces of open air ahead of a walker on level L at (x,z) heading `ang` (0 = north, clockwise).
  function chain(L, x, z, ang) {
    const sx = Math.sin(ang), sz = -Math.cos(ang);
    let d = 0;
    while (d < 60) {
      d += 0.02;
      const c = cell(L, Math.floor(x + sx * d), Math.floor(z + sz * d));
      if (!c || c.lamp) break;
    }
    return d;
  }

  const reachable = new Set();
  (function () {
    reachable.add(key(start));
    bfs(start, function (c) { reachable.add(key(c)); return false; });
  })();

  /* ---------- the truth, for the assessor ---------- */

  // Per level: every open cell. `sealed` marks ground no walker can reach; stairs are `opt`
  // (they belong as much to the level below as the level above, so either is accepted).
  const truth = [];
  (function () {
    for (let L = 0; L < NLEV; L++) truth.push({ cells: new Map(), opt: new Set() });
    // open components that contain no reachable cell are sealed
    const comp = new Map();
    for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[L][y][x];
      if (!c || comp.has(key(c))) continue;
      const members = [c]; comp.set(key(c), members);
      for (let h = 0; h < members.length; h++) for (const dn of DIRN) {
        const n = cell(L, members[h].x + DIRS[dn][0], members[h].y + DIRS[dn][1]);
        if (n && !comp.has(key(n))) { comp.set(key(n), members); members.push(n); }
      }
      const open = members.some(function (m) { return reachable.has(key(m)); });
      members.forEach(function (m) { m.sealed = !open; });
    }
    for (let L = 0; L < NLEV; L++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const c = grid[L][y][x];
      if (!c) continue;
      const k = x + ',' + y;
      if (c.ramp) { truth[L].opt.add(k); if (L + 1 < NLEV) truth[L + 1].opt.add(k); }
      else truth[L].cells.set(k, c.sealed ? 2 : 1);
    }
  })();

  function near(has, x, y) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (has((x + dx) + ',' + (y + dy))) return true;
    return false;
  }
  /* map = { cells:[{ 'x,y': kind } per level], mouths:[{g,claim}] }, in paces from the way in.
     Any kind of floor is ground; what kind is the surveyor's own business.
     Returns fractions in [0,1]; nothing here says *which* part is right. */
  function score(map) {
    let inter = 0, union = 0, recN = 0, recD = 0, precN = 0, precD = 0;
    const sheets = [];
    const fig = function (i, u, rn, rd, pn, pd) {
      const iou = u ? i / u : 0, rec = rd ? rn / rd : 0, prec = pd ? pn / pd : 0;
      return { iou: iou, recall: rec, precision: prec, plan: (iou + ((rec + prec) ? 2 * rec * prec / (rec + prec) : 0)) / 2 };
    };
    for (let L = 0; L < NLEV; L++) {
      const T = truth[L], D = new Set();
      let i = 0, u = 0, rn = 0, rd = 0, pn = 0, pd = 0;
      Object.keys((map.cells && map.cells[L]) || {}).forEach(function (k) {
        const c = k.indexOf(',');
        D.add((+k.slice(0, c) + start.x) + ',' + (+k.slice(c + 1) + start.y));
      });
      const hasT = function (k) { return T.cells.has(k) || T.opt.has(k); };
      const hasD = function (k) { return D.has(k); };
      T.cells.forEach(function (w, k) {
        const xy = k.split(',');
        u += w; rd += w;
        if (D.has(k)) i += w;
        if (near(hasD, +xy[0], +xy[1])) rn += w;
      });
      D.forEach(function (k) {
        if (T.opt.has(k)) return;
        const xy = k.split(',');
        pd += 1;
        if (!T.cells.has(k)) u += 1;
        if (near(hasT, +xy[0], +xy[1])) pn += 1;
      });
      sheets.push(fig(i, u, rn, rd, pn, pd).plan);
      inter += i; union += u; recN += rn; recD += rd; precN += pn; precD += pd;
    }
    const all = fig(inter, union, recN, recD, precN, precD);
    const iou = all.iou, rec = all.recall, prec = all.precision, plan = all.plan;
    let ok = 0;
    const claims = {};
    (map.mouths || []).forEach(function (m) { if (m.claim) claims[m.g] = m.claim; });
    GLYPHS.forEach(function (g) { if (claims[g] && claims[g] === truthClaims[g]) ok++; });
    const fiss = ok / GLYPHS.length;
    return { plan: plan, fissures: fiss, joined: ok, total: 0.75 * plan + 0.25 * fiss, iou: iou, recall: rec, precision: prec, sheets: sheets };
  }

  // Where the eye goes when it is put to the mouth of a fissure.
  function peerPose(poi) {
    {
      const cr = crawls.find(function (k) { return k.ids.indexOf(poi.mouth.id) >= 0; });
      const first = cr.ids[0] === poi.mouth.id;
      const p0 = first ? cr.pts[0] : cr.pts[cr.pts.length - 1];
      const p1 = first ? cr.pts[1] : cr.pts[cr.pts.length - 2];
      const v = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], n = Math.hypot(v[0], v[1], v[2]);
      const u = [v[0] / n, v[1] / n, v[2] / n];
      const pos = [p0[0] + u[0] * 0.08, p0[1] + u[1] * 0.08, p0[2] + u[2] * 0.08];
      return { pos: pos, look: [pos[0] + u[0], pos[1] + u[1], pos[2] + u[2]], up: [0, 1, 0], fov: 34 };
    }
  }

  G.world = {
    W, H, NLEV, LEVEL_H, CEIL, FAULT_X, DIRS, DIRN, GLYPHS,
    cell, isChoke, key, floorBase, floorY, locate, step, bfs, los, chain,
    start, lights, mouths, crawls, finds, pois, origA, truth, truthClaims, reachable,
    score, peerPose, mouthPoint
  };
  if (typeof module !== 'undefined') module.exports = G.world;
})(typeof window !== 'undefined' ? window : globalThis);
