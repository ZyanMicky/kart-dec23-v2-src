// Game entry: input, fixed-step loop, menus, touch controls and screenshot staging.
import { createRace, startCountdown, stepRace, useItem, playerKart } from './race.js';
import { drawRace } from './render.js';
import { HarborAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const fallback = document.getElementById('fallback');
if (fallback) fallback.remove();

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261223);
let race = createRace(seed);
const audio = new HarborAudio();
const keys = new Set();
let touchMode = false;
let pointerSteer = 0;
let pointerDrive = false;

function currentInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0) + pointerSteer,
    accelerate: keys.has('ArrowUp') || keys.has('KeyW') || pointerDrive || touchMode,
    brake: keys.has('ArrowDown') || keys.has('KeyS'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX'),
  };
}

function beginRace() {
  audio.unlock();
  if (race.phase === 'finished' || race.phase === 'paused') race = createRace(seed + Math.floor(race.time));
  startCountdown(race);
}

function handleRaceEvents() {
  for (const event of race.events) {
    if (event.type === 'count') audio.count(false);
    else if (event.type === 'go') audio.count(true);
    else if (event.type === 'pickup' && event.name === 'YOU') audio.pickup();
    else if ((event.type === 'boost' || event.type === 'driftBoost') && event.name === 'YOU') audio.boost();
    else if (event.type === 'spin' && event.name === 'YOU') audio.spin();
    else if (event.type === 'shield' && event.name === 'YOU') audio.shield();
    else if (event.type === 'gull' && event.name === 'YOU') audio.gull();
    else if (event.type === 'finish' && event.name === 'YOU') audio.fanfare();
    else if (event.type === 'lap' && event.name === 'YOU') audio.blip(784, 0.18, 'triangle', 0.07);
  }
}

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  audio.unlock();
  if (event.repeat) return;
  keys.add(event.code);
  if (event.code === 'Enter' && (race.phase === 'menu' || race.phase === 'finished')) beginRace();
  else if (event.code === 'Space' && race.phase === 'racing') useItem(race, playerKart(race));
  else if ((event.code === 'KeyP' || event.code === 'Escape') && race.phase === 'racing') race.phase = 'paused';
  else if ((event.code === 'KeyP' || event.code === 'Escape') && race.phase === 'paused') race.phase = 'racing';
  else if (event.code === 'KeyR' && race.phase === 'paused') { race = createRace(seed + 7); startCountdown(race); }
  else if (event.code === 'KeyM') audio.toggleMute();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); pointerSteer = 0; pointerDrive = false; });

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * canvas.width,
    y: (event.clientY - rect.top) / rect.height * canvas.height,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  const p = canvasPoint(event);
  if (event.pointerType === 'touch') touchMode = true;
  if (race.phase === 'menu' || race.phase === 'finished') { beginRace(); return; }
  if (race.phase === 'paused') { race.phase = 'racing'; return; }
  // Touch / mouse zones mirror the drawn buttons; holding the road steers toward the pointer.
  if (p.y > canvas.height - 150 && p.x < 300) pointerSteer = -1;
  else if (p.y > canvas.height - 150 && p.x < 430) pointerSteer = 1;
  else if (p.y > canvas.height - 150 && p.x > canvas.width - 480 && p.x < canvas.width - 380) useItem(race, playerKart(race));
  else if (p.y > canvas.height - 150 && p.x >= canvas.width - 380) keys.add('ShiftLeft');
  else {
    pointerDrive = true;
    pointerSteer = p.x < canvas.width / 2 ? -0.75 : 0.75;
  }
});
canvas.addEventListener('pointerup', () => {
  pointerSteer = 0;
  pointerDrive = false;
  keys.delete('ShiftLeft');
});
canvas.addEventListener('pointercancel', () => {
  pointerSteer = 0;
  pointerDrive = false;
  keys.delete('ShiftLeft');
});

// --- Screenshot staging: real game states, frozen for the maker's screenshots. ---
function stageShot(name) {
  const track = race.track;
  const player = playerKart(race);
  const rivals = race.karts.filter((k) => !k.isPlayer);
  if (name === 'grid') {
    startCountdown(race);
    race.countdown = 2.4;
    race.time = 1.6;
    return true;
  }
  if (name === 'cover' || name === 'item') {
    race.phase = 'racing';
    race.raceTime = name === 'cover' ? 27.4 : 44.6;
    race.time = race.raceTime;
    race.playerBestLap = 19.8;
    race.playerLapStart = race.raceTime - 7.6;
    player.raceDist = track.length + 89 * track.segmentLength;
    player.lap = 2;
    player.x = -0.18;
    player.speed = 2980;
    player.boostTime = 1.2;
    player.steerLean = 0.35;
    player.item = name === 'cover' ? 'gull' : 'chili';
    player.shieldTime = name === 'item' ? 6 : 0;
    player.drifting = name === 'item';
    player.driftCharge = name === 'item' ? 1.05 : 0;
    const gaps = [760, 1650, 2900, -900, -2100, -3400, -4800];
    const lanes = [0.34, -0.42, 0.08, 0.5, -0.55, 0.22, -0.25];
    rivals.forEach((kart, i) => {
      kart.raceDist = player.raceDist + gaps[i];
      kart.x = lanes[i];
      kart.speed = 2560 - i * 62;
      kart.boostTime = i === 0 ? 0.9 : 0;
      kart.lap = 2;
    });
    if (name === 'item') {
      race.gulls.push({ owner: player, raceDist: player.raceDist + 980, x: -0.28, speed: 4200, life: 5 });
      race.slicks.push({ owner: rivals[3], raceDist: player.raceDist + 3400, x: -0.3, life: 20 });
      race.banner = '🐦 HOMING GULL AWAY!';
    } else {
      race.banner = '🏁 LAP 2 / 3 — CATCH PIP!';
    }
    race.bannerTime = 99;
    stepRace(race, { steer: 0.3, accelerate: true, brake: false, drift: name === 'item' }, 0.001);
    race.bannerTime = 99;
    return true;
  }
  if (name === 'finish') {
    race.phase = 'finished';
    race.raceTime = 59.4;
    race.time = 59.4;
    race.playerBestLap = 19.2;
    player.raceDist = 3 * track.length + 3400;
    player.x = 0;
    player.speed = 1950;
    player.finishedAt = 59.4;
    player.lap = 3;
    player.boostTime = 1;
    rivals.forEach((kart, i) => {
      kart.raceDist = player.raceDist - 1400 - i * 1800;
      kart.x = [-0.4, 0.42, -0.15, 0.55, -0.55, 0.2, -0.3][i];
      kart.speed = 2140 - i * 95;
      kart.finishedAt = 60.1 + i * 0.9;
      kart.lap = 3;
    });
    race.banner = '🏆 FINISH!';
    race.bannerTime = 99;
    return true;
  }
  return false;
}

const shot = params.get('shot');
const frozen = shot ? stageShot(shot) : false;

let last = performance.now();
let accumulator = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!frozen) {
    accumulator += elapsed;
    const step = 1 / 60;
    while (accumulator >= step) {
      stepRace(race, currentInput(), step);
      handleRaceEvents();
      accumulator -= step;
    }
    const player = playerKart(race);
    audio.setEngine(Math.min(1, player.speed / 3100), player.boostTime > 0);
  }
  drawRace(ctx, race, { width: canvas.width, height: canvas.height, dt: elapsed, touch: touchMode });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest hook for the maker's headless checks (not used by the game itself).
window.__auroraHarbor = {
  get race() { return race; },
  start: beginRace,
  useItem: () => useItem(race, playerKart(race)),
};
