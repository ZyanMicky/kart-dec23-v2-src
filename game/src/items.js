// Six harbour items: comebacks for the back, defence for the front.
export const ITEM_CATALOG = {
  chili: { id: 'chili', name: 'TURBO CHILI', icon: '🔥', color: '#ff4b33', blurb: 'Instant boost' },
  bubble: { id: 'bubble', name: 'BUBBLE SHIELD', icon: '🫧', color: '#54d8ff', blurb: 'Blocks one hit' },
  gull: { id: 'gull', name: 'HOMING GULL', icon: '🐦', color: '#ffffff', blurb: 'Spins the kart ahead' },
  oil: { id: 'oil', name: 'OIL PUDDLE', icon: '🛢', color: '#8a93ff', blurb: 'Drop a slick behind' },
  magnet: { id: 'magnet', name: 'MAGNET ANCHOR', icon: '🧲', color: '#ffd166', blurb: 'Surge to the leader' },
  crown: { id: 'crown', name: 'AURORA CROWN', icon: '👑', color: '#8affd1', blurb: 'Boost + untouchable' },
};

export function rollItem(random, position) {
  // Weighted by position: leaders get defence, tail-enders get comebacks.
  const table = position <= 2
    ? ['bubble', 'oil', 'chili', 'bubble', 'oil', 'gull']
    : position <= 5
      ? ['chili', 'gull', 'bubble', 'oil', 'magnet', 'chili']
      : ['magnet', 'crown', 'chili', 'gull', 'magnet', 'chili'];
  return table[Math.floor(random() * table.length) % table.length];
}

export function itemLabel(itemId) {
  return itemId ? ITEM_CATALOG[itemId].name : 'NO ITEM — hit a crate!';
}
