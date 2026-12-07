// Cube model: cubie representation with corner/edge permutation + orientation.
// Facelet order is Kociemba's: faces U, R, F, D, L, B, nine facelets each.
// Corners: URF UFL ULB UBR DFR DLF DBL DRB (0..7).
// Edges: UR UF UL UB DR DF DL DB FR FL BL BR (0..11).

export const FACES = 'URFDLB';

// Facelet index of each corner's three stickers: [U/D facelet, then the other two].
// f(face, n) = 9 * faceIndex + (n - 1).
const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
export const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)],
  [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)],
  [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)],
  [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)],
  [f('D', 9), f('R', 9), f('B', 7)],
];
export const EDGE_FACELET = [
  [f('U', 6), f('R', 2)],
  [f('U', 8), f('F', 2)],
  [f('U', 4), f('L', 2)],
  [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)],
  [f('D', 2), f('F', 8)],
  [f('D', 4), f('L', 8)],
  [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)],
  [f('F', 4), f('L', 6)],
  [f('B', 6), f('L', 4)],
  [f('B', 4), f('R', 6)],
];

// Colour sets of each cubie, in the same order as the facelet lists above.
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six clockwise quarter turns (U R F D L B) as cubie permutations.
// Applying move m to cube c: newCp[i] = c.cp[m.cp[i]],
// newCo[i] = (c.co[m.cp[i]] + m.co[i]) % 3, and likewise for edges mod 2.
export const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// Compose two moves: apply a first, then b. Returns a fresh move object.
function composeMove(a, b) {
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[i] = a.cp[b.cp[i]];
    co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[i] = a.ep[b.ep[i]];
    eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return { cp, co, ep, eo };
}

// All 18 moves: face order U R F D L B, each with power 1, 2, 3 (', 2, plain).
// Move index = face * 3 + (power - 1). Names: U U2 U' R R2 R' ...
export const MOVE_NAMES = [];
export const MOVES = [];
for (let face = 0; face < 6; face++) {
  const q = BASIC[face];
  const q2 = composeMove(q, q);
  const q3 = composeMove(q2, q);
  const names = [FACES[face], FACES[face] + '2', FACES[face] + "'"];
  for (let p = 0; p < 3; p++) {
    MOVES.push(p === 0 ? q : p === 1 ? q2 : q3);
    MOVE_NAMES.push(names[p]);
  }
}
// Phase-2 moves only: U U2 U' D D2 D' R2 L2 F2 B2 (indices into MOVES).
export const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

// Parse a 54-letter facelet string into cubie form.
// Corner orientation: index (0..2) of the sticker carrying the cubie's U/D colour.
// Edge orientation: 0 when the sticker on the first listed facelet carries the
// cubie's primary colour (U/D for U/D edges, F/B for middle-slice edges).
export function parseFacelet(str) {
  const s = str.trim();
  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    const fl = CORNER_FACELET[i];
    const cols = [s[fl[0]], s[fl[1]], s[fl[2]]].sort().join('');
    let cubie = -1;
    for (let j = 0; j < 8; j++) {
      if (CORNER_COLOR[j].split('').sort().join('') === cols) { cubie = j; break; }
    }
    cp[i] = cubie;
    const primary = CORNER_COLOR[cubie][0]; // 'U' or 'D'
    co[i] = s[fl[0]] === primary ? 0 : s[fl[1]] === primary ? 1 : 2;
  }
  for (let i = 0; i < 12; i++) {
    const fl = EDGE_FACELET[i];
    const cols = [s[fl[0]], s[fl[1]]].sort().join('');
    let cubie = -1;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLOR[j].split('').sort().join('') === cols) { cubie = j; break; }
    }
    ep[i] = cubie;
    const primary = EDGE_COLOR[cubie][0];
    eo[i] = s[fl[0]] === primary ? 0 : 1;
  }
  return { cp, co, ep, eo };
}

