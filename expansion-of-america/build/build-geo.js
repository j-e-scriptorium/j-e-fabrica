#!/usr/bin/env node
/* Builds ../geo.js — every political map the exhibit can show, as SVG paths.

   Source: the dated GeoJSON snapshots (1789–1959) from Michael Porath's "Manifest Destiny"
   project, https://github.com/poezn/us-history-maps (themselves drawn after Wikipedia's
   "Territorial evolution of the United States" maps). Those begin in March 1789; everything
   earlier is assembled here from the same shapes — see COLONIAL below.

   Usage:   npm install mapshaper topojson-client polylabel
            node build-geo.js /path/to/us-history-maps/GeoJSON [output file]
*/
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const topojson = require("topojson-client");
const polylabel = require("polylabel").default || require("polylabel");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: node build-geo.js <GeoJSON dir>"); process.exit(1); }
const OUT = process.argv[3] || path.join(__dirname, "..", "geo.js");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "eoa-"));
const MAPSHAPER = require.resolve("mapshaper/bin/mapshaper");
const ms = (args) => execFileSync(process.execPath, [MAPSHAPER].concat(args), { stdio: ["ignore", "pipe", "pipe"] });
const readJ = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const snapFile = (key) => path.join(TMP, "s" + key + ".geojson");

/* ---------- 1. the source snapshots, copied through ---------- */
const srcKeys = fs.readdirSync(SRC).filter((f) => /^\d{7}\.geojson$/.test(f)).map((f) => f.slice(0, 7)).sort();
const snaps = {};                      // key -> FeatureCollection (properties: LABEL, CATEGORY, COUNTRY, STATE)
srcKeys.forEach((k) => { snaps[k] = readJ(path.join(SRC, k + ".geojson")); });

/* Snapshots derived from a source one by relabelling: copy(base, newKey, fn(props) -> props|undefined). */
function derive(base, key, fn) {
  const fc = JSON.parse(JSON.stringify(snaps[base]));
  fc.features.forEach((f) => { const p = fn(f.properties); if (p) Object.assign(f.properties, p); });
  snaps[key] = fc;
}
const WEST = "Unorganized territory";
derive("1789030", "1783090", (p) => p.LABEL === WEST ?
  { LABEL: "Western lands (claimed by Virginia, New York, Connecticut and Massachusetts)" } : null);
derive("1789030", "1784030", (p) => p.LABEL === WEST ?
  { LABEL: "Territory northwest of the Ohio (ceded to Congress, not yet organized)" } : null);
derive("1789030", "1787070", (p) => p.LABEL === WEST ? { LABEL: "Northwest Territory" } : null);
derive("1890071", "1893010", (p) => /Hawaii/.test(p.LABEL) ?
  { LABEL: "Provisional Government of Hawaii", COUNTRY: "Republic of Hawaii" } : null);

/* ---------- 2. the colonial era, assembled from "atoms" ----------
   Overlay the 1789 map on the modern one; each piece ("atom") is then keyed by the modern
   state it lies in, or — west of the Mississippi and in the Floridas — by the 1789 polity.
   A colonial map is just an assignment of atoms to polities, dissolved. Colonies are thus
   drawn to their modern outlines; a colony whose charter ran "from sea to sea" also takes the
   atoms west of it as far as the Mississippi, drawn fading out westward (FX below).
   Two extra layers cut the charter strips of Connecticut (41°–42°) and Massachusetts
   (42°–43°43′) out of the lands beyond Pennsylvania and New York. */
const PLYMOUTH = { type: "FeatureCollection", features: [{ type: "Feature", properties: { PLY: 1 },
  geometry: { type: "Polygon", coordinates: [[[-71.39, 42.01], [-70.80, 42.27], [-69.70, 42.30], [-69.70, 41.45],
    [-70.40, 41.48], [-71.05, 41.40], [-71.39, 41.40], [-71.39, 42.01]]] } }] };
fs.writeFileSync(path.join(TMP, "ply.geojson"), JSON.stringify(PLYMOUTH));
function band(latS, latN, lonE, lonW) {            // a strip between two parallels, densified so it projects as a curve
  const ring = [];
  for (let x = lonW; x <= lonE + 1e-9; x += 0.25) ring.push([x, latS]);
  for (let x = lonE; x >= lonW - 1e-9; x -= 0.25) ring.push([x, latN]);
  ring.push(ring[0]);
  return ring;
}
const fc = (feats) => ({ type: "FeatureCollection", features: feats });
const poly = (ring, props) => ({ type: "Feature", properties: props, geometry: { type: "Polygon", coordinates: [ring] } });
/* Extra cuts: lon/lat rings laid over the atoms, so that a patch can speak of the part of an atom
   inside one ("OH~c" is Ohio within cut c). Where cuts overlap, the earlier in this list wins. */
