// Pseudo-3D chase-cam renderer: aurora harbour, segment road, karts, crates and HUD.
import { TOTAL_LAPS } from './track.js';
import { playerKart, raceStandings, formatRaceTime, MAX_SPEED } from './race.js';
import { ITEM_CATALOG } from './items.js';

const CAMERA_DEPTH = 0.42;
const CAMERA_HEIGHT = 1180;
const CAMERA_BACK = 1320;
const DRAW_SEGMENTS = 112;
const particles = [];
let minimapCache = null;

export function drawRace(ctx, race, view) {
  const { width: W, height: H } = view;
  const player = playerKart(race);
  drawSky(ctx, race, W, H);
  const projections = drawRoad(ctx, race, W, H);
  drawWorldObjects(ctx, race, projections, W, H);
  spawnKartParticles(race, player, W, H);
  drawParticles(ctx, view.dt || 0.016);
  drawPlayerKart(ctx, race, player, W, H);
  drawHud(ctx, race, player, W, H, view);
  if (race.phase === 'menu') drawMenu(ctx, race, W, H);
  if (race.phase === 'countdown') drawCountdown(ctx, race, W, H);
  if (race.phase === 'paused') drawPaused(ctx, W, H);
  if (race.phase === 'finished') drawPodium(ctx, race, W, H);
  drawVignette(ctx, W, H);
}

function drawSky(ctx, race, W, H) {
  const horizon = H * 0.46;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  sky.addColorStop(0, '#071b3a');
  sky.addColorStop(0.45, '#123a6b');
  sky.addColorStop(0.78, '#7a4a8a');
  sky.addColorStop(1, '#ff9e64');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, horizon + 60);
  // Stars, deterministic so screenshots are stable.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 90; i++) {
    const x = (i * 173.3) % W;
    const y = (i * 71.7) % (horizon * 0.62);
    ctx.fillRect(x, y, i % 5 === 0 ? 2.4 : 1.3, i % 5 === 0 ? 2.4 : 1.3);
  }
  // Aurora ribbons.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const y = 42 + band * 34 + Math.sin(x * 0.006 + band * 1.7 + race.time * 0.22) * 26 + x * 0.018;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['rgba(94,255,190,0.5)', 'rgba(84,216,255,0.38)', 'rgba(200,140,255,0.3)'][band];
    ctx.lineWidth = 17 - band * 4;
    ctx.stroke();
  }
  // Moon and harbour skyline silhouette with lit windows.
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(W * 0.86, 74, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,196,0.22)';
  ctx.beginPath(); ctx.arc(W * 0.86, 74, 48, 0, Math.PI * 2); ctx.fill();
  const curveShift = Math.sin(race.time * 0.05) * 4;
  ctx.fillStyle = '#0a2440';
  for (let i = 0; i < 22; i++) {
    const bw = 46 + (i % 5) * 17;
    const bh = 42 + ((i * 37) % 86);
    const bx = i * (W / 21) - 24 + curveShift;
    ctx.fillRect(bx, horizon - bh + 26, bw, bh);
    ctx.fillStyle = '#ffd166';
    for (let wy = 0; wy < 4; wy++) for (let wx = 0; wx < 3; wx++) {
      if ((i * 7 + wy * 3 + wx) % 3 !== 0) ctx.fillRect(bx + 7 + wx * 13, horizon - bh + 36 + wy * 17, 5, 7);
    }
    ctx.fillStyle = '#0a2440';
  }
  // Water base under the road.
  const water = ctx.createLinearGradient(0, horizon, 0, H);
  water.addColorStop(0, '#14586e');
  water.addColorStop(0.35, '#0d3d56');
  water.addColorStop(1, '#082a42');
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon + 24, W, H - horizon);
}

