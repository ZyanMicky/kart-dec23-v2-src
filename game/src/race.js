// Race simulation: physics, AI rivals, items, laps and positions. DOM-free and deterministic.
import { buildHarborTrack, segmentAt, isOnPierShortcut, seededRandom, TOTAL_LAPS } from './track.js';
import { makeStartingGrid, rankKarts } from './karts.js';
import { rollItem } from './items.js';

export const MAX_SPEED = 2650;
export const BOOST_SPEED = 3480;

export function createRace(seed = 20261223) {
  const track = buildHarborTrack();
  return {
    track,
    karts: makeStartingGrid(),
    random: seededRandom(seed),
    seed,
    phase: 'menu', // menu | countdown | racing | paused | finished
    countdown: 3.999,
    lastCountShown: 4,
    time: 0,
    raceTime: 0,
    cratesTaken: new Map(), // segmentIndex -> respawn time
    gulls: [],
    slicks: [],
    events: [],
    banner: '',
    bannerTime: 0,
    playerBestLap: null,
    playerLapStart: 0,
    finishOrder: [],
  };
}

export function playerKart(race) {
  return race.karts.find((k) => k.isPlayer);
}

export function startCountdown(race) {
  race.phase = 'countdown';
  race.countdown = 3.999;
  race.lastCountShown = 4;
}

function emit(race, type, kart, extra = {}) {
  race.events.push({ type, name: kart ? kart.name : '', ...extra });
}

function setBanner(race, text) {
  race.banner = text;
  race.bannerTime = 2.2;
}

export function useItem(race, kart) {
  if (!kart.item || kart.spinTime > 0) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'chili') {
    kart.boostTime = Math.max(kart.boostTime, 1.6);
    emit(race, 'boost', kart);
  } else if (item === 'bubble') {
    kart.shieldTime = 9;
    emit(race, 'shield', kart);
  } else if (item === 'crown') {
    kart.crownTime = 5;
    kart.boostTime = Math.max(kart.boostTime, 3.2);
    emit(race, 'boost', kart);
  } else if (item === 'magnet') {
    const leader = rankKarts(race.karts)[0];
    const gap = Math.max(0, leader.raceDist - kart.raceDist);
    kart.boostTime = Math.max(kart.boostTime, 1.4 + Math.min(2.4, gap / 2200));
    emit(race, 'boost', kart);
  } else if (item === 'gull') {
    race.gulls.push({ owner: kart, raceDist: kart.raceDist + 260, x: kart.x, speed: kart.speed + 1250, life: 6 });
    emit(race, 'gull', kart);
  } else if (item === 'oil') {
    race.slicks.push({ owner: kart, raceDist: kart.raceDist - 450, x: kart.x, life: 25 });
    emit(race, 'oil', kart);
  }
  if (kart.isPlayer) setBanner(race, itemBanner(item));
  return true;
}

function itemBanner(item) {
  return {
    chili: '🔥 TURBO CHILI — BOOST!',
    bubble: '🫧 BUBBLE SHIELD UP!',
    gull: '🐦 HOMING GULL AWAY!',
    oil: '🛢 OIL PUDDLE DROPPED!',
    magnet: '🧲 MAGNET ANCHOR — SURGE!',
    crown: '👑 AURORA CROWN — UNTOUCHABLE!',
  }[item];
}

export function hitKart(race, kart, source) {
  if (kart.crownTime > 0 || kart.spinTime > 0 || kart.finishedAt !== null) return false;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    emit(race, 'shieldBlock', kart);
    if (kart.isPlayer) setBanner(race, '◯ SHIELD BLOCKED THE HIT!');
    return false;
  }
  kart.spinTime = 1.15;
  kart.boostTime = 0;
  kart.driftCharge = 0;
  emit(race, 'spin', kart, { source });
  if (kart.isPlayer) setBanner(race, '💫 SPUN OUT!');
  return true;
}