const CUTS = {
  c: band(41.0, 42.0, -74.6, -92.0),               // Connecticut's charter strip
  m: band(42.0, 43.72, -82.5, -92.0),              // Massachusetts's
};
const cutNames = Object.keys(CUTS), cutFile = (n) => path.join(TMP, "cut-" + n + ".geojson");
cutNames.forEach((n) => fs.writeFileSync(cutFile(n), JSON.stringify(fc([poly(CUTS[n], { ["X_" + n]: 1 })]))));
const cutLayers = cutNames.map((n, i) => "x" + i);
ms(["-i", path.join(SRC, "1789030.geojson"), path.join(SRC, "1959080.geojson"), path.join(TMP, "ply.geojson")].concat(cutNames.map(cutFile), [
  "combine-files", "-rename-layers", ["a", "m", "p"].concat(cutLayers).join(","),
  "-each", "A=LABEL, delete LABEL, delete CATEGORY, delete COUNTRY, delete STATE, delete ID", "target=a",
  "-each", "M=STATE, delete LABEL, delete CATEGORY, delete COUNTRY, delete STATE, delete ID", "target=m",
  "-union", "target=" + ["a", "m", "p"].concat(cutLayers).join(","), "name=atoms", "-o", path.join(TMP, "atoms.geojson")]));
const atoms = readJ(path.join(TMP, "atoms.geojson"));

const A_KEYS = {
  "Colony of Louisiana": "LA*", "Viceroyalty of New Spain": "NS*", "Unclaimed Territory": "OR*",
  "Rupert's Land": "RL*", "Russian America": "AK*", "Hawaiian Island": "HI*", "East Florida": "EF*",
  "Disputed between United States and West Florida": "YZ*",
  "Disputed between United States and Rupert's Land": "RD*",
};
function atomKey(p) {
  if (p.A === "West Florida") return "WF:" + (p.M === "FL" ? "FL" : "W");
  if (A_KEYS[p.A]) return A_KEYS[p.A];
  if (p.M === "MA" && p.PLY) return "PLY";
  if (p.M === "DC") return "MD";
  if (p.M === "OH" && p.A === "Connecticut") return "WR";      // the Western Reserve
  if (!p.M) return p.A && /New Brunswick/.test(p.A) ? "ME" : "VOID";
  return p.M;
}
atoms.features.forEach((f) => { const p = f.properties; p.K = atomKey(p); p.B = cutNames.filter((n) => p["X_" + n])[0] || ""; });

/* polity id -> [label, CATEGORY, COUNTRY, {fx, home}]. CATEGORY "colony" is new here (the source has none).
   fx is how a claim that outran any authority is drawn: "w" fades out westward, from the Appalachians
   to the Mississippi; "wn" likewise northwest of the Ohio, from the Pennsylvania line; "e" fades
   eastward from the Mississippi; "lw" westward from the Mississippi to the Rockies; "n" northward
   from the Rio Grande; "h" is hatching, for a claim laid over another colony's settled ground.
   home is the modern state whose centre carries the label, where the fill is solid; "-" is no label.
   CATEGORY "proposed" is a polity that declared itself and was never recognized; fx "v" draws it with
   a wavering edge, its limits being its own say-so. */
