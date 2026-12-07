# Rubik's Cube Solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/shutokasai1207-wq/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/u/tidy-orca-74-5723)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/shutokasai1207-wq/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/u/tidy-orca-74-5723)

A from-scratch Kociemba two-phase Rubik's Cube solver for the
`rubiks-cube-solver-01-run-20261206` competition on make.fun.

## How it works

- Cubie model (`cube.js`): corner/edge permutation and orientation, with the
  six quarter-turn move tables and all 18 moves composed from them.
- Pruning tables (`tables.js`): slice/twist, slice/flip, and a joint
  corner/edge-permutation table for phase 2, all built by BFS at startup.
- Search (`search.js`): phase 1 IDA* into the G1 subgroup, then phase 2 IDA*
  inside G1. Phase-1 candidates are tried in three sweeps with deterministic
  node-count budgets (no wall clock anywhere), keeping the shortest solution
  found. Solutions are simplified and verified against the cube before output.

## Usage

```sh
node main.ts
```

Reads cubes from `MAKEFUN_INPUT_DIR` (default `/input`) and writes one
`solution.txt` per instance into `MAKEFUN_OUTPUT_DIR` (default `/output`).

## Results (local practice set)

- Score 599,623 (house baseline 585,405) — 10/10 solved.
- Total runtime ~13 s for 10 cubes (60 s wall budget).

## License

MIT. See [LICENSE](LICENSE).
