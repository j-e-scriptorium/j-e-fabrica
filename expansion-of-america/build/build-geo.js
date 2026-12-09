#!/usr/bin/env node
/* Builds ../geo.js — every political map the exhibit can show, as SVG paths.

   Source: the dated GeoJSON snapshots (1789–1959) from Michael Porath's "Manifest Destiny"
   project, https://github.com/poezn/us-history-maps (themselves drawn after Wikipedia's
   "Territorial evolution of the United States" maps). Those begin in March 1789; everything
   earlier is assembled here from the same shapes — see COLONIAL below.

   Usage:   npm install mapshaper topojson-client polylabel world-atlas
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
const ensure = (key) => { if (!snaps[key]) derive(Object.keys(snaps).sort().filter((k) => k < key).pop(), key, () => null); };
ensure("1810120");                     // the United States occupies Baton Rouge
ensure("1813040");                     // and Mobile
ensure("1862080");                     // the Confederates leave Mesilla
const WEST = "Unorganized territory";
derive("1789030", "1783090", (p) => p.LABEL === WEST ?
  { LABEL: "Western lands (claimed by Virginia, Connecticut and Massachusetts; New York's claim ceded 1782)" } : null);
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
const box = (w, s_, e, n) => [[w, s_], [e, s_], [e, n], [w, n], [w, s_]];
const CUTS = {
  dv: [[-75.79, 39.72], [-75.42, 39.80], [-75.13, 39.92], [-74.98, 40.07], [-74.75, 40.20], [-74.85, 40.33], [-75.25, 40.26],
    [-75.65, 40.10], [-75.79, 39.88], [-75.79, 39.72]],   // the west bank of the Delaware: Swedish, Dutch, then the Duke's, before Penn
  ke: box(-69.8, 43.0, -66.5, 47.6),               // Maine east of the Kennebec
  wj: [[-74.33, 39.53], [-74.95, 41.10], [-75.6, 41.1], [-75.7, 38.8], [-74.6, 38.8], [-74.33, 39.53]],   // West Jersey, by the deed of 1676
  wy: band(41.0, 42.0, -74.6, -76.6),              // the Wyoming Valley end of Connecticut's strip, where it organized Westmoreland
  c: band(41.0, 42.0, -74.6, -92.0),               // Connecticut's charter strip
  m: band(42.0, 43.72, -82.5, -92.0),              // Massachusetts's
  alt: [[-80.5, 31.30], [-81.43, 31.37], [-81.9, 31.6], [-82.35, 31.78], [-82.6, 31.93], [-85.3, 31.93], [-85.3, 30.3],
    [-80.5, 30.3], [-80.5, 31.30]],                // Georgia south of the Altamaha, outside the charter of 1732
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
   fx is how a claim that outran any authority is drawn: "v0"–"v6" Virginia westward from the James, "c1"–"c3" and
   "n5", "n6" the Carolinas and Tennessee north-westward from the coast, "g2"–"g4" Georgia westward from Savannah,
   each by what was settled at the date; "wn0", "wn" the charter claims northwest of the Ohio; "e" fades
   eastward from the Mississippi; "l0"–"l4" Louisiana, away from New Orleans and later St. Louis; "n0"–"n2" north-eastward
   from Sonora; and so on (see FADES); "h" is hatching, for a claim laid over another colony's settled ground.
   home is the modern state whose centre carries the label, where the fill is solid; "-" is no label; "." labels the shape at its own centre.
   CATEGORY "proposed" is a polity that declared itself and was never recognized; fx "v" draws it with
   a wavering edge, its limits being its own say-so. fx "s" is a plain overlay: a pocket of real
   government inside a faded claim, or a zone laid over two polities. */
