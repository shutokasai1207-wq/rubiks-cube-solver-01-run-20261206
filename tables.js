// Move tables and pruning tables for the two-phase solver.
// All tables are built once at startup from the cube model in cube.js.

import {
  MOVES, PHASE2_MOVES,
  getTwist, getFlip, getSlice, getURFtoDLF, getURtoDF, getParity,
  cubeFromTwist, cubeFromFlip, cubeFromSlice, cubeFromURFtoDLF, cubeFromURtoDF,
  applyMove, cloneCube,
} from './cube.js';

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_URF = 336;
const N_URT = 132;

// Build a move table for one coordinate: table[coord * 18 + move] = new coord.
function buildMoveTable(size, fromCoord, getCoord) {
  const table = new Uint16Array(size * 18);
  for (let c = 0; c < size; c++) {
    const base = c * 18;
    for (let m = 0; m < 18; m++) {
      const cube = fromCoord(c);
      applyMove(cube, m);
      table[base + m] = getCoord(cube);
    }
  }
  return table;
}

export function buildMoveTables() {
  const twistMove = buildMoveTable(N_TWIST, cubeFromTwist, getTwist);
  const flipMove = buildMoveTable(N_FLIP, cubeFromFlip, getFlip);
  const sliceMove = buildMoveTable(N_SLICE, cubeFromSlice, getSlice);
  const urfMove = buildMoveTable(N_URF, cubeFromURFtoDLF, getURFtoDLF);
  const urtMove = buildMoveTable(N_URT, cubeFromURtoDF, getURtoDF);
  const cornerPermMove = buildPermMoveTable(PHASE2_MOVES.map((m) => MOVES[m].cp));
  const udEdgePermMove = buildPermMoveTable(PHASE2_MOVES.map((m) => MOVES[m].ep));
  return { twistMove, flipMove, sliceMove, urfMove, urtMove, cornerPermMove, udEdgePermMove };
}

// Breadth-first search filling a pruning table over (slice, coord) with 18 moves.
// Table index is slice * nCoord + coord; value is the distance from (0, 0).
function bfsPhase1(nCoord, coordMove, sliceMove) {
  const size = N_SLICE * nCoord;
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  table[0] = 0;
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const state = queue[head++];
    const depth = table[state];
    const slice = Math.floor(state / nCoord);
    const coord = state % nCoord;
    const sBase = slice * 18;
    const cBase = coord * 18;
    for (let m = 0; m < 18; m++) {
      const ns = sliceMove[sBase + m] * nCoord + coordMove[cBase + m];
      if (table[ns] === 255) {
        table[ns] = depth + 1;
        queue[tail++] = ns;
      }
    }
  }
  return table;
}

// BFS over (urf, urt, parity) with phase-2 moves only, starting from the
// solved coordinate (urf 3, urt 4, parity 0). This joint table is much
// stronger than the two marginal tables (max depth 9 vs 6 and 4), because it
// tracks three corners and two edges together. Index: (urf*132 + urt)*2 + parity.
function buildJointPrun(mt) {
  const size = N_URF * N_URT * 2;
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  const start = (3 * N_URT + 4) * 2;
  table[start] = 0;
  queue[0] = start;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const state = queue[head++];
    const depth = table[state];
    const parity = state % 2;
    const tmp = Math.floor(state / 2);
    const urt = tmp % N_URT;
    const urf = Math.floor(tmp / N_URT);
    const uBase = urf * 18;
    const dBase = urt * 18;
    for (let k = 0; k < PHASE2_MOVES.length; k++) {
      const m = PHASE2_MOVES[k];
      const np = parity ^ ((m % 3 === 1) ? 0 : 1);
      const ns = (mt.urfMove[uBase + m] * N_URT + mt.urtMove[dBase + m]) * 2 + np;
      if (table[ns] === 255) {
        table[ns] = depth + 1;
        queue[tail++] = ns;
      }
    }
  }
  return table;
}

export function buildPruningTables(mt) {
  const sliceTwistPrun = bfsPhase1(N_TWIST, mt.twistMove, mt.sliceMove);
  const sliceFlipPrun = bfsPhase1(N_FLIP, mt.flipMove, mt.sliceMove);
  const jointPrun = buildJointPrun(mt);
  const cornerPermPrun = bfsPermPrun(mt.cornerPermMove);
  const udEdgePermPrun = bfsPermPrun(mt.udEdgePermMove);
  return { sliceTwistPrun, sliceFlipPrun, jointPrun, cornerPermPrun, udEdgePermPrun };
}

// --- Permutation move tables (phase-2 moves only) ---
// A permutation coordinate (corner perm or UD-edge perm, 8! = 40320) moves by
// composing with the move's own permutation: new[i] = old[movePerm[i]].
// Built allocation-free with Lehmer decode/encode on scratch arrays.
const FACT8 = [1, 1, 2, 6, 24, 120, 720, 5040];
function lehmerDecode(idx, out, slots) {
  for (let i = 0; i < 8; i++) slots[i] = i;
  let rem = idx;
  for (let i = 0; i < 8; i++) {
    const f = FACT8[7 - i];
    const rank = Math.floor(rem / f);
    rem -= rank * f;
    out[i] = slots[rank];
    for (let j = rank; j < 7 - i; j++) slots[j] = slots[j + 1];
  }
}
function lehmerEncode(arr) {
  let idx = 0;
  for (let i = 0; i < 8; i++) {
    let rank = 0;
    for (let j = i + 1; j < 8; j++) if (arr[j] < arr[i]) rank++;
    idx = idx * (8 - i) + rank;
  }
  return idx;
}
function buildPermMoveTable(movePerms) {
  const size = 40320;
  const table = new Uint16Array(size * 10);
  const perm = new Int32Array(8);
  const slots = new Int32Array(8);
  const next = new Int32Array(8);
  for (let c = 0; c < size; c++) {
    lehmerDecode(c, perm, slots);
    for (let k = 0; k < 10; k++) {
      const mp = movePerms[k];
      for (let i = 0; i < 8; i++) next[i] = perm[mp[i]];
      table[c * 10 + k] = lehmerEncode(next);
    }
  }
  return table;
}

// BFS over (permCoord, parity) with phase-2 moves. Parity is the move parity
// (flips on quarter turns), which equals the corner permutation parity.
function bfsPermPrun(moveTable) {
  const size = 40320 * 2;
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  table[0] = 0;
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const state = queue[head++];
    const depth = table[state];
    const parity = state % 2;
    const coord = Math.floor(state / 2);
    const base = coord * 10;
    for (let k = 0; k < 10; k++) {
      const m = PHASE2_MOVES[k];
      const np = parity ^ ((m % 3 === 1) ? 0 : 1);
      const ns = moveTable[base + k] * 2 + np;
      if (table[ns] === 255) {
        table[ns] = depth + 1;
        queue[tail++] = ns;
      }
    }
  }
  return table;
}
