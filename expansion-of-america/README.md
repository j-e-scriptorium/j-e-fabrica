# The Expansion of America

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

`geo.js` holds one table of deduplicated shapes (SVG paths in an Albers USA projection, each with a label anchor), one table of polities (a label and a kind: state, organised territory, colony, Spanish, French, and so on), and a list of dated snapshots, each a list of features: a shape, a polity, and, where the polity's claim outran its government, the name of a fade and the modern state whose centre should carry the label. `GEO.fx` gives each fade as a line across the map with an opacity at either end.

- **1789–1959**: Michael Porath's `us-history-maps` (github.com/poezn/us-history-maps), 141 GeoJSON snapshots made for his "Manifest Destiny" project and derived in turn from the maps in Wikipedia's "Territorial evolution of the United States". That repository carries no licence statement.
- **1783–1787 and 1893**: derived from neighbouring snapshots in the same dataset by relabelling.
- **1565–1777**: assembled by the build script from the same shapes. The 1789 and 1959 layers are overlaid to cut the continent into pieces, a hand-drawn polygon separates Plymouth from Massachusetts Bay, and each colonial date assigns pieces to polities. Colonies therefore appear in their modern outlines, and claims are approximate.
- **Claims that outran any government** are drawn fading out. A colony or state whose charter ran west "from sea to sea" keeps the country behind it as far as the Mississippi (Virginia has Kentucky until 1792, North Carolina has Tennessee until 1790, Georgia has Alabama and Mississippi until 1802), fading from the mountains to the river; Virginia's claim northwest of the Ohio, and the strips of Connecticut (41°–42°) and Massachusetts (42°–43°43′) across it, fade from the Pennsylvania line. The French claim east of the Mississippi is laid over these, fading eastward from the river. Louisiana, French, Spanish and American, fades westward from the river until the treaty of 1819 gave it a western limit; New Spain and Mexico fade northward until 1848. The lines the fades run along are a handful of reference points in the build script, chosen by eye.

Indian nations' own boundaries are not drawn. Overseas possessions other than Alaska and Hawaiʻi are not drawn either; the page lists them under the map with their status at the date shown.

## Rebuilding `geo.js`

```
git clone https://github.com/poezn/us-history-maps
npm install mapshaper topojson-client polylabel
node build/build-geo.js /path/to/us-history-maps/GeoJSON
```

The script writes `geo.js` beside `index.html`. Polity labels, kinds, and the colonial assignments all live in the script.