const POL = {
  none:   ["Native country (no colonial government)", "none", null],
  fla:    ["La Florida (Spain: claimed up the whole coast; held at St. Augustine and Santa Elena)", "colony", "Spain", { fx: "f0", home: "FL" }],
  flaM:   ["La Florida (Spain: claimed up the whole coast; held at St. Augustine and the missions of Guale, Timucua and Apalachee)", "colony", "Spain", { fx: "fM", home: "FL" }],
  fla2:   ["La Florida (Spain: claimed to the Carolinas; held at St. Augustine, San Marcos and Pensacola, the missions destroyed 1702–06)", "colony", "Spain", { fx: "f2", home: "FL" }],
  vaS:    ["Virginia's charter (to 34°N; settlers on Albemarle Sound from the 1650s)", "colony", "England", { fx: "vs", home: "-" }],
  ns0:    ["Viceroyalty of New Spain (claimed; no settlement yet north of the Nueva Vizcaya mines)", "colony", "Spain", { fx: "n0", home: "NM" }],
  ns1:    ["Viceroyalty of New Spain (the northern frontier: claimed, thinly held)", "colony", "Spain", { fx: "n1", home: "NM" }],
  ns:     ["Viceroyalty of New Spain (the northern frontier: claimed, thinly held)", "colony", "Spain", { fx: "n2", home: "NM" }],
  nmS:    ["Santa Fe de Nuevo México: the Rio Grande settlements (Spanish government)", "colony", "Spain", { fx: "s" }],
  nmM:    ["New Mexico: the Rio Grande settlements (Mexican government)", "other_country", "Mexico", { fx: "s" }],
  ak0:    ["Russian America (fur hunters in the Aleutians; no settlement until 1784)", "other_country", "Russia", { fx: "ak0", home: "AK" }],
  txClaimM: ["Claimed by Texas, held by Mexico (the Nueces strip; New Mexico east of the Rio Grande)", "other_country", "Mexico", { fx: "h" }],
  txClaimU: ["Claimed by Texas; governed from Santa Fe by the U.S. Army (surrendered 1850)", "territory", "US", { fx: "h" }],
  neutral: ["Neutral Ground (1806: between the Sabine and the Arroyo Hondo, policed by neither)", "disputed", null, { fx: "s" }],
  orProv: ["Provisional Government of Oregon (settlers at Oregon City, 1843–49)", "territory", "US", { fx: "s" }],
  deseret: ["State of Deseret (Mormon provisional government, 1849–51; never recognized)", "proposed", null],
  rioGrande: ["Republic of the Rio Grande (1840; capital Laredo; claimed also by Texas and Mexico)", "proposed", null],
  fredonia: ["Republic of Fredonia (Edwards's colony at Nacogdoches, 1826–27)", "proposed", null],
  gutMagee: ["Republic of Texas (Gutiérrez–Magee, April–August 1813)", "proposed", null],
  bearFlag: ["California Republic (Bear Flag; Sonoma, 14 June–9 July 1846)", "proposed", null],
  pico:   ["Territory of Colorado (Pico Act, 1859: southern California votes to separate; Congress never acts)", "proposed", null],
  jeffTerr: ["Jefferson Territory (miners' provisional government at Denver, 1859–61; never recognized)", "proposed", null],
  sequoyah: ["Proposed State of Sequoyah (Indian Territory's constitution, 1905; refused by Congress)", "proposed", null],
  absaroka: ["Absaroka (proposed state, Sheridan, 1939; never petitioned Congress)", "proposed", null],
  jefferson: ["State of Jefferson (proclaimed at Yreka, 27 Nov. 1941; abandoned after Pearl Harbor)", "proposed", null],
  hi:     ["Hawaiian chiefdoms", "other_country", "Hawaiian Island"],
  va:     ["Virginia (to the Proclamation line on the Alleghenies; Indian country beyond)", "colony", "England", { fx: "v3", home: "VA" }],
  va2:    ["Virginia (settlers beyond the Alleghenies on the Greenbrier, the Monongahela and the Holston)", "colony", "England", { fx: "v4", home: "VA" }],
  vaW:    ["Virginia (charter of 1609: from sea to sea, west and northwest; settled in the Tidewater)", "colony", "England", { fx: "v0", home: "VA" }],
  vaW1:   ["Virginia (charter of 1609: from sea to sea; settled through the Piedmont to the Blue Ridge)", "colony", "England", { fx: "v1", home: "VA" }],
  vaW2:   ["Virginia (charter of 1609: from sea to sea; settled into the Shenandoah Valley)", "colony", "England", { fx: "v2", home: "VA" }],
  vaNW:   ["Virginia's charter claim northwest of the Ohio", "colony", "England", { fx: "wn0", home: "-" }],
  nwMA:   ["Massachusetts Bay's charter claim (from sea to sea)", "colony", "England", { fx: "wn0", home: "-" }],
  nwCT:   ["Connecticut's charter claim (from sea to sea)", "colony", "England", { fx: "wn0", home: "-" }],
  carW0:  ["Carolina (charter: from sea to sea; settled only on Albemarle Sound until Charles Town, 1670)", "colony", "England", { fx: "c0", home: "NC" }],
  carW:   ["Carolina (charter: from sea to sea; settled on Albemarle Sound, the Pamlico and around Charles Town)", "colony", "England", { fx: "c1", home: "NC" }],
  ncW:    ["North Carolina (claiming west to the Mississippi; settled on the sounds)", "colony", "England", { fx: "c1", home: "NC" }],
  ncW2:   ["North Carolina (claiming west to the Mississippi; settled into the Piedmont)", "colony", "England", { fx: "c2", home: "NC" }],
  scW:    ["South Carolina (claiming west to the Mississippi; settled on the coast)", "colony", "England", { fx: "c1", home: "SC" }],
  scC:    ["South Carolina (the coast settled; the back country from the 1730s)", "colony", "England", { fx: "c2", home: "SC" }],
  gaW:    ["Georgia (charter of 1732: Savannah to Altamaha, and west from their heads to the South Seas; held from Savannah to Augusta)", "colony", "England", { fx: "g2", home: "GA" }],
  debat:  ["The debatable land, south of the Altamaha (claimed by Spain and Britain; Georgia's forts from 1736)", "disputed", null],
  wfS:    ["West Florida (taken by Spain from Britain, 1779–81: held at Pensacola, Mobile and Baton Rouge)", "other_country", "Spain", { fx: "fs2", home: "." }],
  spN:    ["Claimed by Spain to the Tennessee River (conquest of 1779–81; Creek, Choctaw and Chickasaw treaties)", "other_country", "Spain", { fx: "h" }],
  natchez: ["Natchez district (ceded to the U.S. 1795; Spanish garrisons stay until March 1798)", "other_country", "Spain", { fx: "h" }],
  efRep:  ["Republic of East Florida (“Patriots”, with U.S. troops, 1812–13; Spain holds St. Augustine)", "proposed", null],
  louE:   ["New France: the lakes, the Illinois country and the Ohio valley (claimed east of the Mississippi; held at Detroit, Vincennes and a few posts on the lakes)", "colony", "France", { fx: "e" }],
  ctPA:   ["Connecticut's charter strip across Pennsylvania (settled from 1769; claimed by both)", "colony", "England", { fx: "h" }],
  stctPA: ["Westmoreland County, Connecticut (also claimed by Pennsylvania)", "state", "US", { fx: "h" }],
  stVAW:  ["Virginia (with Kentucky County: stations at Harrodsburg, Boonesborough and Logan's; claiming the West)", "state", "US", { fx: "v5", home: "VA" }],
  stVAW2: ["Virginia (with Kentucky: settled in the Bluegrass and at Louisville; the west Chickasaw country)", "state", "US", { fx: "v6", home: "VA" }],
  stGAW:  ["Georgia (claiming west to the Mississippi; settled to the Oconee)", "state", "US", { fx: "g4", home: "GA" }],
  stNCW:  ["North Carolina (with its western counties: the Watauga and the Holston; claiming to the Mississippi)", "state", "US", { fx: "n5", home: "NC" }],
  kyV1:   ["Kentucky County: the stations at Harrodsburg, Boonesborough and Logan's (Virginia)", "state", "US", { fx: "k1" }],
  kyV2:   ["The district of Kentucky: the Bluegrass and the Falls of the Ohio (Virginia)", "state", "US", { fx: "k2" }],
  cumNC:  ["The Cumberland settlements around Nashville (North Carolina)", "state", "US", { fx: "t1" }],
  cumSW:  ["The Cumberland settlements around Nashville (Southwest Territory)", "territory", "US", { fx: "t2" }],
  stNCW2: ["North Carolina (with its western counties: the Holston and the Cumberland; claiming to the Mississippi)", "state", "US", { fx: "n6", home: "NC" }],
  claimVA: ["Virginia's claim northwest of the Ohio (Illinois County, 1778; ceded to Congress, 1784)", "state", "US", { fx: "wn" }],
  britPosts: ["Detroit and Michilimackinac, still garrisoned by Britain (until 1796)", "other_country", "UK", { fx: "h" }],
  nyVT:   ["Claimed by New York (royal order of 1764; renounced 1790)", "state", "US", { fx: "h" }],
  transylvania: ["Transylvania (Henderson's purchase from the Cherokee; unrecognized, 1775–76)", "proposed", null],
  westsylvania: ["Westsylvania (proposed fourteenth state, petitioned 1776; claimed by Pennsylvania and Virginia)", "proposed", null],
  franklin: ["State of Franklin (seceded from North Carolina, unrecognized; 1784–88)", "proposed", null],
  indianStream: ["Republic of Indian Stream (claimed by New Hampshire and Lower Canada; 1832–35)", "proposed", null],
  claimCT: ["Connecticut's claim (ceded 1786, the Western Reserve kept back)", "state", "US", { fx: "wn" }],
  claimMA: ["Massachusetts's claim (ceded 1785)", "state", "US", { fx: "wn" }],
  ply:    ["Plymouth Colony", "colony", "England"],
  nnl:    ["New Netherland (a claim from the Delaware to the Connecticut; held on the Hudson)", "colony", "Netherlands", { fx: "nyn", home: "NY" }],
  mass:   ["Massachusetts Bay", "colony", "England", { fx: "ne", home: "MA" }],
  nhN:    ["New Hampshire", "colony", "England", { fx: "ne", home: "NH" }],
  nh:     ["New Hampshire", "colony", "England"],
  maine:  ["Province of Maine (Gorges's grant, Piscataqua to Kennebec)", "colony", "England", { fx: "ne", home: "ME" }],
  cornwall: ["New York (Cornwall County: the Duke's Sagadahoc, east of the Kennebec)", "colony", "England", { fx: "ne", home: "-" }],
  acadia: ["Acadia (New France), claimed west to the Kennebec", "colony", "France", { fx: "h" }],
  nyDel:  ["The Delaware settlements (ruled from New York by conquest; outside the Duke's patent)", "colony", "England"],
  nyB:    ["New York (west of the 1768 line: Iroquois country, claimed)", "colony", "England", { fx: "nyw", home: "NY" }],
  ej:     ["East Jersey (proprietors)", "colony", "England"],
  wj:     ["West Jersey (Quaker proprietors)", "colony", "England"],
  paA:    ["Pennsylvania (settled on the Delaware; the rest unpurchased)", "colony", "England", { fx: "pa", home: "PA" }],
  paB:    ["Pennsylvania (settled to the Susquehanna and beyond; the west unpurchased)", "colony", "England", { fx: "pb", home: "PA" }],
  paC:    ["Pennsylvania (the northwest unpurchased until 1784)", "colony", "England", { fx: "pc", home: "PA" }],
  vaForksC: ["Claimed also by Virginia (the Forks of the Ohio)", "colony", "England", { fx: "h" }],
  vaForksS: ["Claimed also by Virginia (the Forks of the Ohio; Yohogania County, 1776–80)", "state", "US", { fx: "h" }],
  mdClaim: ["Claimed also by Maryland (its charter ran to the 40th parallel)", "colony", "England", { fx: "h" }],
  maNYc:  ["Massachusetts Bay's charter claim (from sea to sea)", "colony", "England", { fx: "h" }],
  maNYs:  ["Claimed also by Massachusetts (settled at Hartford, 1786)", "state", "US", { fx: "h" }],
  nlCT:   ["Claimed by New Netherland (Fort Huys de Hoop, at Hartford, 1633)", "colony", "Netherlands", { fx: "h" }],
  md:     ["Maryland (settled on the Chesapeake)", "colony", "England", { fx: "m0", home: "MD" }],
  md1:    ["Maryland (settled to the Monocacy and the Conococheague)", "colony", "England", { fx: "m1", home: "MD" }],
  md2:    ["Maryland", "colony", "England"],
  ri:     ["Rhode Island and Providence Plantations", "colony", "England"],
  ct:     ["Connecticut", "colony", "England"],
  nsw:    ["New Sweden", "colony", "Sweden"],
  car:    ["Carolina", "colony", "England"],
  cardis: ["Debatable land (granted to Carolina; Spanish missions on the coast until c. 1684)", "disputed", null],
  ny:     ["New York (the Duke's patent: held on the Hudson and the Mohawk)", "colony", "England", { fx: "nyn", home: "NY" }],
  nj:     ["New Jersey", "colony", "England"],
  rl:     ["Rupert's Land (Hudson's Bay Company)", "other_country", "UK"],
  pa:     ["Pennsylvania", "colony", "England"],
  lower:  ["The Lower Counties on Delaware (under Pennsylvania)", "colony", "England"],
  lou0:   ["Louisiana (New France: claimed by La Salle, 1682, to the sources of the Mississippi's western waters; no colony yet)", "colony", "France", { fx: "l0", home: "LA" }],
  lou1:   ["Louisiana (New France: claimed to the sources of the Mississippi's western waters; held on the Gulf at Biloxi and Mobile)", "colony", "France", { fx: "l1", home: "LA" }],
  lou:    ["Louisiana (New France: claimed to the sources of the Mississippi's western waters; held on the lower river and at a few posts)", "colony", "France", { fx: "l2", home: "LA" }],
  louIl:  ["The Illinois country: Kaskaskia, Cahokia, Fort de Chartres, Ste. Genevieve (French government)", "colony", "France", { fx: "s" }],
  louUp:  ["Upper Louisiana: St. Louis, Ste. Genevieve, St. Charles (Spanish government, from 1770)", "colony", "Spain", { fx: "s" }],
  louE0:  ["New France: the lakes, the Illinois country and the Ohio valley (claimed east of the Mississippi; a few missions and posts)", "colony", "France", { fx: "e0" }],
  dom:    ["Dominion of New England", "colony", "England", { fx: "ne", home: "NY" }],
  de:     ["Delaware (the Lower Counties)", "colony", "England"],
  nc:     ["North Carolina (settled to the Blue Ridge; Cherokee country beyond)", "colony", "England", { fx: "c3", home: "NC" }],
  sc:     ["South Carolina (settled to the Cherokee line)", "colony", "England", { fx: "c3", home: "SC" }],
  ga:     ["Georgia (held from Savannah to Augusta and the Ogeechee; Creek country beyond)", "colony", "England", { fx: "g3", home: "GA" }],
  louS:   ["Louisiana (Spain: claimed to the Rockies; held on the lower river, at a few posts, and at St. Louis)", "colony", "Spain", { fx: "l3", home: "LA" }],
  ef:     ["East Florida (Britain: the peninsula; held at St. Augustine, on the St. Johns and at New Smyrna)", "other_country", "UK", { fx: "fb", home: "FL" }],
  wf:     ["West Florida (Britain: to 32°28′N; held at Pensacola, Mobile and on the Mississippi)", "other_country", "UK", { fx: "fb", home: "." }],
  res:    ["Indian Reserve (British Crown; closed to settlement)", "other_country", "UK"],
  grants: ["New Hampshire Grants (New York's by royal order, 1764; resisted by the settlers)", "disputed", null],
  que:    ["Province of Quebec (by the act of 1774: held at Detroit and Michilimackinac, nominal on the Wabash and Illinois)", "other_country", "UK", { fx: "qs", home: "MI" }],
  ak:     ["Russian America", "other_country", "Russia"],
  vt:     ["Vermont Republic", "other_country", "Vermont Republic"],
};
["NH", "MA", "RI", "CT", "NY", "NJ", "PA", "DE", "MD", "VA", "NC", "SC", "GA"].forEach((s) => {
  const names = { NH: "New Hampshire", MA: "Massachusetts", RI: "Rhode Island", CT: "Connecticut", NY: "New York",
    NJ: "New Jersey", PA: "Pennsylvania", DE: "Delaware", MD: "Maryland", VA: "Virginia", NC: "North Carolina",
    SC: "South Carolina", GA: "Georgia" };
  POL["st" + s] = [names[s], "state", "US"];
  if (s === "NY") POL.stNY = ["New York (west of the 1768 line: Iroquois country, claimed)", "state", "US", { fx: "nyw", home: "NY" }];
  if (s === "PA") POL.stPA = ["Pennsylvania (the northwest unpurchased until 1784)", "state", "US", { fx: "pc", home: "PA" }];
  if (s === "MA") POL.stMA = ["Massachusetts (with the District of Maine)", "state", "US", { fx: "ne", home: "MA" }];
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
  ["1565090", { "EF*": "fla", "WF:FL": "fla", "WF:W": "fla", "YZ*": "fla", GA: "fla", SC: "fla", AL: "fla", MS: "fla", "NS*": "ns0", "HI*": "hi" }],
  ["1587070", all(["EF*", "WF:FL", "WF:W", "YZ*", "GA", "SC", "AL", "MS"], "flaM")],   // Santa Elena given up; the missions begin
  ["1598070", { "NS*": "ns1" }],                     // Oñate on the Rio Grande
  ["1607050", Object.assign({ VA: "vaW", WV: "vaW", KY: "vaW", NC: "vaS" }, all(LAKES, "vaNW"))],
  ["1620110", { PLY: "ply" }],
  ["1624050", { NY: "nnl", NJ: "nnl", DE: "nnl", "PA~dv": "nnl" }],
  ["1630060", Object.assign({ MA: "mass", NH: "nhN", ME: "maine", "ME~ke": "none" }, strip("m", "nwMA"))],
  ["1634030", { MD: "md" }],                         // Maryland, to the Chesapeake's fall line
  ["1636060", { RI: "ri", CT: "ct" }],
  ["1638030", { DE: "nsw", "PA~dv": "nsw" }],
  ["1641100", { NH: "mass" }],                       // the Piscataqua towns submit to the Bay
  ["1655090", { DE: "nnl", "PA~dv": "nnl" }],
  ["1662040", Object.assign({ "PA~c": "nwCT", "PA~wy": "nwCT" }, strip("c", "nwCT"))],   // Connecticut's charter
  ["1663030", { NC: "carW0", SC: "carW0", TN: "carW0", AL: "carW0", MS: "carW0", GA: "cardis", "YZ*": "cardis" }],
  ["1664090", { NY: "ny", VT: "ny", DE: "nyDel", "PA~dv": "nyDel", NJ: "nj", ME: "mass", "ME~ke": "cornwall" }],
  ["1670050", { "RL*": "rl", "RD*": "rl", NC: "carW", SC: "carW", TN: "carW", AL: "carW", MS: "carW" }],   // and Charles Town
  ["1676070", { NJ: "ej", "NJ~wj": "wj" }],
  ["1680010", { NH: "nhN" }],                        // a royal province
  ["1681030", { PA: "paA" }],
  ["1682040", { "LA*": "lou0" }, { louE0: LAKES.concat(["KY", "TN"]) }],
  ["1682080", { DE: "lower" }],
  ["1688040", all(["ME", "NH", "MA", "PLY", "RI", "CT", "NY", "VT", "NJ"], "dom")],
  ["1689040", { ME: "mass", "ME~ke": "none", NH: "nhN", MA: "mass", PLY: "ply", RI: "ri", CT: "ct", NY: "ny", VT: "ny", NJ: "ej", "NJ~wj": "wj" }],
  ["1691100", { PLY: "mass", ME: "mass" }],
  ["1699040", { "LA*": "lou1", "WF:W": "lou1", "YZ*": "lou1" }, { louE0: LAKES.concat(BACK) }],
  ["1700010", { VA: "vaW1", WV: "vaW1", KY: "vaW1" }],   // the Piedmont: Germanna, 1714; the Piedmont counties of the 1720s
  ["1702030", { NJ: "nj" }],
  ["1704110", { DE: "de", "EF*": "fla2", "WF:FL": "fla2" }],
  ["1712050", { NC: "ncW", TN: "ncW", SC: "scW", AL: "scW", MS: "scW" }],
  ["1718050", { "NS*": "ns", "LA*": "lou", "WF:W": "lou", "YZ*": "lou" },          // San Antonio; New Orleans
    { louE0: null, louE: LAKES.concat(BACK) }],
  ["1730010", { MD: "md1" }],                        // Maryland's back country: the Monocacy, Frederick County 1748
  ["1732060", { GA: "gaW", "GA~alt": "debat", AL: "gaW", MS: "gaW", SC: "scC", NC: "ncW2", TN: "ncW2", PA: "paB" }],
  ["1738010", { VA: "vaW2", WV: "vaW2", KY: "vaW2" }],   // Augusta County: the Valley
  ["1745010", { "AK*": "ak0" }],
  ["1754070", {}, { ctPA: ["PA~wy"] }],              // the Susquehannah Company buys the Wyoming lands
  ["1763020", Object.assign({ "LA*": "louS", "EF*": "ef", "WF:FL": "wf", "WF:W": "wf", "YZ*": "wf", VT: "grants",
    VA: "va", WV: "va", NC: "nc", SC: "sc", GA: "ga", NY: "nyB", NH: "nh", MD: "md2" }, all(LAKES.concat(BACK), "res")), { louE: null }],
  ["1768110", { PA: "paC" }],                        // the Fort Stanwix purchase line
  ["1769010", { VA: "va2", WV: "va2" }],             // settlers over the Alleghenies: the Greenbrier, the Monongahela, the Holston
  ["1774060", all(LAKES, "que")],
  ["1776070", { NH: "stNH", MA: "stMA", PLY: "stMA", ME: "stMA", RI: "stRI", CT: "stCT", NY: "stNY", NJ: "stNJ", PA: "stPA",
    DE: "stDE", MD: "stMD", VA: "stVAW", WV: "stVAW", KY: "stVAW", NC: "stNCW", TN: "stNCW", SC: "stSC", GA: "stGAW", AL: "stGAW", MS: "stGAW" },
    { ctPA: null, stctPA: ["PA~wy"] }],
  ["1777010", { VT: "vt" }],
  ["1780030", { "WF:W": "wfS", "YZ*": "wfS" }],      // Gálvez takes Baton Rouge, Natchez and Mobile
  ["1780110", { VA: "stVAW2", WV: "stVAW2", KY: "stVAW2", NC: "stNCW2", TN: "stNCW2" }],   // Kentucky's three counties; Nashville
  ["1781050", { "WF:FL": "wfS" }],                   // and Pensacola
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
COLONIAL.forEach((c, i) => { if (i && c[0] <= COLONIAL[i - 1][0]) throw new Error("COLONIAL out of order at " + c[0]); });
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

/* ---------- 2b. dated overlays ----------
   Polities laid over the base map between two dates (from inclusive, to exclusive), whatever the
   source of the snapshots in between: rival claims, and states that declared themselves. Geometry is
   a lon/lat ring (clipped to the land) or a list of atom selectors. tags are the modern states whose
   highlight, when a section names them, goes round this polity instead of the one beneath. */
const RIO_GRANDE = [[-105.55, 36.55], [-105.35, 36.3], [-105.6, 35.95], [-105.6, 35.45], [-106.05, 35.05], [-106.5, 34.55], [-106.75, 34.0], [-106.95, 33.95], [-106.95, 34.5], [-106.85, 35.0], [-106.9, 35.6], [-106.6, 36.1], [-106.45, 36.35], [-106.05, 36.45], [-105.75, 36.6]];
const TX_DISPUTED = ["1836030", "Disputed between Mexico and Texas"];
const OVERLAYS = [
  { pol: "nmS", from: "1598070", to: "1680080", tags: ["NM"], ring: RIO_GRANDE },
  { pol: "nmS", from: "1692090", to: "1821091", tags: ["NM"], ring: RIO_GRANDE },    // absent while the Pueblos held it
  { pol: "nmM", from: "1821091", to: "1846090", tags: ["NM"], ring: RIO_GRANDE },
  /* the Illinois country: the American Bottom, Cahokia to Kaskaskia, under a commandant from 1719 until the British came in
     October 1765; Ste. Genevieve across the river from about 1750; then St. Louis (1764) and St. Charles (1769) under Spain */
  { pol: "louIl", from: "1719010", to: "1765100", ring: [[-90.20, 38.72], [-90.20, 38.55], [-90.30, 38.40], [-90.37, 38.25], [-90.25, 38.10],
    [-90.08, 37.97], [-89.95, 37.87], [-89.80, 37.86], [-89.78, 38.00], [-89.93, 38.15], [-90.02, 38.35], [-89.95, 38.55], [-89.97, 38.72]] },
  { pol: "louIl", from: "1750010", to: "1764020", ring: [[-90.30, 38.20], [-90.22, 38.08], [-90.06, 37.98], [-89.97, 37.90], [-90.15, 37.82], [-90.40, 37.98]] },
  { pol: "louUp", from: "1764020", to: "1804030", ring: [[-90.30, 38.88], [-90.21, 38.75], [-90.20, 38.60], [-90.26, 38.45], [-90.36, 38.28], [-90.28, 38.13],
    [-90.10, 38.00], [-89.97, 37.90], [-90.15, 37.82], [-90.45, 38.05], [-90.50, 38.35], [-90.55, 38.60], [-90.68, 38.80], [-90.40, 38.93]] },
  { pol: "neutral", from: "1806110", to: "1821030", ring: [[-93.84, 29.68], [-93.75, 30.02], [-93.72, 30.3], [-93.58, 30.62], [-93.6, 31.18], [-93.73, 31.49],
    [-93.84, 31.8], [-94.04, 32.0], [-93.7, 31.9], [-93.4, 31.68], [-93.15, 31.55], [-93.1, 31.3], [-92.95, 31.05], [-93.1, 30.6], [-93.2, 30.25], [-93.34, 29.77], [-93.6, 29.7]] },
  { pol: "gutMagee", from: "1813040", to: "1813090", tags: ["TX"], ring: [[-98.9, 29.2], [-98.7, 29.8], [-97.9, 30.3], [-97.0, 30.8], [-96.0, 31.3], [-95.0, 31.9], [-94.0, 32.1],
    [-93.84, 31.8], [-93.73, 31.49], [-94.3, 31.2], [-95.3, 30.7], [-96.3, 30.1], [-97.0, 29.3], [-97.0, 28.5], [-97.6, 28.4], [-98.2, 28.9]] },
  { pol: "fredonia", from: "1826120", to: "1827020", tags: ["TX"], ring: [[-96.85, 31.75], [-96.45, 31.35], [-96.25, 30.85], [-96.08, 30.37], [-94.45, 30.37], [-94.45, 32.2], [-95.5, 32.2]] },
  { pol: "rioGrande", from: "1840010", to: "1840120", tags: ["TX"], ring: [[-97.15, 25.96], [-97.5, 25.88], [-98.25, 26.07], [-98.8, 26.37], [-99.17, 26.57], [-99.45, 27.0],
    [-99.51, 27.5], [-99.85, 27.8], [-100.3, 28.27], [-100.5, 28.7], [-100.65, 29.1], [-101.0, 29.4], [-101.4, 29.77], [-100.4, 29.85], [-99.4, 29.85], [-99.05, 29.45],
    [-98.6, 29.3], [-98.38, 29.25], [-98.2, 28.75], [-98.18, 28.47], [-97.85, 28.1], [-97.5, 27.85], [-97.4, 27.6], [-97.35, 27.0], [-97.2, 26.4]] },
  { pol: "orProv", from: "1843070", to: "1848080", ring: [[-122.75, 45.65], [-122.3, 45.55], [-122.4, 45.2], [-122.6, 44.7], [-122.8, 44.2], [-122.9, 43.9], [-123.25, 44.0],
    [-123.35, 44.5], [-123.3, 45.0], [-123.15, 45.5], [-122.95, 45.75]] },
  { pol: "txClaimM", from: "1845120", to: "1848020", src: TX_DISPUTED },
  { pol: "txClaimU", from: "1848020", to: "1850090", src: TX_DISPUTED, clip: [[-108, 32], [-103, 32], [-103, 36.5], [-99, 36.5], [-99, 43], [-108, 43]] },
  { pol: "bearFlag", from: "1846061", to: "1846080", tags: ["CA"], ring: [[-123.05, 38.3], [-122.5, 38.1], [-121.9, 38.05], [-121.4, 38.3], [-121.2, 38.7], [-121.5, 39.3],
    [-121.8, 39.9], [-122.2, 40.4], [-122.5, 40.0], [-122.4, 39.4], [-122.6, 38.9], [-122.95, 38.65]] },
  /* Deseret: the limits its constitution of 1849 recited, which follow divides then barely mapped */
  { pol: "deseret", from: "1849030", to: "1850090", tags: ["UT", "NV", "AZ", "CA", "CO", "NM", "WY", "ID"], ring: [[-108.0, 33.0], [-108.6, 32.75], [-109.7, 32.85],
    [-110.45, 33.15], [-111.4, 33.05], [-112.3, 33.38], [-112.7, 33.0], [-114.6, 32.73], [-117.12, 32.53], [-117.38, 33.2], [-118.0, 33.65], [-118.42, 33.77],
    [-118.5, 34.03], [-118.5, 35.0], [-118.03, 35.66], [-118.29, 36.58], [-119.3, 37.9], [-120.0, 38.7], [-120.3, 39.3], [-121.5, 40.5], [-122.2, 41.9], [-121.85, 43.4],
    [-120.2, 43.75], [-119.0, 44.2], [-118.0, 43.0], [-117.5, 42.1], [-115.5, 41.6], [-113.0, 42.2], [-111.6, 42.9], [-110.6, 42.7], [-109.85, 43.5], [-109.65, 43.18],
    [-108.9, 42.35], [-107.0, 41.0], [-105.8, 39.8], [-106.3, 38.5], [-106.8, 37.48], [-107.05, 36.0], [-108.4, 35.4], [-108.1, 34.3]] },
  { pol: "pico", from: "1859090", to: "1859100", tags: ["CA"], ring: [[-121.35, 35.8], [-120.2, 35.79], [-119.55, 35.2], [-118.9, 34.82], [-118.0, 34.82], [-117.65, 35.8],
    [-115.65, 35.8], [-114.63, 35.0], [-114.72, 32.72], [-117.12, 32.53], [-117.25, 32.75], [-117.38, 33.2], [-117.93, 33.6], [-118.42, 33.77], [-118.5, 34.03],
    [-119.2, 34.15], [-119.7, 34.4], [-120.47, 34.45], [-120.64, 34.9], [-120.65, 35.3], [-121.0, 35.45]] },
  { pol: "jeffTerr", from: "1859100", to: "1861022", tags: ["CO"], ring: band(37, 43, -102, -110) },
  { pol: "sequoyah", from: "1907110", to: "1912010", tags: ["OK"], ring: [[-94.62, 37.0], [-94.62, 36.5], [-94.55, 36.1], [-94.43, 35.38], [-94.45, 34.93], [-94.48, 33.71],
    [-94.5, 33.6], [-94.87, 33.75], [-95.28, 33.87], [-95.95, 33.86], [-96.38, 33.73], [-96.76, 33.82], [-97.11, 33.72], [-97.48, 33.92], [-97.88, 33.85], [-98.04, 34.0],
    [-98.02, 34.48], [-98.03, 35.25], [-97.84, 35.37], [-97.45, 35.15], [-97.01, 34.94], [-96.86, 34.93], [-96.81, 35.19], [-96.68, 35.38], [-96.66, 36.09], [-96.06, 36.09], [-96.06, 37.0]] },
  { pol: "absaroka", from: "1941110", to: "1942010", tags: ["WY", "SD", "MT"], ring: [[-111.05, 43.2], [-111.05, 45.0], [-108.1, 45.0], [-108.1, 45.6], [-107.45, 46.15],
    [-106.7, 46.3], [-105.85, 46.4], [-104.05, 46.3], [-104.05, 45.94], [-101.5, 45.94], [-101.5, 43.0], [-104.05, 43.0], [-104.05, 43.5], [-109.3, 43.5], [-110.0, 43.3]] },
  { pol: "jefferson", from: "1941110", to: "1942010", tags: ["CA", "OR"], ring: [[-124.5, 42.95], [-124.05, 42.9], [-123.75, 42.78], [-123.2, 42.85], [-122.6, 42.95],
    [-122.1, 42.95], [-121.95, 43.4], [-121.85, 43.62], [-121.33, 43.62], [-121.33, 42.0], [-120.0, 42.0], [-120.0, 41.18], [-122.5, 41.18], [-123.05, 41.25],
    [-123.65, 41.38], [-124.1, 41.46], [-124.21, 41.75], [-124.21, 42.0], [-124.42, 42.3], [-124.5, 42.75]] },
  { pol: "nlCT", from: "1624050", to: "1650100", atoms: ["CT"] },
  { pol: "acadia", from: "1630060", to: "1763020", atoms: ["ME~ke"] },
  { pol: "mdClaim", from: "1634030", to: "1685110", atoms: ["DE"] },
  { pol: "mdClaim", from: "1681030", to: "1760070", ring: box(-80.52, 39.70, -74.9, 40.0) },
  { pol: "maNYc", from: "1630060", to: "1776070", ring: box(-79.76, 42.0, -75.5, 43.72) },
  { pol: "maNYs", from: "1776070", to: "1786120", ring: box(-79.76, 42.0, -75.5, 43.72) },
  { pol: "vaForksC", from: "1754010", to: "1776070", ring: [[-80.52, 39.72], [-79.40, 39.72], [-79.30, 40.30], [-79.45, 40.65], [-79.90, 40.80], [-80.52, 40.80]] },
  { pol: "vaForksS", from: "1776070", to: "1780090", ring: [[-80.52, 39.72], [-79.40, 39.72], [-79.30, 40.30], [-79.45, 40.65], [-79.90, 40.80], [-80.52, 40.80]] },
  { pol: "claimVA", from: "1776070", to: "1784030", atoms: NW_PLAIN },
  { pol: "claimMA", from: "1776070", to: "1785040", atoms: NW_MA },
  { pol: "claimCT", from: "1776070", to: "1786090", atoms: NW_CT },
  { pol: "nyVT", from: "1777010", to: "1791030", atoms: ["VT"] },
  { pol: "britPosts", from: "1783090", to: "1796070", atoms: ["MI"] },
  { pol: "transylvania", from: "1775030", to: "1777010", tags: ["KY", "TN"], ring: [[-85.18, 38.68], [-84.87, 38.20], [-84.30, 37.85], [-83.70, 37.55],
    [-83.30, 37.30], [-82.95, 37.05], [-83.10, 36.85], [-83.67, 36.60], [-84.10, 36.30], [-84.70, 35.95], [-85.30, 35.65], [-86.00, 35.55], [-86.60, 35.70],
    [-87.20, 35.90], [-87.70, 36.30], [-88.05, 36.75], [-88.43, 37.14], [-87.60, 37.90], [-86.75, 37.95], [-85.76, 38.27]] },
  { pol: "westsylvania", from: "1776080", to: "1777010", tags: ["WV"], ring: [[-83.00, 38.72], [-83.67, 36.60], [-80.50, 37.40], [-80.00, 38.10],
    [-79.60, 38.70], [-79.30, 39.20], [-78.95, 39.65], [-78.70, 40.00], [-78.45, 40.45], [-78.35, 40.75], [-78.81, 40.73], [-79.52, 40.82], [-80.01, 40.44],
    [-80.52, 40.64], [-80.72, 40.07], [-81.45, 39.42], [-82.13, 38.84], [-82.60, 38.42]] },
  /* the settlements beyond the mountains, as pockets in the faded western claims */
  { pol: "kyV1", from: "1776070", to: "1780110", tags: ["KY"], ring: [[-85.05, 37.45], [-84.5, 37.42], [-84.1, 37.75], [-84.15, 38.1], [-84.55, 38.15], [-85.0, 37.95]] },
  { pol: "kyV2", from: "1780110", to: "1792060", tags: ["KY"], ring: [[-85.95, 38.3], [-85.6, 38.45], [-85.0, 38.45], [-84.4, 38.6], [-83.75, 38.68], [-83.7, 38.3],
    [-83.95, 37.9], [-84.35, 37.45], [-84.9, 37.35], [-85.6, 37.6], [-85.9, 37.95]] },
  { pol: "cumNC", from: "1780110", to: "1790040", ring: [[-87.45, 36.6], [-86.9, 36.6], [-86.3, 36.45], [-86.25, 36.1], [-86.65, 35.85], [-87.1, 35.9], [-87.5, 36.25]] },
  { pol: "cumSW", from: "1790040", to: "1796060", ring: [[-87.45, 36.6], [-86.9, 36.6], [-86.3, 36.45], [-86.25, 36.1], [-86.65, 35.85], [-87.1, 35.9], [-87.5, 36.25]] },
  { pol: "franklin", from: "1784080", to: "1788030", tags: ["TN"], ring: [[-81.40, 36.62], [-83.68, 36.60], [-84.00, 36.25], [-84.26, 35.80],
    [-83.95, 35.47], [-83.90, 35.20], [-83.20, 35.30], [-82.40, 35.70], [-81.60, 36.10]] },
  { pol: "indianStream", from: "1832070", to: "1836010", tags: ["NH"], ring: [[-71.55, 45.03], [-71.02, 45.03], [-71.02, 45.40], [-71.55, 45.40]] },
  { pol: "spN", from: "1783090", to: "1795100", atoms: ["YZ*", "MS", "AL"] },
  { pol: "natchez", from: "1795100", to: "1798040", atoms: ["YZ*"] },
  { pol: "efRep", from: "1812030", to: "1813060", tags: ["FL"], ring: [[-82.05, 30.75], [-81.45, 30.72], [-81.42, 30.40], [-81.39, 30.05],
    [-81.55, 29.95], [-81.62, 29.75], [-81.85, 29.85], [-82.05, 30.2]] },
];
fs.writeFileSync(path.join(TMP, "land-in.geojson"), JSON.stringify(fc(atoms.features.filter((f) => f.properties.K !== "VOID"))));
ms(["-i", path.join(TMP, "land-in.geojson"), "-dissolve", "-o", path.join(TMP, "land.geojson")]);
function clipped(feat, ring) {            // cut a feature to the land, or to a ring
  const a = path.join(TMP, "ov" + (tmpN++) + ".geojson"), b = a.replace("ov", "ovc"), c = a.replace("ov", "ovr");
  fs.writeFileSync(a, JSON.stringify(fc([feat])));
  if (ring) fs.writeFileSync(c, JSON.stringify(fc([poly(ring, {})])));
  ms(["-i", a, "-clip", ring ? c : path.join(TMP, "land.geojson"), "-o", b]);
  return readJ(b).features.filter((f) => f.geometry);
}
const closed = (ring) => { const r = ring.slice(), a = r[0], z = r[r.length - 1]; if (a[0] !== z[0] || a[1] !== z[1]) r.push(a); return r; };
const before = (key) => Object.keys(snaps).sort().filter((k) => k < key).pop();
OVERLAYS.forEach((o) => [o.from, o.to].forEach((key) => {       // make sure each range begins and ends on a snapshot
  if (snaps[key]) return;
  const prev = before(key); if (!prev) throw new Error("nothing before " + key);
  snaps[key] = fc(snaps[prev].features.slice());
}));
OVERLAYS.forEach((o) => {
  let feats;
  if (o.ring) feats = clipped(poly(closed(o.ring), polProps(o.pol, o.tags)));
  else if (o.src) {                                  // a polygon the source maps drew at some date
    const f = readJ(path.join(SRC, o.src[0] + ".geojson")).features.filter((g) => g.properties.LABEL === o.src[1])[0];
    if (!f) throw new Error("no source feature " + o.src);
    feats = [{ type: "Feature", geometry: f.geometry, properties: polProps(o.pol, o.tags) }];
    if (o.clip) feats = clipped(feats[0], closed(o.clip));
  }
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
  wn: { a: [-80.6, 40.6], b: [-91.0, 41.6], stops: [[0, 0.2], [0.55, 0.08], [1, 0.03]] },  // the states' claims northwest of the Ohio, 1776–86: Clark's posts, no settlement
  /* Virginia, westward from the James by what it governed: the Tidewater, then the Piedmont, the Valley, the
     Alleghenies; Kentucky from 1776 a held band around the Bluegrass beyond the empty mountains, thinning west */
  v0: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.06, 0.8], [0.16, 0.25], [0.26, 0.07], [0.5, 0.04], [1, 0.03]] },   // the Tidewater, 1607–1700
  v1: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.1, 0.95], [0.17, 0.6], [0.21, 0.25], [0.28, 0.08], [0.5, 0.04], [1, 0.03]] },  // the Piedmont, 1700–38
  v2: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.17, 0.95], [0.22, 0.75], [0.28, 0.35], [0.34, 0.15], [0.5, 0.06], [0.7, 0.04], [1, 0.03]] },  // the Valley, 1738–63
  v3: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.22, 0.95], [0.26, 0.55], [0.31, 0.25], [0.45, 0.08], [1, 0.05]] },   // the Proclamation line, 1763–69
  v4: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.24, 0.95], [0.33, 0.7], [0.45, 0.35], [0.6, 0.1], [1, 0.05]] },     // over the Alleghenies, 1769–76
  v5: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.26, 0.95], [0.36, 0.7], [0.48, 0.35], [0.55, 0.15], [0.7, 0.06], [1, 0.03]] },   // 1776–80 (Kentucky's stations: a pocket)
  v6: { a: [-76.6, 37.4], b: [-89.0, 37.4], stops: [[0, 1], [0.3, 0.95], [0.42, 0.75], [0.52, 0.35], [0.6, 0.2], [0.76, 0.1], [0.86, 0.05], [1, 0.03]] },  // 1780–92 (the Bluegrass: a pocket)
  /* flat fills for the pockets beyond the mountains (OVERLAYS): held, but less firmly than the old settlements */
  k1: { a: [-84.5, 38.0], b: [-84.5, 37.0], stops: [[0, 0.35], [1, 0.35]] },              // Kentucky's stations, 1776–80
  k2: { a: [-84.5, 38.0], b: [-84.5, 37.0], stops: [[0, 0.62], [1, 0.62]] },              // the Bluegrass, 1780–92
  t1: { a: [-86.8, 36.2], b: [-86.8, 35.2], stops: [[0, 0.45], [1, 0.45]] },              // the Cumberland settlements, 1780–90
  t2: { a: [-86.8, 36.2], b: [-86.8, 35.2], stops: [[0, 0.8], [1, 0.8]] },                // and 1790–96, in the paler colour of a territory
  /* The Carolinas (and Tennessee), from the coast north-westward, square to the fall line: Albemarle, New Bern,
     Charles Town; the Piedmont from the 1730s; the Blue Ridge; then the Holston and, from 1780, the Cumberland */
  c1: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 1], [0.06, 0.9], [0.15, 0.45], [0.22, 0.15], [0.35, 0.05], [1, 0.03]] },   // the coast, 1670–1732
  c2: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 1], [0.14, 0.95], [0.24, 0.65], [0.32, 0.4], [0.42, 0.12], [0.55, 0.05], [1, 0.03]] },  // the back country, 1732–63
  c3: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 1], [0.25, 0.95], [0.33, 0.8], [0.4, 0.45], [0.48, 0.2], [0.6, 0.08], [1, 0.05]] },    // to the Cherokee line, 1763–76
  n5: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 1], [0.3, 0.95], [0.4, 0.6], [0.46, 0.5], [0.52, 0.3], [0.6, 0.1], [0.75, 0.04], [1, 0.03]] },   // and the Watauga, 1776–80
  n6: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 1], [0.32, 0.95], [0.42, 0.7], [0.48, 0.62], [0.53, 0.45], [0.6, 0.2], [0.7, 0.1], [0.8, 0.05], [1, 0.03]] },  // and the Cumberland, 1780–96
  /* Georgia, westward from Savannah: to Augusta, to the Ogeechee (1763), to the Oconee (1783); nothing governed beyond */
  g2: { a: [-81.1, 32.1], b: [-88.5, 32.6], stops: [[0, 0.8], [0.12, 0.6], [0.2, 0.3], [0.3, 0.1], [0.5, 0.04], [1, 0.03]] },     // 1732–63
  g3: { a: [-81.1, 32.1], b: [-88.5, 32.6], stops: [[0, 1], [0.12, 0.95], [0.2, 0.6], [0.3, 0.25], [0.4, 0.1], [0.6, 0.05], [1, 0.03]] },   // 1763–76
  g4: { a: [-81.1, 32.1], b: [-88.5, 32.6], stops: [[0, 1], [0.24, 0.95], [0.31, 0.65], [0.36, 0.25], [0.42, 0.1], [0.55, 0.05], [1, 0.03]] },  // 1776–1802
  m0: { a: [-76.4, 38.6], b: [-79.5, 39.6], stops: [[0, 1], [0.2, 0.9], [0.35, 0.35], [0.55, 0.1], [1, 0.05]] },   // Maryland on the Chesapeake, 1634–1730
  m1: { a: [-76.4, 38.6], b: [-79.5, 39.6], stops: [[0, 1], [0.4, 0.9], [0.6, 0.55], [0.8, 0.3], [1, 0.15]] },     // to the Monocacy and Conococheague, 1730–63
  wn0: { a: [-80.6, 40.6], b: [-91.0, 41.6], stops: [[0, 0.04], [1, 0.02]] },              // the charter claims northwest of the Ohio before 1763: no weaker than Kentucky's
  e:  { a: [-89.5, 41.0], b: [-80.8, 36.8], stops: [[0, 0.45], [0.55, 0.15], [1, 0.02]] }, // the French claim east of the river, 1718–63: posts on the Illinois and the lakes
  nyn: { a: [-73.9, 41.7], b: [-76.0, 44.0], stops: [[0, 1], [1, 0.05]] },                 // New Netherland and New York, away from the Hudson
  nyw: { a: [-75.4, 42.8], b: [-78.6, 42.8], stops: [[0, 1], [1, 0.1]] },                  // New York west of the Fort Stanwix line, 1763–88
  ne: { a: [-70.5, 42.9], b: [-70.5, 45.5], stops: [[0, 1], [0.42, 0.7], [1, 0.08]] },     // New England toward Canada
  pa: { a: [-75.3, 40.0], b: [-79.0, 41.0], stops: [[0, 1], [1, 0.08]] },                  // Pennsylvania by its Indian purchases: to 1732,
  pb: { a: [-77.2, 40.0], b: [-80.3, 41.0], stops: [[0, 1], [1, 0.12]] },                  // to 1768,
  pc: { a: [-78.5, 41.0], b: [-78.9, 42.0], stops: [[0, 1], [1, 0.15]] },                  // and to 1784
  qs: { a: [-84.5, 44.5], b: [-86.5, 38.3], stops: [[0, 0.85], [1, 0.1]] },                // Quebec south of the lakes after 1774
  ohn: { a: [-85.5, 38.4], b: [-85.5, 45.0], stops: [[0, 0.9], [1, 0.1]] },                // the territories northwest of the Ohio, governed from the river
  mw: { a: [-86.0, 44.0], b: [-95.0, 46.5], stops: [[0, 1], [1, 0.15]] },                  // Michigan Territory west of the lake
  /* Louisiana, by how much of it anyone governed: up the river and away from the Gulf, nearly nothing
     beyond Natchitoches and Arkansas Post; the Illinois country and St. Louis are pockets (OVERLAYS) */
  l0: { a: [-89.4, 29.3], b: [-93.5, 36.0], stops: [[0, 0.22], [0.5, 0.08], [1, 0.04]] },               // La Salle's claim, 1682–99: no colony
  l1: { a: [-88.9, 30.4], b: [-93.0, 35.0], stops: [[0, 0.55], [0.3, 0.32], [0.65, 0.1], [1, 0.04]] },   // Biloxi and Mobile, 1699–1718
  l2: { a: [-90.1, 29.9], b: [-94.2, 37.0], stops: [[0, 0.75], [0.25, 0.5], [0.5, 0.25], [0.75, 0.08], [1, 0.04]] },  // from New Orleans, 1718–63
  l3: { a: [-90.1, 29.9], b: [-94.0, 37.5], stops: [[0, 0.8], [0.25, 0.58], [0.5, 0.3], [0.75, 0.1], [1, 0.04]] },    // Spain, 1763–1803
  l4: { a: [-90.0, 38.0], b: [-96.5, 40.8], stops: [[0, 0.8], [0.2, 0.5], [0.45, 0.2], [0.75, 0.07], [1, 0.04]] },   // governed from St. Louis, 1804–19
  e0: { a: [-89.5, 41.0], b: [-80.8, 36.8], stops: [[0, 0.2], [1, 0.02]] },                 // the French claim east of the river, 1682–1718
  /* New Spain and Mexico: San Antonio and Los Angeles equally, and weakly, held; nothing much beyond */
  /* The Floridas, south to north along one meridian: St. Augustine, Apalachee, Pensacola, Mobile and Baton Rouge all lie
     near 30°N, so each phase peaks in a band there, fading down the peninsula (governed by no one south of Tampa
     Bay and Cape Canaveral until the 1840s) and north into the claim. Always weaker than Carolina and Georgia beside it. */
  f0: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.25, 0.05], [0.43, 0.3], [0.55, 0.2], [0.72, 0.1], [1, 0.03]] },  // St. Augustine and Santa Elena, 1565–87
  fM: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.22, 0.06], [0.4, 0.5], [0.5, 0.52], [0.62, 0.38], [0.76, 0.12], [1, 0.03]] },  // the missions, 1587–1704
  f2: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.22, 0.05], [0.4, 0.32], [0.5, 0.34], [0.6, 0.2], [0.75, 0.06], [1, 0.03]] },   // three posts, 1704–63
  fb: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.2, 0.08], [0.36, 0.5], [0.45, 0.6], [0.6, 0.55], [0.75, 0.4], [1, 0.2]] },     // British, 1763–83
  fs2: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.2, 0.06], [0.38, 0.38], [0.47, 0.42], [0.58, 0.38], [0.72, 0.2], [1, 0.08]] }, // Spain again, 1780–1821
  fu1: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.03], [0.18, 0.08], [0.3, 0.3], [0.42, 0.7], [0.5, 0.8], [1, 0.8]] },                  // American, to the end of the Seminole war, 1842
  fu2: { a: [-83.0, 26.0], b: [-83.0, 35.0], stops: [[0, 0.04], [0.15, 0.15], [0.25, 0.45], [0.4, 0.8], [1, 0.85]] },                           // the Armed Occupation Act, 1842–45
  c0: { a: [-79.9, 32.7], b: [-88.1, 38.6], stops: [[0, 0.65], [0.1, 0.55], [0.2, 0.15], [0.35, 0.05], [1, 0.03]] },  // Carolina before Charles Town, 1663–70: Albemarle only
  vs: { a: [-76.5, 36.6], b: [-78.5, 34.0], stops: [[0, 0.45], [1, 0.03]] },               // Virginia's charter south of the settled James
  n0: { a: [-109.3, 29.1], b: [-106.5, 37.4], stops: [[0, 0.30], [1, 0.02]] },             // before Oñate
  n1: { a: [-109.3, 29.1], b: [-106.5, 37.4], stops: [[0, 0.55], [1, 0.03]] },             // before San Antonio
  n2: { a: [-109.3, 29.1], b: [-106.5, 37.4], stops: [[0, 0.75], [1, 0.04]] },             // after: about 0.45 at both
  tx: { a: [-96.0, 30.0], b: [-100.2, 33.6], stops: [[0, 1], [1, 0.12]] },                 // the Republic of Texas, from the Brazos and Colorado settlements
  ak0: { a: [-150, 58.5], b: [-152, 68.5], stops: [[0, 0.5], [1, 0.02]] },                 // Russian America, from the coast
  ak: { a: [-150, 58.5], b: [-152, 68.5], stops: [[0, 0.9], [1, 0.05]] },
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
const STATE_FADE = { Virginia: [1792060, "VA", " (with the district of Kentucky: settled in the Bluegrass and at Louisville)", "v6"],
  "North Carolina": [1790050, "NC", " (with its western counties, the later Tennessee: the Holston and the Cumberland)", "n6"],
  Georgia: [1802040, "GA", " (claiming west to the Mississippi; settled to the Oconee)", "g4"] };
