// World sizes. The canvas is scaled to fit the window; the game only ever thinks in these units.
export const LANDSCAPE = { w: 960, h: 600, cols: 10 };
export const PORTRAIT = { w: 540, h: 900, cols: 7 };

export const STEP = 1 / 120;
export const BOSS_EVERY = 5;
export const START_LIVES = 3;
export const MAX_LIVES = 5;
export const POWERUP_SECONDS = 10;
export const CHAIN_SECONDS = 2.2;
export const DROP_CHANCE = 0.06;
export const HIGH_SCORE_KEY = "cosmicRushHighScore";

// `sheet` picks which color of saucer an alien is drawn with.
export const ALIENS = {
  drone: { sheet: 0, hp: 1, score: 50, color: "#ffc93c" },
  diver: { sheet: 1, hp: 1, score: 80, color: "#ff5a36" },
  gunner: { sheet: 2, hp: 1, score: 100, color: "#d13bf0" },
  tank: { sheet: 3, hp: 3, score: 150, color: "#3b82f6" },
  carrier: { sheet: 4, hp: 2, score: 200, color: "#c6f432" },
};

export const POWERUPS = {
  spread: { label: "Spread shot", color: "#ff8a3d" },
  rapid: { label: "Rapid fire", color: "#ffe14d" },
  shield: { label: "Shield", color: "#5ee7ff" },
  life: { label: "Extra life", color: "#ff5d8f" },
};