function driveKart(race, kart, input, dt) {
  const seg = segmentAt(race.track, kart.raceDist);
  const speedRatio = kart.speed / MAX_SPEED;
  const onShortcut = isOnPierShortcut(race.track, kart.raceDist, kart.x);
  kart.offRoad = Math.abs(kart.x) > 1.04 && !onShortcut;
  let topSpeed = kart.isPlayer ? MAX_SPEED : MAX_SPEED * kart.skill;
  if (kart.boostTime > 0) topSpeed = BOOST_SPEED * (kart.isPlayer ? 1 : kart.skill + 0.03);
  if (kart.offRoad && kart.boostTime <= 0) topSpeed *= 0.42;
  if (kart.spinTime > 0) topSpeed = 230;

  if (input.accelerate && kart.spinTime <= 0) {
    kart.speed += (kart.boostTime > 0 ? 1980 : 1240) * dt;
  } else {
    kart.speed -= 860 * dt;
  }
  if (input.brake) kart.speed -= 2150 * dt;
  if (kart.offRoad && kart.speed > topSpeed) kart.speed -= 1560 * dt;
  kart.speed = Math.max(0, Math.min(kart.speed, topSpeed + (kart.speed > topSpeed ? -620 * dt : 0)));
  if (kart.speed > topSpeed) kart.speed = Math.max(topSpeed, kart.speed - 720 * dt);

  const steerPower = 1.82 * Math.min(1, speedRatio * 1.6 + 0.12);
  const wantsDrift = input.drift && Math.abs(input.steer) > 0.1 && kart.speed > MAX_SPEED * 0.42;
  if (wantsDrift && kart.spinTime <= 0) {
    kart.drifting = true;
    kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
    kart.x += input.steer * steerPower * 1.28 * dt;
    kart.smoke = 1;
  } else {
    if (kart.drifting && kart.driftCharge > 0.45) {
      kart.boostTime = Math.max(kart.boostTime, 0.55 + kart.driftCharge * 0.75);
      emit(race, 'driftBoost', kart);
      if (kart.isPlayer) setBanner(race, '🔥 DRIFT BOOST!');
    }
    kart.drifting = false;
    kart.driftCharge = 0;
    kart.x += input.steer * steerPower * dt;
  }
  // Centrifugal push throws karts wide on fast bends; the pier shortcut rewards commitment.
  kart.x -= seg.curve * speedRatio * speedRatio * dt * 0.30;
  kart.x = Math.max(-2.15, Math.min(2.15, kart.x));
  kart.steerLean += ((input.steer * Math.min(1, speedRatio + 0.2)) - kart.steerLean) * Math.min(1, dt * 9);
  kart.raceDist += kart.speed * dt;
}

function aiInput(race, kart, dt) {
  const ahead = segmentAt(race.track, kart.raceDist + 1500);
  const player = playerKart(race);
  let targetX = Math.sin(race.raceTime * 0.35 + kart.laneSeed) * 0.52 - ahead.curve * 0.16;
  // Rubber-banding keeps the pack honest without teleporting anyone.
  const gapToPlayer = kart.raceDist - player.raceDist;
  let pace = 1;
  if (gapToPlayer > 4200) pace = 0.965;
  if (gapToPlayer < -4200) pace = 1.028;
  // Dodge slicks and slower karts directly ahead.
  for (const slick of race.slicks) {
    const gap = slick.raceDist - kart.raceDist;
    if (gap > 0 && gap < 650 && Math.abs(slick.x - kart.x) < 0.5) targetX = slick.x + (kart.x >= slick.x ? 0.85 : -0.85);
  }
  for (const other of race.karts) {
    if (other === kart) continue;
    const gap = other.raceDist - kart.raceDist;
    if (gap > 0 && gap < 330 && Math.abs(other.x - kart.x) < 0.42) targetX = other.x + (kart.x >= other.x ? 0.7 : -0.7);
  }
  const steer = Math.max(-1, Math.min(1, (targetX - kart.x) * 1.9));
  kart.itemCooldown -= dt;
  if (kart.item && kart.itemCooldown <= 0 && race.random() < dt * (0.25 + kart.aggression * 0.55)) {
    useItem(race, kart);
    kart.itemCooldown = 4;
  }
  return {
    steer,
    accelerate: true,
    brake: Math.abs(ahead.curve) > 3.1 && kart.speed > MAX_SPEED * 0.9 * pace,
    drift: Math.abs(ahead.curve) > 2.5 && Math.abs(steer) > 0.55,
    pace,
  };
}

function checkCrates(race, kart) {
  if (kart.item) return;
  const seg = segmentAt(race.track, kart.raceDist);
  if (seg.crateX === null) return;
  const respawnAt = race.cratesTaken.get(seg.index) || 0;
  if (race.raceTime < respawnAt) return;
  const withinSegment = ((kart.raceDist % race.track.segmentLength) + race.track.segmentLength) % race.track.segmentLength;
  if (withinSegment < 150 && Math.abs(kart.x - seg.crateX) < 0.42) {
    kart.item = rollItem(race.random, kart.position);
    kart.itemCooldown = 1.2 + race.random() * 2;
    race.cratesTaken.set(seg.index, race.raceTime + 7);
    emit(race, 'pickup', kart, { item: kart.item });
    if (kart.isPlayer) setBanner(race, `🎁 GOT ${kart.item.toUpperCase()} — SPACE TO USE!`);
  }
}