const PURCHASE = /^(Louisiana Purchase|District of Louisiana|Louisiana Territory|Missouri Territory)$/;
/* -> [label, kind, fx, home] */
function classify(p, key) {
  const r = classify0(p, key), L = p.LABEL, K = +key;
  if (p.FX || p.HOME) return r.concat([p.FX || "", p.HOME || ""]);
  if (p.CATEGORY === "proposed") return r.concat(["v", ""]);
  if (p.CATEGORY === "state" && STATE_FADE[L] && K < STATE_FADE[L][0]) return [L + STATE_FADE[L][2], r[1], STATE_FADE[L][3], STATE_FADE[L][1]];
  if (L === "Northwest Territory" || (L === "Unorganized territory" && K < 1789080 && K >= 1789030))
    return ["Northwest Territory (governed from the Ohio; Indian country and British posts to the north)", "terr", "ohn", "OH"];
  if (L === "Southwest Territory") return ["Southwest Territory (settled on the Holston and the Cumberland)", r[1], "n6", "TN"];
  if (L === "Indiana Territory") return [r[0], r[1], "ohn", "IN"];
  if (L === "Illinois Territory") return [r[0], r[1], "ohn", "IL"];
  if (L === "Michigan Territory" && K >= 1818100) return ["Michigan Territory (governed at Detroit, Green Bay and Prairie du Chien)", r[1], "mw", "MI"];
  if (p.CATEGORY === "state" && K < 1789030) {
    if (L === "New York") return [POL.stNY[0], r[1], "nyw", "NY"];
    if (L === "Massachusetts") return [POL.stMA[0], r[1], "ne", "MA"];
    if (L === "Pennsylvania" && K < 1784100) return [POL.stPA[0], r[1], "pc", "PA"];
  }
  if (L === "Connecticut" && K < 1800070) return ["Connecticut (with its Western Reserve: land kept back in 1786, jurisdiction yielded 1800)", r[1], "", ""];
  if (/^(East|West) Florida \(Florida Purchase/.test(L)) return [r[0], r[1], "fu1", /^East/.test(L) ? "FL" : "."];
  if (L === "East Florida") return ["East Florida (Spain: the peninsula; held at St. Augustine and on the St. Johns and St. Marys; the interior Seminole country)", r[1], "fs2", "FL"];
  if (L === "West Florida") return ["West Florida (Spain: held at Pensacola" + (K < 1813040 ? " and Mobile" : "") + "; the interior Creek country)", r[1], "fs2", "."];
  if (L === "Florida Territory") return K < 1842080 ? ["Florida Territory (settled across the north; the peninsula Seminole country)", r[1], "fu1", "FL"] :
    ["Florida Territory (settled across the north and the central peninsula; the Seminoles left in the southwest)", r[1], "fu2", "FL"];
  if (L === "Viceroyalty of New Spain") return [POL.ns[0], r[1], "n2", "NM"];
  if (L === "Mexico" && K < 1848020) return [K < 1846080 ? "Mexico (the northern frontier: claimed, thinly held)" :
    "Mexico (California and New Mexico under U.S. military occupation from 1846)", r[1], "n2", "AZ"];
  if (L === "Republic of Texas") return ["Republic of Texas (settled on the Brazos and Colorado; the west Comanche country)", r[1], "tx", "TX"];
  if (L === "Russian America") return [K < 1825020 ? "Russian America (coastal posts; limits undefined until 1824–25)" : "Russian America (coastal posts; the interior unvisited)", r[1], "ak", "AK"];
  if (L === "Colony of Louisiana") return [p.COUNTRY === "France" ? "Louisiana (France, by retrocession; Spain still governing)" : POL.louS[0], r[1], "l3", "LA"];
  if (L === "Louisiana Purchase") return [r[0], r[1], "l3", "LA"];         // Spain's posts, handed over Dec. 1803 and March 1804
  if (PURCHASE.test(L) && K < 1819030) return [r[0] + (/\(/.test(r[0]) ? "" :
    " (settled on the Mississippi and the lower Missouri; western limits undefined)"), r[1], "l4", "MO"];
  return r;
}
function classify0(p, key) {
  const L = p.LABEL, C = p.CATEGORY, K = +key;
  if (C === "colony") return [L, p.COUNTRY === "England" ? "colony" : FOREIGN[p.COUNTRY]];
  if (C === "proposed") return [L, "prop"];
  if (C === "none") return [L !== "Unclaimed Territory" ? L : K < 1803120 ? "Oregon Country (claimed by Spain; British traders under the Nootka Conventions)" :
    "Oregon Country (claimed by Spain, Britain and the United States; no government)", "none"];
  if (C === "other_country") return [L === "Hawaiian Island" ? "Hawaiian chiefdoms" : L, FOREIGN[p.COUNTRY] || "uk"];
  if (C === "seceded_state") {
    if (L === "Missouri" || L === "Kentucky") return [L + " (Union state; a rump convention votes secession)", "border"];
    if (p.COUNTRY === "Confederacy") return [L + " (Confederate States)", "csa"];
    if (K < 1865040) return [L + (K < 1861021 ? " (seceded; an independent republic)" : " (seceded)"), "sec"];
    if (K < 1867030 || L === "Tennessee") return [L + " (out of the Union; provisional government)", "recon"];
    return [L + " (" + DISTRICT[L] + " Military District)", "recon"];
  }
  if (L === "Disputed between United States and West Florida") {
    if (K < 1795100) return ["Natchez district, 31° to 32°28′ (held by Spain; claimed by the U.S. and Georgia)", "disp"];
    if (K < 1810100) return ["West Florida: the Baton Rouge district (Spain governing; claimed by the U.S. under the Purchase)", "es"];
    if (K < 1810120) return ["Republic of West Florida (independent 26 Sept.–10 Dec. 1810; capital St. Francisville)", "tx"];
    if (K < 1812040) return ["Orleans Territory (West Florida to the Pearl: annexed by proclamation, occupied Dec. 1810)", "terr"];
    return ["Louisiana (the Florida Parishes, added April 1812; Spain's claim renounced 1819)", "state"];
  }
  if (/^Disputed between West Florida and/.test(L)) {
    if (K < 1813040) return ["West Florida: the Mobile district (Spain governing; claimed by the U.S.)", "es"];
    if (/United States$|Mississippi Territory$/.test(L)) return ["Mississippi Territory (the Mobile district, taken from Spain in April 1813)", "terr"];
    if (/Mississippi$/.test(L)) return ["Mississippi (the Gulf coast, taken from Spain in 1813)", "state"];
    return K < 1819120 ? ["Alabama Territory (Mobile, taken from Spain in 1813)", "terr"] : ["Alabama (Mobile, taken from Spain in 1813)", "state"];
  }
  if (L === "Disputed between United States and Georgia") return ["Georgia's western claim: the Yazoo lands (sold 1795, sale rescinded 1796; ceded 1802)", "disp"];
  if (/^Disputed between .* and Rupert's Land$/.test(L)) return ["Arrowhead country (boundary with British North America unsettled until 1842)", "disp"];
  if (C === "disputed") {
    if (/claimed by CSA/.test(L)) return [L.replace(/ \(.*/, "") + " (Union state; a rival government sits in the Confederate Congress)", "border"];
    if (L === "Disputed between Mexico and Texas") return ["Claimed by Texas to the Rio Grande (1836); held by Mexico at Santa Fe and Laredo, elsewhere by no one", "disp"];
    if (L === "Arizona Territory (CSA)" && K >= 1862080) return ["Arizona and New Mexico: south of the 34th parallel (U.S. territory; the Confederate Arizona government in exile from July 1862)", "terr"];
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

/* ---------- 5. insets: the District and the places overseas ----------
   Each is drawn in open water at its own scale, in a Lambert azimuthal projection centred on the
   place: "mag" is its scale against the mainland's, "at" where its centre "c" falls on the map.
   Coastlines are Natural Earth's (10m countries, from the world-atlas package); the District's
   outline is the source maps' own, the ten-mile square until the retrocession of Alexandria and the
   present District after. The Canal Zone is drawn as what the treaty of 1903 granted, five miles
   either side of the canal's line, clipped to the land, with the coast of the isthmus around it.
   Only the District is enlarged. Puerto Rico, the Virgin Islands, the Canal Zone, Guam and Samoa are
   at the mainland's own scale (mag 1), an island too small to see kept as a dot ("dot", the least
   diameter); Cuba, the Philippines and the Trust Territory are shrunk as far as their water needs
   and no further. Each sits in clear water: some 20 units at least from the coasts and borders of
   the mainland, Alaska and Hawaiʻi, and 10 from any inset shown with it. The places on the
   Atlantic side sit together off Florida in their order on the globe: Cuba nearest, Puerto Rico
   and the Virgin Islands beyond it to the south-east, the Canal Zone southernmost. CUBA_AT "B"
   puts Cuba instead in the Gulf, nearer its true place and larger. The Pacific places are in the
   water west of Texas, where Alaska and Hawaiʻi are moved to make room (MOVE, below): the
   Philippines and the Trust Territory, which never show together, between Alaska and Hawaiʻi, Guam
   and Samoa below them. The drawing is INSET_H tall, the mainland's frame grown at the foot. Which
   inset shows at a date, and in what colour, is the page's business (OVERSEAS in index.html): here
   there is only geometry. */
const INSET_H = 712;
const CUBA_AT = "A";
const WORLD = require("world-atlas/countries-10m.json");
const WORLD_FC = topojson.feature(WORLD, WORLD.objects.countries);
const country = (name) => { const f = WORLD_FC.features.filter((g) => g.properties.name === name)[0];
  if (!f) throw new Error("no country " + name); return { type: "Feature", properties: {}, geometry: f.geometry }; };
const dcAt = (key) => { const f = readJ(path.join(SRC, key + ".geojson")).features.filter((g) => g.properties.STATE === "DC")[0];
  if (!f) throw new Error("no District in " + key); return { type: "Feature", properties: {}, geometry: f.geometry }; };
const CANAL = [[-79.918, 9.40], [-79.918, 9.345], [-79.92, 9.272], [-79.885, 9.225], [-79.835, 9.19], [-79.775, 9.16], [-79.725, 9.135],
  [-79.685, 9.115], [-79.66, 9.08], [-79.645, 9.05], [-79.615, 9.018], [-79.592, 8.998], [-79.572, 8.96], [-79.545, 8.92], [-79.52, 8.875]];
const INSETS = [
  { tag: "DC", c: [-77.04, 38.89], at: [958, 331], mag: 10, lead: true,
    d: [[0, 184609, [dcAt("1791090")]], [184609, 999999, [dcAt("1959080")]]], lab: [[958, 367, 8.6, "District of|Columbia"]] },
  { tag: "VI", c: [-65.9, 18.15], at: [946, 618], mag: 1, win: [-65.15, 17.6, -64.4, 18.7], dot: 1.6,
    d: [[0, 999999, [country("U.S. Virgin Is.")]]], lab: [[970, 599, 9, "Virgin Is."]] },
  { tag: "PR", c: [-65.9, 18.15], at: [946, 618], mag: 1, win: [-67.5, 17.6, -65.15, 18.7],   // after VI: on top where their targets meet
    d: [[0, 999999, [country("Puerto Rico")]]], lab: [[926, 638, 9, "Puerto Rico"]] },
  Object.assign({ tag: "CU", c: [-79.5, 21.6], d: [[0, 999999, [country("Cuba")]]] }, {
    A: { at: [921, 545], mag: 0.6, lab: [[963, 531, 9, "Cuba"]] },
    B: { at: [650, 645], mag: 0.9, lab: [[640, 697, 9, "Cuba"]] } }[CUBA_AT]),
  { tag: "CZ", c: [-79.72, 9.13], at: [905, 670], mag: 1, canal: CANAL, frame: [-80.12, 8.66, -79.33, 9.6],
    d: [[0, 999999, []]], lab: [[948, 674, 9, "Canal Zone"]] },
  { tag: "GU", c: [144.79, 13.45], at: [234, 692], mag: 1,
    d: [[0, 999999, [country("Guam")]]], lab: [[253, 696, 9, "Guam"]] },
  { tag: "AS", c: [-170.1, -14.27], at: [326, 699], mag: 1, win: [-171.2, -14.6, -169.2, -14.0], dot: 1.6,
    d: [[0, 999999, [country("American Samoa")]]], lab: [[326, 688, 9, "American Samoa"]] },
  { tag: "PH", c: [121.75, 11.8], at: [245, 601], mag: 0.4, win: [116, 4.3, 127.5, 19.2],
    d: [[0, 999999, [country("Philippines")]]], lab: [[194, 540, 9, "Philippines"]] },
  { tag: "TT", c: [151.5, 10.7], at: [243, 571], mag: 0.15, dot: 3.2, hull: 3.5, win: [125, 3.5, 175, 22],
    d: [[0, 999999, [country("N. Mariana Is."), country("Micronesia"), country("Palau"), country("Marshall Is.")]]],
    lab: [[205, 616, 9, "Trust|Territory"]],
    parts: [{ tag: "MP", name: "the Mariana Islands", from: [country("N. Mariana Is.")] },
      { name: "the Caroline Islands, with Palau", from: [country("Micronesia"), country("Palau")] },
      { name: "the Marshall Islands", from: [country("Marshall Is.")] }] },
];
function insetProject(feats, ins) {     // lon/lat features -> [[ring of map points]] per polygon, in this inset's frame
  const n = tmpN++, a = path.join(TMP, "ins" + n + ".geojson"), b = path.join(TMP, "insp" + n + ".geojson");
  fs.writeFileSync(a, JSON.stringify(fc(feats)));
  const k = S * ins.mag, args = ["-i", a];
  if (ins.win) args.push("-clip", "bbox=" + ins.win.join(","));
  args.push("-proj", "+proj=laea +lat_0=" + ins.c[1] + " +lon_0=" + ins.c[0] + " +datum=WGS84");
  if (!ins.dot) args.push("-simplify", "interval=" + Math.round(0.25 / k));
  args.push("-o", b, "format=geojson", "geojson-type=FeatureCollection");
  ms(args);
  const polys = [];
  readJ(b).features.forEach((f) => { if (!f.geometry) return;
    (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).forEach((p) =>
      polys.push(p.map((r) => r.map((q) => [Math.round((ins.at[0] + q[0] * k) * 10) / 10, Math.round((ins.at[1] - q[1] * k) * 10) / 10])))); });
  return polys;
}
const ext = (pts) => pts.reduce((e, p) => [Math.min(e[0], p[0]), Math.min(e[1], p[1]), Math.max(e[2], p[0]), Math.max(e[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
const r1 = (v) => Math.round(v * 10) / 10;
const dot = (x, y, r) => "M" + r1(x - r) + " " + r1(y) + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0Z";
function insetPath(polys, ins) {        // tiny islands become dots ("dot" is their least diameter); specks are dropped
  return polys.map((p) => {
    const e = ext(p[0]), size = Math.max(e[2] - e[0], e[3] - e[1]);
    if (ins.dot && size < ins.dot) return dot((e[0] + e[2]) / 2, (e[1] + e[3]) / 2, ins.dot / 2);
    if (size < 0.8) return "";
    return p.map((ring) => "M" + ring.slice(0, -1).map((q) => q[0] + " " + q[1]).join("L") + "Z").join("");
  }).join("");
}
function hull(polys, pad) {             // a rounded outline round a group of islands: convex hull of their points, padded
  const pts = [];
  polys.forEach((p) => p[0].forEach((q) => { for (let i = 0; i < 12; i++) pts.push([q[0] + pad * Math.cos(i * Math.PI / 6), q[1] + pad * Math.sin(i * Math.PI / 6)]); }));
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  pts.forEach((p) => { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
  pts.slice().reverse().forEach((p) => { while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); });
  const h = lo.slice(0, -1).concat(hi.slice(0, -1));
  return { d: "M" + h.map((q) => r1(q[0]) + " " + r1(q[1])).join("L") + "Z", e: ext(h) };
}
function labelExt(l) {                  // rough extent of a label [x, y, size, "line|line"]
  const lines = l[3].split("|"), w = Math.max.apply(null, lines.map((s) => s.length)) * l[2] * 0.6;
  return [l[0] - w / 2, l[1] - l[2], l[0] + w / 2, l[1] + (lines.length - 1) * l[2] * 1.08 + l[2] * 0.3];
}
const boxOf = (es, pad) => { const e = es.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  return [r1(e[0] - pad), r1(e[1] - pad), r1(e[2] - e[0] + 2 * pad), r1(e[3] - e[1] + 2 * pad)]; };
/* Alaska and Hawaiʻi are moved from where the projection drew them, to make room for the Pacific insets:
   Alaska down, Hawaiʻi down and to the east, along the Rio Grande. Every part of a shape that lies wholly in
   one of these boxes moves (Alaska's box is tested first: its panhandle and Hawaiʻi's westernmost island
   meet near x 208), and so do the label anchors and fades that lie in them. */
const MOVE = [{ name: "Alaska", box: [0, 505, 208.5, 665], by: [0, 40] }, { name: "Hawaiʻi", box: [208.5, 572, 335, 662], by: [106, 49] }];
const moveOf = (e) => MOVE.filter((m) => e[0] >= m.box[0] && e[1] >= m.box[1] && e[2] <= m.box[2] && e[3] <= m.box[3])[0];
const moved = MOVE.map(() => 0);
shapes.forEach((sh) => {
  sh[0] = sh[0].split("M").filter(Boolean).map((sp) => {
    const pts = sp.replace(/Z$/, "").split("L").map((q) => q.split(" ").map(Number)), m = moveOf(ext(pts));
    if (!m) return "M" + sp;
    moved[MOVE.indexOf(m)]++;
    return "M" + pts.map((q) => r1(q[0] + m.by[0]) + " " + r1(q[1] + m.by[1])).join("L") + "Z";
  }).join("");
  const m = moveOf([sh[1], sh[2], sh[1], sh[2]]);
  if (m) { sh[1] += m.by[0]; sh[2] += m.by[1]; }
});
Object.keys(fx).forEach((n) => { const f = fx[n], m = moveOf([f[0], f[1], f[0], f[1]]);
  if (m) { f[0] = r1(f[0] + m.by[0]); f[1] = r1(f[1] + m.by[1]); f[2] = r1(f[2] + m.by[0]); f[3] = r1(f[3] + m.by[1]); } });
console.log("moved parts:", MOVE.map((m, i) => m.name + " " + moved[i]).join(", "));
/* -> GEO.insets: [{tag, d: [[fromYYYYMM, toYYYYMM, path]...], lab: [[x, y, size, "line|line"]...], box: [x, y, w, h] (what a
   pointer is over), hl (highlight outline, if not the shape's own), lead (a line to the place), frame (coast around it),
   parts: [{name, box, tag, hl}] (named groups within it)}] */
const insets = INSETS.map((ins) => {
  const o = { tag: ins.tag, d: [], lab: ins.lab }, es = ins.lab.map(labelExt);
  let all = [];
  if (ins.canal) {                      // the Zone: the canal's line buffered five miles, cut to the land
    const pan = path.join(TMP, "pan.geojson"), line = path.join(TMP, "canal.geojson"), zone = path.join(TMP, "zone.geojson");
    fs.writeFileSync(pan, JSON.stringify(fc([country("Panama")])));
    fs.writeFileSync(line, JSON.stringify(fc([{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ins.canal } }])));
    ms(["-i", line, "-buffer", "radius=8047", "-clip", pan, "-o", zone, "geojson-type=FeatureCollection"]);
    ins.d[0][2] = readJ(zone).features;
    /* the isthmus: Panama's coast within the frame, without the frame's own edges */
    const fr = insetProject([country("Panama")], Object.assign({}, ins, { win: ins.frame }));
    const fe = ext([].concat.apply([], fr.map((p) => p[0]))), on = (q) => Math.abs(q[0] - fe[0]) < 0.6 || Math.abs(q[0] - fe[2]) < 0.6 ||
      Math.abs(q[1] - fe[1]) < 0.6 || Math.abs(q[1] - fe[3]) < 0.6;
    let frame = "";
    fr.forEach((p) => p.forEach((ring) => { let run = [];
      const flush = () => { if (run.length > 1) frame += "M" + run.map((q) => q[0] + " " + q[1]).join("L"); run = []; };
      ring.forEach((q, i) => { if (i && on(q) && on(ring[i - 1])) { flush(); run = [q]; } else run.push(q); }); flush(); }));
    o.frame = frame; es.push(fe);
  }
  ins.d.forEach(([from, to, feats]) => {
    const polys = insetProject(feats, ins);
    all = all.concat(polys);
    polys.forEach((p) => es.push(ext(p[0])));
    o.d.push([from, to, insetPath(polys, ins)]);
  });
  if (ins.hull) { const h = hull(all, ins.hull); o.hl = h.d; }
  if (ins.lead) {                       // a hairline from the place itself to the nearest corner of its inset
    const t = shapes[modern[ins.tag]], near = all[all.length - 1][0].reduce((b, q) =>
      Math.hypot(q[0] - t[1], q[1] - t[2]) < Math.hypot(b[0] - t[1], b[1] - t[2]) ? q : b);
    o.lead = "M" + t[1] + " " + t[2] + "L" + near[0] + " " + near[1];
  }
  if (ins.parts) o.parts = ins.parts.map((pt) => {
    const polys = insetProject(pt.from, ins), h = hull(polys, ins.hull), q = { name: pt.name, box: boxOf([h.e], 0) };
    if (pt.tag) { q.tag = pt.tag; q.hl = h.d; }
    return q;
  });
  o.box = boxOf(es, 2);
  return o;
});
insets.forEach((a, i) => insets.forEach((b, j) => {      // warn of insets whose boxes touch (PH and TT never show together;
  if (j <= i || (a.tag === "PH" && b.tag === "TT") || (a.tag === "VI" && b.tag === "PR")) return;   // PR lies over VI's box by design)
  const x = a.box, y = b.box;
  if (x[0] < y[0] + y[2] && y[0] < x[0] + x[2] && x[1] < y[1] + y[3] && y[1] < x[1] + x[3]) console.warn("insets overlap:", a.tag, b.tag);
}));

fs.writeFileSync(OUT,
  "/* Generated by build/build-geo.js — do not edit by hand. Boundaries after Michael Porath's\n" +
  "   us-history-maps (github.com/poezn/us-history-maps); colonial-era maps assembled from the same shapes. */\n" +
  "var GEO = " + JSON.stringify({ w: W, h: INSET_H, shapes: shapes, polities: polities, snaps: out, modern: modern, fx: fx, insets: insets }) + ";\n");
console.log("snapshots", out.length, "shapes", shapes.length, "polities", polities.length, "viewBox", W, INSET_H, "insets", insets.length,
  "bytes", fs.statSync(OUT).size);
fs.rmSync(TMP, { recursive: true, force: true });
