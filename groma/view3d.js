/* Groma — the left-hand panel: the ground rendered, the figure walking it,
   and the eye that follows or leans in to look. */
(function (root) {
  'use strict';
  const G = root.G, Wd = G.world, T = root.THREE;
  const DIRS = Wd.DIRS, CEIL = Wd.CEIL, LEVEL_H = Wd.LEVEL_H;

  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ---------- textures, drawn rather than loaded ---------- */

  function canvasTex(size, draw, clamp) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c);
    if (!clamp) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  function speckle(g, s, r, n, lo, hi) {
    for (let i = 0; i < n; i++) {
      const v = Math.floor(lo + r() * (hi - lo));
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + Math.floor(v * 0.94) + ',' + (0.25 + r() * 0.5) + ')';
      const x = r() * s, y = r() * s, w = 1 + r() * 3;
      g.fillRect(x, y, w, w);
    }
  }
  function blotches(g, s, r, n, dark) {
    for (let i = 0; i < n; i++) {
      const x = r() * s, y = r() * s, rad = s * (0.04 + r() * 0.12);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const gr = g.createRadialGradient(x + ox * s, y + oy * s, 0, x + ox * s, y + oy * s, rad);
        gr.addColorStop(0, dark ? 'rgba(20,16,12,0.35)' : 'rgba(210,200,180,0.22)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x + ox * s - rad, y + oy * s - rad, rad * 2, rad * 2);
      }
    }
  }
  function makeTextures() {
    const tx = {};
    tx.flag = canvasTex(128, function (g, s) {
      const r = rng(11);
      g.fillStyle = '#a39b8c'; g.fillRect(0, 0, s, s);
      speckle(g, s, r, 900, 110, 190);
      g.strokeStyle = 'rgba(40,34,28,0.9)'; g.lineWidth = 5; g.strokeRect(0, 0, s, s);
      g.strokeStyle = 'rgba(230,222,205,0.35)'; g.lineWidth = 1.5; g.strokeRect(5, 5, s - 10, s - 10);
    });
    tx.bare = canvasTex(256, function (g, s) {
      const r = rng(23);
      g.fillStyle = '#7d7468'; g.fillRect(0, 0, s, s);
      blotches(g, s, r, 26, true); blotches(g, s, r, 18, false);
      speckle(g, s, r, 2600, 70, 150);
    });
    tx.wall = canvasTex(256, function (g, s) {
      const r = rng(37);
      g.fillStyle = '#857b6c'; g.fillRect(0, 0, s, s);
      blotches(g, s, r, 20, true);
      speckle(g, s, r, 2200, 80, 160);
      g.strokeStyle = 'rgba(30,25,20,0.85)'; g.lineWidth = 3;
      const courses = [0, 0.19, 0.42, 0.6, 0.83];
      courses.forEach(function (c, i) {
        const y = c * s, y2 = (i + 1 < courses.length ? courses[i + 1] : 1) * s;
        g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
        let x = r() * 30;
        while (x < s) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y2); g.stroke(); x += s * (0.09 + r() * 0.17); }
      });
    });
    tx.fault = canvasTex(256, function (g, s) {
      const r = rng(51);
      g.fillStyle = '#586266'; g.fillRect(0, 0, s, s);
      // grooves: one sheet of stone, combed all one way. Drawn at 45 degrees so they tile;
      // the mapping stretches them to the true pitch of the slip.
      for (let i = 0; i < 150; i++) {
        const c = r() * s * 2, a = 0.12 + r() * 0.5, lw = 0.6 + r() * 2.2;
        g.strokeStyle = r() < 0.5 ? 'rgba(205,220,222,' + a + ')' : 'rgba(18,24,26,' + a + ')';
        g.lineWidth = lw;
        for (let o = -1; o <= 1; o++) {
          g.beginPath(); g.moveTo(c - s + o * s, s); g.lineTo(c + o * s, 0); g.stroke();
        }
      }
    });
    tx.choke = canvasTex(256, function (g, s) {
      const r = rng(77);
      g.fillStyle = '#3a342d'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) {
        const x = r() * s, y = r() * s, rad = 10 + r() * 30, v = 85 + Math.floor(r() * 70);
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
          g.fillStyle = 'rgb(' + v + ',' + Math.floor(v * 0.93) + ',' + Math.floor(v * 0.84) + ')';
          g.strokeStyle = 'rgba(15,12,10,0.9)'; g.lineWidth = 3;
          g.beginPath();
          for (let k = 0; k < 7; k++) {
            const a = k / 7 * Math.PI * 2, rr = rad * (0.7 + ((i * 7 + k * 13) % 10) / 30);
            g.lineTo(x + ox * s + Math.cos(a) * rr, y + oy * s + Math.sin(a) * rr);
          }
          g.closePath(); g.fill(); g.stroke();
        }
      }
    });
    tx.water = canvasTex(128, function (g, s) {
      const r = rng(91);
      g.fillStyle = '#2c4a52'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(160,205,210,0.35)'; g.lineWidth = 1.5;
      for (let i = 0; i < 26; i++) {
        const x = r() * s, y = r() * s, w = 10 + r() * 26;
        for (let ox = -1; ox <= 1; ox++) { g.beginPath(); g.moveTo(x + ox * s, y); g.quadraticCurveTo(x + ox * s + w / 2, y - 3, x + ox * s + w, y); g.stroke(); }
      }
    });
    tx.glow = canvasTex(64, function (g, s) {
      const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }, true);
    tx.carving = canvasTex(128, function (g, s) {
      const r = rng(5);
      g.fillStyle = '#6f675b'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(25,20,16,0.8)'; g.lineWidth = 4; g.strokeRect(3, 3, s - 6, s - 6);
      g.strokeStyle = 'rgba(215,205,185,0.55)'; g.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const x = 14 + r() * (s - 40), y = 14 + r() * (s - 40);
        g.strokeRect(x, y, 6 + r() * 26, 6 + r() * 20);
      }
    }, true);
    return tx;
  }
  function labelTex(text, color, font) {
    return canvasTex(64, function (g, s) {
      g.clearRect(0, 0, s, s);
      g.font = font || 'bold 50px Georgia, serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(20,14,8,0.85)'; g.strokeText(text, s / 2, s / 2 + 2);
      g.fillStyle = color; g.fillText(text, s / 2, s / 2 + 2);
    }, true);
  }

  /* ---------- the stone ---------- */

  const VS = [
    'attribute float shade; attribute vec3 tint; attribute vec3 pave;',
    'varying vec2 vUv; varying float vShade; varying vec3 vTint; varying vec3 vPave; varying vec3 vW;',
    'void main(){ vUv=uv; vShade=shade; vTint=tint; vPave=pave;',
    '  vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }'
  ].join('\n');
  // Two lights only: the lantern, which reaches a little way from whoever carries it,
  // and the lamps of the house, baked into the stone they fall on and visible from afar.
  const FS = [
    'uniform sampler2D map; uniform vec3 uLantern; uniform vec2 uOff; uniform float uReach;',
    'varying vec2 vUv; varying float vShade; varying vec3 vTint; varying vec3 vPave; varying vec3 vW;',
    'void main(){ vec3 a=texture2D(map,vUv+uOff).rgb*vPave;',
    '  float d=distance(vW,uLantern); float lan=clamp(1.0-d/uReach,0.0,1.0); lan=lan*lan*(3.0-2.0*lan);',
    '  float far=clamp(1.0-distance(vW,cameraPosition)/40.0,0.0,1.0);',
    '  vec3 c=a*vShade*(lan*vec3(1.0,0.84,0.62)*1.05+0.015+vTint*far);',
    '  gl_FragColor=vec4(c,1.0); }'
  ].join('\n');

  function View(container) {
    const self = this;
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000);
    container.appendChild(renderer.domElement);
    const scene = new T.Scene();
    scene.fog = new T.Fog(0x000000, 2.5, 12);
    const camera = new T.PerspectiveCamera(68, 1, 0.03, 90);
    const tx = makeTextures();
    const uLantern = { value: new T.Vector3() };
    const waterOff = { value: new T.Vector2() };
    const zeroOff = { value: new T.Vector2() };

    function stone(map, off) {
      return new T.ShaderMaterial({
        uniforms: { map: { value: map }, uLantern: uLantern, uOff: off || zeroOff, uReach: { value: 9.5 } },
        vertexShader: VS, fragmentShader: FS, side: T.DoubleSide
      });
    }

    /* light the lamps throw, by cell: only where there is a line of sight on the lamp's own level */
    const litBy = Wd.lights.map(function (li) {
      const set = new Set(), c = li.cell;
      for (let dy = -10; dy <= 10; dy++) for (let dx = -10; dx <= 10; dx++) {
        const n = Wd.cell(c.L, c.x + dx, c.y + dy);
        if (n && Wd.los(c.L, c.x, c.y, n.x, n.y)) set.add(Wd.key(n));
      }
      return set;
    });
    function tintAt(c, x, y, z, out) {
      out[0] = out[1] = out[2] = 0;
      if (!c) return;
      const k = Wd.key(c);
      for (let i = 0; i < Wd.lights.length; i++) {
        if (!litBy[i].has(k)) continue;
        const li = Wd.lights[i], d2 = (x - li.x) * (x - li.x) + (y - li.y) * (y - li.y) + (z - li.z) * (z - li.z);
        const f = li.k / (1 + 0.1 * d2);
        out[0] += li.color[0] * f; out[1] += li.color[1] * f; out[2] += li.color[2] * f;
      }
    }

    const buckets = {};
    function bucket(name) { return buckets[name] || (buckets[name] = { p: [], uv: [], sh: [], ti: [], pv: [] }); }
    const WHITE = [1, 1, 1], tmp = [0, 0, 0];
    // four corners in order round the face; uvs to match
    function quad(b, v, uv, shade, c, pave) {
      const order = [0, 1, 2, 0, 2, 3];
      pave = pave || WHITE;
      for (let i = 0; i < 6; i++) {
        const k = order[i], p = v[k];
        b.p.push(p[0], p[1], p[2]); b.uv.push(uv[k][0], uv[k][1]); b.sh.push(shade);
        tintAt(c, p[0], p[1], p[2], tmp); b.ti.push(tmp[0], tmp[1], tmp[2]);
        b.pv.push(pave[0], pave[1], pave[2]);
      }
    }
    function flat(b, x0, z0, x1, z1, y, sc, shade, c, pave) {
      quad(b, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]],
        [[x0 * sc, z0 * sc], [x1 * sc, z0 * sc], [x1 * sc, z1 * sc], [x0 * sc, z1 * sc]], shade, c, pave);
    }
    // a vertical face along one side of a cell, between t0..t1 along it and y0..y1 up it
    function wallPt(cx, cy, dir, t, y) {
      if (dir === 'N') return [cx + t, y, cy];
      if (dir === 'S') return [cx + t, y, cy + 1];
      if (dir === 'W') return [cx, y, cy + t];
      return [cx + 1, y, cy + t];
    }
    function wallPiece(b, cx, cy, dir, t0, t1, y0, y1, su, sv, c, pave) {
      const v = [wallPt(cx, cy, dir, t0, y0), wallPt(cx, cy, dir, t1, y0), wallPt(cx, cy, dir, t1, y1), wallPt(cx, cy, dir, t0, y1)];
      const ns = dir === 'N' || dir === 'S';
      const uv = v.map(function (p) { return [(ns ? p[0] : p[2]) * su, p[1] * sv]; });
      quad(b, v, uv, ns ? 0.84 : 0.7, c, pave);
    }
    const MW = 0.18, MH = 0.32;   // half-width and height of a fissure mouth
    function wall(name, cx, cy, dir, y0, y1, c, mouth) {
      const b = bucket(name);
      const su = name === 'fault' ? 0.8 : name === 'choke' ? 0.6 : 0.37, sv = name === 'wall' ? 0.66 : name === 'choke' ? 0.6 : 1;
      if (!mouth) { wallPiece(b, cx, cy, dir, 0, 1, y0, y1, su, sv, c); return; }
      wallPiece(b, cx, cy, dir, 0, 0.5 - MW, y0, y1, su, sv, c);
      wallPiece(b, cx, cy, dir, 0.5 + MW, 1, y0, y1, su, sv, c);
      wallPiece(b, cx, cy, dir, 0.5 - MW, 0.5 + MW, y0 + MH, y1, su, sv, c);
      wallPiece(b, cx, cy, dir, 0.5 - MW, 0.5 + MW, y0, y0 + 0.02, su, sv, c);
    }
    function box(b, x0, y0, z0, x1, y1, z1, c, pave, sc) {
      sc = sc || 0.41;
      flat(b, x0, z0, x1, z1, y1, sc, 0.95, c, pave);
      const sides = [[[x0, z0], [x1, z0], 0.8], [[x1, z0], [x1, z1], 0.66], [[x1, z1], [x0, z1], 0.8], [[x0, z1], [x0, z0], 0.66]];
      sides.forEach(function (s) {
        const a = s[0], d = s[1];
        quad(b, [[a[0], y0, a[1]], [d[0], y0, d[1]], [d[0], y1, d[1]], [a[0], y1, a[1]]],
          [[a[0] * sc + a[1] * sc, y0 * sc], [d[0] * sc + d[1] * sc, y0 * sc], [d[0] * sc + d[1] * sc, y1 * sc], [a[0] * sc + a[1] * sc, y1 * sc]],
          s[2], c, pave);
      });
    }

    function buildCell(c) {
      const L = c.L, x = c.x, y = c.y, y0 = Wd.floorBase(L);
      if (c.ramp) { buildStair(c); return; }
      // underfoot
      if (c.hole || c.grate) {
        for (const dn of Wd.DIRN) {
          const n = Wd.cell(L, x + DIRS[dn][0], y + DIRS[dn][1]);
          if (n && (n.hole || n.grate)) continue;
          wallPiece(bucket('wall'), x, y, dn, 0, 1, y0 - LEVEL_H + CEIL, y0, 0.37, 0.66, null);
        }
        if (c.grate) {
          const iron = [0.3, 0.26, 0.22], b = bucket('bare');
          for (let i = 0; i <= 5; i++) {
            const t = i / 5;
            box(b, x + t * 0.965, y0 - 0.04, y, x + t * 0.965 + 0.035, y0, y + 1, c, iron);
          }
          box(b, x, y0 - 0.04, y, x + 1, y0, y + 0.035, c, iron);
          box(b, x, y0 - 0.04, y + 0.965, x + 1, y0, y + 1, c, iron);
        }
      } else if (c.floor === 'water') {
        flat(bucket('water'), x, y, x + 1, y + 1, y0, 0.5, 0.9, c);
      } else {
        const pv = c.pave || (c.floor === 'rubble' ? [0.8, 0.76, 0.7] : WHITE);
        flat(bucket(c.floor === 'flag' ? 'flag' : 'bare'), x, y, x + 1, y + 1, y0, c.floor === 'flag' ? 1 : 0.41, 1, c, pv);
        if (c.floor === 'rubble') {
          const r = rng(x * 131 + y * 17 + L * 7), n = c.heavy ? 14 : 8, b = bucket('bare');
          for (let i = 0; i < n; i++) {
            const s = 0.035 + r() * (c.heavy ? 0.085 : 0.06), px = x + 0.1 + r() * 0.8, pz = y + 0.1 + r() * 0.8, v = 0.6 + r() * 0.4;
            box(b, px - s, y0, pz - s, px + s, y0 + s * (0.8 + r()), pz + s, c, [v, v * 0.95, v * 0.88]);
          }
        }
      }
      if (c.lamp) box(bucket('bare'), x + 0.36, y0, y + 0.36, x + 0.64, y0 + 0.5, y + 0.64, null, [0.5, 0.42, 0.34]);
      // overhead
      const up = Wd.cell(L - 1, x, y);
      if (!(up && (up.hole || up.grate))) flat(bucket('ceil'), x, y, x + 1, y + 1, y0 + CEIL, 0.41, 0.5, c);
      // round about
      for (const dn of Wd.DIRN) {
        const nx = x + DIRS[dn][0], ny = y + DIRS[dn][1];
        if (Wd.cell(L, nx, ny)) continue;
        const above = Wd.cell(L - 1, nx, ny);
        if (above && above.ramp) continue;                       // the foot of a stair opens here
        const onFault = (x === Wd.FAULT_X - 1 && dn === 'E') || (x === Wd.FAULT_X && dn === 'W');
        const name = onFault ? 'fault' : Wd.isChoke(L, nx, ny) ? 'choke' : 'wall';
        const mouth = c.mouth && Wd.mouths[c.mouth].dir === dn;
        wall(name, x, y, dn, y0, y0 + CEIL, c, mouth);
      }
    }
    function buildStair(c) {
      const r = c.ramp, x = c.x, y = c.y, y0 = Wd.floorBase(c.L);
      const yT = y0 - LEVEL_H * r.i / r.n, yB = y0 - LEVEL_H * (r.i + 1) / r.n;
      let A0, A1, B0, B1;
      if (r.dir === 'S') { A0 = [x, y]; A1 = [x + 1, y]; B0 = [x, y + 1]; B1 = [x + 1, y + 1]; }
      else if (r.dir === 'N') { A0 = [x, y + 1]; A1 = [x + 1, y + 1]; B0 = [x, y]; B1 = [x + 1, y]; }
      else if (r.dir === 'E') { A0 = [x, y]; A1 = [x, y + 1]; B0 = [x + 1, y]; B1 = [x + 1, y + 1]; }
      else { A0 = [x + 1, y]; A1 = [x + 1, y + 1]; B0 = [x, y]; B1 = [x, y + 1]; }
      const sc = 0.41, uvf = function (p) { return [p[0] * sc, p[1] * sc]; };
      quad(bucket('bare'), [[A0[0], yT, A0[1]], [A1[0], yT, A1[1]], [B1[0], yB, B1[1]], [B0[0], yB, B0[1]]],
        [uvf(A0), uvf(A1), uvf(B1), uvf(B0)], 0.95, c);
      quad(bucket('ceil'), [[A0[0], yT + CEIL, A0[1]], [A1[0], yT + CEIL, A1[1]], [B1[0], yB + CEIL, B1[1]], [B0[0], yB + CEIL, B0[1]]],
        [uvf(A0), uvf(A1), uvf(B1), uvf(B0)], 0.5, c);
      [[A0, B0], [A1, B1]].forEach(function (s) {
        const a = s[0], d = s[1], ua = (a[0] + a[1]) * 0.37, ud = (d[0] + d[1]) * 0.37;
        quad(bucket('wall'), [[a[0], yT, a[1]], [d[0], yB, d[1]], [d[0], yB + CEIL, d[1]], [a[0], yT + CEIL, a[1]]],
          [[ua, yT * 0.66], [ud, yB * 0.66], [ud, (yB + CEIL) * 0.66], [ua, (yT + CEIL) * 0.66]], 0.76, c);
      });
      // treads, so the slope reads as a stair
      const b = bucket('bare'), steps = 3;
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps, yy = yT + (yB - yT) * t;
        const p = [A0[0] + (B0[0] - A0[0]) * t, A0[1] + (B0[1] - A0[1]) * t], q = [A1[0] + (B1[0] - A1[0]) * t, A1[1] + (B1[1] - A1[1]) * t];
        const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0]), z0 = Math.min(p[1], q[1]), z1 = Math.max(p[1], q[1]);
        box(b, x0 - (x0 === x1 ? 0.03 : 0), yy - 0.02, z0 - (z0 === z1 ? 0.03 : 0), x1 + (x0 === x1 ? 0.03 : 0), yy + 0.035, z1 + (z0 === z1 ? 0.03 : 0), c, [0.6, 0.56, 0.5]);
      }
    }
    function buildTube(cr) {
      const b = bucket('bare'), pv = [0.6, 0.56, 0.5];
      for (let i = 0; i + 1 < cr.pts.length; i++) {
        const p0 = new T.Vector3().fromArray(cr.pts[i]), p1 = new T.Vector3().fromArray(cr.pts[i + 1]);
        const dir = p1.clone().sub(p0).normalize();
        const s = new T.Vector3().crossVectors(dir, new T.Vector3(0, 1, 0)).normalize();
        const u = new T.Vector3().crossVectors(s, dir).normalize();
        // ends that sit in a wall are cut flush with it; ends at a bend overrun a little
        const hz = new T.Vector3(dir.x, 0, dir.z).normalize();
        const ends = [p0, p1].map(function (p, e) {
          const isMouth = (i === 0 && e === 0) || (i + 2 === cr.pts.length && e === 1 && !cr.blind);
          return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (k) {
            const corner = p.clone().addScaledVector(s, k[0] * MW).addScaledVector(u, k[1] * 0.15);
            if (isMouth) {
              const off = corner.clone().sub(p).dot(hz), den = dir.dot(hz);
              corner.addScaledVector(dir, -off / den);
            } else if (!cr.blind || e === 0) corner.addScaledVector(dir, (e ? 1 : -1) * MW);
            return corner;
          });
        });
        for (let k = 0; k < 4; k++) {
          const k2 = (k + 1) % 4, a = ends[0][k], bb = ends[0][k2], c2 = ends[1][k2], d = ends[1][k];
          const len = a.distanceTo(d);
          quad(b, [a.toArray(), bb.toArray(), c2.toArray(), d.toArray()], [[0, 0], [0.2, 0], [0.2, len * 0.4], [0, len * 0.4]],
            k === 0 ? 0.75 : k === 2 ? 0.4 : 0.55, null, pv);
        }
        if (cr.blind) quad(b, ends[1].map(function (v) { return v.toArray(); }), [[0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]], 0.7, null, pv);
      }
    }

    for (let L = 0; L < Wd.NLEV; L++) for (let y = 0; y < Wd.H; y++) for (let x = 0; x < Wd.W; x++) {
      const c = Wd.cell(L, x, y);
      if (c) buildCell(c);
    }
    Wd.crawls.forEach(buildTube);

    const texFor = { flag: tx.flag, bare: tx.bare, wall: tx.wall, ceil: tx.bare, fault: tx.fault, choke: tx.choke, water: tx.water };
    Object.keys(buckets).forEach(function (name) {
      const b = buckets[name], geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('shade', new T.Float32BufferAttribute(b.sh, 1));
      geo.setAttribute('tint', new T.Float32BufferAttribute(b.ti, 3));
      geo.setAttribute('pave', new T.Float32BufferAttribute(b.pv, 3));
      const m = new T.Mesh(geo, stone(texFor[name], name === 'water' ? waterOff : null));
      m.frustumCulled = false;
      scene.add(m);
    });

    /* ---------- lamps, marks, things to find ---------- */

    function glow(color, size, fog) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: tx.glow, color: color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: !!fog }));
      s.scale.set(size, size, 1);
      return s;
    }
    const flames = [];
    function facing(dir) { return Math.atan2(-DIRS[dir][0], -DIRS[dir][1]); }
    Wd.lights.forEach(function (li) {
      const col = new T.Color(li.color[0], li.color[1], li.color[2]);
      if (li.day) {
        // the foot of the stair to the surface: a doorway full of daylight in the south wall
        const door = new T.Mesh(new T.PlaneGeometry(0.72, 1.25), new T.MeshBasicMaterial({ color: 0xe6efff, fog: false }));
        door.position.set(li.x, Wd.floorBase(li.L) + 0.625, li.cell.y + 1 - 0.012); door.rotation.y = facing('S');
        scene.add(door);
        // kept in the plane of the wall, so the eye can never stand inside it
        const halo = glow(col, 0.9, false); halo.position.set(li.x, li.y - 0.35, li.cell.y + 1 - 0.03); scene.add(halo);
        return;
      }
      const s = glow(col, 0.62, false);
      s.position.set(li.x, li.y + 0.06, li.z);
      s.userData.base = 0.62;
      scene.add(s); flames.push(s);
    });
    function onWall(c, dir, h, inset) {
      const d = DIRS[dir];
      return new T.Vector3(c.x + 0.5 + d[0] * (0.5 - inset), Wd.floorBase(c.L) + h, c.y + 0.5 + d[1] * (0.5 - inset));
    }
    Object.keys(Wd.mouths).forEach(function (id) {
      const m = Wd.mouths[id];
      if (!m.glyph) return;
      const pl = new T.Mesh(new T.PlaneGeometry(0.34, 0.34), new T.MeshBasicMaterial({ map: labelTex(m.glyph, '#e9b44c'), transparent: true }));
      pl.position.copy(onWall(m.cell, m.dir, 0.62, 0.012));
      pl.rotation.y = facing(m.dir);
      scene.add(pl);
    });
    const findMarks = {};
    Wd.finds.forEach(function (f) {
      const grp = new T.Group();
      if (f.kind === 'carving') {
        const pl = new T.Mesh(new T.PlaneGeometry(0.62, 0.46), new T.MeshBasicMaterial({ map: tx.carving }));
        pl.position.copy(onWall(f.cell, f.dir, 0.8, 0.012)); pl.rotation.y = facing(f.dir);
        scene.add(pl);                                   // the carving stays; only its glint goes
      } else if (f.kind === 'letter') {
        const pl = new T.Mesh(new T.PlaneGeometry(0.2, 0.26), new T.MeshBasicMaterial({ color: 0xe9dcb6 }));
        pl.position.copy(onWall(f.cell, f.dir, 0.42, 0.014)); pl.rotation.y = facing(f.dir); pl.rotation.z = 0.12;
        grp.add(pl);
      }
      const sp = glow(0xfff2c4, 0.3, true);
      sp.position.copy(onWall(f.cell, f.dir, f.kind === 'glass' ? 0.1 : f.kind === 'carving' ? 0.8 : 0.42, 0.06));
      grp.add(sp); grp.userData.spark = sp;
      scene.add(grp); findMarks[f.id] = grp;
    });
    this.setFound = function (id, found) { if (findMarks[id]) findMarks[id].visible = !found; };

    // pegs the surveyor drives: a little cairn, a candle-end, a number
    const pegs = new Map();
    this.setPegs = function (list) {
      pegs.forEach(function (g) { scene.remove(g); });
      pegs.clear();
      list.forEach(function (p) {
        const g = new T.Group(), mat = new T.MeshBasicMaterial({ color: 0x9a8f7d });
        [[0.11, 0.05], [0.08, 0.14], [0.05, 0.21]].forEach(function (s) {
          const m = new T.Mesh(new T.BoxGeometry(s[0] * 2, 0.08, s[0] * 2), mat); m.position.y = s[1]; m.rotation.y = s[0] * 30; g.add(m);
        });
        const fl = glow(0xffe2a0, 0.22, false); fl.position.y = 0.33; g.add(fl);
        const num = new T.Sprite(new T.SpriteMaterial({ map: labelTex(String(p.n), '#fff6dc'), transparent: true, depthWrite: false }));
        num.scale.set(0.26, 0.26, 1); num.position.y = 0.56; g.add(num);
        g.position.set(p.x, p.y, p.z);
        scene.add(g); pegs.set(p.n, g);
      });
    };

    /* ---------- the figure ---------- */

    const figure = new T.Group();
    (function () {
      const cloak = new T.Mesh(new T.CylinderGeometry(0.09, 0.2, 0.56, 9), new T.MeshBasicMaterial({ color: 0x2e5a5e }));
      cloak.position.y = 0.28; figure.add(cloak);
      const back = new T.Mesh(new T.BoxGeometry(0.2, 0.22, 0.1), new T.MeshBasicMaterial({ color: 0x6b4a2a }));
      back.position.set(0, 0.42, 0.12); figure.add(back);       // the satchel, worn behind
      const head = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: 0xd8b28c }));
      head.position.y = 0.65; figure.add(head);
      const brim = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.02, 12), new T.MeshBasicMaterial({ color: 0x32241a }));
      brim.position.y = 0.72; figure.add(brim);
      const crown = new T.Mesh(new T.CylinderGeometry(0.07, 0.1, 0.1, 10), new T.MeshBasicMaterial({ color: 0x3d2c20 }));
      crown.position.y = 0.78; figure.add(crown);
      const staff = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.95, 5), new T.MeshBasicMaterial({ color: 0x7a5a36 }));
      staff.position.set(-0.2, 0.47, -0.05); figure.add(staff);
      const lamp = glow(0xffd58a, 0.34, false); lamp.position.set(0.2, 0.52, -0.14); figure.add(lamp);
      figure.userData.lamp = lamp;
    })();
    scene.add(figure);
    const figMats = [];
    figure.traverse(function (o) { if (o.material) { o.material.userData.full = o.material.opacity; o.material.userData.wasClear = o.material.transparent; figMats.push(o.material); } });
    let figShown = 1;
    // the figure thins to nothing as the eye closes on it, so there is never a hat across the view
    function showFigure(k) {
      figure.visible = k > 0.02;
      if (Math.abs(k - figShown) < 0.004) return;
      figShown = k;
      figMats.forEach(function (m) {
        const clear = m.userData.wasClear || k < 0.999;
        if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; }
        m.opacity = m.userData.full * k;
      });
    }

    /* ---------- the eye ---------- */

    const ARM = 1.45, ELEV = 0.38, TILT = 0.26, EYE = 0.7;
    let camYaw = 0, camPitch = 0, camT = 1, peerK = 0, lastPeer = null, time = 0, bob = 0, first = true;
    const camPos = new T.Vector3(), camLook = new T.Vector3();
    const upV = new T.Vector3(0, 1, 0), tmpV = new T.Vector3();
    // is there open air for the eye at (x, y, z), for a walker on level L standing on `cur`?
    function air(L, x, y, z, cur) {
      const r = 0.12;
      for (const k of [[-r, -r], [r, -r], [-r, r], [r, r]]) {
        const qx = x + k[0], qz = z + k[1], cl = Wd.locate(L, qx, qz, cur);
        let lo, hi;
        if (cl >= 0) { lo = Wd.floorY(cl, qx, qz); hi = lo + CEIL; }
        else {
          const c = Wd.cell(L, Math.floor(qx), Math.floor(qz));
          if (!c || !c.hole) return false;
          hi = Wd.floorBase(L) + CEIL; lo = Wd.floorBase(L) - LEVEL_H;
        }
        if (y < lo + 0.1 || y > hi - 0.08) return false;
      }
      return true;
    }
    /* st: { x, y, z, L, heading, pitch, moving, peer: pose|null, firstPerson } */
    this.update = function (dt, st) {
      time += dt;
      const fy = st.y;
      if (st.moving) bob += dt * 9;
      figure.position.set(st.x, fy + Math.abs(Math.sin(bob)) * 0.025, st.z);
      figure.rotation.y = -st.heading;
      uLantern.value.set(st.x + Math.sin(st.heading) * 0.15, fy + 0.6, st.z - Math.cos(st.heading) * 0.15);

      let dy = st.heading - camYaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      camYaw += dy * Math.min(1, dt * (first ? 100 : 6.5));
      camPitch += ((st.pitch || 0) - camPitch) * Math.min(1, dt * (first ? 100 : 10));
      const fx = Math.sin(camYaw), fz = -Math.cos(camYaw);

      // The eye rides an arm behind and a little above the walker's head. The arm shortens,
      // never jumps, when there is rock behind; and it draws right in as the gaze tips far
      // up or down, so that looking down a hole is looking down it and not at a hat.
      const tip = Math.max(0, Math.min(1, (Math.abs(camPitch) - 0.2) / 0.45)), nearK = tip * tip * (3 - 2 * tip);
      const arm = st.firstPerson ? 0 : ARM * (1 - nearK), e = camPitch - ELEV * (1 - nearK);
      const ux = fx * Math.cos(e), uy = Math.sin(e), uz = fz * Math.cos(e);
      const px = st.x, py = fy + EYE, pz = st.z;
      let best = 1;
      if (arm > 0.02) {
        const cur = Wd.cell(st.L, Math.floor(st.x), Math.floor(st.z));
        best = 0;
        for (let t = 0.04; t <= 1.0001; t += 0.04) {
          if (!air(st.L, px - ux * arm * t, py - uy * arm * t, pz - uz * arm * t, cur)) break;
          best = t;
        }
      }
      if (first || best < camT) camT = best; else camT += (best - camT) * Math.min(1, dt * 3.2);
      first = false;
      const d = arm * camT, lp = camPitch - TILT * (d / ARM);
      camPos.set(px - ux * d, py - uy * d, pz - uz * d);
      camLook.set(camPos.x + fx * Math.cos(lp), camPos.y + Math.sin(lp), camPos.z + fz * Math.cos(lp));

      if (st.peer) lastPeer = st.peer;
      peerK += ((st.peer ? 1 : 0) - peerK) * Math.min(1, dt * 7);
      if (peerK < 0.002) peerK = 0;
      const k = peerK * peerK * (3 - 2 * peerK);
      if (k > 0 && lastPeer) {
        camera.position.copy(camPos).lerp(tmpV.fromArray(lastPeer.pos), k);
        const look = camLook.clone().lerp(tmpV.fromArray(lastPeer.look), k);
        camera.up.copy(upV).lerp(tmpV.fromArray(lastPeer.up), k).normalize();
        camera.fov = 68 + (lastPeer.fov - 68) * k;
        camera.lookAt(look);
      } else {
        camera.position.copy(camPos); camera.up.copy(upV); camera.fov = 68; camera.lookAt(camLook);
      }
      camera.updateProjectionMatrix();
      showFigure(k > 0.5 ? 0 : Math.max(0, Math.min(1, (d - 0.55) / 0.35)));

      waterOff.value.set(time * 0.012, Math.sin(time * 0.5) * 0.02);
      flames.forEach(function (s, i) {
        const f = s.userData.base * (0.9 + 0.12 * Math.sin(time * 9 + i * 2.1) + 0.06 * Math.sin(time * 23 + i));
        s.scale.set(f, f, 1);
      });
      Object.keys(findMarks).forEach(function (id, i) {
        const sp = findMarks[id].userData.spark, f = 0.2 + 0.12 * Math.abs(Math.sin(time * 2.2 + i));
        sp.scale.set(f, f, 1);
      });
      renderer.render(scene, camera);
    };
    this.resize = function () {
      const w = container.clientWidth, h = container.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    this.resize();
    void self;
  }

  G.View = View;
})(window);