const SEA = " (charter: from sea to sea)";
const POL = {
  none:   ["Native country (no colonial government)", "none", null],
  fla:    ["La Florida", "colony", "Spain"],
  ns:     ["Viceroyalty of New Spain (the northern frontier: claimed, thinly held)", "colony", "Spain", { fx: "n", home: "NM" }],
  hi:     ["Hawaiian chiefdoms", "other_country", "Hawaiian Island"],
  va:     ["Virginia", "colony", "England"],
  vaW:    ["Virginia (charter of 1609: from sea to sea, west and northwest)", "colony", "England", { fx: "w", home: "VA" }],
  vaNW:   ["Virginia's charter claim northwest of the Ohio", "colony", "England", { fx: "wn", home: "-" }],
  nwMA:   ["Massachusetts Bay's charter claim (from sea to sea)", "colony", "England", { fx: "wn", home: "-" }],
  nwCT:   ["Connecticut's charter claim (from sea to sea)", "colony", "England", { fx: "wn", home: "-" }],
  carW:   ["Carolina" + SEA, "colony", "England", { fx: "w", home: "NC" }],
  ncW:    ["North Carolina (claiming west to the Mississippi)", "colony", "England", { fx: "w", home: "NC" }],
  scW:    ["South Carolina (claiming west to the Mississippi)", "colony", "England", { fx: "w", home: "SC" }],
  gaW:    ["Georgia" + SEA, "colony", "England", { fx: "w", home: "GA" }],
  louE:   ["New France: the lakes, the Illinois country and the Ohio valley (claimed east of the Mississippi)", "colony", "France", { fx: "e" }],
  ctPA:   ["Connecticut's charter strip across Pennsylvania (settled from 1769; claimed by both)", "colony", "England", { fx: "h" }],
  stctPA: ["Westmoreland County, Connecticut (also claimed by Pennsylvania)", "state", "US", { fx: "h" }],
  stVAW:  ["Virginia (with Kentucky County, and its claim to the West)", "state", "US", { fx: "w", home: "VA" }],
  stGAW:  ["Georgia (claiming west to the Mississippi)", "state", "US", { fx: "w", home: "GA" }],
  stNCW:  ["North Carolina (with its western counties, to the Mississippi)", "state", "US", { fx: "w", home: "NC" }],
  claimVA: ["Virginia's claim northwest of the Ohio (ceded to Congress, 1784)", "state", "US", { fx: "wn" }],
  claimCT: ["Connecticut's claim (ceded 1786, the Western Reserve kept back)", "state", "US", { fx: "wn" }],
  claimMA: ["Massachusetts's claim (ceded 1785)", "state", "US", { fx: "wn" }],
  ply:    ["Plymouth Colony", "colony", "England"],
  nnl:    ["New Netherland", "colony", "Netherlands"],
  mass:   ["Massachusetts Bay", "colony", "England"],
  nh:     ["New Hampshire", "colony", "England"],
  maine:  ["Province of Maine", "colony", "England"],
  md:     ["Maryland", "colony", "England"],
  ri:     ["Rhode Island and Providence Plantations", "colony", "England"],
  ct:     ["Connecticut", "colony", "England"],
  nsw:    ["New Sweden", "colony", "Sweden"],
  car:    ["Carolina", "colony", "England"],
  cardis: ["Carolina grant, disputed with Spanish Florida", "disputed", null],
  ny:     ["New York", "colony", "England"],
  nj:     ["New Jersey", "colony", "England"],
  rl:     ["Rupert's Land (Hudson's Bay Company)", "other_country", "UK"],
  pa:     ["Pennsylvania", "colony", "England"],
  lower:  ["The Lower Counties on Delaware (under Pennsylvania)", "colony", "England"],
  lou:    ["Louisiana (New France: claimed to the sources of the Mississippi's western waters)", "colony", "France", { fx: "lw", home: "LA" }],
  dom:    ["Dominion of New England", "colony", "England"],
  de:     ["Delaware (the Lower Counties)", "colony", "England"],
  nc:     ["North Carolina", "colony", "England"],
  sc:     ["South Carolina", "colony", "England"],
  ga:     ["Georgia", "colony", "England"],
  louS:   ["Louisiana (Spain)", "colony", "Spain", { fx: "lw", home: "LA" }],
  ef:     ["East Florida (Britain)", "other_country", "UK"],
  wf:     ["West Florida (Britain)", "other_country", "UK"],
  res:    ["Indian Reserve (British Crown; closed to settlement)", "other_country", "UK"],
  grants: ["New Hampshire Grants (disputed between New York and New Hampshire)", "disputed", null],
  que:    ["Province of Quebec", "other_country", "UK"],
  ak:     ["Russian America", "other_country", "Russia"],
  vt:     ["Vermont Republic", "other_country", "Vermont Republic"],
};
["NH", "MA", "RI", "CT", "NY", "NJ", "PA", "DE", "MD", "VA", "NC", "SC", "GA"].forEach((s) => {
  const names = { NH: "New Hampshire", MA: "Massachusetts", RI: "Rhode Island", CT: "Connecticut", NY: "New York",
    NJ: "New Jersey", PA: "Pennsylvania", DE: "Delaware", MD: "Maryland", VA: "Virginia", NC: "North Carolina",
    SC: "South Carolina", GA: "Georgia" };
  POL["st" + s] = [names[s], "state", "US"];
});

