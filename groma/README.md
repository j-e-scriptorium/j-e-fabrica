# Groma

A ruin surveyed by hand. The left panel is the ruin, walked in over-the-shoulder 3D; the right panel is squared paper that stays blank until the player rules something on it. Nothing tracks the walker's position. The plan is scored only on request, as a single figure, by an assessor who must be visited at the way in.

Prototype. Mouse and keyboard; no build step.

The walker goes by hand (`W` `A` `S` `D`), wanders on their own (`Space`), or walks one straight leg at a time and stops (`N`). They can be sent back to any peg they have driven, or to the way in. Footfalls sound once to the pace, so the count can be heard shortening on rubble and in water. On the paper, boxes can be copied (`Ctrl`+`D`) and flipped (`F`) as well as moved and stretched.

## Files

```
index.html     the page: layout, styles, the two panels and the cards
world.js       the ground: the works as built, the slip that broke them, walking, seeing, scoring
view3d.js      the left panel (three.js): geometry, light, the figure, the eye
mapedit.js     the right panel: paper, boxes, marks, links, pegs, notes, the unsealed overlay
main.js        the surveyor: walking and wandering, the field-book, looking closer, pegs, chain, the assay
selftest.js    node selftest.js — checks the ground and the scorer
vendor/        three.js r149 (MIT)
```

## How the ground is made

`world.js` holds two storeys **as built**, in ASCII, each symmetric about the column x = 19. The present-day ruin is derived from them in code: every cell with x ≥ `FAULT_X` moves by `SLIP_Y` paces north and `SLIP_L` levels down. Everything authored — lamps, fissure mouths, things to find — is placed in as-built coordinates and carried with its block. Where the two blocks now happen to abut open-to-open, there is a way through; everywhere else the plane between them is rendered as one scored face of stone, its grooves pitched along the slip.

The scorer (`score`) compares the player's boxes, measured in paces from the way in, with every open cell of the present-day ground, sheet by level:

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
| `main.js` `assay` | rounding of the figure; where the assessor will receive it |
| `main.js` `lookAbout` | how far the wanderer sees (decides how much it bothers to walk) |

## Checking it

`node groma/selftest.js` prints the present-day plan of each level and verifies that stairs are flanked by rock, fissures run through rock, grates and fallen floors have ground beneath them, the wanderer can see all reachable ground and visit everything worth looking at, and a perfect plan scores exactly one.
