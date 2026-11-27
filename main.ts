// Ember Island Courier — the entrypoint (Node 22, standard library only).
// Turn B note: the dossier is written here, and its byte count is logged.
// The game itself is plain static files under game/ (game/index.html and its
// ES modules, hand-written WebGL, no library, no network request). This program
// hands the game in: it copies game/ and screenshots/ from beside this file
// into the output directory and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library.
//
// Run it outside the grader with MAKEFUN_OUTPUT_DIR standing in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// Caps from the scorer's gate: at most 4 screenshots, each at most 256 KiB;
// game/ at most 993 files and 48 MiB in all; no path under game/ over 1000 bytes.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Ember Island Courier: wrote ${outDir}/dossier.json (${dossier.length} bytes)`);