const LAKES = ["OH", "WR", "IN", "IL", "MI", "WI", "MN"], BACK = ["KY", "TN", "AL", "MS"];
const all = (keys, pol) => { const o = {}; keys.forEach((k) => { o[k] = pol; }); return o; };
const atomKeys = {};                   // every K, and every K~band, that exists
atoms.features.forEach((f) => { const p = f.properties; atomKeys[p.K] = 1; if (p.B) atomKeys[p.K + "~" + p.B] = 1; });
const strip = (b, pol) => { const o = {}; LAKES.forEach((k) => { if (atomKeys[k + "~" + b]) o[k + "~" + b] = pol; }); return o; };
/* Cumulative patches: each snapshot is the previous one with these atoms reassigned. A plain key
   takes the whole of that atom group; "OH~c" is the part of it in Connecticut's strip, "OH~m" in
   Massachusetts's. The optional third element changes the overlays: claims drawn on top of the
   base map, {polity: [atom selectors] | null}; a selector "K~" means K outside both strips. */
const COLONIAL = [
  ["1565090", { "EF*": "fla", "WF:FL": "fla", "WF:W": "fla", "NS*": "ns", "HI*": "hi" }],
  ["1607050", Object.assign({ VA: "vaW", WV: "vaW", KY: "vaW" }, all(LAKES, "vaNW"))],
  ["1620110", { PLY: "ply" }],
  ["1624050", { NY: "nnl", NJ: "nnl", DE: "nnl" }],
  ["1630060", Object.assign({ MA: "mass", NH: "nh", ME: "maine" }, strip("m", "nwMA"))],
  ["1634030", { MD: "md" }],
  ["1636060", Object.assign({ RI: "ri", CT: "ct" }, strip("c", "nwCT"))],
  ["1638030", { DE: "nsw" }],
  ["1655090", { DE: "nnl" }],
  ["1663030", { NC: "carW", SC: "carW", TN: "carW", AL: "carW", MS: "carW", GA: "cardis" }],
  ["1664090", { NY: "ny", VT: "ny", DE: "ny", NJ: "nj", ME: "mass" }],
  ["1670050", { "RL*": "rl", "RD*": "rl" }],
  ["1681030", { PA: "pa" }],
  ["1682040", { "LA*": "lou" }, { louE: LAKES.concat(["KY", "TN"]) }],
  ["1682080", { DE: "lower" }],
  ["1688040", all(["ME", "NH", "MA", "PLY", "RI", "CT", "NY", "VT", "NJ"], "dom")],
  ["1689040", { ME: "mass", NH: "nh", MA: "mass", PLY: "ply", RI: "ri", CT: "ct", NY: "ny", VT: "ny", NJ: "nj" }],
  ["1691100", { PLY: "mass" }],
  ["1699040", { "WF:W": "lou", "YZ*": "lou" }, { louE: LAKES.concat(BACK) }],
  ["1704110", { DE: "de" }],
  ["1712050", { NC: "ncW", TN: "ncW", SC: "scW", AL: "scW", MS: "scW" }],
  ["1732060", { GA: "gaW", AL: "gaW", MS: "gaW", SC: "sc" }],
  ["1763020", Object.assign({ "LA*": "louS", "EF*": "ef", "WF:FL": "wf", "WF:W": "wf", "YZ*": "wf", VT: "grants",
    VA: "va", WV: "va", NC: "nc", GA: "ga" }, all(LAKES.concat(BACK), "res")), { louE: null }],
  ["1774060", all(LAKES, "que"), { ctPA: ["PA~c"] }],
  ["1776070", { NH: "stNH", MA: "stMA", PLY: "stMA", ME: "stMA", RI: "stRI", CT: "stCT", NY: "stNY", NJ: "stNJ", PA: "stPA",
    DE: "stDE", MD: "stMD", VA: "stVAW", WV: "stVAW", KY: "stVAW", NC: "stNCW", TN: "stNCW", SC: "stSC", GA: "stGAW", AL: "stGAW", MS: "stGAW" },
    { ctPA: null, stctPA: ["PA~c"] }],
  ["1777010", { VT: "vt" }],
];
const polProps = (id, tags) => { const pol = POL[id], o = pol[3] || {};
  if (!pol) throw new Error("no polity " + id);
  return { PID: id, LABEL: pol[0], CATEGORY: pol[1], COUNTRY: pol[2], FX: o.fx || "", HOME: o.home || "", TAGS: (tags || []).join(",") }; };
