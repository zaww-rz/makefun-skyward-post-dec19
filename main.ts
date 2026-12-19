// main.ts — SKYWARD POST hand-in program for the make.fun flight-game bounty.
// Copies the static game and its screenshots into the output directory and
// writes the dossier the judge reads, using the kit's vendored builder.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate's caps for this bounty: 160 KiB of dossier text, at most 4
// screenshots of 256 KiB, at most 993 game entries totalling 48 MiB.
const BOUNTY_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
};

function copyEntryTree(name: string): void {
  const destination = join(outputDir, name);
  rmSync(destination, { recursive: true, force: true });
  cpSync(join(repoRoot, name), destination, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyEntryTree('game');
copyEntryTree('screenshots');

const dossierBytes = buildDossier(outputDir, BOUNTY_CAPS);
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log(`SKYWARD POST handed in: game/ + screenshots/ copied to ${outputDir}, dossier.json ${dossierBytes.length} bytes.`);
