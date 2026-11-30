// EMBERFALL — make.fun program/v1 entrypoint (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with the kit's vendored library, so the judge can read the game.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: text budget for the dossier, at most
// 4 screenshots of 256 KiB each, game/ at most 993 entries / 48 MiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(msg: string): never {
  console.error(`main.ts: ${msg}`);
  process.exit(1);
}

// Copy the entry's payload into the output directory.
mkdirSync(outDir, { recursive: true });
const gameSrc = join(repoRoot, 'game');
if (!existsSync(gameSrc)) fail('game/ is missing from the repository');
cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
const shotsSrc = join(repoRoot, 'screenshots');
if (existsSync(shotsSrc)) cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });
else mkdirSync(join(outDir, 'screenshots'), { recursive: true });

// Quick local sanity pass before the library's own checks, so a mistake
// prints every problem at once instead of only the first.
const problems: string[] = [];
const countTree = (dir: string): { entries: number; bytes: number } => {
  let entries = 0, bytes = 0;
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      entries++;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) bytes += statSync(p).size;
      else problems.push(`dossier: game/${p.slice(gameSrc.length + 1)} is not a plain file`);
    }
  };
  walk(dir);
  return { entries, bytes };
};
const tree = countTree(gameSrc);
if (tree.entries > caps.game_max_files) problems.push(`dossier cap: game/ has ${tree.entries} entries (max ${caps.game_max_files})`);
if (tree.bytes > caps.game_max_bytes) problems.push(`dossier cap: game/ is ${tree.bytes} bytes (max ${caps.game_max_bytes})`);
if (!existsSync(join(gameSrc, 'index.html'))) problems.push('dossier: game/index.html is missing');
const shotNames = existsSync(shotsSrc)
  ? readdirSync(shotsSrc).filter((n) => !n.startsWith('.')).sort()
  : [];
if (shotNames.length === 0) problems.push('dossier: screenshots/ holds no image');
if (shotNames.length > DOSSIER_MAX_IMAGES) problems.push(`dossier cap: screenshots/ has ${shotNames.length} files (max ${DOSSIER_MAX_IMAGES})`);
for (const n of shotNames) {
  const sz = statSync(join(shotsSrc, n)).size;
  if (sz > DOSSIER_MAX_BYTES) problems.push(`dossier cap: screenshots/${n} is ${sz} bytes (max ${DOSSIER_MAX_BYTES})`);
}
if (problems.length > 0) {
  console.error('main.ts: no dossier.json written:');
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (err instanceof DossierError) fail(`no dossier.json written: ${err.message}`);
  throw err;
}

const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
console.log(`main.ts: wrote ${outDir}/dossier.json (${dossierBytes} bytes), game/ (${tree.entries} entries, ${tree.bytes} bytes), ${shotNames.length} screenshots`);