const picks = (sel) => (f) => { const p = f.properties, i = sel.indexOf("~");
  return i < 0 ? p.K === sel : p.K === sel.slice(0, i) && p.B === sel.slice(i + 1); };
let tmpN = 0;
function dissolved(feats) {            // -> features, one per PID
  const raw = path.join(TMP, "raw" + (tmpN++) + ".geojson"), out = raw.replace("raw", "dis");
  fs.writeFileSync(raw, JSON.stringify({ type: "FeatureCollection", features: feats }));
  ms(["-i", raw, "-dissolve", "PID", "copy-fields=LABEL,CATEGORY,COUNTRY,FX,HOME,TAGS", "-o", out]);
  return readJ(out).features;
}
function overlays(spec) {              // {polity: [selectors]} -> features, in the order given
  let res = [];
  Object.keys(spec).forEach((id) => {
    const want = spec[id].map(picks);
    const fs_ = atoms.features.filter((f) => want.some((w) => w(f)));
    if (!fs_.length) throw new Error("overlay " + id + " is empty");
    res = res.concat(dissolved(fs_.map((f) => ({ type: "Feature", geometry: f.geometry, properties: polProps(id) }))));
  });
  return res;
}
const assign = {}, over = {};
atoms.features.forEach((f) => { assign[f.properties.K] = "none"; });
const polOf = (f) => { const p = f.properties; return (p.B && assign[p.K + "~" + p.B]) || assign[p.K]; };
COLONIAL.forEach(([key, patch, ov]) => {
  const ks = Object.keys(patch);
  ks.filter((k) => k.indexOf("~") < 0).forEach((k) => {
    if (!atomKeys[k]) throw new Error("no atom " + k);
    assign[k] = patch[k]; cutNames.forEach((n) => { delete assign[k + "~" + n]; });
  });
  ks.filter((k) => k.indexOf("~") >= 0).forEach((k) => { if (!atomKeys[k]) throw new Error("no atom " + k); assign[k] = patch[k]; });
  Object.keys(ov || {}).forEach((id) => { if (ov[id]) over[id] = ov[id]; else delete over[id]; });
  const base = dissolved(atoms.features.filter((f) => f.properties.K !== "VOID").map((f) =>
    ({ type: "Feature", geometry: f.geometry, properties: polProps(polOf(f)) })));
  snaps[key] = { type: "FeatureCollection", features: base.concat(overlays(over)) };
});
/* The states' claims northwest of the Ohio, over the "western lands" of the peace of 1783. */
const NW_PLAIN = LAKES.filter((k) => k !== "WR").map((k) => k + "~");
const NW_CT = Object.keys(strip("c", 1)).filter((k) => k !== "WR~c"), NW_MA = Object.keys(strip("m", 1));
snaps["1783090"].features = snaps["1783090"].features.concat(overlays({ claimVA: NW_PLAIN, claimCT: NW_CT, claimMA: NW_MA }));
snaps["1784030"].features = snaps["1784030"].features.concat(overlays({ claimCT: NW_CT, claimMA: NW_MA }));

/* ---------- 2b. dated overlays ----------
   Polities laid over the base map between two dates (from inclusive, to exclusive), whatever the
   source of the snapshots in between: rival claims, and states that declared themselves. Geometry is
   a lon/lat ring (clipped to the land) or a list of atom selectors. tags are the modern states whose
   highlight, when a section names them, goes round this polity instead of the one beneath. */