function stepProjectiles(race, dt) {
  for (const gull of race.gulls) {
    gull.life -= dt;
    const targets = race.karts.filter((k) => k !== gull.owner && k.raceDist > gull.raceDist - 300 && k.finishedAt === null)
      .sort((a, b) => a.raceDist - b.raceDist);
    const target = targets[0];
    if (target) gull.x += Math.max(-2.4 * dt, Math.min(2.4 * dt, (target.x - gull.x) * dt * 3.2));
    gull.raceDist += gull.speed * dt;
    if (target && Math.abs(target.raceDist - gull.raceDist) < 190 && Math.abs(target.x - gull.x) < 0.55) {
      hitKart(race, target, 'gull');
      gull.life = 0;
    }
  }
  race.gulls = race.gulls.filter((g) => g.life > 0);
  for (const slick of race.slicks) {
    slick.life -= dt;
    for (const kart of race.karts) {
      if (kart === slick.owner) continue;
      if (Math.abs(kart.raceDist - slick.raceDist) < 170 && Math.abs(kart.x - slick.x) < 0.4 && kart.speed > 650) {
        if (hitKart(race, kart, 'oil')) slick.life = Math.min(slick.life, 0.01);
      }
    }
  }
  race.slicks = race.slicks.filter((s) => s.life > 0);
}

function checkLapAndFinish(race, kart) {
  const lap = Math.min(TOTAL_LAPS, Math.max(1, Math.floor(kart.raceDist / race.track.length) + 1));
  if (lap !== kart.lap) {
    kart.lap = lap;
    if (kart.isPlayer && race.phase === 'racing') {
      const lapTime = race.raceTime - race.playerLapStart;
      race.playerLapStart = race.raceTime;
      if (race.playerBestLap === null || lapTime < race.playerBestLap) race.playerBestLap = lapTime;
      setBanner(race, lap === TOTAL_LAPS ? '🏁 FINAL LAP!' : `🏁 LAP ${lap} / ${TOTAL_LAPS}`);
      emit(race, 'lap', kart, { lap });
    }
  }
  if (kart.finishedAt === null && kart.raceDist >= TOTAL_LAPS * race.track.length) {
    kart.finishedAt = race.raceTime;
    race.finishOrder.push(kart.name);
    emit(race, 'finish', kart);
    if (kart.isPlayer) {
      race.phase = 'finished';
      setBanner(race, '🏆 FINISH!');
    }
  }
}

export function stepRace(race, playerInput, dt) {
  race.events = [];
  race.time += dt;
  if (race.bannerTime > 0) race.bannerTime -= dt;
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown);
    if (shown !== race.lastCountShown && shown >= 0) {
      race.lastCountShown = shown;
      emit(race, 'count', null, { value: shown });
    }
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.raceTime = 0;
      race.playerLapStart = 0;
      setBanner(race, '🟢 GO! GO! GO!');
      emit(race, 'go', null);
    }
    return race;
  }
  if (race.phase !== 'racing') return race;
  race.raceTime += dt;
  for (const kart of race.karts) {
    kart.boostTime = Math.max(0, kart.boostTime - dt);
    kart.shieldTime = Math.max(0, kart.shieldTime - dt);
    kart.crownTime = Math.max(0, kart.crownTime - dt);
    kart.spinTime = Math.max(0, kart.spinTime - dt);
    kart.spinAngle = kart.spinTime > 0 ? kart.spinAngle + dt * 14 : 0;
    kart.smoke = Math.max(0, kart.smoke - dt * 2.4);
    const input = kart.isPlayer ? playerInput : aiInput(race, kart, dt);
    const savedSpeed = kart.speed;
    driveKart(race, kart, input, dt);
    if (!kart.isPlayer && input.pace) {
      // Apply rubber-band pace as a gentle speed trim, never a teleport.
      kart.raceDist += (kart.speed - savedSpeed) * 0 + kart.speed * (input.pace - 1) * dt;
    }
    checkCrates(race, kart);
    checkLapAndFinish(race, kart);
  }
  // Kart-to-kart bumps: a gentle shove, crown karts shove harder.
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i];
      const b = race.karts[j];
      if (Math.abs(a.raceDist - b.raceDist) < 175 && Math.abs(a.x - b.x) < 0.34) {
        const push = a.x <= b.x ? -1 : 1;
        a.x += push * dt * (b.crownTime > 0 ? 2.2 : 0.9);
        b.x -= push * dt * (a.crownTime > 0 ? 2.2 : 0.9);
        const slower = a.speed < b.speed ? a : b;
        slower.speed *= 1 - dt * 0.55;
      }
    }
  }
  stepProjectiles(race, dt);
  rankKarts(race.karts);
  return race;
}

export function raceStandings(race) {
  return rankKarts(race.karts).map((kart) => ({
    name: kart.name,
    color: kart.color,
    position: kart.position,
    lap: kart.lap,
    finishedAt: kart.finishedAt,
    isPlayer: kart.isPlayer,
  }));
}

export function formatRaceTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
