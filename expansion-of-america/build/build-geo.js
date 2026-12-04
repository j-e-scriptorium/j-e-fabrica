#!/usr/bin/env node
/* Builds ../geo.js — every political map the exhibit can show, as SVG paths.

   Source: the dated GeoJSON snapshots (1789–1959) from Michael Porath's "Manifest Destiny"
   project, https://github.com/poezn/us-history-maps (themselves drawn after Wikipedia's
   "Territorial evolution of the United States" maps). Those begin in March 1789; everything
   earlier is assembled here from the same shapes — see COLONIAL below.

   Usage:   npm install mapshaper topojson-client polylabel
            node build-geo.js /path/to/us-history-maps/GeoJSON
*/
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");
const { execFileSync } = require("child_process");
const topojson = require("topojson-client");
const polylabel = require("polylabel").default || require("polylabel");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: node build-geo.js <GeoJSON dir>"); process.exit(1); }
const OUT = path.join(__dirname, "..", "geo.js");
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
   drawn to their modern outlines, not their charter limits or their actual settled extent. */
const PLYMOUTH = { type: "FeatureCollection", features: [{ type: "Feature", properties: { PLY: 1 },
  geometry: { type: "Polygon", coordinates: [[[-71.39, 42.01], [-70.80, 42.27], [-69.70, 42.30], [-69.70, 41.45],
    [-70.40, 41.48], [-71.05, 41.40], [-71.39, 41.40], [-71.39, 42.01]]] } }] };
fs.writeFileSync(path.join(TMP, "ply.geojson"), JSON.stringify(PLYMOUTH));
ms(["-i", path.join(SRC, "1789030.geojson"), path.join(SRC, "1959080.geojson"), path.join(TMP, "ply.geojson"), "combine-files",
  "-rename-layers", "a,m,p",
  "-each", "A=LABEL, delete LABEL, delete CATEGORY, delete COUNTRY, delete STATE, delete ID", "target=a",
  "-each", "M=STATE, delete LABEL, delete CATEGORY, delete COUNTRY, delete STATE, delete ID", "target=m",
  "-union", "target=a,m,p", "name=atoms", "-o", path.join(TMP, "atoms.geojson")]);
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
  if (!p.M) return p.A && /New Brunswick/.test(p.A) ? "ME" : "VOID";
  return p.M;
}
atoms.features.forEach((f) => { f.properties.K = atomKey(f.properties); });

