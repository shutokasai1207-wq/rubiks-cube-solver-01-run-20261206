// Two-phase solver: phase 1 reaches the G1 subgroup (twist 0, flip 0, slice 0),
// phase 2 solves within G1. All cut-offs are node counts, never wall time,
// so two runs produce identical output.

import {
  MOVES, MOVE_NAMES, PHASE2_MOVES,
  parseFacelet, cloneCube, applyMove, isSolved,
  getTwist, getFlip, getSlice, getParity,
  getCornerPerm, getUDEdgePerm,
} from './cube.js';
import { buildMoveTables, buildPruningTables } from './tables.js';

let T = null;
export function initTables() {
  if (!T) {
    const mt = buildMoveTables();
    const pt = buildPruningTables(mt);
    T = { ...mt, ...pt };
  }
  return T;
}

// Node budgets (work only, deterministic).
const PHASE1_NODE_CAP = 4000000;
const PHASE2_NODE_CAP = 2400000;
const PHASE2_ATTEMPT_CAP = 80000;
const MAX_PHASE1_SOLUTIONS = 200;
const PHASE2_SWEEP3_CAP = 1500000;
const PHASE2_SWEEP3_TOTAL = 6000000;
const MAX_PHASE1_DEPTH = 12;
const MAX_PHASE2_DEPTH = 18;

// Same face as the previous move, or the opposite face in the wrong order
// (U then D is allowed, D then U is not: they commute, so one order suffices).
function faceOf(m) { return Math.floor(m / 3); }
function oppositeFace(f) { return (f + 3) % 6; }
function skipMove(m, lastMove) {
  if (lastMove < 0) return false;
  const f = faceOf(m);
  const lf = faceOf(lastMove);
  if (f === lf) return true;
  if (f === oppositeFace(lf) && f < lf) return true;
  return false;
}

// --- Phase 1: IDA* over (twist, flip, slice) ---
function phase1Heuristic(twist, flip, slice) {
  const a = T.sliceTwistPrun[slice * 2187 + twist];
  const b = T.sliceFlipPrun[slice * 2048 + flip];
  return a > b ? a : b;
}

// Depth-first search collecting up to `limit` solutions of exactly `depth`
// moves. Returns the number of solutions found (0 = none, -1 = node cap hit).
function phase1DFS(twist, flip, slice, depth, lastMove, path, out, limit, budget) {
  if (budget.nodes >= budget.cap) return -1;
  budget.nodes++;
  const h = phase1Heuristic(twist, flip, slice);
  if (h > depth) return 0;
  if (depth === 0) {
    if (h === 0) {
      out.push(path.slice());
      return 1;
    }
    return 0;
  }
  if (h === 0) return 0; // Reached G1 early: extending it only repeats a
  // shorter solution with extra G1 moves, so prune.
  const tBase = twist * 18;
  const fBase = flip * 18;
  const sBase = slice * 18;
  for (let m = 0; m < 18; m++) {
    if (skipMove(m, lastMove)) continue;
    path.push(m);
    const r = phase1DFS(
      T.twistMove[tBase + m], T.flipMove[fBase + m], T.sliceMove[sBase + m],
      depth - 1, m, path, out, limit, budget,
    );
    path.pop();
    if (r < 0) return -1;
    if (out.length >= limit) return out.length;
  }
  return out.length;
}

// Find phase-1 solutions from the minimal depth up to depth 12, up to 8 per
// depth. Deeper phase-1 solutions leave a shorter phase 2, and phase-2
// search cost grows exponentially with its depth, so collecting deep
// candidates is cheap insurance. Returns { solutions, aborted }.
function findPhase1(twist, flip, slice) {
  const budget = { nodes: 0, cap: PHASE1_NODE_CAP };
  const h0 = phase1Heuristic(twist, flip, slice);
  const solutions = [];
  for (let depth = h0; depth <= MAX_PHASE1_DEPTH; depth++) {
    if (solutions.length >= MAX_PHASE1_SOLUTIONS) break;
    const limit = Math.min(25, MAX_PHASE1_SOLUTIONS - solutions.length);
    const out = [];
    const path = [];
    const r = phase1DFS(twist, flip, slice, depth, -1, path, out, limit, budget);
    if (r < 0) return { solutions, aborted: true };
    solutions.push(...out);
  }
  return { solutions, aborted: false };
}

// --- Phase 2: IDA* inside G1 on the cubie, with pruning coordinates ---
const tmpCp = new Array(8);
const tmpCo = new Array(8);
const tmpEp = new Array(12);
const tmpEo = new Array(12);
// One move-ordering scratch array per search depth (recursion-safe).
const phase2Orders = [];
for (let i = 0; i < 20; i++) phase2Orders.push(new Int32Array(10));