function project(W, H, camX, camY, camDist, worldX, worldY, worldZ) {
  const dz = Math.max(40, worldZ - camDist);
  const scale = CAMERA_DEPTH / dz;
  return {
    x: W / 2 + scale * (worldX - camX) * (W / 2),
    y: H * 0.46 - scale * (worldY - camY) * (H / 2),
    w: scale * 2100 * (W / 2),
    scale,
    dz,
  };
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawRoad(ctx, race, W, H) {
  const track = race.track;
  const player = playerKart(race);
  const camDist = player.raceDist - CAMERA_BACK;
  const baseIndex = ((Math.floor(camDist / track.segmentLength) % track.segments.length) + track.segments.length) % track.segments.length;
  const playerSeg = track.segments[((Math.floor(player.raceDist / track.segmentLength) % track.segments.length) + track.segments.length) % track.segments.length];
  const nextSeg = track.segments[(playerSeg.index + 1) % track.segments.length];
  const frac = (((player.raceDist % track.segmentLength) + track.segmentLength) % track.segmentLength) / track.segmentLength;
  const playerY = playerSeg.y + (nextSeg.y - playerSeg.y) * frac;
  const camX = player.x * track.roadWidth * 0.82;
  const camY = playerY + CAMERA_HEIGHT;
  const cycleBase = Math.floor(camDist / track.length) * track.length;
  const projections = [];
  let x = 0;
  let dx = -(playerSeg.curve * frac);
  let maxY = H;
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = track.segments[(baseIndex + n) % track.segments.length];
    const segNext = track.segments[(baseIndex + n + 1) % track.segments.length];
    let worldZ = cycleBase + seg.index * track.segmentLength;
    if (worldZ < camDist - track.segmentLength) worldZ += track.length;
    const p1 = project(W, H, camX, camY, camDist, x, seg.y, worldZ);
    const p2 = project(W, H, camX, camY, camDist, x + dx, segNext.y, worldZ + track.segmentLength);
    x += dx;
    dx += seg.curve;
    projections.push({ seg, p1, p2, worldZ });
    if (p1.dz <= 60 || p2.y >= maxY) { projections[projections.length - 1].clipped = true; continue; }
    const alt = Math.floor(seg.index / 3) % 2 === 0;
    // Dock ground band, then kerbs, then asphalt.
    ctx.fillStyle = alt ? '#17617a' : '#12536c';
    ctx.fillRect(0, p2.y, W, p1.y - p2.y + 1);
    const kerb1 = p1.w * 1.14;
    const kerb2 = p2.w * 1.14;
    polygon(ctx, p1.x - kerb1, p1.y, p1.x + kerb1, p1.y, p2.x + kerb2, p2.y, p2.x - kerb2, p2.y, alt ? '#f2f5f7' : '#e63b2e');
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, alt ? '#39424f' : '#333c49');
    // Pier shortcut deck on the right through the shortcut segments.
    if (seg.index >= track.shortcutStart && seg.index <= track.shortcutEnd) {
      polygon(ctx, p1.x + p1.w * 1.02, p1.y, p1.x + p1.w * 1.78, p1.y, p2.x + p2.w * 1.78, p2.y, p2.x + p2.w * 1.02, p2.y, alt ? '#a9713d' : '#96622f');
    }
    // Lane dashes.
    if (alt) {
      for (const lane of [-0.34, 0.34]) {
        const lw1 = p1.w * 0.018;
        const lw2 = p2.w * 0.018;
        polygon(ctx, p1.x + p1.w * lane - lw1, p1.y, p1.x + p1.w * lane + lw1, p1.y,
          p2.x + p2.w * lane + lw2, p2.y, p2.x + p2.w * lane - lw2, p2.y, 'rgba(255,230,150,0.9)');
      }
    }
    // Start / finish checker strip.
    if (seg.index === 0 || seg.index === 1) {
      for (let c = 0; c < 10; c++) {
        const t0 = -1 + c * 0.2;
        const t1 = t0 + 0.2;
        polygon(ctx, p1.x + p1.w * t0, p1.y, p1.x + p1.w * t1, p1.y,
          p2.x + p2.w * t1, p2.y, p2.x + p2.w * t0, p2.y, (c + seg.index) % 2 ? '#111' : '#fff');
      }
    }
    maxY = p1.y;
  }
  return { projections, camDist };
}

function screenForDistance(projections, raceDist, lateralX) {
  for (let i = 0; i < projections.length - 1; i++) {
    const a = projections[i];
    const b = projections[i + 1];
    if (raceDist >= a.worldZ && raceDist < b.worldZ) {
      const t = (raceDist - a.worldZ) / Math.max(1, b.worldZ - a.worldZ);
      const cx = a.p1.x + (b.p1.x - a.p1.x) * t;
      const cy = a.p1.y + (b.p1.y - a.p1.y) * t;
      const w = a.p1.w + (b.p1.w - a.p1.w) * t;
      return { x: cx + lateralX * w, y: cy, roadHalf: w, dz: a.p1.dz };
    }
  }
  return null;
}