/* polity id -> [label, CATEGORY, COUNTRY]. CATEGORY "colony" is new here (the source has none). */
const POL = {
  none:   ["Native country (no colonial government)", "none", null],
  fla:    ["La Florida", "colony", "Spain"],
  ns:     ["Viceroyalty of New Spain", "colony", "Spain"],
  hi:     ["Hawaiian chiefdoms", "other_country", "Hawaiian Island"],
  va:     ["Virginia", "colony", "England"],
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
  lou:    ["Louisiana (New France)", "colony", "France"],
  ill:    ["New France: the Illinois country and the upper lakes", "colony", "France"],
  dom:    ["Dominion of New England", "colony", "England"],
  de:     ["Delaware (the Lower Counties)", "colony", "England"],
  nc:     ["North Carolina", "colony", "England"],
  sc:     ["South Carolina", "colony", "England"],
  ga:     ["Georgia", "colony", "England"],
  louS:   ["Louisiana (Spain)", "colony", "Spain"],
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

const LAKES = ["OH", "IN", "IL", "MI", "WI", "MN"], BACK = ["KY", "TN", "AL", "MS"];
const all = (keys, pol) => { const o = {}; keys.forEach((k) => { o[k] = pol; }); return o; };
/* Cumulative patches: each snapshot is the previous one with these atoms reassigned. */
const COLONIAL = [
  ["1565090", { "EF*": "fla", "WF:FL": "fla", "WF:W": "fla", "NS*": "ns", "HI*": "hi" }],
  ["1607050", { VA: "va", WV: "va" }],
  ["1620110", { PLY: "ply" }],
  ["1624050", { NY: "nnl", NJ: "nnl", DE: "nnl" }],
  ["1630060", { MA: "mass", NH: "nh", ME: "maine" }],
  ["1634030", { MD: "md" }],
  ["1636060", { RI: "ri", CT: "ct" }],
  ["1638030", { DE: "nsw" }],
  ["1655090", { DE: "nnl" }],
  ["1663030", { NC: "car", SC: "car", GA: "cardis" }],
  ["1664090", { NY: "ny", VT: "ny", DE: "ny", NJ: "nj", ME: "mass" }],
  ["1670050", { "RL*": "rl", "RD*": "rl" }],
  ["1681030", { PA: "pa" }],
  ["1682040", Object.assign({ "LA*": "lou" }, all(LAKES, "ill"))],
  ["1682080", { DE: "lower" }],
  ["1688040", all(["ME", "NH", "MA", "PLY", "RI", "CT", "NY", "VT", "NJ"], "dom")],
  ["1689040", { ME: "mass", NH: "nh", MA: "mass", PLY: "ply", RI: "ri", CT: "ct", NY: "ny", VT: "ny", NJ: "nj" }],
  ["1691100", { PLY: "mass" }],
  ["1699040", { "WF:W": "lou", "YZ*": "lou", AL: "lou", MS: "lou" }],
  ["1704110", { DE: "de" }],
  ["1712050", { NC: "nc", SC: "sc" }],
  ["1732060", { GA: "ga" }],
  ["1763020", Object.assign({ "LA*": "louS", "EF*": "ef", "WF:FL": "wf", "WF:W": "wf", "YZ*": "wf", VT: "grants" },
    all(LAKES.concat(BACK), "res"))],
  ["1774060", all(LAKES, "que")],
  ["1776070", { NH: "stNH", MA: "stMA", PLY: "stMA", ME: "stMA", RI: "stRI", CT: "stCT", NY: "stNY", NJ: "stNJ", PA: "stPA",
    DE: "stDE", MD: "stMD", VA: "stVA", WV: "stVA", KY: "stVA", NC: "stNC", TN: "stNC", SC: "stSC", GA: "stGA" }],
  ["1777010", { VT: "vt" }],
];
const assign = {};
atoms.features.forEach((f) => { assign[f.properties.K] = "none"; });
COLONIAL.forEach(([key, patch]) => {
  Object.keys(patch).forEach((k) => { if (!(k in assign)) throw new Error("no atom " + k); assign[k] = patch[k]; });
  const fc = { type: "FeatureCollection", features: atoms.features.filter((f) => f.properties.K !== "VOID").map((f) => {
    const id = assign[f.properties.K], pol = POL[id];
    return { type: "Feature", geometry: f.geometry, properties: { PID: id, LABEL: pol[0], CATEGORY: pol[1], COUNTRY: pol[2] } };
  }) };
  const raw = path.join(TMP, "raw" + key + ".geojson");
  fs.writeFileSync(raw, JSON.stringify(fc));
  ms(["-i", raw, "-dissolve", "PID", "copy-fields=LABEL,CATEGORY,COUNTRY", "-o", snapFile(key)]);
  snaps[key] = readJ(snapFile(key));
});

/* ---------- 3. one shared topology for everything, projected ---------- */
const keys = Object.keys(snaps).sort();
keys.forEach((k) => fs.writeFileSync(snapFile(k), JSON.stringify(snaps[k])));
const topoFile = path.join(TMP, "all.topojson");
ms(["-i"].concat(keys.map(snapFile), ["combine-files", "-proj", "albersusa", "-o", topoFile, "format=topojson", "quantization=100000"]));
const topo = readJ(topoFile);

/* ---------- 4. classify, label, dedupe, emit ---------- */
const DISTRICT = { Virginia: "First", "North Carolina": "Second", "South Carolina": "Second", Georgia: "Third",
  Alabama: "Third", Florida: "Third", Mississippi: "Fourth", Arkansas: "Fourth", Texas: "Fifth", Louisiana: "Fifth" };
const FOREIGN = { Spain: "es", France: "fr", UK: "uk", Mexico: "mx", Russia: "ru", "Republic of Texas": "tx",
  "Kingdom of Hawaii": "hi", "Hawaiian Island": "hi", "Republic of Hawaii": "hi", "Vermont Republic": "vt",
  Netherlands: "nl", Sweden: "se" };
/* -> [label, kind]. Kinds: state terr unorg disp joint sec csa recon border colony none + FOREIGN values. */
function classify(p, key) {
  const L = p.LABEL, C = p.CATEGORY, K = +key;
  if (C === "colony") return [L, p.COUNTRY === "England" ? "colony" : FOREIGN[p.COUNTRY]];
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
    const [label, kind] = classify(f.properties, k);
    const pk = label + "|" + kind;
    if (!(pk in polIx)) { polIx[pk] = polities.length; polities.push([label, kind]); }
    return [shapeOf(f.geometry), polIx[pk]];
  })]);
});
const modern = {};
topojson.feature(topo, topo.objects.s1959080).features.forEach((f) => { modern[f.properties.STATE] = shapeOf(f.geometry); });

fs.writeFileSync(OUT,
  "/* Generated by build/build-geo.js — do not edit by hand. Boundaries after Michael Porath's\n" +
  "   us-history-maps (github.com/poezn/us-history-maps); colonial-era maps assembled from the same shapes. */\n" +
  "var GEO = " + JSON.stringify({ w: W, h: H, shapes: shapes, polities: polities, snaps: out, modern: modern }) + ";\n");
console.log("snapshots", out.length, "shapes", shapes.length, "polities", polities.length, "viewBox", W, H,
  "bytes", fs.statSync(OUT).size);
fs.rmSync(TMP, { recursive: true, force: true });
