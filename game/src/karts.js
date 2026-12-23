// The eight Aurora Harbor racers: one player kart and seven named rivals.
export const RACER_ROSTER = [
  { name: 'YOU', driver: 'Nova', color: '#ffcf3f', accent: '#e63b2e', skill: 1.0, aggression: 0.5 },
  { name: 'MIRA', driver: 'Mira', color: '#ff5d8f', accent: '#7c2d5e', skill: 0.997, aggression: 0.8 },
  { name: 'ORIN', driver: 'Orin', color: '#37c8ff', accent: '#1456a0', skill: 0.984, aggression: 0.45 },
  { name: 'PIP', driver: 'Pip', color: '#7ee787', accent: '#1d7a3a', skill: 0.97, aggression: 0.65 },
  { name: 'SABLE', driver: 'Sable', color: '#b388ff', accent: '#4a2a8a', skill: 0.978, aggression: 0.9 },
  { name: 'TOMO', driver: 'Tomo', color: '#ff9f43', accent: '#9a4a12', skill: 0.959, aggression: 0.35 },
  { name: 'LUX', driver: 'Lux', color: '#f4f7fa', accent: '#00a8a8', skill: 0.99, aggression: 0.55 },
  { name: 'BRAM', driver: 'Bram', color: '#4dd0c4', accent: '#7a3b1d', skill: 0.95, aggression: 0.75 },
];

export function makeKart(rosterEntry, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -0.48 : 0.48;
  return {
    ...rosterEntry,
    isPlayer: gridSlot === 7,
    gridSlot,
    raceDist: -420 - row * 650,
    x: col,
    speed: 0,
    steerLean: 0,
    driftCharge: 0,
    drifting: false,
    boostTime: 0,
    shieldTime: 0,
    crownTime: 0,
    spinTime: 0,
    spinAngle: 0,
    item: null,
    itemCooldown: 0,
    finishedAt: null,
    lap: 1,
    position: gridSlot + 1,
    laneSeed: gridSlot * 1.73 + 0.6,
    offRoad: false,
    smoke: 0,
  };
}

export function makeStartingGrid() {
  // Player starts at the back of the grid: seven rivals to hunt down.
  const order = [1, 2, 3, 4, 5, 6, 7, 0];
  return order.map((rosterIndex, slot) => makeKart(RACER_ROSTER[rosterIndex], slot));
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finishedAt !== null && b.finishedAt !== null) return a.finishedAt - b.finishedAt;
    if (a.finishedAt !== null) return -1;
    if (b.finishedAt !== null) return 1;
    return b.raceDist - a.raceDist;
  });
  sorted.forEach((kart, i) => { kart.position = i + 1; });
  return sorted;
}
