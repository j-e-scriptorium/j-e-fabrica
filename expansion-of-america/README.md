# New States May Be Admitted

A history of the country's political geography in heroic quatrains, read beside a map that keeps pace with it. The poem is on the left; the map on the right shows who held what at the point the reader has reached. Clicking a place lists the sections of the poem that concern it.

## Files

- `index.html` — the page: layout, styles, and script. No build step.
- `poem.txt` — the poem, and the only file to edit when revising it. The page parses it on load.
- `geo.js` — generated boundary data (`var GEO`). Do not edit by hand; rebuild with `build/build-geo.js`.
- `build/build-geo.js` — generates `geo.js` from the source boundary dataset.
- `states.json`, `images/` — source material, not loaded by the page: a paragraph on each state's path to statehood with a rank from 1 (most interesting) to 50, and for each state a historical illustration, a period map, and a flag. The paragraphs' lengths and ranks set the proportions of the poem.

## The poem format

```
# Title                     first "# " line only
# I. Part Heading           every later "# " line
## Section Heading
@ 1845-12 · TX, MX · 1845   date · places · date as printed (optional)

Four lines of verse,
a blank line between stanzas.
```

- **Date** is `YYYY` or `YYYY-MM`. It picks the map: the latest snapshot on or before that month (or before the end of that year, if no month is given). A section with no printed date shows the year.
- **Places** are comma-separated tags: state postal codes, plus `DC PR GU PH CU AS VI CZ MP TT MX`. A click on that place offers a link to the section. A section may carry any number of tags, or none.
- Sections appear in file order, which is chronological with one exception: "Plymouth and Massachusetts Bay" precedes "New Netherland" so that the two English colonies are introduced before the Dutch one that lay between them.
- An HTML comment block (`<!-- … -->`) is ignored; the one under the title restates this format.

Cutting a section means deleting it from `poem.txt`; nothing else refers to it. Line numbers, the slider, and the place index are all derived on load.

## The map data

`geo.js` holds one table of deduplicated shapes (SVG paths in an Albers USA projection, each with a label anchor), one table of polities (a label and a kind: state, organised territory, colony, Spanish, French, and so on), and a list of dated snapshots, each a list of features: a shape, a polity, and optionally an effect, the modern state whose centre should carry the label, and the place tags whose highlight should go round it. The effect is the name of a fade (`GEO.fx` gives each as a line across the map with opacities at stops along it), or `h` for a rival claim hatched over another polity, `v` for a self-declared polity drawn with a wavering edge, or `s` for a plain overlay. A section's places are outlined along the polity each lay in at that date, not along modern state lines.