const OVERLAYS = [
];
fs.writeFileSync(path.join(TMP, "land-in.geojson"), JSON.stringify(fc(atoms.features.filter((f) => f.properties.K !== "VOID"))));
ms(["-i", path.join(TMP, "land-in.geojson"), "-dissolve", "-o", path.join(TMP, "land.geojson")]);
function clipped(feat) {
  const a = path.join(TMP, "ov" + (tmpN++) + ".geojson"), b = a.replace("ov", "ovc");
  fs.writeFileSync(a, JSON.stringify(fc([feat])));
  ms(["-i", a, "-clip", path.join(TMP, "land.geojson"), "-o", b]);
  return readJ(b).features.filter((f) => f.geometry);
}
const before = (key) => Object.keys(snaps).sort().filter((k) => k < key).pop();
OVERLAYS.forEach((o) => [o.from, o.to].forEach((key) => {       // make sure each range begins and ends on a snapshot
  if (snaps[key]) return;
  const prev = before(key); if (!prev) throw new Error("nothing before " + key);
  snaps[key] = fc(snaps[prev].features.slice());
}));
OVERLAYS.forEach((o) => {
  let feats;
  if (o.ring) { const r = o.ring.slice(); r.push(r[0]); feats = clipped(poly(r, polProps(o.pol, o.tags))); }
  else {
    const want = o.atoms.map(picks), got = atoms.features.filter((f) => want.some((w) => w(f)));
    feats = dissolved(got.map((f) => ({ type: "Feature", geometry: f.geometry, properties: polProps(o.pol, o.tags) })));
  }
  if (!feats.length) throw new Error("overlay " + o.pol + " is empty");
  Object.keys(snaps).forEach((k) => { if (k >= o.from && k < o.to) snaps[k] = fc(snaps[k].features.concat(feats)); });
});

/* ---------- 2c. fades ----------
   A fade is a straight line across the map with an opacity at each of several stops along it:
   either from a to b, or perpendicular to the line through two places ("through"), starting
   "back" map units on the near (southern) side of it and running "fwd" units beyond. */
const FADES = {
  w:  { a: [-83.6, 36.5], b: [-90.4, 36.3], stops: [[0, 1], [0.55, 0.4], [1, 0.03]] },     // charter claims, mountains to the Mississippi
  wn: { a: [-80.6, 40.6], b: [-91.0, 41.6], stops: [[0, 0.62], [0.55, 0.25], [1, 0.02]] }, // claims northwest of the Ohio
  e:  { a: [-90.4, 37.6], b: [-80.8, 38.6], stops: [[0, 0.85], [0.55, 0.32], [1, 0]] },    // the French claim east of the river
  lw: { a: [-91.0, 37.0], b: [-106.5, 39.0], stops: [[0, 1], [0.55, 0.41], [1, 0.05]] },   // Louisiana, river to Rockies
  /* New Spain and Mexico: San Antonio and Los Angeles equally, and weakly, held; nothing much beyond */
  n:  { through: [[-98.5, 29.42], [-118.24, 34.05]], back: 95, fwd: 130, stops: [[0, 1], [95 / 225, 0.38], [1, 0]] },
};
const refPts = [];
Object.keys(FADES).forEach((n) => (FADES[n].through || [FADES[n].a, FADES[n].b]).forEach((pt, i) => refPts.push([n + i, pt])));
fs.writeFileSync(path.join(TMP, "ref.geojson"), JSON.stringify(fc(refPts.map((r) =>
  ({ type: "Feature", properties: { N: r[0] }, geometry: { type: "Point", coordinates: r[1] } })))));

/* ---------- 3. one shared topology for everything, projected ---------- */
const keys = Object.keys(snaps).sort();
keys.forEach((k) => fs.writeFileSync(snapFile(k), JSON.stringify(snaps[k])));
const topoFile = path.join(TMP, "all.topojson");
ms(["-i"].concat(keys.map(snapFile), [path.join(TMP, "ref.geojson"), "combine-files", "-proj", "albersusa", "-o", topoFile, "format=topojson", "quantization=100000"]));
const topo = readJ(topoFile);

/* ---------- 4. classify, label, dedupe, emit ---------- */
const DISTRICT = { Virginia: "First", "North Carolina": "Second", "South Carolina": "Second", Georgia: "Third",
  Alabama: "Third", Florida: "Third", Mississippi: "Fourth", Arkansas: "Fourth", Texas: "Fifth", Louisiana: "Fifth" };
const FOREIGN = { Spain: "es", France: "fr", UK: "uk", Mexico: "mx", Russia: "ru", "Republic of Texas": "tx",
  "Kingdom of Hawaii": "hi", "Hawaiian Island": "hi", "Republic of Hawaii": "hi", "Vermont Republic": "vt",
  Netherlands: "nl", Sweden: "se" };