function drawWorldObjects(ctx, race, road, W, H) {
  const { projections, camDist } = road;
  const player = playerKart(race);
  // Far to near so nearer karts paint over farther ones.
  const cratesToDraw = [];
  for (let i = projections.length - 1; i >= 0; i--) {
    const { seg, p1 } = projections[i];
    if (p1.y > H + 80 || p1.dz < 250) continue;
    if (seg.sprite) drawScenery(ctx, seg.sprite, p1, race.time);
    if (seg.crateX !== null && race.raceTime >= (race.cratesTaken.get(seg.index) || 0)) {
      const pos = screenForDistance(projections, seg.index * race.track.segmentLength + cycleOffset(race, seg, camDist), seg.crateX);
      if (pos) cratesToDraw.push({ pos, seg });
    }
  }
  for (const slick of race.slicks) {
    const pos = screenForDistance(projections, slick.raceDist, slick.x);
    if (pos && slick.raceDist > player.raceDist - 400) drawOilSlick(ctx, pos.x, pos.y, Math.max(16, 70000 / Math.max(300, pos.dz)));
  }
  const rivals = race.karts.filter((k) => !k.isPlayer)
    .sort((a, b) => b.raceDist - a.raceDist);
  for (const kart of rivals) {
    const rel = kart.raceDist - camDist;
    if (rel < 500 || rel > DRAW_SEGMENTS * race.track.segmentLength) continue;
    const pos = screenForDistance(projections, kart.raceDist, kart.x);
    if (!pos) continue;
    const kartW = Math.max(18, Math.min(300, 312000 / rel));
    drawKartShape(ctx, pos.x, pos.y, kartW, kart, race.time);
    if (kartW > 52) drawNameTag(ctx, pos.x, pos.y - kartW * 0.98, kart);
  }
  // Glowing ? crates paint last among road objects so the pickup reads at a glance.
  for (const { pos, seg } of cratesToDraw) {
    drawItemCrate(ctx, pos.x, pos.y, Math.max(20, Math.min(96, 118000 / Math.max(300, pos.dz))), race.time + seg.index);
  }
  for (const gull of race.gulls) {
    const pos = screenForDistance(projections, gull.raceDist, gull.x);
    if (pos) drawGull(ctx, pos.x, pos.y - 78, Math.max(24, 98000 / Math.max(300, pos.dz)), race.time);
  }
}

function cycleOffset(race, seg, camDist) {
  // Crates are addressed by segment; lift them into the camera's current lap cycle.
  const base = seg.index * race.track.segmentLength;
  const cycles = Math.floor((camDist - base) / race.track.length);
  return cycles * race.track.length + 90;
}