- **1789–1959**: Michael Porath's `us-history-maps` (github.com/poezn/us-history-maps), 141 GeoJSON snapshots made for his "Manifest Destiny" project and derived in turn from the maps in Wikipedia's "Territorial evolution of the United States". That repository carries no licence statement.
- **1783–1787 and 1893**: derived from neighbouring snapshots in the same dataset by relabelling.
- **1565–1777**: assembled by the build script from the same shapes. The 1789 and 1959 layers are overlaid to cut the continent into pieces, a hand-drawn polygon separates Plymouth from Massachusetts Bay, and each colonial date assigns pieces to polities. Colonies therefore appear in their modern outlines, and claims are approximate.
- **Claims that outran any government** are drawn fading out, each along one straight line set in the build script's `FADES` table: charter claims from the mountains to the Mississippi (Virginia has Kentucky until 1792, North Carolina has Tennessee until 1790, Georgia has Alabama and Mississippi until 1802); the Carolinas and Georgia inland from the coast before 1763; Florida, Spanish, British and American, north and south from a band along the thirtieth parallel (St. Augustine, Apalachee, Pensacola), in seven stages to 1845, the peninsula below it never held; New Netherland and New York away from the Hudson, and New York west of the Fort Stanwix line until 1789; Pennsylvania by its Indian purchases, in three stages to 1784; New England toward Canada; the French claim on both sides of the Mississippi; Quebec south of the lakes, and the territories northwest of the Ohio northward from the river; Louisiana in five stages (La Salle's bare claim of 1682, the Gulf posts from 1699, the lower river from New Orleans under France and then Spain, and the territory governed from St. Louis, 1804–19), with the Illinois country and the St. Louis district as small solid pockets; New Spain and Mexico north-eastward from Sonora, in three stages, until 1848; the Republic of Texas westward; Russian America inland.
- **Rival claims** (`OVERLAYS` in the script, each with its dates) are hatched over the base map: Maryland's to the fortieth parallel, Massachusetts's and Connecticut's strips, Virginia's at the Forks of the Ohio, New York's to Vermont, Spain's north of 31°, the British-held posts after 1783, Texas's to the Rio Grande, and others. The Rio Grande settlements of New Mexico are a solid pocket inside the faded New Spain, absent during the Pueblo Revolt.
- **Self-declared polities** the poem has sections for (Transylvania, Westsylvania, Franklin, the East Florida and Gutiérrez–Magee republics, Fredonia, Indian Stream, the Bear Flag, Deseret, the Pico Act's Colorado, Jefferson Territory, Sequoyah, Absaroka, Jefferson) are drawn from vertex lists in the script, with a wavering edge. Deseret's follows the boundary recited in its constitution of 1849; several of the others are reconstructions from secondary descriptions and are approximate.
- **Cuts** (`CUTS`) subdivide the atoms where an old line crossed a modern state: the charter strips, the Delaware's west bank before Penn, Maine at the Kennebec, the Jersey division of 1676, Georgia at the Altamaha.

Indian nations' own boundaries are not drawn.

Insets (`GEO.insets`, section 5 of the script) put the District of Columbia and the places overseas in open water, the way Alaska and Hawaiʻi already sit in the corner. Only the District is enlarged, in the Atlantic off Maryland, with a hairline to where it is. The rest are at the mainland's own scale, or smaller only where they would not otherwise fit. Each sits in clear water: at least some 20 map units from the coasts and borders of the mainland, Alaska and Hawaiʻi, and 10 from any inset shown at the same date. The places on the Atlantic side sit together off Florida in their order on the globe: Cuba nearest (shrunk to ×0.6), Puerto Rico and the Virgin Islands beyond it to the south-east, and the Canal Zone southernmost, as the treaty's strip five miles either side of the canal, inside the coast of the isthmus. (`CUBA_AT = "B"` in the script puts a larger Cuba, ×0.9, in the Gulf instead.) The Pacific places are in the water west of Texas: the Philippines (×0.4) and the Trust Territory (×0.15), which never show together, between Alaska and Hawaiʻi; Guam and Samoa below them. To make that room Alaska is moved 40 units down and Hawaiʻi 106 east and 49 down, along the Rio Grande (`MOVE` in the script: every part of a shape lying in their boxes, with the label anchors and fades there), and the drawing is 712 units tall rather than the mainland frame's 663, grown at the foot only, so the mainland is drawn no smaller. Coastlines are Natural Earth's (the `world-atlas` package), with islands too small to see kept as dots; the District is the source maps' ten-mile square until Alexandria went back to Virginia in 1846, the present District after. When each shows, and in what colour, is the `OVERSEAS` table in `index.html`: an inset appears only while its place has a status there, and behaves like any other place on the map. The Trust Territory is the islands Natural Earth carries, not the two thousand it had; a section tagged `MP` outlines the Marianas within it.

## Rebuilding `geo.js`

```
git clone https://github.com/poezn/us-history-maps
npm install mapshaper topojson-client polylabel world-atlas
node build/build-geo.js /path/to/us-history-maps/GeoJSON
```

The script writes `geo.js` beside `index.html`. Polity labels, kinds, and the colonial assignments all live in the script.