/* -> [label, kind]. Kinds: state terr unorg disp joint sec csa recon border colony none + FOREIGN values. */
const STATE_FADE = { Virginia: [1792060, "VA", " (with the district of Kentucky)"],
  "North Carolina": [1790050, "NC", " (with its western counties, the later Tennessee)"],
  Georgia: [1802040, "GA", " (claiming west to the Mississippi)"] };
const PURCHASE = /^(Louisiana Purchase|District of Louisiana|Louisiana Territory|Missouri Territory)$/;
/* -> [label, kind, fx, home] */
function classify(p, key) {
  const r = classify0(p, key), L = p.LABEL, K = +key;
  if (p.FX || p.HOME) return r.concat([p.FX || "", p.HOME || ""]);
  if (p.CATEGORY === "proposed") return r.concat(["v", ""]);
  if (p.CATEGORY === "state" && STATE_FADE[L] && K < STATE_FADE[L][0]) return [L + STATE_FADE[L][2], r[1], "w", STATE_FADE[L][1]];
  if (L === "Viceroyalty of New Spain") return [POL.ns[0], r[1], "n", "NM"];
  if (L === "Mexico" && K < 1848020) return ["Mexico (the northern frontier: claimed, thinly held)", r[1], "n", "AZ"];
  if (L === "Colony of Louisiana") return [p.COUNTRY === "France" ? "Louisiana (France, by retrocession; Spain still governing)" : POL.louS[0], r[1], "lw", "LA"];
  if (PURCHASE.test(L) && K < 1819030) return [r[0] + (/\(/.test(r[0]) ? "" : " (western limits undefined)"), r[1], "lw", L === "Louisiana Purchase" ? "LA" : "MO"];
  return r;
}
function classify0(p, key) {
  const L = p.LABEL, C = p.CATEGORY, K = +key;
  if (C === "colony") return [L, p.COUNTRY === "England" ? "colony" : FOREIGN[p.COUNTRY]];
  if (C === "proposed") return [L, "prop"];
  if (C === "none") return [L === "Unclaimed Territory" ?
    "Oregon Country (claimed by Spain, Britain, Russia and the United States)" : L, "none"];
  if (C === "other_country") return [L === "Hawaiian Island" ? "Hawaiian chiefdoms" : L, FOREIGN[p.COUNTRY] || "uk"];
  if (C === "seceded_state") {
    if (L === "Missouri" || L === "Kentucky") return [L + " (Union state; a rump convention votes secession)", "border"];
    if (p.COUNTRY === "Confederacy") return [L + " (Confederate States)", "csa"];
    if (K < 1865040) return [L + (K < 1861021 ? " (seceded; an independent republic)" : " (seceded)"), "sec"];
    if (K < 1867030 || L === "Tennessee") return [L + " (out of the Union; provisional government)", "recon"];
    return [L + " (" + DISTRICT[L] + " Military District)", "recon"];
  }
  if (C === "disputed") {
    if (/claimed by CSA/.test(L)) return [L.replace(/ \(.*/, "") + " (Union state; a rival government sits in the Confederate Congress)", "border"];
    if (L === "Arizona Territory (CSA)") return ["Confederate Arizona (New Mexico Territory south of the 34th parallel)", "disp"];
    if (L === "Neutral Strip") return ["Public Land Strip (No Man's Land)", "unorg"];
    return [L.replace(/^Disputed/, "Disputed"), "disp"];
  }
  if (C === "state") {
    if (L === "D.C.") return ["District of Columbia", "terr"];
    return [L, "state"];
  }
  /* territory */
  if (/^Oregon Country/.test(L)) return ["Oregon Country (joint occupation with Britain)", "joint"];
  if (L === "Eerie Triangle") return ["Erie Triangle (federal land, sold to Pennsylvania in 1792)", "unorg"];
  if (L === "Unclear status") return ["Western remnant of Kansas Territory (unorganized)", "unorg"];
  if (/^Western lands|^Territory northwest/.test(L)) return [L, "unorg"];
  if (/unorganized/i.test(L)) return [L === "Indian territory (Unorganized)" ? "Indian Territory" :
    /^Unorganized/.test(L) ? "Unorganized territory" : L.replace(/ \((Florida Purchase, )?unorganized territory\)/i, " (unorganized)"), "unorg"];
  if (L === "Louisiana Purchase") return ["Louisiana Purchase (not yet organized)", "unorg"];
  if (L === "District of Louisiana") return ["District of Louisiana (administered from Indiana Territory)", "unorg"];
  if (L === "Department of Alaska") return ["Department of Alaska (military and customs rule)", "unorg"];
  if (L === "Hawaii Territory") return K < 1900060 ? ["Hawaii (annexed; territorial government pending)", "unorg"] : ["Territory of Hawaii", "terr"];
  return [L.replace(/ territory$/, " Territory"), "terr"];
}

const bb = topo.bbox || (() => {                // projected bounds
  let b = [1e99, 1e99, -1e99, -1e99];
  keys.forEach((k) => topojson.feature(topo, topo.objects["s" + k]).features.forEach((f) => walk(f.geometry, (pt) => {
    b = [Math.min(b[0], pt[0]), Math.min(b[1], pt[1]), Math.max(b[2], pt[0]), Math.max(b[3], pt[1])]; })));
  return b;
})();
function walk(g, fn) { (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((poly) => poly.forEach((ring) => ring.forEach(fn))); }
const W = 1000, S = W / (bb[2] - bb[0]), H = Math.round((bb[3] - bb[1]) * S);
const px = (pt) => [Math.round((pt[0] - bb[0]) * S * 10) / 10, Math.round((bb[3] - pt[1]) * S * 10) / 10];

const shapes = [], shapeIx = {}, polities = [], polIx = {}, out = [];
function shapeOf(geom) {
  const polys = (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates).map((poly) => poly.map((ring) => ring.map(px)));
  const d = polys.map((poly) => poly.map((ring) => "M" + ring.slice(0, -1).map((p) => p[0] + " " + p[1]).join("L") + "Z").join("")).join("");
  if (d in shapeIx) return shapeIx[d];
  let best = null;                               // label anchor: pole of inaccessibility of the biggest part
  polys.forEach((poly) => { const c = polylabel(poly, 1); if (!best || c.distance > best.distance) best = c; });
  shapes.push([d, Math.round(best[0]), Math.round(best[1]), Math.round(best.distance)]);
  return (shapeIx[d] = shapes.length - 1);
}
keys.forEach((k) => {
  const feats = topojson.feature(topo, topo.objects["s" + k]).features.filter((f) => f.geometry);
  out.push([+k, feats.map((f) => {
    const [label, kind, fx, home] = classify(f.properties, k);
    const pk = label + "|" + kind;
    if (!(pk in polIx)) { polIx[pk] = polities.length; polities.push([label, kind]); }
    const o = [shapeOf(f.geometry), polIx[pk]], tags = f.properties.TAGS;
    if (fx || home || tags) o.push(fx || "", home || "");
    if (tags) o.push(tags.split(","));
    return o;
  })]);
});
const modern = {};
topojson.feature(topo, topo.objects.s1959080).features.forEach((f) => { modern[f.properties.STATE] = shapeOf(f.geometry); });

const ref = {};
topojson.feature(topo, topo.objects.ref).features.forEach((f) => { ref[f.properties.N] = px(f.geometry.coordinates); });
/* fades: [x1, y1, x2, y2, [[offset, opacity]...]] in map units */
const fx = {};
Object.keys(FADES).forEach((n) => {
  const F = FADES[n], p = ref[n + 0], q = ref[n + 1];
  if (!F.through) { fx[n] = p.concat(q, [F.stops]); return; }
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  let nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
  if (ny > 0) { nx = -nx; ny = -ny; }                           // the normal that points up the map
  const r1 = (v) => Math.round(v * 10) / 10;
  fx[n] = [r1(mx - nx * F.back), r1(my - ny * F.back), r1(mx + nx * F.fwd), r1(my + ny * F.fwd), F.stops];
});

fs.writeFileSync(OUT,
  "/* Generated by build/build-geo.js — do not edit by hand. Boundaries after Michael Porath's\n" +
  "   us-history-maps (github.com/poezn/us-history-maps); colonial-era maps assembled from the same shapes. */\n" +
  "var GEO = " + JSON.stringify({ w: W, h: H, shapes: shapes, polities: polities, snaps: out, modern: modern, fx: fx }) + ";\n");
console.log("snapshots", out.length, "shapes", shapes.length, "polities", polities.length, "viewBox", W, H,
  "bytes", fs.statSync(OUT).size);
fs.rmSync(TMP, { recursive: true, force: true });