function applyInPlace(c, mi) {
  const m = MOVES[mi];
  for (let i = 0; i < 8; i++) {
    tmpCp[i] = c.cp[m.cp[i]];
    tmpCo[i] = (c.co[m.cp[i]] + m.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    tmpEp[i] = c.ep[m.ep[i]];
    tmpEo[i] = (c.eo[m.ep[i]] + m.eo[i]) % 2;
  }
  for (let i = 0; i < 8; i++) { c.cp[i] = tmpCp[i]; c.co[i] = tmpCo[i]; }
  for (let i = 0; i < 12; i++) { c.ep[i] = tmpEp[i]; c.eo[i] = tmpEo[i]; }
}

// Inverse of move index m: power 1 <-> 3, power 2 is its own inverse.
function inverseMove(m) {
  return Math.floor(m / 3) * 3 + (2 - (m % 3));
}

function phase2Heuristic(cpPerm, epPerm, parity) {
  const a = T.cornerPermPrun[cpPerm * 2 + parity];
  const b = T.udEdgePermPrun[epPerm * 2 + parity];
  return a > b ? a : b;
}

// DFS collecting the first solution of exactly `depth` moves (or fewer if the
// cube is solved early). Returns the move list, null, or 'abort' on node cap.
// Moves are tried in order of increasing heuristic of the resulting state,
// which finds solutions much earlier inside each depth iteration.
function phase2DFS(cube, cpPerm, epPerm, parity, depth, lastMove, path, budget) {
  if (budget.nodes >= budget.cap) return 'abort';
  budget.nodes++;
  const h = phase2Heuristic(cpPerm, epPerm, parity);
  if (h === 0 && isSolved(cube)) return path.slice();
  if (depth === 0) return null;
  if (h > depth) return null;
  // Order the candidate moves by the heuristic of the state they reach.
  // Packed into one scratch array (no allocation): key = nh * 16 + slot.
  const order = phase2Orders[depth];
  let nOrder = 0;
  for (let k = 0; k < PHASE2_MOVES.length; k++) {
    const m = PHASE2_MOVES[k];
    if (skipMove(m, lastMove)) continue;
    const ncp = T.cornerPermMove[cpPerm * 10 + k];
    const nep = T.udEdgePermMove[epPerm * 10 + k];
    const npar = parity ^ ((m % 3 === 1) ? 0 : 1);
    const nh = phase2Heuristic(ncp, nep, npar);
    if (nh > depth - 1) continue;
    let j = nOrder;
    const key = nh * 16 + k;
    while (j > 0 && order[j - 1] > key) { order[j] = order[j - 1]; j--; }
    order[j] = key;
    nOrder++;
  }
  for (let i = 0; i < nOrder; i++) {
    const k = order[i] % 16;
    const m = PHASE2_MOVES[k];
    const ncp = T.cornerPermMove[cpPerm * 10 + k];
    const nep = T.udEdgePermMove[epPerm * 10 + k];
    const npar = parity ^ ((m % 3 === 1) ? 0 : 1);
    applyInPlace(cube, m);
    path.push(m);
    const r = phase2DFS(cube, ncp, nep, npar, depth - 1, m, path, budget);
    path.pop();
    applyInPlace(cube, inverseMove(m));
    if (r === 'abort') return 'abort';
    if (r !== null) return r;
  }
  return null;
}

// Solve the G1 cube within the shared node budget; returns a move list or null.
function findPhase2(cube, budget = { nodes: 0, cap: PHASE2_NODE_CAP }) {
  const cpPerm = getCornerPerm(cube);
  const epPerm = getUDEdgePerm(cube);
  const parity = getParity(cube);
  const h0 = phase2Heuristic(cpPerm, epPerm, parity);
  for (let depth = h0; depth <= MAX_PHASE2_DEPTH; depth++) {
    const r = phase2DFS(cube, cpPerm, epPerm, parity, depth, -1, [], budget);
    if (r === 'abort') return null;
    if (r !== null) return r;
  }
  return null;
}

// Debug exports (used by local tests only).
export const _debug = { findPhase1, findPhase2, phase1Heuristic, phase2Heuristic };

// --- Orchestration ---
// Merge consecutive moves on the same face (U U -> U2, U U' -> cancel, ...).
function simplify(moves) {
  const out = [];
  for (const m of moves) {
    const last = out.length - 1;
    if (last >= 0 && faceOf(out[last]) === faceOf(m)) {
      // Powers are stored as 0,1,2 for 1,2,3 quarter turns; combining adds
      // quarter turns mod 4, where 0 means the moves cancel.
      const total = ((out[last] % 3) + 1 + ((m % 3) + 1)) % 4;
      if (total === 0) {
        out.pop();
      } else {
        out[last] = faceOf(m) * 3 + (total - 1);
      }
    } else {
      out.push(m);
    }
  }
  return out;
}

// Solve one facelet string. Returns the move string, or '' when no solution
// was found inside the node budgets.
//
// Two passes over the phase-1 candidates. Pass 1 tries the shortest-looking
// candidates (by estimated total length) with a small node cap: easy cubes
// solve here in a few thousand nodes. Pass 2 tries the candidates with the
// largest phase-2 lower bound first (deep phase 1, short phase 2) with a
// larger cap: hard cubes only solve from deep phase-1 states, because their
// shallow states have a phase 2 far above the heuristic.
export function solve(facelets) {
  initTables();
  const start = parseFacelet(facelets);
  const twist = getTwist(start);
  const flip = getFlip(start);
  const slice = getSlice(start);
  const p1 = findPhase1(twist, flip, slice);
  const cands = [];
  for (const seq1 of p1.solutions) {
    const g1 = cloneCube(start);
    for (const m of seq1) applyMove(g1, m);
    const h = phase2Heuristic(getCornerPerm(g1), getUDEdgePerm(g1), getParity(g1));
    cands.push({ seq1, g1, h, lower: seq1.length + h });
  }
  let best = null;
  let spent = 0;
  const tried = new Set();
  const attempt = (cand, cap) => {
    tried.add(cand);
    const budget = { nodes: 0, cap };
    const seq2 = findPhase2(cand.g1, budget);
    spent += budget.nodes;
    if (seq2 === null) return;
    const total = cand.seq1.concat(seq2);
    if (best === null || total.length < best.length) best = total;
  };
  const minLowerUntried = () => {
    let m = Infinity;
    for (const c of cands) if (!tried.has(c) && c.lower < m) m = c.lower;
    return m;
  };
  // Sweep 1: shortest estimated total first, small cap. Most phase-2
  // solutions need well under this cap, so sweeping many candidates cheaply
  // finds the easy ones; failures cost only the small cap.
  const byLower = [...cands].sort((a, b) => (a.lower - b.lower) || (a.seq1.length - b.seq1.length));
  for (const cand of byLower) {
    if (tried.size >= 20) break;
    if (best !== null && best.length <= 20) break;
    if (spent >= PHASE2_NODE_CAP) break;
    attempt(cand, PHASE2_ATTEMPT_CAP);
  }
  // Sweep 2: only when sweep 1 found nothing good. Largest phase-2 lower
  // bound first (deep phase 1, short phase 2), larger cap.
  if (best === null || best.length > 22) {
    const byH = [...cands].sort((a, b) => (b.h - a.h) || (a.seq1.length - b.seq1.length));
    for (const cand of byH) {
      if (tried.has(cand)) continue;
      if (tried.size >= 15) break;
      if (spent >= PHASE2_NODE_CAP) break;
      if (best !== null && minLowerUntried() >= best.length) break;
      attempt(cand, PHASE2_ATTEMPT_CAP * 6);
    }
  }
  // Sweep 3: only for cubes still above 22 moves. Retry the most promising
  // candidates (lowest estimated total first) with a much larger cap; the
  // earlier sweeps already secured a good solution for easy cubes, so this
  // cannot hurt them.
  if (best === null || best.length > 22) {
    const byLower = [...cands].sort((a, b) => (a.lower - b.lower) || (a.seq1.length - b.seq1.length));
    let extra = 0;
    for (const cand of byLower) {
      if (extra >= PHASE2_SWEEP3_TOTAL) break;
      if (best !== null && best.length <= 22) break;
      if (best !== null && cand.lower >= best.length) continue;
      const budget = { nodes: 0, cap: PHASE2_SWEEP3_CAP };
      const seq2 = findPhase2(cand.g1, budget);
      extra += budget.nodes;
      if (seq2 === null || seq2 === 'abort') continue;
      const total = cand.seq1.concat(seq2);
      if (best === null || total.length < best.length) best = total;
    }
  }
  if (best === null) return '';
  if (best === null) return '';
  const simple = simplify(best);
  // Verify the simplified sequence really solves the cube; else use raw.
  const check = cloneCube(start);
  for (const m of simple) applyMove(check, m);
  const finalMoves = isSolved(check) ? simple : best;
  return finalMoves.map((m) => MOVE_NAMES[m]).join(' ');
}
