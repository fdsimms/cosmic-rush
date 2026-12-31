import assert from "node:assert/strict";
import { test } from "node:test";
import { ALIENS, LANDSCAPE, PORTRAIT, START_LIVES, STEP } from "../lib/config.js";
import { Game } from "../lib/game.js";
import { makeWave } from "../lib/waves.js";

// A repeatable stand-in for Math.random.
function seeded(seed = 1) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

function run(game, seconds, input) {
  const events = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) events.push(...game.update(STEP, input));
  return events;
}

const newGame = (layout = LANDSCAPE) => new Game({ layout, rng: seeded() });

// A game with one alien sitting still in formation and nothing attacking.
function withAlien(type = "drone") {
  const game = newGame();
  run(game, 1);
  const alien = game.makeAlien({ col: 0, row: 0, type });
  Object.assign(alien, { delay: 0, state: "formation", hp: ALIENS[type].hp, x: 300, y: 200 });
  game.aliens = [alien];
  game.diveTimer = game.fireTimer = 999;
  return { game, alien };
}

const shotAt = (target) => ({ x: target.x, y: target.y, vx: 0, vy: 0 });

test("the first wave arrives shortly after the start", () => {
  const game = newGame();
  const events = run(game, 1);
  assert.equal(game.wave, 1);
  assert.ok(game.aliens.length > 0);
  assert.ok(events.some((e) => e.type === "wave" && !e.boss));
});

test("holding fire shoots repeatedly, but not every step", () => {
  const game = newGame();
  const shots = run(game, 1, { fire: true }).filter((e) => e.type === "shoot");
  assert.equal(shots.length, 4);
});

test("shooting an alien scores, and one in a dive scores double", () => {
  for (const [state, expected] of [["formation", 50], ["diving", 100]]) {
    const { game, alien } = withAlien();
    Object.assign(alien, { state, from: alien, c1: alien, c2: alien, to: { x: 300, y: 200 }, duration: 9 });
    game.update(0, {});
    game.shots = [shotAt(game.slotPosition(alien))];
    if (state === "diving") game.shots = [shotAt(alien)];
    else Object.assign(alien, game.slotPosition(alien));
    game.collide();
    assert.equal(game.score, expected);
    assert.equal(game.aliens.length, 0);
  }
});

test("a tank takes three hits", () => {
  const { game, alien } = withAlien("tank");
  for (let hit = 1; hit <= 3; hit++) {
    game.shots = [shotAt(alien)];
    game.collide();
    assert.equal(game.aliens.length, hit < 3 ? 1 : 0);
  }
});

test("a carrier always drops a power-up", () => {
  const { game, alien } = withAlien("carrier");
  game.destroyAlien(alien);
  assert.equal(game.powerups.length, 1);
});

test("quick kills raise the multiplier, and a pause in them resets it", () => {
  const { game, alien } = withAlien();
  for (let i = 0; i < 10; i++) game.destroyAlien({ ...alien });
  assert.equal(game.multiplier, 3);
  game.aliens = [];
  run(game, 3);
  assert.equal(game.multiplier, 1);
});

test("being hit costs a life, then the ship can't be hit for a moment", () => {
  const game = newGame();
  run(game, 2);
  const shoot = () => game.enemyShots.push({ x: game.ship.x, y: game.ship.y, vx: 0, vy: 0, kind: "bolt" });
  shoot();
  game.update(STEP, {});
  assert.equal(game.lives, START_LIVES - 1);
  run(game, 1.5);
  shoot();
  game.update(STEP, {});
  assert.equal(game.lives, START_LIVES - 1);
});

test("a shield takes the hit instead", () => {
  const game = newGame();
  run(game, 2);
  game.collect("shield");
  game.hitShip();
  assert.equal(game.lives, START_LIVES);
  assert.equal(game.ship.shield, false);
});

test("losing every life ends the game", () => {
  const game = newGame();
  let events = [];
  for (let i = 0; i < START_LIVES; i++) {
    game.events = [];
    game.hitShip();
    events = events.concat(game.events);
  }
  assert.ok(game.over);
  assert.ok(events.some((e) => e.type === "gameOver"));
  assert.deepEqual(game.update(STEP, { fire: true }), []);
});

test("spread shot fires three at once and runs out", () => {
  const game = newGame();
  game.collect("spread");
  game.shoot();
  assert.equal(game.shots.length, 3);
  run(game, 11);
  game.shots = [];
  game.shoot();
  assert.equal(game.shots.length, 1);
});

test("flying off one side brings the ship out of the other", () => {
  const game = newGame();
  game.ship.x = 2;
  game.update(STEP, { dx: -10 });
  assert.ok(game.ship.x > game.w - 20);
});

test("clearing a wave brings the next, and every fifth is a boss", () => {
  const game = newGame();
  const bosses = [];
  for (let wave = 1; wave <= 10; wave++) {
    game.nextWaveIn = 0;
    game.update(STEP, {});
    assert.equal(game.wave, wave);
    if (game.boss) bosses.push(wave);
    game.aliens = [];
    game.boss = null;
    game.update(STEP, {});
  }
  assert.deepEqual(bosses, [5, 10]);
});

test("a boss can be shot down", () => {
  const game = newGame();
  game.wave = 4;
  game.nextWaveIn = 0;
  game.update(STEP, {});
  const hp = game.boss.hp;
  for (let i = 0; i < hp; i++) game.damageBoss();
  assert.equal(game.boss, null);
  assert.ok(game.score >= 3000);
});

test("a boss speeds up at half health without jumping", () => {
  const game = newGame();
  game.wave = 4;
  game.nextWaveIn = 0;
  game.ship.invulnerable = 999;
  run(game, 8);
  const before = game.boss.x;
  game.boss.hp = 1;
  game.update(STEP, {});
  assert.ok(Math.abs(game.boss.x - before) < 5);
});

test("every wave has aliens that fit on both screen shapes", () => {
  for (const layout of [LANDSCAPE, PORTRAIT]) {
    for (let wave = 1; wave <= 30; wave++) {
      const game = newGame(layout);
      const slots = makeWave(wave, layout.cols, seeded(wave));
      assert.ok(slots.length >= 8, `wave ${wave} has ${slots.length} aliens`);
      for (const slot of slots) {
        for (let time = 0; time < 40; time += 0.5) {
          game.formationTime = time;
          const { x, y } = game.slotPosition(slot);
          assert.ok(x > 20 && x < layout.w - 20, `wave ${wave}: x ${x}`);
          assert.ok(y < layout.h - 220, `wave ${wave}: y ${y}`);
        }
      }
    }
  }
});

test("a long game with a restless player stays finite", () => {
  for (const layout of [LANDSCAPE, PORTRAIT]) {
    const game = newGame(layout);
    const rng = seeded(7);
    let input = {};
    for (let i = 0; i < 600 / STEP && !game.over; i++) {
      if (i % 60 === 0) input = { x: Math.sign(rng() - 0.5), y: Math.sign(rng() - 0.5), fire: true };
      game.lives = 3;
      game.update(STEP, input);
    }
    assert.ok(Number.isFinite(game.score) && Number.isFinite(game.ship.x));
    assert.ok(game.shots.length < 40 && game.enemyShots.length < 60 && game.powerups.length < 20);
    assert.ok(game.wave > 5, `only reached wave ${game.wave}`);
  }
});
