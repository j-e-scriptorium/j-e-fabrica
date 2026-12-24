/* Groma — the right-hand panel: squared paper, and whatever the surveyor
   chooses to put on it. Nothing here knows where the walker is. */
(function (root) {
  'use strict';
  const G = root.G, Wd = G.world;
  const LAYER_INK = ['#8a4a22', '#2f5f8a', '#3f7a4a'];
  const LAYER_NAME = ['I', 'II', 'III'];

  function MapEd(canvas, map, hooks) {
    const self = this, ctx = canvas.getContext('2d');
    const view = { cx: 0.5, cy: -8, s: 15 };
    let layer = 0, tool = 'draw', glyph = Wd.GLYPHS[0], pegNo = 1, armed = null, ghost = true;
    let sel = new Set(), drag = null, w = 0, h = 0, dpr = 1, reveal = null, undo = [], cellCache = null, noteBoxes = [];
    let hover = null;

    this.map = map;
    this.setMap = function (m) { map = self.map = m; sel.clear(); cellCache = null; undo = []; draw(); };
    this.layer = function () { return layer; };
    this.setLayer = function (l) { layer = Math.max(0, Math.min(Wd.NLEV - 1, l)); sel.clear(); armed = null; hooks.ui(); draw(); };
    this.tool = function () { return tool; };
    this.glyph = function () { return glyph; };
    this.pegNo = function () { return pegNo; };
    this.setTool = function (t, arg) {
      tool = t; armed = null;
      if (t === 'mouth' && arg) glyph = arg;
      if (t === 'peg' && arg) pegNo = arg;
      canvas.style.cursor = t === 'draw' ? 'crosshair' : 'pointer';
      hooks.ui(); draw();
    };
    this.setGhost = function (g) { ghost = g; draw(); };
    this.setReveal = function (r) { reveal = r; draw(); };     // r: { walker: fn -> {L,x,z,heading} } or null
    this.redraw = function () { draw(); };

    function nextId() { map.seq = (map.seq || 0) + 1; return map.seq; }
    function changed() { cellCache = null; hooks.change(); hooks.ui(); draw(); }
    function snapshot() { undo.push(JSON.stringify(map)); if (undo.length > 120) undo.shift(); }
    this.undo = function () {
      if (!undo.length) return;
      const m = JSON.parse(undo.pop());
      Object.keys(map).forEach(function (k) { delete map[k]; });
      Object.assign(map, m);
      sel.clear(); armed = null; changed();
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

    function cellsOf(l) {
      if (!cellCache) cellCache = {};
      if (!cellCache[l]) {
        const s = new Set();
        map.rects.forEach(function (r) {
          if (r.l !== l) return;
          for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) s.add(x + ',' + y);
        });
        cellCache[l] = s;
      }
      return cellCache[l];
    }

    /* ---------- finding what is under the pointer ---------- */
    function items(kind) { return kind === 'm' ? map.mouths : kind === 'p' ? map.pegs : map.notes; }
    function idOf(kind, o) { return kind + ':' + (kind === 'm' ? o.g : kind === 'p' ? o.n : o.id); }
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
    function rectAt(c) {
      let best = null;
      map.rects.forEach(function (r) {
        if (r.l !== layer) return;
        if (c.x >= r.x && c.x < r.x + r.w && c.y >= r.y && c.y < r.y + r.h && (!best || r.w * r.h < best.w * best.h)) best = r;
      });
      return best;
    }
    function selectedRects() { return map.rects.filter(function (r) { return sel.has('r:' + r.id); }); }
    function handleAt(p) {
      const rs = selectedRects();
      if (rs.length !== 1 || sel.size !== 1) return null;
      const r = rs[0], x0 = sx(r.x), x1 = sx(r.x + r.w), y0 = sy(r.y), y1 = sy(r.y + r.h), m = 6;
      if (p.x < x0 - m || p.x > x1 + m || p.y < y0 - m || p.y > y1 + m) return null;
      const e = { l: Math.abs(p.x - x0) <= m, r: Math.abs(p.x - x1) <= m, t: Math.abs(p.y - y0) <= m, b: Math.abs(p.y - y1) <= m };
      if (e.l && e.r) { e.l = p.x < (x0 + x1) / 2; e.r = !e.l; }
      if (e.t && e.b) { e.t = p.y < (y0 + y1) / 2; e.b = !e.t; }
      return (e.l || e.r || e.t || e.b) ? { rect: r, e: e } : null;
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

    /* ---------- pointer ---------- */
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      hooks.focus();
      const p = px(e), c = toCell(p);
      if (e.button === 1 || e.button === 2 || e.altKey) { drag = { kind: 'pan', p: p, cx: view.cx, cy: view.cy }; return; }
      if (reveal && tool !== 'draw') return;
      if (tool === 'mouth') {
        snapshot();
        let m = mouth(glyph);
        if (!m) { m = { g: glyph, l: layer, x: 0, y: 0, claim: null }; map.mouths.push(m); }
        m.l = layer; m.x = half(c.x); m.y = half(c.y);
        changed(); return;
      }
      if (tool === 'peg') {
        snapshot();
        let g = map.pegs.find(function (o) { return o.n === pegNo; });
        if (!g) { g = { n: pegNo, l: layer, x: 0, y: 0 }; map.pegs.push(g); }
        g.l = layer; g.x = half(c.x); g.y = half(c.y);
        changed(); return;
      }
      if (tool === 'link') {
        const hit = markAt(p, true);
        if (!hit || hit.kind !== 'm') { armed = null; draw(); return; }
        const m = hit.o;
        if (!armed) armed = m.g;
        else if (armed === m.g) {
          snapshot();
          if (m.claim === 'blind') m.claim = null; else { unclaim(m); m.claim = 'blind'; }
          armed = null; changed(); return;
        } else { snapshot(); link(mouth(armed), m); armed = null; changed(); return; }
        draw(); return;
      }
      if (tool === 'note') { hooks.note(p, function (text) {
        if (!text) return;
        snapshot(); map.notes.push({ id: nextId(), l: layer, x: half(c.x), y: half(c.y), text: text.slice(0, 48) }); changed();
      }); return; }

      // the pen: move or stretch what is there, or rule a new box
      const hd = handleAt(p);
      if (hd) { drag = { kind: 'size', rect: hd.rect, e: hd.e, o: Object.assign({}, hd.rect), did: false }; return; }
      const mk = markAt(p, false), nt = mk ? null : noteAt(p);
      const r = (mk || nt) ? null : rectAt(c);
      const id = mk ? idOf(mk.kind, mk.o) : nt ? idOf('n', nt) : r ? 'r:' + r.id : null;
      if (id) {
        if (e.shiftKey) { if (sel.has(id)) sel.delete(id); else sel.add(id); }
        else if (!sel.has(id)) { sel = new Set([id]); }
        drag = { kind: 'move', p: p, did: false, orig: null };
        hooks.ui(); draw(); return;
      }
      if (e.shiftKey) { drag = { kind: 'marquee', a: c, b: c }; return; }
      drag = { kind: 'new', a: c, b: c, p: p, did: false };
    });
    canvas.addEventListener('pointermove', function (e) {
      const p = px(e), c = toCell(p);
      hover = p;
      if (!drag) {
        if (tool === 'draw') canvas.style.cursor = handleAt(p) ? 'nwse-resize' : (markAt(p, false) || noteAt(p) || rectAt(c)) ? 'move' : 'crosshair';
        return;
      }
      if (drag.kind === 'pan') {
        view.cx = drag.cx - (p.x - drag.p.x) / view.s; view.cy = drag.cy - (p.y - drag.p.y) / view.s;
      } else if (drag.kind === 'new') {
        drag.b = c; if (Math.hypot(p.x - drag.p.x, p.y - drag.p.y) > 4) drag.did = true;
      } else if (drag.kind === 'marquee') {
        drag.b = c;
      } else if (drag.kind === 'move') {
        const dx = Math.round((p.x - drag.p.x) / view.s), dy = Math.round((p.y - drag.p.y) / view.s);
        if (!drag.orig) {
          if (!dx && !dy) return;
          snapshot(); drag.did = true;
          drag.orig = [];
          map.rects.forEach(function (r) { if (sel.has('r:' + r.id)) drag.orig.push([r, r.x, r.y]); });
          ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { if (sel.has(idOf(k, o))) drag.orig.push([o, o.x, o.y]); }); });
        }
        drag.orig.forEach(function (t) { t[0].x = t[1] + dx; t[0].y = t[2] + dy; });
        cellCache = null;
      } else if (drag.kind === 'size') {
        const r = drag.rect, o = drag.o, e2 = drag.e, gx = Math.round(c.x), gy = Math.round(c.y);
        if (!drag.did) { snapshot(); drag.did = true; }
        let x0 = o.x, x1 = o.x + o.w, y0 = o.y, y1 = o.y + o.h;
        if (e2.l) x0 = Math.min(gx, x1 - 1); if (e2.r) x1 = Math.max(gx, x0 + 1);
        if (e2.t) y0 = Math.min(gy, y1 - 1); if (e2.b) y1 = Math.max(gy, y0 + 1);
        r.x = x0; r.y = y0; r.w = x1 - x0; r.h = y1 - y0;
        cellCache = null;
      }
      draw();
    });
    canvas.addEventListener('pointerup', function () {
      const d = drag; drag = null;
      if (!d) return;
      if (d.kind === 'new') {
        if (d.did) {
          const x0 = Math.floor(Math.min(d.a.x, d.b.x)), x1 = Math.floor(Math.max(d.a.x, d.b.x));
          const y0 = Math.floor(Math.min(d.a.y, d.b.y)), y1 = Math.floor(Math.max(d.a.y, d.b.y));
          snapshot();
          const r = { id: nextId(), l: layer, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
          map.rects.push(r); sel = new Set(['r:' + r.id]);
          changed();
        } else { sel.clear(); hooks.ui(); draw(); }
      } else if (d.kind === 'marquee') {
        const x0 = Math.min(d.a.x, d.b.x), x1 = Math.max(d.a.x, d.b.x), y0 = Math.min(d.a.y, d.b.y), y1 = Math.max(d.a.y, d.b.y);
        map.rects.forEach(function (r) { if (r.l === layer && r.x + r.w > x0 && r.x < x1 && r.y + r.h > y0 && r.y < y1) sel.add('r:' + r.id); });
        ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { if (o.l === layer && o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1) sel.add(idOf(k, o)); }); });
        hooks.ui(); draw();
      } else if (d.did) changed();
    });
    canvas.addEventListener('dblclick', function (e) {
      if (tool !== 'draw' || reveal) return;
      const p = px(e), c = toCell(p);
      if (markAt(p, false) || noteAt(p) || rectAt(c)) return;
      snapshot();
      const r = { id: nextId(), l: layer, x: Math.floor(c.x), y: Math.floor(c.y), w: 1, h: 1 };
      map.rects.push(r); sel = new Set(['r:' + r.id]); changed();
    });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      const p = px(e), before = toCell(p);
      view.s = Math.max(6, Math.min(44, view.s * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      const after = toCell(p);
      view.cx += before.x - after.x; view.cy += before.y - after.y;
      draw();
    }, { passive: false });

    /* ---------- commands ---------- */
    this.hasSelection = function () { return sel.size > 0; };
    this.clearSelection = function () { sel.clear(); armed = null; hooks.ui(); draw(); };
    this.deleteSelection = function () {
      if (!sel.size) return;
      snapshot();
      map.rects = map.rects.filter(function (r) { return !sel.has('r:' + r.id); });
      map.mouths.forEach(function (m) { if (sel.has('m:' + m.g)) unclaim(m); });
      map.mouths = map.mouths.filter(function (m) { return !sel.has('m:' + m.g); });
      map.pegs = map.pegs.filter(function (o) { return !sel.has('p:' + o.n); });
      map.notes = map.notes.filter(function (o) { return !sel.has('n:' + o.id); });
      sel.clear(); changed();
    };
    this.shiftSelection = function (dl) {
      if (!sel.size) return;
      const nl = layer + dl;
      if (nl < 0 || nl >= Wd.NLEV) return;
      snapshot();
      map.rects.forEach(function (r) { if (sel.has('r:' + r.id)) r.l = nl; });
      ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { if (sel.has(idOf(k, o))) o.l = nl; }); });
      layer = nl; changed();
    };
    // a copy of the selected boxes and notes, set down one pace off (marks and pegs are one of a kind)
    this.duplicateSelection = function () {
      const rs = selectedRects(), ns = map.notes.filter(function (o) { return sel.has('n:' + o.id); });
      if (!rs.length && !ns.length) return;
      snapshot();
      sel = new Set();
      rs.forEach(function (r) { const c = { id: nextId(), l: r.l, x: r.x + 1, y: r.y + 1, w: r.w, h: r.h }; map.rects.push(c); sel.add('r:' + c.id); });
      ns.forEach(function (o) { const c = { id: nextId(), l: o.l, x: o.x + 1, y: o.y + 1, text: o.text }; map.notes.push(c); sel.add('n:' + c.id); });
      changed();
    };
    // turn the selection over, left for right ('h') or top for bottom ('v'), within its own bounds
    this.flipSelection = function (axis) {
      const rs = selectedRects(), pts = [];
      ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { if (sel.has(idOf(k, o))) pts.push(o); }); });
      if (!rs.length && pts.length < 2) return;
      let lo = Infinity, hi = -Infinity;
      const a = axis === 'v' ? 'y' : 'x', d = axis === 'v' ? 'h' : 'w';
      rs.forEach(function (r) { lo = Math.min(lo, r[a]); hi = Math.max(hi, r[a] + r[d]); });
      if (!rs.length) pts.forEach(function (o) { lo = Math.min(lo, o[a]); hi = Math.max(hi, o[a]); });
      snapshot();
      rs.forEach(function (r) { r[a] = lo + hi - (r[a] + r[d]); });
      pts.forEach(function (o) { o[a] = lo + hi - o[a]; });
      changed();
    };
    this.selectAllOnLayer = function () {
      map.rects.forEach(function (r) { if (r.l === layer) sel.add('r:' + r.id); });
      ['m', 'p', 'n'].forEach(function (k) { items(k).forEach(function (o) { if (o.l === layer) sel.add(idOf(k, o)); }); });
      hooks.ui(); draw();
    };

    /* ---------- drawing ---------- */
    function outline(set, color, lw, dash) {
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'square';
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      set.forEach(function (k) {
        const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1);
        if (!set.has(x + ',' + (y - 1))) { ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x + 1), sy(y)); }
        if (!set.has(x + ',' + (y + 1))) { ctx.moveTo(sx(x), sy(y + 1)); ctx.lineTo(sx(x + 1), sy(y + 1)); }
        if (!set.has((x - 1) + ',' + y)) { ctx.moveTo(sx(x), sy(y)); ctx.lineTo(sx(x), sy(y + 1)); }
        if (!set.has((x + 1) + ',' + y)) { ctx.moveTo(sx(x + 1), sy(y)); ctx.lineTo(sx(x + 1), sy(y + 1)); }
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
    function fillCells(set, color) {
      ctx.fillStyle = color;
      set.forEach(function (k) {
        const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1);
        ctx.fillRect(sx(x), sy(y), view.s + 0.5, view.s + 0.5);
      });
    }
    function drawMouth(m, faint) {
      const X = sx(m.x), Y = sy(m.y), on = sel.has('m:' + m.g) || armed === m.g;
      ctx.globalAlpha = faint ? 0.45 : 1;
      ctx.beginPath(); ctx.arc(X, Y, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = armed === m.g ? '#f4c95d' : '#fffaf0'; ctx.fill();
      ctx.lineWidth = on ? 2.5 : 1.5; ctx.strokeStyle = on ? '#1f5fbf' : LAYER_INK[m.l]; ctx.stroke();
      ctx.fillStyle = '#2b2118'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.g, X, Y + 0.5);
      if (m.claim === 'blind') {
        ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(X + 7, Y - 12); ctx.lineTo(X + 15, Y - 4); ctx.moveTo(X + 15, Y - 12); ctx.lineTo(X + 7, Y - 4); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawPeg(o, faint) {
      const X = sx(o.x), Y = sy(o.y), on = sel.has('p:' + o.n);
      ctx.globalAlpha = faint ? 0.4 : 1;
      ctx.beginPath(); ctx.moveTo(X, Y - 9); ctx.lineTo(X + 8, Y + 6); ctx.lineTo(X - 8, Y + 6); ctx.closePath();
      ctx.fillStyle = '#fff3c9'; ctx.fill();
      ctx.lineWidth = on ? 2.5 : 1.3; ctx.strokeStyle = on ? '#1f5fbf' : '#5b4a2e'; ctx.stroke();
      ctx.fillStyle = '#2b2118'; ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(o.n), X, Y + 1.5);
      ctx.globalAlpha = 1;
    }

    function draw() {
      const r = canvas.getBoundingClientRect();
      dpr = root.devicePixelRatio || 1; w = r.width; h = r.height;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#f2ead6'; ctx.fillRect(0, 0, w, h);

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
        ctx.globalAlpha = 0.5;
        fillCells(cellsOf(l), l < layer ? 'rgba(138,74,34,0.07)' : 'rgba(47,95,138,0.07)');
        outline(cellsOf(l), LAYER_INK[l], 1.2, [4, 3]);
        ctx.globalAlpha = 1;
      }
      const cur = cellsOf(layer);
      fillCells(cur, '#fffdf6');
      outline(cur, '#2b2118', 2.2);

      // what the seal was hiding
      if (reveal) {
        const T = Wd.truth[layer], st = Wd.start, tset = new Set(), sealed = new Set(), missed = new Set(), wrong = new Set();
        T.cells.forEach(function (wt, k) {
          const i = k.indexOf(','), kk = (+k.slice(0, i) - st.x) + ',' + (+k.slice(i + 1) - st.y);
          tset.add(kk); if (wt === 2) sealed.add(kk); if (!cur.has(kk)) missed.add(kk);
        });
        const opt = new Set();
        T.opt.forEach(function (k) { const i = k.indexOf(','); opt.add((+k.slice(0, i) - st.x) + ',' + (+k.slice(i + 1) - st.y)); });
        cur.forEach(function (k) { if (!tset.has(k) && !opt.has(k)) wrong.add(k); });
        fillCells(wrong, 'rgba(60,60,70,0.28)');
        fillCells(missed, 'rgba(156,74,43,0.30)');
        fillCells(sealed, 'rgba(200,150,30,0.25)');
        outline(opt, '#9C4A2B', 1.4, [2, 3]);
        outline(tset, '#9C4A2B', 2.4);
        Object.keys(Wd.mouths).forEach(function (id) {
          const m = Wd.mouths[id];
          if (!m.glyph || m.L !== layer) return;
          const d = Wd.DIRS[m.dir], X = sx(m.x - st.x + 0.5 + d[0] * 0.5), Y = sy(m.y - st.y + 0.5 + d[1] * 0.5);
          ctx.fillStyle = '#9C4A2B'; ctx.beginPath(); ctx.arc(X, Y, 4, 0, 7); ctx.fill();
          ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(m.glyph, X - d[0] * 12, Y - d[1] * 12);
        });
        ctx.strokeStyle = 'rgba(156,74,43,0.8)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
        Wd.crawls.forEach(function (cr) {
          ctx.beginPath();
          let any = false;
          cr.pts.forEach(function (p, i) {
            const L = Math.round(-(p[1] - 0.17) / Wd.LEVEL_H);
            if (L === layer) any = true;
            const X = sx(p[0] - st.x), Y = sy(p[2] - st.y);
            if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
          });
          if (any) ctx.stroke();
        });
        ctx.setLineDash([]);
        const wk = reveal.walker();
        if (wk.L === layer) {
          const X = sx(wk.x - st.x), Y = sy(wk.z - st.y);
          ctx.fillStyle = '#1f5fbf'; ctx.beginPath(); ctx.arc(X, Y, 5, 0, 7); ctx.fill();
          ctx.strokeStyle = '#1f5fbf'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X, Y);
          ctx.lineTo(X + Math.sin(wk.heading) * 12, Y - Math.cos(wk.heading) * 12); ctx.stroke();
        }
      }

      // the one fixed point: the way in
      if (layer === 0 || ghost) {
        ctx.globalAlpha = layer === 0 ? 1 : 0.4;
        const X = sx(0.5), Y = sy(0.5);
        ctx.fillStyle = '#9C4A2B';
        ctx.beginPath(); ctx.moveTo(X, Y - 6); ctx.lineTo(X + 5, Y + 4); ctx.lineTo(X - 5, Y + 4); ctx.closePath(); ctx.fill();
        ctx.font = 'italic 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.fillText('the way in', X, sy(1) + 3);
        ctx.globalAlpha = 1;
      }

      // selection
      map.rects.forEach(function (rc) {
        if (!sel.has('r:' + rc.id)) return;
        ctx.strokeStyle = '#1f5fbf'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]);
        ctx.strokeRect(sx(rc.x), sy(rc.y), rc.w * view.s, rc.h * view.s); ctx.setLineDash([]);
        if (sel.size === 1) {
          ctx.fillStyle = '#1f5fbf';
          [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]].forEach(function (k) {
            ctx.fillRect(sx(rc.x + rc.w * k[0]) - 3, sy(rc.y + rc.h * k[1]) - 3, 6, 6);
          });
          ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
          ctx.fillText(rc.w + ' × ' + rc.h, sx(rc.x) + 2, sy(rc.y) - 3);
        }
      });

      // fissure claims
      ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]);
      map.mouths.forEach(function (m) {
        if (!m.claim || m.claim === 'blind' || m.g > m.claim) return;
        const o = mouth(m.claim);
        if (!o || (!ghost && (m.l !== layer || o.l !== layer))) return;
        ctx.strokeStyle = (m.l === layer || o.l === layer) ? '#2b2118' : 'rgba(43,33,24,0.35)';
        ctx.beginPath(); ctx.moveTo(sx(m.x), sy(m.y)); ctx.lineTo(sx(o.x), sy(o.y)); ctx.stroke();
      });
      ctx.setLineDash([]);
      map.pegs.forEach(function (o) { if (o.l === layer) drawPeg(o, false); else if (ghost) drawPeg(o, true); });
      map.mouths.forEach(function (m) { if (m.l === layer) drawMouth(m, false); else if (ghost) drawMouth(m, true); });
      noteBoxes = [];
      const fs = Math.max(10, Math.min(15, view.s * 0.85));
      ctx.font = 'italic ' + fs + 'px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      map.notes.forEach(function (o) {
        if (o.l !== layer) return;
        const X = sx(o.x), Y = sy(o.y), tw = ctx.measureText(o.text).width;
        if (sel.has('n:' + o.id)) { ctx.fillStyle = 'rgba(31,95,191,0.14)'; ctx.fillRect(X - 3, Y - fs * 0.7, tw + 6, fs * 1.4); }
        ctx.fillStyle = '#4a3a22'; ctx.fillText(o.text, X, Y);
        noteBoxes.push({ o: o, x: X - 3, y: Y - fs * 0.7, w: tw + 6, h: fs * 1.4 });
      });

      // work in hand
      if (drag && drag.kind === 'new' && drag.did) {
        const ax = Math.floor(Math.min(drag.a.x, drag.b.x)), bx = Math.floor(Math.max(drag.a.x, drag.b.x)) + 1;
        const ay = Math.floor(Math.min(drag.a.y, drag.b.y)), by = Math.floor(Math.max(drag.a.y, drag.b.y)) + 1;
        ctx.fillStyle = 'rgba(255,253,246,0.8)'; ctx.fillRect(sx(ax), sy(ay), (bx - ax) * view.s, (by - ay) * view.s);
        ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 1.5; ctx.strokeRect(sx(ax), sy(ay), (bx - ax) * view.s, (by - ay) * view.s);
        ctx.fillStyle = '#2b2118'; ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
        ctx.fillText((bx - ax) + ' × ' + (by - ay), sx(ax) + 2, sy(ay) - 3);
      }
      if (drag && drag.kind === 'marquee') {
        ctx.strokeStyle = '#1f5fbf'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        ctx.strokeRect(sx(drag.a.x), sy(drag.a.y), (drag.b.x - drag.a.x) * view.s, (drag.b.y - drag.a.y) * view.s); ctx.setLineDash([]);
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
    this.draw = draw;
    draw();
  }

  G.MapEd = MapEd;
  G.LAYER_NAME = LAYER_NAME;
})(window);