// Apply move (index into MOVES) to a cubie object, in place.
export function applyMove(c, mi) {
  const m = MOVES[mi];
  const cp = c.cp; const co = c.co; const ep = c.ep; const eo = c.eo;
  const ncp = new Array(8); const nco = new Array(8);
  const nep = new Array(12); const neo = new Array(12);
  for (let i = 0; i < 8; i++) {
    ncp[i] = cp[m.cp[i]];
    nco[i] = (co[m.cp[i]] + m.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    nep[i] = ep[m.ep[i]];
    neo[i] = (eo[m.ep[i]] + m.eo[i]) % 2;
  }
  c.cp = ncp; c.co = nco; c.ep = nep; c.eo = neo;
  return c;
}

export function cloneCube(c) {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

// --- Coordinates (Kociemba two-phase) ---
// twist: corner orientations as a base-3 number over the first 7 corners.
// flip: edge orientations as a base-2 number over the first 11 edges.
// slice: positions of the 4 middle-slice edges (FR, FL, BL, BR = edges 8..11)
//   among the 12 edge slots, as a combination index C(12,4) = 495.
// urftodlf: positions of corners URF, UFL, DLF (0, 1, 5) among 8 slots: 8*7*6.
// urtodf: positions of edges UR, DF (0, 5) among 12 slots: 12*11.
// parity: parity of the corner permutation (0 even, 1 odd).

export function getTwist(c) {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + c.co[i];
  return t;
}
export function getFlip(c) {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + c.eo[i];
  return f;
}
export function getSlice(c) {
  // Colex rank of the set {11 - pos} over the 4 slice-edge positions,
  // so the solved cube (slice edges at positions 8..11) has index 0.
  const q = [];
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) q.push(11 - i);
  q.sort((a, b) => a - b);
  let idx = 0;
  for (let j = 0; j < 4; j++) idx += binom(q[j], j + 1);
  return idx;
}
function binom(n, k) {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}
export function getURFtoDLF(c) {
  // Positions of corners 0, 1, 5 in the corner permutation.
  let idx = 0;
  const pos = [-1, -1, -1];
  for (let i = 0; i < 8; i++) {
    if (c.cp[i] === 0) pos[0] = i;
    else if (c.cp[i] === 1) pos[1] = i;
    else if (c.cp[i] === 5) pos[2] = i;
  }
  // Lehmer-style code over remaining slots.
  const used = new Array(8).fill(false);
  for (let j = 0; j < 3; j++) {
    let rank = 0;
    for (let i = 0; i < pos[j]; i++) if (!used[i]) rank++;
    idx = idx * (8 - j) + rank;
    used[pos[j]] = true;
  }
  return idx;
}
export function getURtoDF(c) {
  let idx = 0;
  const pos = [-1, -1];
  for (let i = 0; i < 12; i++) {
    if (c.ep[i] === 0) pos[0] = i;
    else if (c.ep[i] === 5) pos[1] = i;
  }
  const used = new Array(12).fill(false);
  for (let j = 0; j < 2; j++) {
    let rank = 0;
    for (let i = 0; i < pos[j]; i++) if (!used[i]) rank++;
    idx = idx * (12 - j) + rank;
    used[pos[j]] = true;
  }
  return idx;
}
export function getParity(c) {
  let inv = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (c.cp[i] > c.cp[j]) inv++;
  return inv % 2;
}

// --- Decoding coordinates back into (partial) cubies, for move-table building ---
export function cubeFromTwist(t) {
  const co = new Array(8);
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = t % 3;
    sum += co[i];
    t = Math.floor(t / 3);
  }
  co[7] = (3 - (sum % 3)) % 3;
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co, ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) };
}
export function cubeFromFlip(f) {
  const eo = new Array(12);
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    eo[i] = f % 2;
    sum += eo[i];
    f = Math.floor(f / 2);
  }
  eo[11] = sum % 2;
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo };
}
export function cubeFromSlice(s) {
  // Decode colex rank into the 4 positions holding slice edges.
  const q = [0, 0, 0, 0];
  let rem = s;
  for (let j = 3; j >= 0; j--) {
    let v = j === 3 ? 11 : q[j + 1] - 1;
    while (binom(v, j + 1) > rem) v--;
    q[j] = v;
    rem -= binom(v, j + 1);
  }
  const ep = new Array(12).fill(-1);
  const slicePos = q.map((v) => 11 - v);
  let si = 0;
  for (let i = 0; i < 12; i++) {
    if (slicePos.includes(i)) ep[i] = 8 + si++;
    else ep[i] = -1;
  }
  // Fill non-slice slots with non-slice edges in order (assignment is irrelevant
  // for the slice coordinate, only the position set matters).
  let ei = 0;
  for (let i = 0; i < 12; i++) if (ep[i] === -1) ep[i] = ei++;
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep, eo: new Array(12).fill(0) };
}
export function cubeFromURFtoDLF(u) {
  return decodeURF(u);
}
function decodeURF(u) {
  // u = ((r0) * 7 + r1) * 6 + r2 where rj is the rank among remaining slots.
  const r2 = u % 6; const r1 = Math.floor(u / 6) % 7; const r0 = Math.floor(u / 42);
  const ranks = [r0, r1, r2];
  const slots = [0, 1, 2, 3, 4, 5, 6, 7];
  const pos = [];
  for (let j = 0; j < 3; j++) pos.push(slots.splice(ranks[j], 1)[0]);
  const cp = new Array(8).fill(-1);
  const corners = [0, 1, 5];
  for (let j = 0; j < 3; j++) cp[pos[j]] = corners[j];
  let ci = 2;
  for (let i = 0; i < 8; i++) if (cp[i] === -1) { while (corners.includes(ci)) ci++; cp[i] = ci++; }
  return { cp, co: new Array(8).fill(0), ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: new Array(12).fill(0) };
}
export function cubeFromURtoDF(u) {
  const r1 = u % 11; const r0 = Math.floor(u / 11);
  const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const pos = [slots.splice(r0, 1)[0], slots.splice(r1, 1)[0]];
  const ep = new Array(12).fill(-1);
  const edges = [0, 5];
  for (let j = 0; j < 2; j++) ep[pos[j]] = edges[j];
  let ei = 1;
  for (let i = 0; i < 12; i++) if (ep[i] === -1) { while (edges.includes(ei)) ei++; ep[i] = ei++; }
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: new Array(8).fill(0), ep, eo: new Array(12).fill(0) };
}

// --- Permutation coordinates for the phase-2 heuristic ---
// Lehmer code of the first n entries of an array of distinct values.
export function permToIndex(arr, n) {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let rank = 0;
    for (let j = i + 1; j < n; j++) if (arr[j] < arr[i]) rank++;
    idx = idx * (n - i) + rank;
  }
  return idx;
}
// Corner permutation (8! = 40320) and UD-edge permutation (8! = 40320).
// In G1 the eight UD edges (UR..DB) stay in the eight UD slots, so the
// UD-edge permutation is closed under phase-2 moves.
export function getCornerPerm(c) {
  return permToIndex(c.cp, 8);
}
export function getUDEdgePerm(c) {
  return permToIndex(c.ep, 8);
}
