// Entry point: solve every cube in the input directory and write answers.
// Input/output directories come from MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR,
// defaulting to /input and /output. Output directories are created with
// mkdirSync only (never removed).

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { solve, initTables } from './search.js';

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

initTables();

const ids = readdirSync(inputDir).filter((name) => name.startsWith('i')).sort();
for (const id of ids) {
  const cubeText = readFileSync(join(inputDir, id, 'cube.txt'), 'utf8');
  const solution = solve(cubeText);
  const outDir = join(outputDir, id);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'solution.txt'), solution + '\n', 'utf8');
}