function drawItemCrate(ctx, x, y, size, t) {
  const bob = Math.sin(t * 3.2) * size * 0.12;
  const s = size;
  ctx.save();
  ctx.translate(x, y - s * 0.9 + bob);
  ctx.shadowColor = '#ffd166';
  ctx.shadowBlur = 18;
  const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#ffe29a');
  grad.addColorStop(0.5, '#ffb703');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.16);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff7d6';
  ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.stroke();
  ctx.fillStyle = '#7a2d12';
  ctx.font = `900 ${s * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, s * 0.04);
  ctx.restore();
}

function drawOilSlick(ctx, x, y, size) {
  ctx.fillStyle = 'rgba(18,18,54,0.88)';
  ctx.beginPath();
  ctx.ellipse(x, y, size * 0.62, size * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,180,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(x - size * 0.18, y - size * 0.04, size * 0.2, size * 0.05, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawGull(ctx, x, y, size, t) {
  const flap = Math.sin(t * 16) * size * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(0, 0, size * 0.42, size * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-size * 0.1, 0); ctx.quadraticCurveTo(-size * 0.75, -flap - size * 0.3, -size * 1.05, -flap);
  ctx.quadraticCurveTo(-size * 0.5, size * 0.12, -size * 0.05, size * 0.12); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.1, 0); ctx.quadraticCurveTo(size * 0.75, -flap - size * 0.3, size * 1.05, -flap);
  ctx.quadraticCurveTo(size * 0.5, size * 0.12, size * 0.05, size * 0.12); ctx.fill();
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.moveTo(size * 0.4, 0); ctx.lineTo(size * 0.68, size * 0.08); ctx.lineTo(size * 0.4, size * 0.16); ctx.fill();
  ctx.restore();
}

function drawScenery(ctx, sprite, p, time) {
  const scale = Math.max(0.12, Math.min(2.6, 1500 / p.dz));
  const x = p.x + sprite.side * (p.w * 1.55 + 46 * scale);
  const y = p.y;
  if (x < -260 || x > ctx.canvas.width + 260) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (sprite.side < 0 ? -1 : 1), scale);
  if (sprite.kind === 'lamp') {
    ctx.strokeStyle = '#20303f'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -150); ctx.lineTo(42, -150); ctx.stroke();
    ctx.fillStyle = '#ffe9a3'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.arc(48, -146, 13, 0, Math.PI * 2); ctx.fill();
  } else if (sprite.kind === 'crane') {
    ctx.strokeStyle = '#173a52'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(0, -230); ctx.lineTo(34, 0); ctx.moveTo(0, -230); ctx.lineTo(150, -196); ctx.moveTo(0, -230); ctx.lineTo(-88, -204); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(118, -202); ctx.lineTo(118, -120); ctx.stroke();
    ctx.fillStyle = '#e4572e'; ctx.fillRect(88, -122, 62, 42);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(96, -112, 46, 8);
  } else if (sprite.kind === 'warehouse' || sprite.kind === 'sign') {
    ctx.fillStyle = sprite.kind === 'sign' ? '#0e4d64' : '#274b63';
    ctx.fillRect(-86, -118, 172, 118);
    ctx.fillStyle = '#173a52';
    ctx.beginPath(); ctx.moveTo(-96, -118); ctx.lineTo(0, -166); ctx.lineTo(96, -118); ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 4; i++) ctx.fillRect(-62 + i * 36, -88, 20, 26);
    if (sprite.kind === 'sign') {
      ctx.fillStyle = '#ffffff'; ctx.font = '900 25px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('HARBOR GP', 0, -128);
    }
  } else if (sprite.kind === 'mast' || sprite.kind === 'boat') {
    ctx.fillStyle = '#7a3b1d';
    ctx.beginPath(); ctx.moveTo(-82, -8); ctx.lineTo(82, -8); ctx.lineTo(52, 22); ctx.lineTo(-52, 22); ctx.fill();
    ctx.strokeStyle = '#d9e6ee'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -190); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.moveTo(4, -186); ctx.lineTo(4, -34); ctx.lineTo(66, -34); ctx.fill();
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath(); ctx.moveTo(-4, -170); ctx.lineTo(-4, -40); ctx.lineTo(-52, -40); ctx.fill();
  } else if (sprite.kind === 'palm') {
    ctx.strokeStyle = '#5b3a24'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(18, -90, 42, -158); ctx.stroke();
    ctx.strokeStyle = '#2fae5f'; ctx.lineWidth = 10;
    for (let i = 0; i < 6; i++) {
      const a = -0.4 - i * 0.48;
      ctx.beginPath(); ctx.moveTo(42, -158);
      ctx.quadraticCurveTo(42 + Math.cos(a) * 62, -158 + Math.sin(a) * 52 - 22, 42 + Math.cos(a) * 104, -158 + Math.sin(a) * 76 + 26);
      ctx.stroke();
    }
  } else if (sprite.kind === 'buoy') {
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.lineTo(16, -76); ctx.lineTo(-16, -76); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-25, -42, 50, 15);
    ctx.fillStyle = '#ffe9a3'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(0, -88, 11, 0, Math.PI * 2); ctx.fill();
  } else if (sprite.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63b2e' : '#f4f7fa';
      const w = 58 - i * 6;
      ctx.fillRect(-w / 2, -62 * (i + 1), w, 62);
    }
    ctx.fillStyle = '#20303f'; ctx.fillRect(-24, -348, 48, 40);
    ctx.fillStyle = 'rgba(255,233,163,0.55)';
    ctx.beginPath(); ctx.moveTo(0, -330); ctx.lineTo(300, -386 + Math.sin(time) * 18); ctx.lineTo(300, -282 + Math.sin(time) * 18); ctx.fill();
    ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(0, -330, 15, 0, Math.PI * 2); ctx.fill();
  } else if (sprite.kind === 'arch') {
    ctx.restore();
    drawFinishArch(ctx, p, time);
    return;
  } else if (sprite.kind === 'pier') {
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-10, -34, 220, 20);
    ctx.fillStyle = '#6e451f';
    for (let i = 0; i < 5; i++) ctx.fillRect(8 + i * 46, -16, 13, 54);
    ctx.fillStyle = '#ffd166'; ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('PIER CUT →', 8, -48);
  }
  ctx.restore();
}

function drawFinishArch(ctx, p, time) {
  const w = p.w * 1.25;
  const h = Math.max(60, Math.min(265, 720000 / p.dz));
  ctx.fillStyle = '#123a6b';
  ctx.fillRect(p.x - w - 14, p.y - h, 22, h);
  ctx.fillRect(p.x + w - 8, p.y - h, 22, h);
  ctx.fillStyle = '#ffcf3f';
  roundRect(ctx, p.x - w, p.y - h - 44, w * 2, 48, 12);
  ctx.fill();
  ctx.fillStyle = '#7a2d12';
  ctx.font = `900 ${Math.max(15, Math.min(34, w * 0.09))}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ AURORA HARBOR GP ★', p.x, p.y - h - 19);
  void time;
}

