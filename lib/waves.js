// Which aliens a wave has and where each one sits in the formation.

const SHAPES = [
  // block
  () => true,
  // checkerboard
  (col, row) => (col + row) % 2 === 0,
  // V
  (col, row, cols, rows) => {
    const fromEdge = Math.min(col, cols - 1 - col);
    return Math.abs(fromEdge - row) <= 1 || row === 0;
  },
  // diamond
  (col, row, cols, rows) => {
    const dx = Math.abs(col - (cols - 1) / 2) / (cols / 2);
    const dy = Math.abs(row - (rows - 1) / 2) / (rows / 2);
    return dx + dy <= 1.15;
  },
];

export function makeWave(wave, cols, rng) {
  const rows = Math.min(3 + Math.floor((wave - 1) / 3), 5);
  const shape = SHAPES[(wave - 1) % SHAPES.length];
  const slots = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (!shape(col, row, cols, rows)) continue;
      slots.push({ col, row, type: typeFor(wave, row, rng) });
    }
  }

  // One or two carriers, which always drop a power-up.
  const carriers = wave >= 4 ? 2 : 1;
  for (let i = 0; i < carriers; i++) {
    slots[Math.floor(rng() * slots.length)].type = "carrier";
  }
  return slots;
}

// New kinds of alien arrive one wave at a time.
function typeFor(wave, row, rng) {
  if (wave >= 4 && row === 0) return "tank";
  if (wave >= 3 && row === 1) return "gunner";
  if (wave >= 2 && rng() < Math.min(0.15 + wave * 0.03, 0.5)) return "diver";
  return "drone";
}
