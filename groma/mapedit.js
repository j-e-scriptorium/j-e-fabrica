/* Groma — the right-hand panel: squared paper, and whatever the surveyor
   chooses to put on it. Nothing here knows where the walker is.

   The paper is a lattice of squares, one to the pace, on one sheet per level.
   A square is rock until floor is laid on it. A click changes a square: rock to
   floor, floor back to rock. A drag lays floor on every square it passes over, as
   it passes. The other button — on one square, or dragged over several — asks
   what should be there, and the answer is picked from a short menu at the pointer:
   floor of a particular kind, rock again, a mark, a peg. */
(function (root) {
  'use strict';
  const G = root.G, Wd = G.world;
  const LAYER_INK = ['#8a4a22', '#2f5f8a', '#3f7a4a'];
  const LAYER_NAME = ['I', 'II', 'III'];
  const INK = '#2b2118', BLUE = '#1f5fbf', RUST = '#9C4A2B';
  const BRUSH_NAME = { f: 'floor', x: 'rock', c: 'chasm', g: 'grate', w: 'water', r: 'rubble', s: 'stair' };
  const FLIP = { h: { sE: 'sW', sW: 'sE' }, v: { sN: 'sS', sS: 'sN' } };

  function K(x, y) { return x + ',' + y; }
  function XY(k) { const i = k.indexOf(','); return [+k.slice(0, i), +k.slice(i + 1)]; }

  // Bring a kept map up to the present form: squares per sheet, not boxes.
  function normalize(m) {
    if (!m.cells) m.cells = [];
    for (let l = 0; l < Wd.NLEV; l++) if (!m.cells[l]) m.cells[l] = {};
    if (m.rects) {
      m.rects.forEach(function (r) {
        if (!m.cells[r.l]) return;
        for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) m.cells[r.l][K(x, y)] = 'f';
      });
      delete m.rects;
    }
    ['mouths', 'pegs', 'notes'].forEach(function (k) { if (!m[k]) m[k] = []; });
    return m;
  }

  function MapEd(canvas, map, hooks) {
    const self = this, ctx = canvas.getContext('2d');
    const view = { cx: 0.5, cy: -8, s: 15 };
    const iso = { yaw: -0.62, tilt: 0.7, s: 10, gap: 7, ox: 0, oy: 0 };
    const ghost = true;
    let layer = 0, stack = false, target = null;     // target: what the open menu is about
    let selC = new Set(), selP = new Set(), float = null, drag = null, hover = null;
    let w = 0, h = 0, dpr = 1, reveal = null, undo = [], noteBoxes = [];
    normalize(map);

    this.map = map;
    this.setMap = function (m) { map = self.map = normalize(m); clearSel(); undo = []; draw(); };
    this.layer = function () { return layer; };
    this.setLayer = function (l) { layer = Math.max(0, Math.min(Wd.NLEV - 1, l)); clearSel(); target = null; hooks.ui(); draw(); };
    this.stack = function () { return stack; };
    this.setReveal = function (r) { reveal = r; draw(); };     // r: { walker: fn -> {L,x,z,heading} } or null
    this.setStack = function (on) {
      stack = !!on; drag = null;
      if (stack) fitStack();
      cursor(); hooks.ui(); draw();
    };
    this.redraw = function () { draw(); };

    function cursor() { canvas.style.cursor = stack ? 'grab' : 'crosshair'; }
    function nextId() { map.seq = (map.seq || 0) + 1; return map.seq; }
    function changed() { hooks.change(); hooks.ui(); draw(); }
    function snapshot() { undo.push(JSON.stringify(map)); if (undo.length > 150) undo.shift(); }
    function clearSel() { selC = new Set(); selP = new Set(); float = null; }
    this.undo = function () {
      if (!undo.length) return;
      const m = JSON.parse(undo.pop());
      Object.keys(map).forEach(function (k) { delete map[k]; });
      Object.assign(map, m);
      clearSel(); target = null; drag = null; changed();
    };

    /* ---------- paper coordinates ---------- */
    function sx(x) { return (x - view.cx) * view.s + w / 2; }
    function sy(y) { return (y - view.cy) * view.s + h / 2; }
    function px(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function toCell(p) { return { x: (p.x - w / 2) / view.s + view.cx, y: (p.y - h / 2) / view.s + view.cy }; }
    function half(v) { return Math.round(v * 2) / 2; }
    function cells(l) { return map.cells[l]; }
    // the sheet as it should be seen: with anything being carried laid over it
    function shown(l) {
      const C = cells(l);
      if (!float || float.l !== l) return C;
      const D = Object.assign({}, C);
      Object.keys(float.cells).forEach(function (k) { const p = XY(k); D[K(p[0] + float.dx, p[1] + float.dy)] = float.cells[k]; });
      return D;
    }

    /* ---------- finding what is under the pointer ---------- */
    function items(kind) { return kind === 'm' ? map.mouths : kind === 'p' ? map.pegs : map.notes; }
    function idOf(kind, o) { return kind + ':' + (kind === 'm' ? o.g : kind === 'p' ? o.n : o.id); }
    function eachPoint(f) { ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { f(o, idOf(k, o), k); }); }); }
    function markAt(p, anyLayer) {
      let best = null, bd = 11;
      ['m', 'p'].forEach(function (kind) {
        items(kind).forEach(function (o) {
          if (!anyLayer && o.l !== layer) return;
          const d = Math.hypot(sx(o.x) - p.x, sy(o.y) - p.y) + (o.l === layer ? 0 : 2);
          if (d < bd) { bd = d; best = { kind: kind, o: o }; }
        });
      });
      return best;
    }
    function noteAt(p) {
      for (const b of noteBoxes) if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b.o;
      return null;
    }
    function pointAt(p) {
      const mk = markAt(p, false);
      if (mk) return idOf(mk.kind, mk.o);
      const nt = noteAt(p);
      return nt ? idOf('n', nt) : null;
    }

    /* ---------- claims about fissures ---------- */
    function mouth(g) { return map.mouths.find(function (m) { return m.g === g; }); }
    function unclaim(m) {
      if (!m || !m.claim) return;
      const other = mouth(m.claim);
      if (other && other.claim === m.g) other.claim = null;
      m.claim = null;
    }
    function link(a, b) { unclaim(a); unclaim(b); a.claim = b.g; b.claim = a.g; }

    /* ---------- painting ---------- */
    function span(d) {
      return { x0: Math.floor(Math.min(d.a.x, d.b.x)), x1: Math.floor(Math.max(d.a.x, d.b.x)), y0: Math.floor(Math.min(d.a.y, d.b.y)), y1: Math.floor(Math.max(d.a.y, d.b.y)) };
    }
    // A stroke: floor is laid (or, with Shift, cut away) on each square as the pointer crosses it.
    // Squares that have been given a kind are left as they are.
    function touch(d, x, y) {
      const C = cells(layer), k = K(x, y);
      if (d.erase ? !C[k] : !!C[k]) return;
      if (!d.snap) { snapshot(); d.snap = true; }
      if (d.erase) delete C[k]; else C[k] = 'f';
      d.x0 = Math.min(d.x0, x); d.x1 = Math.max(d.x1, x); d.y0 = Math.min(d.y0, y); d.y1 = Math.max(d.y1, y);
    }
    function strokeTo(d, x, y) {
      // every square between the last one and this, so a fast hand leaves no gaps
      let cx = d.lx, cy = d.ly;
      const dx = Math.abs(x - cx), dy = Math.abs(y - cy), sgx = cx < x ? 1 : -1, sgy = cy < y ? 1 : -1;
      let err = dx - dy;
      while (cx !== x || cy !== y) {
        const e2 = 2 * err;
        if (e2 > -dy) { err -= dy; cx += sgx; } else if (e2 < dx) { err += dx; cy += sgy; }
        touch(d, cx, cy);
      }
      d.lx = x; d.ly = y;
    }

    /* ---------- carrying a selection ---------- */
    function lift() {
      const C = cells(layer);
      float = { l: layer, cells: {}, dx: 0, dy: 0, pts: [] };
      selC.forEach(function (k) { if (C[k]) { float.cells[k] = C[k]; delete C[k]; } });
      eachPoint(function (o, id) { if (selP.has(id)) float.pts.push([o, o.x, o.y]); });
    }
    function drop() {
      if (!float) return;
      const C = cells(float.l), next = new Set();
      Object.keys(float.cells).forEach(function (k) {
        const p = XY(k), nk = K(p[0] + float.dx, p[1] + float.dy);
        C[nk] = float.cells[k]; next.add(nk);
      });
      selC = next; float = null;
    }
    function selectIn(x0, y0, x1, y1, add) {
      if (!add) clearSel();
      const C = cells(layer);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (C[K(x, y)]) selC.add(K(x, y));
      eachPoint(function (o, id) { if (o.l === layer && o.x >= x0 && o.x <= x1 + 1 && o.y >= y0 && o.y <= y1 + 1) selP.add(id); });
    }
    /* ---------- pointer ---------- */
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      hooks.focus();
      const p = px(e), c = toCell(p), was = hooks.dismiss();
      if (stack) {
        drag = (e.button === 0 && !e.altKey) ? { kind: 'orbit', p: p, yaw: iso.yaw, tilt: iso.tilt } : { kind: 'slide', p: p, ox: iso.ox, oy: iso.oy };
        canvas.style.cursor = 'grabbing';
        return;
      }
      if (e.button === 1 || e.altKey) { drag = { kind: 'pan', p: p, cx: view.cx, cy: view.cy }; return; }
      const pid = pointAt(p), ck = K(Math.floor(c.x), Math.floor(c.y));
      // the other button asks what should be here
      if (e.button === 2 || e.ctrlKey || e.metaKey) {
        drag = pid ? { kind: 'ask', id: pid } : { kind: 'lasso', a: c, b: c, p: p, did: false };
        return;
      }
      // a mark, a peg or a note is dragged where it lies, and so is anything picked up
      if (pid) {
        if (!selP.has(pid)) { clearSel(); selP.add(pid); }
        drag = { kind: 'move', p: p, did: false, lone: selC.size === 0 && selP.size === 1 };
        hooks.ui(); draw(); return;
      }
      if (selC.has(ck)) { drag = { kind: 'move', p: p, did: false }; return; }
      // otherwise a stroke begins; a bare click that only puts something away changes nothing
      const quiet = was || selC.size + selP.size > 0, gx = Math.floor(c.x), gy = Math.floor(c.y);
      if (quiet) { clearSel(); hooks.ui(); }
      drag = { kind: 'stroke', erase: e.shiftKey, quiet: quiet, did: false, snap: false, sx: gx, sy: gy, lx: gx, ly: gy,
        was: !!cells(layer)[ck], x0: gx, x1: gx, y0: gy, y1: gy };
      // rock under the pointer becomes floor at once; floor waits to see whether this is a click or a drag
      if (!quiet && (drag.erase || !drag.was)) touch(drag, gx, gy);
      draw();
    });
    canvas.addEventListener('pointermove', function (e) {
      const p = px(e), c = toCell(p);
      hover = p;
      if (!drag) {
        if (!stack) {
          canvas.style.cursor = (selC.has(K(Math.floor(c.x), Math.floor(c.y))) || pointAt(p)) ? 'move' : 'crosshair';
          draw();
        }
        return;
      }
      if (drag.kind === 'orbit') {
        iso.yaw = drag.yaw - (p.x - drag.p.x) * 0.008;
        iso.tilt = Math.max(0.22, Math.min(1.45, drag.tilt + (p.y - drag.p.y) * 0.006));
      } else if (drag.kind === 'slide') {
        iso.ox = drag.ox + p.x - drag.p.x; iso.oy = drag.oy + p.y - drag.p.y;
      } else if (drag.kind === 'pan') {
        view.cx = drag.cx - (p.x - drag.p.x) / view.s; view.cy = drag.cy - (p.y - drag.p.y) / view.s;
      } else if (drag.kind === 'stroke') {
        const gx = Math.floor(c.x), gy = Math.floor(c.y);
        if (gx !== drag.lx || gy !== drag.ly) {
          if (!drag.did) { drag.did = true; touch(drag, drag.sx, drag.sy); }
          strokeTo(drag, gx, gy);
        }
      } else if (drag.kind === 'lasso') {
        drag.b = c; if (Math.hypot(p.x - drag.p.x, p.y - drag.p.y) > 4) drag.did = true;
      } else if (drag.kind === 'move') {
        const fine = selC.size === 0, q = fine ? 2 : 1;
        const dx = Math.round((p.x - drag.p.x) / view.s * q) / q, dy = Math.round((p.y - drag.p.y) / view.s * q) / q;
        if (!float) {
          if (!dx && !dy) return;
          snapshot(); drag.did = true; lift();
        }
        float.dx = dx; float.dy = dy;
        float.pts.forEach(function (t) { t[0].x = t[1] + dx; t[0].y = t[2] + dy; });
      }
      draw();
    });
    function ask(e) {
      hooks.ui(); draw();
      const t = target, o = t.o || {}, r = t.rect;
      hooks.menu({
        kind: t.kind, g: o.g, n: o.n, claim: o.claim || null, layer: layer,
        cur: t.kind === 'square' ? (cells(layer)[K(t.x, t.y)] || 'x') : null,
        w: r ? r.x1 - r.x0 + 1 : 1, h: r ? r.y1 - r.y0 + 1 : 1,
        placed: map.mouths.map(function (m) { return m.g; }), pegs: map.pegs.map(function (q) { return q.n; }),
        hasSel: selC.size + selP.size > 0
      }, { x: e.clientX, y: e.clientY });
    }
    function release(e) {
      const d = drag; drag = null;
      if (!d) return;
      if (d.kind === 'orbit' || d.kind === 'slide') { canvas.style.cursor = 'grab'; return; }
      if (d.kind === 'stroke') {
        // a click on what was already floor takes it back to rock
        if (!d.did && !d.quiet && !d.erase && d.was) { snapshot(); d.snap = true; delete cells(layer)[K(d.sx, d.sy)]; }
        if (d.snap) changed(); else draw();
      }
      else if (d.kind === 'ask') {
        let o = null, kind = d.id[0];
        eachPoint(function (q, id) { if (id === d.id) o = q; });
        if (!o) return;
        clearSel();
        target = { kind: kind === 'm' ? 'mouth' : kind === 'p' ? 'peg' : 'note', id: d.id, o: o };
        ask(e);
      } else if (d.kind === 'lasso') {
        const cx = Math.floor(d.a.x), cy = Math.floor(d.a.y);
        if (d.did) { const r = span(d); selectIn(r.x0, r.y0, r.x1, r.y1, false); target = { kind: 'region', rect: r }; }
        else if (selC.has(K(cx, cy))) target = { kind: 'region', rect: null };
        else { clearSel(); target = { kind: 'square', x: cx, y: cy, at: { x: half(d.a.x), y: half(d.a.y) } }; }
        ask(e);
      } else if (d.kind === 'move') {
        if (d.did) { drop(); if (d.lone) clearSel(); changed(); }
        else if (d.lone) { clearSel(); hooks.ui(); draw(); }
      }
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('pointerleave', function () { hover = null; if (!drag) draw(); });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      if (stack) {
        if (e.shiftKey) iso.gap = Math.max(2.4, Math.min(16, iso.gap * f));
        else iso.s = Math.max(4, Math.min(40, iso.s * f));
        draw(); return;
      }
      const p = px(e), before = toCell(p);
      view.s = Math.max(6, Math.min(44, view.s * f));
      const after = toCell(p);
      view.cx += before.x - after.x; view.cy += before.y - after.y;
      draw();
    }, { passive: false });

    /* ---------- commands ---------- */
    this.hasSelection = function () { return selC.size + selP.size > 0; };
    this.clearSelection = function () { clearSel(); hooks.ui(); draw(); };

    /* ---------- answers from the menu ---------- */
    this.closeMenu = function () { if (target) { target = null; draw(); } };
    // what the ground is: 'f' plain, 'x' rock, 'c' chasm, 'g' grate, 'w' water, 'r' rubble, 'sN'… a stair down to the N…
    this.ground = function (kind) {
      const t = target;
      if (!t || (t.kind !== 'square' && t.kind !== 'region')) return;
      snapshot();
      const C = cells(layer), set = function (k) { if (kind === 'x') delete C[k]; else C[k] = kind; };
      if (t.kind === 'square') set(K(t.x, t.y));
      else if (t.rect) { for (let y = t.rect.y0; y <= t.rect.y1; y++) for (let x = t.rect.x0; x <= t.rect.x1; x++) set(K(x, y)); }
      else selC.forEach(set);
      clearSel(); target = null; changed();
    };
    this.mark = function (what, v) {
      const t = target;
      if (!t || t.kind !== 'square') return;
      snapshot();
      let o;
      if (what === 'mouth') {
        o = mouth(v);
        if (!o) { o = { g: v, l: layer, x: 0, y: 0, claim: null }; map.mouths.push(o); }
      } else {
        o = map.pegs.find(function (q) { return q.n === v; });
        if (!o) { o = { n: v, l: layer, x: 0, y: 0 }; map.pegs.push(o); }
      }
      o.l = layer; o.x = t.at.x; o.y = t.at.y;
      target = null; changed();
    };
    this.note = function () {
      const t = target;
      if (!t || t.kind !== 'square') return;
      target = null; draw();
      hooks.note({ x: sx(t.at.x), y: sy(t.at.y) }, function (text) {
        if (!text) return;
        snapshot(); map.notes.push({ id: nextId(), l: layer, x: t.at.x, y: t.at.y, text: text.slice(0, 48) }); changed();
      });
    };
    // what a fissure joins: another mark, 'blind', or '' to unsay it
    this.claim = function (v) {
      const t = target;
      if (!t || t.kind !== 'mouth') return;
      snapshot();
      if (!v) unclaim(t.o);
      else if (v === 'blind') { unclaim(t.o); t.o.claim = 'blind'; }
      else if (mouth(v)) link(t.o, mouth(v));
      target = null; changed();
    };
    this.removeTarget = function () {
      const t = target;
      if (!t || !t.id) return;
      snapshot();
      selP = new Set([t.id]); dropPoints();
      clearSel(); target = null; changed();
    };
    function dropPoints() {
      map.mouths.forEach(function (m) { if (selP.has('m:' + m.g)) unclaim(m); });
      map.mouths = map.mouths.filter(function (m) { return !selP.has('m:' + m.g); });
      map.pegs = map.pegs.filter(function (o) { return !selP.has('p:' + o.n); });
      map.notes = map.notes.filter(function (o) { return !selP.has('n:' + o.id); });
    }
    this.deleteSelection = function () {
      if (!self.hasSelection()) return;
      snapshot();
      const C = cells(layer);
      selC.forEach(function (k) { delete C[k]; });
      dropPoints();
      clearSel(); changed();
    };
    this.shiftSelection = function (dl) {
      if (!self.hasSelection()) return;
      const nl = layer + dl;
      if (nl < 0 || nl >= Wd.NLEV) return;
      snapshot();
      const A = cells(layer), B = cells(nl);
      selC.forEach(function (k) { if (A[k]) { B[k] = A[k]; delete A[k]; } });
      eachPoint(function (o, id) { if (selP.has(id)) o.l = nl; });
      layer = nl; changed();
    };
    // a copy of the selected ground and notes, set down one pace off (marks and pegs are one of a kind)
    this.duplicateSelection = function () {
      const ns = map.notes.filter(function (o) { return selP.has('n:' + o.id); });
      if (!selC.size && !ns.length) return;
      snapshot();
      const C = cells(layer), copy = [], next = new Set();
      selC.forEach(function (k) { if (C[k]) copy.push([XY(k), C[k]]); });
      copy.forEach(function (t) { const k = K(t[0][0] + 1, t[0][1] + 1); C[k] = t[1]; next.add(k); });
      selC = next; selP = new Set();
      ns.forEach(function (o) { const c = { id: nextId(), l: o.l, x: o.x + 1, y: o.y + 1, text: o.text }; map.notes.push(c); selP.add('n:' + c.id); });
      changed();
    };
    // turn the selection over, left for right ('h') or top for bottom ('v'), within its own bounds
    this.flipSelection = function (axis) {
      const a = axis === 'v' ? 1 : 0, pts = [];
      eachPoint(function (o, id) { if (selP.has(id)) pts.push(o); });
      if (!selC.size && pts.length < 2) return;
      let lo = Infinity, hi = -Infinity;
      selC.forEach(function (k) { const v = XY(k)[a]; lo = Math.min(lo, v); hi = Math.max(hi, v + 1); });
      if (!selC.size) pts.forEach(function (o) { const v = a ? o.y : o.x; lo = Math.min(lo, v); hi = Math.max(hi, v); });
      snapshot();
      const C = cells(layer), moved = [], next = new Set();
      selC.forEach(function (k) { if (C[k]) { moved.push([XY(k), C[k]]); delete C[k]; } });
      moved.forEach(function (t) {
        const p = t[0];
        p[a] = lo + hi - 1 - p[a];
        const k = K(p[0], p[1]);
        C[k] = FLIP[a ? 'v' : 'h'][t[1]] || t[1]; next.add(k);
      });
      selC = next;
      pts.forEach(function (o) { if (a) o.y = lo + hi - o.y; else o.x = lo + hi - o.x; });
      changed();
    };
    this.selectAllOnLayer = function () {
      clearSel();
      Object.keys(cells(layer)).forEach(function (k) { selC.add(k); });
      eachPoint(function (o, id) { if (o.l === layer) selP.add(id); });
      hooks.ui(); draw();
    };

    /* ---------- drawing: one sheet, seen square-on ---------- */
    function outline(keys, has, color, lw, dash) {
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'square';
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      keys.forEach(function (k) {
        const p = XY(k), x = p[0], y = p[1];
        if (!has(K(x, y - 1))) { ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + 1), sy(y)); }
        if (!has(K(x, y + 1))) { ctx.moveTo(sx(x), sy(y + 1)); ctx.lineTo(sx(x + 1), sy(y + 1)); }
        if (!has(K(x - 1, y))) { ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x), sy(y + 1)); }
        if (!has(K(x + 1, y))) { ctx.moveTo(sx(x + 1), sy(y)); ctx.lineTo(sx(x + 1), sy(y + 1)); }
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
    function fillKeys(keys, color) {
      ctx.fillStyle = color;
      keys.forEach(function (k) { const p = XY(k); ctx.fillRect(sx(p[0]), sy(p[1]), view.s + 0.5, view.s + 0.5); });
    }
    // what kind of floor a square is, drawn into the box (X, Y, s)
    function feature(kind, X, Y, s, x, y) {
      const t = kind[0];
      if (t === 'w') {
        ctx.fillStyle = 'rgba(70,130,175,0.30)'; ctx.fillRect(X, Y, s + 0.5, s + 0.5);
        ctx.strokeStyle = 'rgba(47,95,138,0.75)'; ctx.lineWidth = 1; ctx.beginPath();
        [0.36, 0.7].forEach(function (v, i) {
          const o = i ? 0.1 : 0;
          ctx.moveTo(X + (0.16 + o) * s, Y + v * s);
          ctx.quadraticCurveTo(X + (0.3 + o) * s, Y + (v - 0.13) * s, X + (0.45 + o) * s, Y + v * s);
          ctx.quadraticCurveTo(X + (0.6 + o) * s, Y + (v + 0.13) * s, X + (0.74 + o) * s, Y + v * s);
        });
        ctx.stroke();
      } else if (t === 'r') {
        ctx.fillStyle = 'rgba(107,90,60,0.12)'; ctx.fillRect(X, Y, s + 0.5, s + 0.5);
        ctx.fillStyle = '#5b4a2e';
        let hsh = (x * 73856093) ^ (y * 19349663);
        for (let i = 0; i < 6; i++) {
          hsh = (hsh * 1103515245 + 12345) & 0x7fffffff;
          const u = (hsh & 1023) / 1023, v = ((hsh >> 10) & 1023) / 1023, r = 0.04 + ((hsh >> 20) & 7) / 7 * 0.05;
          ctx.beginPath(); ctx.arc(X + (0.12 + u * 0.76) * s, Y + (0.12 + v * 0.76) * s, r * s, 0, 7); ctx.fill();
        }
      } else if (t === 'c') {
        ctx.fillStyle = 'rgba(30,22,16,0.80)'; ctx.fillRect(X, Y, s + 0.5, s + 0.5);
      } else if (t === 'g') {
        ctx.fillStyle = 'rgba(30,22,16,0.34)'; ctx.fillRect(X, Y, s + 0.5, s + 0.5);
        ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 1; i < 4; i++) {
          ctx.moveTo(X + s * i / 4, Y); ctx.lineTo(X + s * i / 4, Y + s);
          ctx.moveTo(X, Y + s * i / 4); ctx.lineTo(X + s, Y + s * i / 4);
        }
        ctx.rect(X + 0.5, Y + 0.5, s - 1, s - 1);
        ctx.stroke();
      } else if (t === 's') {
        const d = Wd.DIRS[kind[1]], ns = d[0] === 0;
        ctx.fillStyle = '#ece1c6'; ctx.fillRect(X, Y, s + 0.5, s + 0.5);
        ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const v = (i + 0.5) / 3;
          if (ns) { ctx.moveTo(X + 1, Y + v * s); ctx.lineTo(X + s - 1, Y + v * s); }
          else { ctx.moveTo(X + v * s, Y + 1); ctx.lineTo(X + v * s, Y + s - 1); }
        }
        ctx.stroke();
        // a barb pointing down the flight
        const cx = X + s / 2 + d[0] * s * 0.3, cy = Y + s / 2 + d[1] * s * 0.3, b = s * 0.2;
        ctx.fillStyle = RUST; ctx.beginPath();
        ctx.moveTo(cx + d[0] * b, cy + d[1] * b);
        ctx.lineTo(cx - d[0] * b * 0.6 - d[1] * b, cy - d[1] * b * 0.6 - d[0] * b);
        ctx.lineTo(cx - d[0] * b * 0.6 + d[1] * b, cy - d[1] * b * 0.6 + d[0] * b);
        ctx.closePath(); ctx.fill();
      }
    }
    function sheet(C) {
      const keys = Object.keys(C);
      fillKeys(keys, '#fffdf6');
      keys.forEach(function (k) { if (C[k] !== 'f') { const p = XY(k); feature(C[k], sx(p[0]), sy(p[1]), view.s, p[0], p[1]); } });
      const pit = keys.filter(function (k) { return C[k] === 'c'; });
      outline(pit, function (k) { return C[k] === 'c'; }, INK, 1, [3, 2]);
      outline(keys, function (k) { return !!C[k]; }, INK, 2.2);
    }
    function drawMouth(m, X, Y, faint) {
      const on = selP.has('m:' + m.g) || (target && target.o === m);
      ctx.globalAlpha = faint ? 0.45 : 1;
      ctx.beginPath(); ctx.arc(X, Y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fffaf0'; ctx.fill();
      ctx.lineWidth = on ? 2.5 : 1.5; ctx.strokeStyle = on ? BLUE : LAYER_INK[m.l]; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.g, X, Y + 0.5);
      if (m.claim === 'blind') {
        ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X + 7, Y - 12); ctx.lineTo(X + 15, Y - 4); ctx.moveTo(X + 15, Y - 12); ctx.lineTo(X + 7, Y - 4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawPeg(o, X, Y, faint) {
      const on = selP.has('p:' + o.n);
      ctx.globalAlpha = faint ? 0.4 : 1;
      ctx.beginPath(); ctx.moveTo(X, Y - 9); ctx.lineTo(X + 8, Y + 6); ctx.lineTo(X - 8, Y + 6); ctx.closePath();
      ctx.fillStyle = '#fff3c9'; ctx.fill();
      ctx.lineWidth = on ? 2.5 : 1.3; ctx.strokeStyle = on ? BLUE : '#5b4a2e'; ctx.stroke();
      ctx.fillStyle = INK; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(o.n), X, Y + 1.5);
      ctx.globalAlpha = 1;
    }
    function wayIn(X, Y, label) {
      ctx.fillStyle = RUST;
      ctx.beginPath(); ctx.moveTo(X, Y - 6); ctx.lineTo(X + 5, Y + 4); ctx.lineTo(X - 5, Y + 4); ctx.closePath(); ctx.fill();
      if (label) { ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('the way in', X, label); }
    }
    function truthSets(l) {
      const T = Wd.truth[l], st = Wd.start, all = {}, opt = {}, sealed = [];
      T.cells.forEach(function (wt, k) { const p = XY(k), kk = K(p[0] - st.x, p[1] - st.y); all[kk] = 1; if (wt === 2) sealed.push(kk); });
      T.opt.forEach(function (k) { const p = XY(k); opt[K(p[0] - st.x, p[1] - st.y)] = 1; });
      return { all: all, opt: opt, sealed: sealed };
    }

    function draw() {
      const r = canvas.getBoundingClientRect();
      dpr = root.devicePixelRatio || 1; w = r.width; h = r.height;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#f2ead6'; ctx.fillRect(0, 0, w, h);
      if (stack) { drawStack(); return; }

      // squared paper: one square to the pace, a heavier line every five
      const x0 = Math.floor(view.cx - w / 2 / view.s), x1 = Math.ceil(view.cx + w / 2 / view.s);
      const y0 = Math.floor(view.cy - h / 2 / view.s), y1 = Math.ceil(view.cy + h / 2 / view.s);
      for (let pass = 0; pass < 2; pass++) {
        ctx.beginPath();
        for (let x = x0; x <= x1; x++) if ((x % 5 === 0) === (pass === 1)) { ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), h); }
        for (let y = y0; y <= y1; y++) if ((y % 5 === 0) === (pass === 1)) { ctx.moveTo(0, sy(y)); ctx.lineTo(w, sy(y)); }
        ctx.strokeStyle = pass ? 'rgba(120,96,60,0.33)' : 'rgba(120,96,60,0.14)'; ctx.lineWidth = 1; ctx.stroke();
      }

      // the other sheets, showing through
      if (ghost) for (let l = 0; l < Wd.NLEV; l++) {
        if (l === layer) continue;
        const C = cells(l), keys = Object.keys(C);
        ctx.globalAlpha = 0.5;
        fillKeys(keys, l < layer ? 'rgba(138,74,34,0.07)' : 'rgba(47,95,138,0.07)');
        outline(keys, function (k) { return !!C[k]; }, LAYER_INK[l], 1.2, [4, 3]);
        ctx.globalAlpha = 1;
      }
      const cur = shown(layer);
      sheet(cur);

      // what the seal was hiding
      if (reveal) {
        const st = Wd.start, T = truthSets(layer), tk = Object.keys(T.all);
        fillKeys(Object.keys(cur).filter(function (k) { return !T.all[k] && !T.opt[k]; }), 'rgba(60,60,70,0.28)');
        fillKeys(tk.filter(function (k) { return !cur[k]; }), 'rgba(156,74,43,0.30)');
        fillKeys(T.sealed, 'rgba(200,150,30,0.25)');
        outline(Object.keys(T.opt), function (k) { return !!T.opt[k]; }, RUST, 1.4, [2, 3]);
        outline(tk, function (k) { return !!T.all[k]; }, RUST, 2.4);
        Object.keys(Wd.mouths).forEach(function (id) {
          const m = Wd.mouths[id];
          if (!m.glyph || m.L !== layer) return;
          const d = Wd.DIRS[m.dir], X = sx(m.x - st.x + 0.5 + d[0] * 0.5), Y = sy(m.y - st.y + 0.5 + d[1] * 0.5);
          ctx.fillStyle = RUST; ctx.beginPath(); ctx.arc(X, Y, 4, 0, 7); ctx.fill();
          ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(m.glyph, X - d[0] * 12, Y - d[1] * 12);
        });
        ctx.strokeStyle = 'rgba(156,74,43,0.8)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
        Wd.crawls.forEach(function (cr) {
          ctx.beginPath();
          let any = false;
          cr.pts.forEach(function (p, i) {
            if (Math.round(-(p[1] - 0.17) / Wd.LEVEL_H) === layer) any = true;
            const X = sx(p[0] - st.x), Y = sy(p[2] - st.y);
            if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
          });
          if (any) ctx.stroke();
        });
        ctx.setLineDash([]);
        const wk = reveal.walker();
        if (wk.L === layer) {
          const X = sx(wk.x - st.x), Y = sy(wk.z - st.y);
          ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(X, Y, 5, 0, 7); ctx.fill();
          ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X, Y);
          ctx.lineTo(X + Math.sin(wk.heading) * 12, Y - Math.cos(wk.heading) * 12); ctx.stroke();
        }
      }

      // the one fixed point: the way in
      if (layer === 0 || ghost) {
        ctx.globalAlpha = layer === 0 ? 1 : 0.4;
        wayIn(sx(0.5), sy(0.5), sy(1) + 3);
        ctx.globalAlpha = 1;
      }

      // what is picked up
      if (selC.size) {
        const fx = float ? float.dx : 0, fy = float ? float.dy : 0, keys = [];
        selC.forEach(function (k) { const p = XY(k); keys.push(K(p[0] + fx, p[1] + fy)); });
        const set = new Set(keys);
        fillKeys(keys, 'rgba(31,95,191,0.16)');
        outline(keys, function (k) { return set.has(k); }, BLUE, 1.6, [5, 3]);
      }

      // fissure claims
      ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]);
      map.mouths.forEach(function (m) {
        if (!m.claim || m.claim === 'blind' || m.g > m.claim) return;
        const o = mouth(m.claim);
        if (!o || (!ghost && (m.l !== layer || o.l !== layer))) return;
        ctx.strokeStyle = (m.l === layer || o.l === layer) ? INK : 'rgba(43,33,24,0.35)';
        ctx.beginPath(); ctx.moveTo(sx(m.x), sy(m.y)); ctx.lineTo(sx(o.x), sy(o.y)); ctx.stroke();
      });
      ctx.setLineDash([]);
      map.pegs.forEach(function (o) { if (o.l === layer) drawPeg(o, sx(o.x), sy(o.y), false); else if (ghost) drawPeg(o, sx(o.x), sy(o.y), true); });
      map.mouths.forEach(function (m) { if (m.l === layer) drawMouth(m, sx(m.x), sy(m.y), false); else if (ghost) drawMouth(m, sx(m.x), sy(m.y), true); });
      noteBoxes = [];
      const fs = Math.max(10, Math.min(15, view.s * 0.85));
      ctx.font = 'italic ' + fs + 'px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      map.notes.forEach(function (o) {
        if (o.l !== layer) return;
        const X = sx(o.x), Y = sy(o.y), tw = ctx.measureText(o.text).width;
        if (selP.has('n:' + o.id)) { ctx.fillStyle = 'rgba(31,95,191,0.14)'; ctx.fillRect(X - 3, Y - fs * 0.7, tw + 6, fs * 1.4); }
        ctx.fillStyle = '#4a3a22'; ctx.fillText(o.text, X, Y);
        noteBoxes.push({ o: o, x: X - 3, y: Y - fs * 0.7, w: tw + 6, h: fs * 1.4 });
      });

      // what the menu is asking about
      if (target && target.kind === 'square') {
        ctx.strokeStyle = BLUE; ctx.lineWidth = 2; ctx.strokeRect(sx(target.x), sy(target.y), view.s, view.s);
      } else if (target && target.kind === 'region' && target.rect) {
        const q = target.rect;
        ctx.strokeStyle = BLUE; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
        ctx.strokeRect(sx(q.x0), sy(q.y0), (q.x1 - q.x0 + 1) * view.s, (q.y1 - q.y0 + 1) * view.s); ctx.setLineDash([]);
      }

      // work in hand
      const label = function (text, X, Y) {
        ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(242,234,214,0.9)'; ctx.fillRect(X, Y - 18, tw + 8, 16);
        ctx.fillStyle = INK; ctx.fillText(text, X + 4, Y - 4);
      };
      if (drag && drag.kind === 'lasso' && drag.did) {
        const q = span(drag), X = sx(q.x0), Y = sy(q.y0), W = (q.x1 - q.x0 + 1) * view.s, H = (q.y1 - q.y0 + 1) * view.s;
        ctx.fillStyle = 'rgba(31,95,191,0.10)'; ctx.fillRect(X, Y, W, H);
        ctx.strokeStyle = BLUE; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]); ctx.strokeRect(X, Y, W, H); ctx.setLineDash([]);
        label((q.x1 - q.x0 + 1) + ' × ' + (q.y1 - q.y0 + 1), X, Y);
      } else if (drag && drag.kind === 'stroke' && drag.did) {
        // how far the stroke has run, in paces each way
        label((drag.x1 - drag.x0 + 1) + ' × ' + (drag.y1 - drag.y0 + 1) + (drag.erase ? '  cut' : ''), sx(drag.x0), sy(drag.y0));
      } else if (!drag && hover && !target && !pointAt(hover)) {
        const c = toCell(hover);
        ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(sx(Math.floor(c.x)) + 0.5, sy(Math.floor(c.y)) + 0.5, view.s - 1, view.s - 1);
      }

      // rose and scale
      ctx.fillStyle = '#5b4a2e'; ctx.strokeStyle = '#5b4a2e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(w - 26, 46); ctx.lineTo(w - 26, 16); ctx.moveTo(w - 31, 24); ctx.lineTo(w - 26, 14); ctx.lineTo(w - 21, 24); ctx.stroke();
      ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('N', w - 26, 49);
      ctx.beginPath(); ctx.moveTo(14, h - 16); ctx.lineTo(14 + 5 * view.s, h - 16);
      for (let i = 0; i <= 5; i++) { ctx.moveTo(14 + i * view.s, h - 20); ctx.lineTo(14 + i * view.s, h - 12); }
      ctx.stroke();
      ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('five paces', 14, h - 22);
      ctx.textAlign = 'right'; ctx.fillText('sheet ' + LAYER_NAME[layer], w - 12, h - 10);
    }

    /* ---------- drawing: all the sheets, stacked and seen from a corner ---------- */
    function bounds() {
      let x0 = 0, x1 = 1, y0 = 0, y1 = 1, any = false;
      for (let l = 0; l < Wd.NLEV; l++) Object.keys(cells(l)).forEach(function (k) {
        const p = XY(k); any = true;
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0] + 1); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1] + 1);
      });
      eachPoint(function (o) { x0 = Math.min(x0, o.x); x1 = Math.max(x1, o.x); y0 = Math.min(y0, o.y); y1 = Math.max(y1, o.y); });
      if (reveal) for (let l = 0; l < Wd.NLEV; l++) Wd.truth[l].cells.forEach(function (wt, k) {
        const p = XY(k), x = p[0] - Wd.start.x, y = p[1] - Wd.start.y; any = true;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
      });
      if (!any) { x0 = -7; x1 = 8; y0 = -14; y1 = 3; }
      return { x0: x0 - 1, x1: x1 + 1, y0: y0 - 1, y1: y1 + 1 };
    }
    function fitStack() {
      const r = canvas.getBoundingClientRect(), b = bounds(), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      iso.s = Math.max(4, Math.min(22, Math.min((r.width - 60) / d, (r.height - 60) / (d * Math.sin(iso.tilt) + (Wd.NLEV - 1) * iso.gap * Math.cos(iso.tilt)))));
      iso.ox = 0; iso.oy = 0;
    }
    function stairRun(C, x, y) {
      const kind = C[K(x, y)], d = Wd.DIRS[kind[1]];
      let i = 0, n = 1, qx = x - d[0], qy = y - d[1];
      while (C[K(qx, qy)] === kind) { i++; n++; qx -= d[0]; qy -= d[1]; }
      qx = x + d[0]; qy = y + d[1];
      while (C[K(qx, qy)] === kind) { n++; qx += d[0]; qy += d[1]; }
      return [i, n];
    }
    function drawStack() {
      const b = bounds(), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const ct = Math.cos(iso.yaw), sn = Math.sin(iso.yaw), sT = Math.sin(iso.tilt), cT = Math.cos(iso.tilt);
      const mid = (Wd.NLEV - 1) / 2 * iso.gap, TH = 0.4;
      // paper (x, y) at depth z below the top sheet -> screen; [2] is distance from the eye
      function P(x, y, z) {
        const dx = x - cx, dy = y - cy, xr = dx * ct - dy * sn, yr = dx * sn + dy * ct;
        return [w / 2 + iso.ox + iso.s * xr, h / 2 + iso.oy + iso.s * (yr * sT + (z - mid) * cT), yr];
      }
      function poly(pts) {
        ctx.beginPath();
        pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
        ctx.closePath();
      }
      function seg(a, c) { ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
      const EDGES = [[0, 0, 1, 0, 0, -1], [1, 0, 1, 1, 1, 0], [1, 1, 0, 1, 0, 1], [0, 1, 0, 0, -1, 0]];   // x0 y0 x1 y1, outward normal
      const TOP = { f: '#fffdf6', w: '#bdd4e2', r: '#e2d6b8', g: '#cfc5ad', c: 'rgba(30,22,16,0.55)' };

      for (let l = Wd.NLEV - 1; l >= 0; l--) {
        const z = l * iso.gap, C = cells(l), ink = LAYER_INK[l];
        // the sheet itself
        const corners = [P(b.x0, b.y0, z), P(b.x1, b.y0, z), P(b.x1, b.y1, z), P(b.x0, b.y1, z)];
        poly(corners);
        ctx.fillStyle = 'rgba(255,253,246,0.30)'; ctx.fill();
        ctx.strokeStyle = ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
        let left = corners[0];
        corners.forEach(function (q) { if (q[0] < left[0]) left = q; });
        ctx.globalAlpha = 0.9; ctx.fillStyle = ink; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(LAYER_NAME[l], left[0] - 7, left[1]);
        ctx.globalAlpha = 1;

        const list = Object.keys(C).map(function (k) { const p = XY(k); return { x: p[0], y: p[1], k: C[k], d: P(p[0] + 0.5, p[1] + 0.5, z)[2] }; });
        list.sort(function (a, c) { return a.d - c.d; });
        list.forEach(function (c) {
          if (c.k[0] === 's') {
            // a flight, falling from this sheet to the one below
            const run = stairRun(C, c.x, c.y), d = Wd.DIRS[c.k[1]];
            const fall = function (qx, qy) {
              const t = d[1] > 0 ? qy - c.y : d[1] < 0 ? 1 - (qy - c.y) : d[0] > 0 ? qx - c.x : 1 - (qx - c.x);
              return z + iso.gap * (run[0] + t) / run[1];
            };
            const q = [[c.x, c.y], [c.x + 1, c.y], [c.x + 1, c.y + 1], [c.x, c.y + 1]].map(function (v) { return P(v[0], v[1], fall(v[0], v[1])); });
            poly(q); ctx.fillStyle = '#e9ddc0'; ctx.fill();
            ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
            ctx.beginPath();
            if (d[0] === 0) seg(P(c.x, c.y + 0.5, fall(c.x, c.y + 0.5)), P(c.x + 1, c.y + 0.5, fall(c.x, c.y + 0.5)));
            else seg(P(c.x + 0.5, c.y, fall(c.x + 0.5, c.y)), P(c.x + 0.5, c.y + 1, fall(c.x + 0.5, c.y)));
            ctx.stroke();
            return;
          }
          // the thickness of the slab, where an edge faces the eye
          if (c.k !== 'c') EDGES.forEach(function (e) {
            const n = C[K(c.x + e[4], c.y + e[5])];
            if ((n && n !== 'c') || e[4] * sn + e[5] * ct <= 0) return;
            poly([P(c.x + e[0], c.y + e[1], z), P(c.x + e[2], c.y + e[3], z), P(c.x + e[2], c.y + e[3], z + TH), P(c.x + e[0], c.y + e[1], z + TH)]);
            ctx.fillStyle = '#b9a77f'; ctx.fill();
            ctx.strokeStyle = 'rgba(43,33,24,0.5)'; ctx.lineWidth = 0.7; ctx.stroke();
          });
          const q = [P(c.x, c.y, z), P(c.x + 1, c.y, z), P(c.x + 1, c.y + 1, z), P(c.x, c.y + 1, z)];
          poly(q); ctx.fillStyle = TOP[c.k] || TOP.f; ctx.globalAlpha = c.k === 'c' ? 1 : 0.94; ctx.fill(); ctx.globalAlpha = 1;
          if (c.k === 'g') {
            ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.beginPath();
            for (let i = 1; i < 3; i++) {
              seg(P(c.x + i / 3, c.y, z), P(c.x + i / 3, c.y + 1, z));
              seg(P(c.x, c.y + i / 3, z), P(c.x + 1, c.y + i / 3, z));
            }
            ctx.stroke();
          }
        });
        // walls, in ink
        ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
        list.forEach(function (c) {
          if (c.k[0] === 's') return;
          EDGES.forEach(function (e) { if (!C[K(c.x + e[4], c.y + e[5])]) seg(P(c.x + e[0], c.y + e[1], z), P(c.x + e[2], c.y + e[3], z)); });
        });
        ctx.stroke();

        if (reveal) {
          const st = Wd.start, T = truthSets(l), wk = reveal.walker();
          ctx.strokeStyle = RUST; ctx.lineWidth = 1.6; ctx.beginPath();
          Object.keys(T.all).forEach(function (k) {
            const p = XY(k);
            EDGES.forEach(function (e) { if (!T.all[K(p[0] + e[4], p[1] + e[5])]) seg(P(p[0] + e[0], p[1] + e[1], z), P(p[0] + e[2], p[1] + e[3], z)); });
          });
          ctx.stroke();
          if (wk.L === l) { const q = P(wk.x - st.x, wk.z - st.y, z); ctx.fillStyle = BLUE; ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, 7); ctx.fill(); }
        }
        if (l === 0) { const q = P(0.5, 0.5, z); wayIn(q[0], q[1], 0); }
        map.pegs.forEach(function (o) { if (o.l === l) { const q = P(o.x, o.y, z); drawPeg(o, q[0], q[1] - 4, false); } });
        map.mouths.forEach(function (m) { if (m.l === l) { const q = P(m.x, m.y, z); drawMouth(m, q[0], q[1], false); } });
        ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#4a3a22';
        map.notes.forEach(function (o) { if (o.l === l) { const q = P(o.x, o.y, z); ctx.fillText(o.text, q[0], q[1]); } });
      }

      // fissures claimed, sheet to sheet
      ctx.lineWidth = 1.8; ctx.setLineDash([6, 4]); ctx.strokeStyle = INK;
      map.mouths.forEach(function (m) {
        if (!m.claim || m.claim === 'blind' || m.g > m.claim) return;
        const o = mouth(m.claim);
        if (!o) return;
        const a = P(m.x, m.y, m.l * iso.gap), c = P(o.x, o.y, o.l * iso.gap);
        ctx.beginPath(); seg(a, c); ctx.stroke();
      });
      if (reveal) {
        const st = Wd.start;
        ctx.strokeStyle = 'rgba(156,74,43,0.9)'; ctx.setLineDash([3, 3]);
        Wd.crawls.forEach(function (cr) {
          ctx.beginPath();
          cr.pts.forEach(function (p, i) {
            const q = P(p[0] - st.x, p[2] - st.y, -(p[1] - 0.17) / Wd.LEVEL_H * iso.gap);
            if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
          });
          ctx.stroke();
        });
      }
      ctx.setLineDash([]);

      // which way is north, as the stack now stands
      const nx = sn, ny = -ct * sT, nl = Math.hypot(nx, ny) || 1, R = 20, ox = w - 38, oy = 40;
      ctx.strokeStyle = '#5b4a2e'; ctx.fillStyle = '#5b4a2e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(ox - nx * R * 0.6, oy - ny * R * 0.6); ctx.lineTo(ox + nx * R, oy + ny * R); ctx.stroke();
      ctx.beginPath(); ctx.arc(ox + nx * R, oy + ny * R, 2.5, 0, 7); ctx.fill();
      ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('N', ox + nx * R + nx / nl * 11, oy + ny * R + ny / nl * 11);
      ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
      ctx.fillText('the sheets, stacked', w - 12, h - 10);
    }

    this.draw = draw;
    cursor();
    draw();
  }

  MapEd.normalize = normalize;
  G.MapEd = MapEd;
  G.LAYER_NAME = LAYER_NAME;
  G.BRUSH_NAME = BRUSH_NAME;
})(window);
