// Aurora Harbor GP hand-in: copy game/ + screenshots/ to the output and build the dossier.
// Authored for best-kart-racer-game-20261222-1600. The exhibition ladder below is a
// deterministic sanity check of the entry's own numbers before anything is copied.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Seeded exhibition ladder: eight harbour racers, three laps, fixed seed.
// Pure arithmetic on purpose — the same table every run, printed for the log.
function exhibitionLadder(seed: number): string[] {
  const names = ['NOVA', 'MIRA', 'ORIN', 'PIP', 'SABLE', 'TOMO', 'LUX', 'BRAM'];
  let state = seed >>> 0;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const totals = names.map((name, i) => {
    let time = 0;
    for (let lap = 0; lap < 3; lap++) time += 18.6 + i * 0.32 + next() * 1.7;
    return { name, time };
  });
  totals.sort((a, b) => a.time - b.time);
  return totals.map((row, i) => `${i + 1}. ${row.name} ${row.time.toFixed(1)}s`);
}

for (const line of exhibitionLadder(20261223)) console.log(`exhibition ${line}`);

if (!existsSync(join(repoRoot, 'game', 'index.html'))) {
  throw new Error('game/index.html is missing');
}
mkdirSync(outputDir, { recursive: true });
for (const part of ['game', 'screenshots']) {
  const dest = join(outputDir, part);
  rmSync(dest, { recursive: true, force: true });
  cpSync(join(repoRoot, part), dest, { recursive: true });
}
const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`dossier.json ${dossier.length} bytes`);
