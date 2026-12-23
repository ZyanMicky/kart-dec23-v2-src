// Deterministic self-test: same seed, same race; items work; somebody finishes first.
import { createRace, startCountdown, stepRace, useItem, playerKart, raceStandings } from './game/src/race.js';
import { ITEM_CATALOG } from './game/src/items.js';

function autopilotInput(race) {
  const player = playerKart(race);
  const target = Math.sin(race.raceTime * 0.4) * 0.45;
  return {
    steer: Math.max(-1, Math.min(1, (target - player.x) * 2)),
    accelerate: true,
    brake: false,
    drift: Math.abs(target - player.x) > 0.55 && player.speed > 1700,
  };
}

function runRace(seed) {
  const race = createRace(seed);
  startCountdown(race);
  let steps = 0;
  while (race.phase !== 'finished' && steps < 60 * 420) {
    if (race.phase === 'racing' && playerKart(race).item && steps % 90 === 0) useItem(race, playerKart(race));
    stepRace(race, autopilotInput(race), 1 / 60);
    steps++;
  }
  return { race, steps };
}

function fingerprint(race) {
  return raceStandings(race).map((r) => `${r.position}:${r.name}:${r.finishedAt?.toFixed(2) ?? 'dnf'}`).join('|')
    + '#' + race.karts.map((k) => k.raceDist.toFixed(1)).join(',');
}

const a = runRace(424242);
const b = runRace(424242);
const checks = [];
const check = (name, ok) => checks.push([name, ok]);

check('race finishes', a.race.phase === 'finished');
check('deterministic same-seed fingerprint', fingerprint(a.race) === fingerprint(b.race));
const positions = raceStandings(a.race).map((r) => r.position);
check('positions unique 1-8', new Set(positions).size === 8 && Math.min(...positions) === 1 && Math.max(...positions) === 8);
check('player crossed finish', playerKart(a.race).finishedAt !== null);
check('eight karts on grid', a.race.karts.length === 8);
check('three laps recorded', playerKart(a.race).lap === 3);

// Every item in the catalog must do something observable.
for (const itemId of Object.keys(ITEM_CATALOG)) {
  const race = createRace(99);
  startCountdown(race);
  for (let i = 0; i < 60 * 5; i++) stepRace(race, { steer: 0, accelerate: true, brake: false, drift: false }, 1 / 60);
  const player = playerKart(race);
  player.item = itemId;
  const before = JSON.stringify([player.boostTime, player.shieldTime, player.crownTime, race.gulls.length, race.slicks.length]);
  const used = useItem(race, player);
  const after = JSON.stringify([player.boostTime, player.shieldTime, player.crownTime, race.gulls.length, race.slicks.length]);
  check(`item ${itemId} works`, used && before !== after && player.item === null);
}

let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
  if (!ok) failed++;
}
console.log(`standings ${fingerprint(a.race)}`);
console.log(`steps ${a.steps} raceTime ${a.race.raceTime.toFixed(1)}s`);
if (failed) process.exit(1);
console.log('SELFTEST PASS');