export function drawKartShape(ctx, x, y, w, kart, time) {
  const h = w * 0.72;
  ctx.save();
  ctx.translate(x, y);
  if (kart.spinTime > 0) ctx.rotate(Math.sin(kart.spinAngle) * 0.5);
  else ctx.rotate(kart.steerLean * 0.07);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(0, 2, w * 0.52, h * 0.13, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames
  if (kart.boostTime > 0 || kart.crownTime > 0) {
    for (const side of [-1, 1]) {
      const flicker = 0.75 + Math.sin(time * 42 + side) * 0.25;
      const flame = ctx.createLinearGradient(0, 0, 0, h * 0.75 * flicker);
      flame.addColorStop(0, '#fff3b0'); flame.addColorStop(0.4, '#ff9f1c'); flame.addColorStop(1, 'rgba(230,59,46,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.2 - w * 0.09, -h * 0.08);
      ctx.lineTo(side * w * 0.2 + w * 0.09, -h * 0.08);
      ctx.lineTo(side * w * 0.2, h * 0.72 * flicker);
      ctx.fill();
    }
  }
  // Rear wheels
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#14181f';
    roundRect(ctx, side * w * 0.5 - w * 0.14, -h * 0.42, w * 0.28, h * 0.44, w * 0.08); ctx.fill();
    ctx.fillStyle = '#cfd8e3';
    ctx.beginPath(); ctx.ellipse(side * w * 0.5, -h * 0.2, w * 0.07, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.ellipse(side * w * 0.5, -h * 0.2, w * 0.035, h * 0.055, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Body
  const body = ctx.createLinearGradient(0, -h * 0.75, 0, 0);
  body.addColorStop(0, kart.color);
  body.addColorStop(1, kart.accent);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.06);
  ctx.lineTo(-w * 0.34, -h * 0.52);
  ctx.lineTo(-w * 0.16, -h * 0.66);
  ctx.lineTo(w * 0.16, -h * 0.66);
  ctx.lineTo(w * 0.34, -h * 0.52);
  ctx.lineTo(w * 0.42, -h * 0.06);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1.5, w * 0.012); ctx.stroke();
  // Racing stripe + exhausts
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillRect(-w * 0.055, -h * 0.64, w * 0.11, h * 0.5);
  ctx.fillStyle = '#2b3442';
  for (const side of [-1, 1]) { roundRect(ctx, side * w * 0.2 - w * 0.07, -h * 0.16, w * 0.14, h * 0.13, w * 0.03); ctx.fill(); }
  // Seat and driver
  ctx.fillStyle = '#202a38';
  roundRect(ctx, -w * 0.2, -h * 0.82, w * 0.4, h * 0.34, w * 0.09); ctx.fill();
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -w * 0.17, -h * 0.92, w * 0.34, h * 0.3, w * 0.1); ctx.fill();
  // Helmet with visor stripe
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(0, -h * 1.02, w * 0.185, Math.PI, 0); ctx.lineTo(w * 0.185, -h * 0.9); ctx.lineTo(-w * 0.185, -h * 0.9); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-w * 0.045, -h * 1.2, w * 0.09, h * 0.3);
  ctx.fillStyle = kart.accent;
  ctx.fillRect(-w * 0.185, -h * 0.98, w * 0.37, h * 0.07);
  // Spoiler
  ctx.fillStyle = kart.accent;
  roundRect(ctx, -w * 0.46, -h * 0.78, w * 0.92, h * 0.11, w * 0.04); ctx.fill();
  ctx.fillRect(-w * 0.3, -h * 0.68, w * 0.07, h * 0.18);
  ctx.fillRect(w * 0.23, -h * 0.68, w * 0.07, h * 0.18);
  // Crown / shield bubbles
  if (kart.crownTime > 0) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `${w * 0.3}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('♛', 0, -h * 1.24);
  }
  if (kart.shieldTime > 0) {
    ctx.strokeStyle = 'rgba(84,216,255,0.9)';
    ctx.fillStyle = 'rgba(84,216,255,0.16)';
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.55, w * 0.62, h * 0.72, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (kart.spinTime > 0) {
    ctx.fillStyle = '#ffe66d';
    ctx.font = `900 ${w * 0.22}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✦ ✦ ✦', 0, -h * 1.3);
  }
  ctx.restore();
}

function drawNameTag(ctx, x, y, kart) {
  ctx.save();
  ctx.font = '800 15px system-ui, sans-serif';
  const label = `${kart.position}. ${kart.name}`;
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = 'rgba(5,18,34,0.78)';
  roundRect(ctx, x - w / 2, y - 24, w, 24, 8); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(x - w / 2 + 11, y - 12, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x - w / 2 + 21, y - 11);
  ctx.restore();
}

