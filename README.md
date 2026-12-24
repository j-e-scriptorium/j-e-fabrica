# the Fabrica

The workshop of St. Isidore University — sister site to [the Press](https://j-e-scriptorium.github.io/), which publishes books. Where the Press binds pages, the Workshop builds things that move, in two kinds: *schematics*, which are information-forward (maps, charts, and the games that quiz you on them), and *kinematics*, which are aesthetics-forward (games and films made for their own sake).

Live at whatever this repo's GitHub Pages URL is; `index.html` is the homepage.

## Layout

```
index.html, about.html, schematics.html, kinematics.html   the site shell (see assets/)
visualizations.html, recreations.html   redirects from the catalogs' old names
exhibit-*.html, about-*.html  one card page and one About page per exhibit
assets/                     shared header/footer, styles, logo, favicon
voyages/                    exhibit: Thirty-Two Journeys (an atlas)
school/                     exhibit: School (a mancala)
many-rooms/                 exhibit: Many Rooms (a sonnet-dating game), plus the corpus + pipeline behind it
lignum-vitae/               exhibit: Lignum Vitae (a duel of growing trees), plus its manual and headless tests
campus-magnus/              exhibit: Campus Magnus (the Plains peoples, 1700–1900), plus its data tables, model and review docs
strata/                     exhibit: Strata (a where-and-when game)
expansion-of-america/       exhibit: New States May Be Admitted (an epic of the map)
five-amorous-videos/        exhibit: Five Amorous Videos (an essay in five films), with the films in media/
groma/                      exhibit in progress: Groma (a ruin surveyed by hand); not yet in the catalogs
```

Each exhibit is self-contained in its own folder (its own `index.html`, plus whatever data/scripts it needs) and gets a small "&larr; the Fabrica" link back to the homepage. Exhibits are otherwise free to have their own look and feel — the shell only wraps the homepage, the catalog and About pages, and an exhibit that is itself an essay, like `five-amorous-videos/`, which sets `<base href="../">` so that the shell's links resolve from its folder (and its other links and media paths are written from the site root).

## Adding an exhibit

1. Build it in its own folder as `<name>/index.html` (+ any assets it needs, alongside it).
2. Add an entry to `schematics.html` or `kinematics.html` (copy an existing `.exhibit-entry` block). The title and glyph link to the exhibit's card page. Under the title, `<p class="exhibit-author">` names the makers as the About byline does (`by …`; separate roles on their own lines with `<br>`, e.g. `films by …<br>essay by …`). Finished work goes above the `<hr class="catalog-rule">`; unfinished work goes below it, marked with `<span class="status-tag wip">[WIP]</span>` after the title, and moves above the rule when it is done.
3. Add the card page, `exhibit-<name>.html` (copy an existing one): the same card alone, with an `h1` title.
4. Add `about-<name>.html` (copy an existing one). The byline credits the work's makers and says who wrote the notes (`By …; notes by A. Clanker.`). An exhibit that is itself an essay, like Five Amorous Videos, needs no About page: it carries its own byline, and its catalog entry has an Open link only.
5. Optionally add it to the homepage teaser list in `index.html`.

No build step, no server required for local dev — just open the HTML files, though the shared header/footer (`assets/fabrica-components.html`) is loaded via `fetch`, which needs `http://`, not `file://` (e.g. `python3 -m http.server`).
