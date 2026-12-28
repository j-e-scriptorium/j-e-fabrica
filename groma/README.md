# Groma

A ruin surveyed by hand. The left panel is the ruin, walked in over-the-shoulder 3D; the right panel is squared paper that stays blank until the player rules something on it. Nothing tracks the walker's position. The plan is scored only on request, three times at most, by an assessor who must be visited at the way in; he returns a figure for the whole, one for each sheet, and a count of fissures rightly joined, and the last reading stands.

Prototype. Mouse and keyboard; no build step.

The walker goes by hand (`W` `A` `S` `D`), wanders on their own (`Space`), or walks one straight leg at a time and stops (`N`). They can be sent back to any peg they have driven, or to the way in. Footfalls sound once to the pace, so the count can be heard shortening on rubble and in water.

The eye rides close behind the walker's head and shortens its arm when there is rock behind, without ever changing its line of sight. `R` and `F` (or a drag on the view) tip the gaze up and down: down through a grate or over a brink, up through whatever is open overhead. `E` reads a thing left behind, or gets down to a fissure at the foot of the wall.

The paper has almost no toolbar. A click changes a square, rock to floor and back; a drag lays floor on each square it crosses, as it crosses it. The other mouse button — on one square, or dragged over several — opens a short menu at the pointer that asks what is there: a column (rock), a chasm, a grate, water, rubble, a stair, a fissure's mark, a peg, a note. Right-clicking a fissure's mark asks what it joins. Marks, pegs and whatever has just been right-dragged over are moved by dragging them. `Shift`-drag rubs floor out. *Stack* (`T`) shows the three sheets one above another, to be turned about, with stairs falling between them and claimed fissures drawn sheet to sheet.

## Files

```
index.html     the page: layout, styles, the two panels and the cards
world.js       the ground: the works as built, the slip that broke them, walking, seeing, scoring
view3d.js      the left panel (three.js): geometry, light, the figure, the eye
mapedit.js     the right panel: paper, laying and cutting floor, what the pointer menu acts on, marks, pegs, notes, the stacked view, the unsealed overlay
main.js        the surveyor: walking and wandering, the field-book, looking, pegs, chain, the pointer menu, the assay
selftest.js    node selftest.js — checks the ground and the scorer
vendor/        three.js r149 (MIT)
```

## How the ground is made

`world.js` holds two storeys **as built**, in ASCII, each symmetric about the column x = 19. The present-day ruin is derived from them in code: every cell with x ≥ `FAULT_X` moves by `SLIP_Y` paces north and `SLIP_L` levels down. Everything authored — lamps, fissure mouths, things to find — is placed in as-built coordinates and carried with its block. Where the two blocks now happen to abut open-to-open, there is a way through; everywhere else the plane between them is rendered as one scored face of stone, its grooves pitched along the slip.

The scorer (`score`) compares the squares the player has painted, measured in paces from the way in, with every open cell of the present-day ground, sheet by level. Any kind of floor counts as ground; the kind is not scored, and the player is told so.

- half strict overlap (intersection over union), half a tolerant match that forgives one pace either way;
- ground no walker can reach counts double;
- stairs are accepted on either of the two sheets they join;
- a quarter of the whole is the fissure claims (which mark joins which, or pinches out).

## Knobs

| Where | What |
| --- | --- |
| `world.js` `STOREY_A`, `STOREY_B` | the works as built |
| `world.js` `FAULT_X`, `SLIP_Y`, `SLIP_L` | where the break runs and how far it threw |
| `world.js` `makeCell` | pace inflation and walking speed on rubble, water, stairs |
| `world.js` `FINDS` | letters, carvings, the glass |
| `world.js` `score` | weights of plan against fissures, tolerance, weight of unreachable ground |
| `main.js` `NCHAINS`, `NPEGS`, `BASE` | chain throws, pegs, walking speed |
| `view3d.js` `ARM`, `ELEV`, `TILT` | how far behind the eye rides, how high, and how far it looks down |
| `main.js` `READINGS` | how many times the assessor will read the plan (the last reading stands) |
| `main.js` `assay` | rounding of the figures; where the assessor will receive it |
| `main.js` `lookAbout` | how far the wanderer sees (decides how much it bothers to walk) |

## Checking it

`node groma/selftest.js` prints the present-day plan of each level and verifies that stairs are flanked by rock, fissures run through rock, grates and fallen floors have ground beneath them, the wanderer can see all reachable ground and visit everything worth looking at, and a perfect plan scores exactly one.