function spawnKartParticles(race, player, W, H) {
  if ((player.drifting || player.offRoad) && player.speed > 850 && race.phase === 'racing') {
    for (let i = 0; i < 3; i++) {
      particles.push({
        x: W / 2 + player.steerLean * 90 + (Math.sin(race.time * 40 + i * 2.1) * 95),
        y: H * 0.93,
        vx: -player.steerLean * 160 + Math.sin(i * 7.3) * 40,
        vy: -40 - i * 22,
        life: 0.55,
        size: player.offRoad ? 13 : 17,
        color: player.offRoad ? 'rgba(214,178,106,' : 'rgba(235,245,255,',
      });
    }
  }
  if (particles.length > 220) particles.splice(0, particles.length - 220);
}

function drawParticles(ctx, dt) {
  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.size += dt * 34;
    if (p.life > 0) {
      ctx.fillStyle = `${p.color}${Math.min(0.5, p.life)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].life <= 0) particles.splice(i, 1);
}

function drawPlayerKart(ctx, race, player, W, H) {
  const bounce = player.offRoad && player.speed > 650 ? Math.sin(race.time * 46) * 5 : Math.sin(race.time * 9) * 1.6;
  const x = W / 2 + player.steerLean * 128;
  const y = H * 0.932 + bounce;
  drawKartShape(ctx, x, y, 300, player, race.time);
  if (player.boostTime > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const sx = (i * 113.7) % W;
      const sy = 120 + ((i * 67.3 + race.time * 620) % (H - 220));
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + 44); ctx.stroke();
    }
  }
}

function panel(ctx, x, y, w, h, fill = 'rgba(5,18,34,0.82)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
}

function drawHud(ctx, race, player, W, H, view) {
  const standings = raceStandings(race);
  ctx.save();
  ctx.textBaseline = 'middle';
  // Lap + position, the two numbers a kart racer lives by.
  panel(ctx, 22, 20, 252, 104);
  ctx.fillStyle = '#8ad8ff'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('LAP', 42, 48);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(`${player.lap}/${TOTAL_LAPS}`, 40, 94);
  ctx.fillStyle = '#ffd166'; ctx.font = '900 46px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(`${player.position}${ordinal(player.position)}`, 254, 82);
  ctx.fillStyle = '#8ad8ff'; ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText('OF 8', 254, 112);
  // Live tower.
  panel(ctx, 22, 136, 196, 218, 'rgba(5,18,34,0.68)');
  ctx.font = '800 16px system-ui, sans-serif'; ctx.textAlign = 'left';
  standings.forEach((row, i) => {
    const y = 160 + i * 24;
    ctx.fillStyle = row.color;
    ctx.beginPath(); ctx.arc(44, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = row.isPlayer ? '#ffd166' : '#eaf6ff';
    ctx.fillText(`${row.position}. ${row.name}${row.finishedAt !== null ? ' 🏁' : ''}`, 60, y);
  });
  // Title + clock.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(5,18,34,0.72)';
  roundRect(ctx, W / 2 - 218, 18, 436, 46, 23); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 25px system-ui, sans-serif';
  ctx.fillText('★ AURORA HARBOR GP ★', W / 2, 42);
  panel(ctx, W - 274, 20, 252, 104);
  ctx.fillStyle = '#8ad8ff'; ctx.font = '800 17px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('TIME', W - 252, 46);
  ctx.fillStyle = '#ffffff'; ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(formatRaceTime(race.raceTime), W - 252, 86);
  ctx.fillStyle = '#bfe9ff'; ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'right';
  ctx.fillText(`BEST ${formatRaceTime(race.playerBestLap)}`, W - 42, 112);
  // Banner announcements.
  if (race.bannerTime > 0 && race.banner && race.phase === 'racing') {
    ctx.font = '900 38px system-ui, sans-serif';
    const bw = ctx.measureText(race.banner).width + 56;
    ctx.fillStyle = 'rgba(122,45,18,0.88)';
    roundRect(ctx, W / 2 - bw / 2, 84, bw, 58, 16); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff7d6'; ctx.textAlign = 'center';
    ctx.fillText(race.banner, W / 2, 114);
  }
  drawMinimap(ctx, race, 22, H - 196, 196, 174);
  drawItemBox(ctx, player, W - 286, H - 196);
  // Speedometer.
  const kmh = Math.round(player.speed / MAX_SPEED * 148);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTime > 0 ? '#ffd166' : '#ffffff';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 86, H - 226);
  ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#8ad8ff';
  ctx.fillText('km/h', W - 26, H - 214);
  if (player.drifting || player.driftCharge > 0) {
    ctx.fillStyle = 'rgba(5,18,34,0.8)';
    roundRect(ctx, W / 2 - 150, H - 54, 300, 26, 13); ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.9 ? '#ff9f1c' : '#54d8ff';
    roundRect(ctx, W / 2 - 144, H - 48, 288 * Math.min(1, player.driftCharge / 1.2), 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('DRIFT BOOST', W / 2, H - 40);
  }
  ctx.fillStyle = 'rgba(234,246,255,0.88)';
  ctx.font = '700 16px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('↑ drive · ←→ steer · SHIFT drift · SPACE item · P pause · M mute', W / 2, H - 16);
  if (view.touch) drawTouchButtons(ctx, W, H);
  ctx.restore();
}

function ordinal(n) {
  return ['st', 'nd', 'rd'][n - 1] || 'th';
}

function drawItemBox(ctx, player, x, y) {
  panel(ctx, x, y, 264, 174, player.item ? 'rgba(90,44,8,0.9)' : 'rgba(5,18,34,0.82)');
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEM_CATALOG[player.item];
    ctx.font = '64px system-ui, sans-serif';
    ctx.fillText(item.icon, x + 132, y + 58);
    ctx.fillStyle = item.color === '#ffffff' ? '#ffffff' : item.color;
    ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillText(item.name, x + 132, y + 112);
    ctx.fillStyle = '#fff7d6'; ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(`SPACE — ${item.blurb}`, x + 132, y + 144);
  } else if (player.shieldTime > 0) {
    ctx.font = '58px system-ui, sans-serif'; ctx.fillText('🫧', x + 132, y + 56);
    ctx.fillStyle = '#54d8ff'; ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillText('SHIELD ACTIVE', x + 132, y + 112);
    ctx.fillStyle = '#eaf6ff'; ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('Blocks the next hit', x + 132, y + 142);
  } else {
    ctx.font = '58px system-ui, sans-serif'; ctx.fillText('🎁', x + 132, y + 56);
    ctx.fillStyle = '#ffd166'; ctx.font = '900 25px system-ui, sans-serif';
    ctx.fillText('ITEM CRATE AHEAD', x + 132, y + 112);
    ctx.fillStyle = '#eaf6ff'; ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText('Drive through a ? crate', x + 132, y + 142);
  }
}

function minimapPoints(track) {
  if (minimapCache) return minimapCache;
  // Hand-shaped harbour loop: start straight, lighthouse sweep, hairpin, pier cut.
  const outline = [
    [0.50, 0.92], [0.72, 0.88], [0.88, 0.72], [0.90, 0.48], [0.76, 0.30],
    [0.58, 0.38], [0.44, 0.22], [0.24, 0.16], [0.10, 0.30], [0.14, 0.52],
    [0.30, 0.62], [0.26, 0.80], [0.36, 0.92],
  ];
  const pts = [];
  const perEdge = Math.ceil(track.segments.length / outline.length);
  for (let e = 0; e < outline.length; e++) {
    const a = outline[e];
    const b = outline[(e + 1) % outline.length];
    for (let i = 0; i < perEdge; i++) {
      const t = i / perEdge;
      pts.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
    }
  }
  minimapCache = pts.slice(0, track.segments.length);
  return minimapCache;
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h, 'rgba(5,18,34,0.74)');
  const pts = minimapPoints(race.track);
  const px = (p) => x + 18 + p.x * (w - 36);
  const py = (p) => y + 30 + p.y * (h - 48);
  ctx.strokeStyle = '#54d8ff'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  // Start tick.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px(pts[0]) - 7, py(pts[0]) - 3, 14, 6);
  for (const kart of race.karts) {
    const seg = ((Math.floor(kart.raceDist / race.track.segmentLength) % pts.length) + pts.length) % pts.length;
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath(); ctx.arc(px(pts[seg]), py(pts[seg]), kart.isPlayer ? 8 : 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#8ad8ff'; ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('HARBOR CIRCUIT', x + 16, y + 17);
}

function drawTouchButtons(ctx, W, H) {
  const buttons = [
    ['◀', 250, H - 92], ['▶', 348, H - 92],
    ['ITEM', W - 430, H - 92], ['DRIFT', W - 330, H - 92],
  ];
  ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const [label, x, y] of buttons) {
    ctx.fillStyle = 'rgba(5,18,34,0.55)';
    ctx.beginPath(); ctx.arc(x, y, 42, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, y);
  }
}

function drawMenu(ctx, race, W, H) {
  ctx.fillStyle = 'rgba(4,14,28,0.52)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('8 KARTS · 3 LAPS · 6 ITEMS · 1 PIER SHORTCUT', W / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 92px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(84,216,255,0.8)'; ctx.shadowBlur = 26;
  ctx.fillText('AURORA HARBOR GP', W / 2, 208);
  ctx.shadowBlur = 0;
  ctx.font = '700 27px system-ui, sans-serif'; ctx.fillStyle = '#dff6ff';
  ctx.fillText('Out-drift Mira, dodge Sable’s gulls, steal the pier cut — cross the finish first.', W / 2, 258);
  panel(ctx, W / 2 - 330, 300, 660, 196, 'rgba(5,18,34,0.88)');
  ctx.font = '800 24px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
  const lines = [
    '↑ / W  drive        ↓ / S  brake        ← →  steer',
    'SHIFT  hold in bends to drift, release for boost',
    'SPACE  use item from a glowing ? crate',
    '🔥 boost · 🫧 shield · 🐦 gull · 🛢 oil · 🧲 magnet · 👑 crown',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 340 + i * 42));
  const pulse = 1 + Math.sin(race.time * 4) * 0.03;
  ctx.save();
  ctx.translate(W / 2, 574); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63b2e';
  roundRect(ctx, -240, -42, 480, 84, 42); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('▶  START RACE', 0, 2);
  ctx.restore();
  ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#bfe9ff';
  ctx.fillText('Press ENTER or click START · touch controls appear on touch screens', W / 2, 646);
}

function drawCountdown(ctx, race, W, H) {
  const value = Math.ceil(race.countdown);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(5,18,34,0.66)';
  roundRect(ctx, W / 2 - 330, 92, 660, 74, 20); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = '900 36px system-ui, sans-serif';
  ctx.fillText('🏁 STARTING GRID — 8 KARTS, 3 LAPS 🏁', W / 2, 130);
  ctx.font = '900 148px system-ui, sans-serif';
  ctx.fillStyle = value === 1 ? '#ff5d5d' : '#ffd166';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 24;
  ctx.fillText(String(Math.max(1, value)), W / 2, H * 0.40);
  ctx.shadowBlur = 0;
  // Start lights.
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < 4 - value ? '#e63b2e' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(W / 2 - 70 + i * 70, 196, 26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0a2440'; ctx.lineWidth = 5; ctx.stroke();
  }
}

function drawPaused(ctx, W, H) {
  ctx.fillStyle = 'rgba(4,14,28,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 280, H / 2 - 150, 560, 300);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('⏸ PAUSED', W / 2, H / 2 - 70);
  ctx.font = '800 26px system-ui, sans-serif'; ctx.fillStyle = '#dff6ff';
  ctx.fillText('P / ESC — resume', W / 2, H / 2 + 6);
  ctx.fillText('R — restart race', W / 2, H / 2 + 52);
  ctx.fillText('M — mute engine', W / 2, H / 2 + 98);
}

function drawPodium(ctx, race, W, H) {
  const standings = raceStandings(race);
  const player = standings.find((r) => r.isPlayer);
  ctx.fillStyle = 'rgba(4,14,28,0.58)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 76px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,180,0,0.75)'; ctx.shadowBlur = 24;
  ctx.fillText(player.position === 1 ? '🏆 YOU WIN!' : `🏁 FINISHED ${player.position}${ordinal(player.position)}`, W / 2, 112);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff'; ctx.font = '800 28px system-ui, sans-serif';
  ctx.fillText(`3 laps · time ${formatRaceTime(player.finishedAt)} · best lap ${formatRaceTime(race.playerBestLap)}`, W / 2, 160);
  // Podium blocks for the top three.
  const podiumX = [W / 2, W / 2 - 230, W / 2 + 230];
  const podiumH = [150, 104, 76];
  const medals = ['🥇', '🥈', '🥉'];
  standings.slice(0, 3).forEach((row, i) => {
    const kart = race.karts.find((k) => k.name === row.name);
    const x = podiumX[i];
    const baseY = 520;
    ctx.fillStyle = ['#ffd166', '#cfd8e3', '#e09a5a'][i];
    roundRect(ctx, x - 96, baseY - podiumH[i], 192, podiumH[i], 12); ctx.fill();
    ctx.fillStyle = '#5b3a12'; ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(String(i + 1), x, baseY - podiumH[i] / 2);
    drawKartShape(ctx, x, baseY - podiumH[i] - 6, 168, kart, race.time);
    ctx.font = '42px system-ui, sans-serif';
    ctx.fillText(medals[i], x, baseY - podiumH[i] - 158);
    ctx.fillStyle = row.isPlayer ? '#ffd166' : '#ffffff';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.fillText(row.name, x, baseY + 34);
  });
  panel(ctx, W / 2 - 330, 566, 660, 118, 'rgba(5,18,34,0.9)');
  ctx.font = '800 21px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
  const rest = standings.slice(3).map((r) => `${r.position}. ${r.name}`).join('   ·   ');
  ctx.fillText(rest, W / 2, 604);
  ctx.fillStyle = '#ffd166'; ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText('ENTER — race again', W / 2, 648);
}

function drawVignette(ctx, W, H) {
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
