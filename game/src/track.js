// Aurora Harbor circuit: segment-built pseudo-3D track with hills and a pier shortcut.
export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2100;
export const TOTAL_LAPS = 3;

const COURSE_PLAN = [
  // [segments, curve, hill] — harbour straight, lighthouse sweep, crane esses,
  // market hairpin, pier shortcut bend, aurora climb, dock chicane, home run.
  [18, 0, 0], [16, 1.4, 12], [14, 2.6, 26], [12, 0.6, 8],
  [14, -2.2, -14], [14, 2.4, 18], [12, -3.4, 4], [16, -1.2, -20],
  [14, 1.8, 30], [16, 3.2, 10], [12, 0.4, -26], [14, -2.8, -8],
  [16, -1.6, 16], [14, 2.0, 34], [12, 0, -18], [18, 0.8, 0],
];

export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function buildHarborTrack() {
  const segments = [];
  let y = 0;
  for (const [count, curve, hill] of COURSE_PLAN) {
    const startY = y;
    const endY = y + hill * SEGMENT_LENGTH * 0.32;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const ease = t * t * (3 - 2 * t);
      segments.push({
        index: segments.length,
        curve: curve * Math.sin(Math.PI * Math.min(1, t + 0.18)),
        y: startY + (endY - startY) * ease,
        sprite: null,
        crateX: null,
      });
    }
    y = endY;
  }
  // Close the loop smoothly back to the start elevation.
  const total = segments.length;
  for (let i = 0; i < total; i++) {
    const fade = Math.max(0, (i - total * 0.82) / (total * 0.18));
    segments[i].y *= 1 - fade * fade;
  }
  decorateTrack(segments);
  return {
    segments,
    segmentLength: SEGMENT_LENGTH,
    roadWidth: ROAD_WIDTH,
    length: total * SEGMENT_LENGTH,
    shortcutStart: 148,
    shortcutEnd: 176,
  };
}

function decorateTrack(segments) {
  const kinds = ['lamp', 'crane', 'mast', 'buoy', 'warehouse', 'sign', 'palm', 'boat'];
  for (let i = 0; i < segments.length; i++) {
    if (i % 4 === 0) segments[i].sprite = { kind: kinds[(i / 4) % kinds.length], side: i % 8 === 0 ? -1 : 1 };
    if (i % 17 === 6) segments[i].crateX = -0.55;
    if (i % 17 === 7) segments[i].crateX = 0;
    if (i % 17 === 8) segments[i].crateX = 0.55;
  }
  segments[2].sprite = { kind: 'lighthouse', side: -1 };
  segments[0].sprite = { kind: 'arch', side: 0 };
  segments[160].sprite = { kind: 'pier', side: 1 };
}

export function segmentAt(track, distance) {
  const wrapped = ((distance % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / track.segmentLength) % track.segments.length];
}

export function isOnPierShortcut(track, distance, lateralX) {
  const seg = segmentAt(track, distance).index;
  return seg >= track.shortcutStart && seg <= track.shortcutEnd && lateralX > 1.02 && lateralX < 1.72;
}

export function trackPointAt(track, distance) {
  const seg = segmentAt(track, distance);
  const next = track.segments[(seg.index + 1) % track.segments.length];
  const frac = (((distance % track.segmentLength) + track.segmentLength) % track.segmentLength) / track.segmentLength;
  return { segment: seg, y: seg.y + (next.y - seg.y) * frac, curve: seg.curve };
}
