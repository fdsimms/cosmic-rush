// The whole simulation. It knows nothing about the DOM, so tests can run it.
// Everything is timed by the `dt` passed to update(), so pausing is simply not calling it.
import {
  ALIENS,
  BOSS_EVERY,
  CHAIN_SECONDS,
  DROP_CHANCE,
  MAX_LIVES,
  POWERUP_SECONDS,
  START_LIVES,
} from "./config.js";
import { makeWave } from "./waves.js";

const SHIP_SPEED = 430;
const SHOT_SPEED = 760;
const SPACING_X = 62;
const SPACING_Y = 50;
const FORMATION_TOP = 112;
const BOSS_RADIUS = 76;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const near = (a, b, distance) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= distance ** 2;

function bezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

export class Game {
  constructor({ layout, rng = Math.random }) {
    this.w = layout.w;
    this.h = layout.h;
    this.cols = layout.cols;
    this.rng = rng;

    this.time = 0;
    this.score = 0;
    this.lives = START_LIVES;
    this.wave = 0;
    this.over = false;
    this.chain = 0;
    this.chainTimer = 0;
    this.nextWaveIn = 0.6;
    this.formationTime = 0;
    this.diveTimer = 0;
    this.fireTimer = 0;

    this.ship = {
      x: this.w / 2,
      y: this.h - 70,
      vx: 0,
      vy: 0,
      cooldown: 0,
      invulnerable: 1.5,
      down: 0,
      shield: false,
      spread: 0,
      rapid: 0,
    };
    this.aliens = [];
    this.boss = null;
    this.shots = [];
    this.enemyShots = [];
    this.powerups = [];
    this.events = [];
  }

  get multiplier() {
    return Math.min(1 + Math.floor(this.chain / 5), 5);
  }

  // input: { x, y } in -1..1, { dx, dy } a drag in world units, and fire.
  update(dt, input = {}) {
    this.events = [];
    if (this.over) return this.events;

    this.time += dt;
    this.updateChain(dt);
    this.updateShip(dt, input);
    this.updateWave(dt);
    this.updateAliens(dt);
    this.updateBoss(dt);
    this.updateShots(dt);
    this.updatePowerups(dt);
    this.collide();
    return this.events;
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  updateChain(dt) {
    if (this.chainTimer <= 0) return;
    this.chainTimer -= dt;
    if (this.chainTimer <= 0) this.chain = 0;
  }

  updateShip(dt, { x = 0, y = 0, dx = 0, dy = 0, fire = false }) {
    const ship = this.ship;
    ship.cooldown -= dt;
    ship.spread = Math.max(0, ship.spread - dt);
    ship.rapid = Math.max(0, ship.rapid - dt);

    if (ship.down > 0) {
      ship.down -= dt;
      if (ship.down <= 0) {
        ship.invulnerable = 2.5;
        ship.x = this.w / 2;
        ship.y = this.h - 70;
        ship.vx = ship.vy = 0;
      }
      return;
    }
    ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    const length = Math.max(1, Math.hypot(x, y));
    const ease = 1 - Math.exp(-18 * dt);
    ship.vx += ((x / length) * SHIP_SPEED - ship.vx) * ease;
    ship.vy += ((y / length) * SHIP_SPEED * 0.75 - ship.vy) * ease;
    ship.x += ship.vx * dt + dx;
    ship.y += ship.vy * dt + dy;

    // Flying off one side brings you out of the other.
    ship.x = ((ship.x % this.w) + this.w) % this.w;
    ship.y = clamp(ship.y, this.h - 190, this.h - 44);

    if (fire && ship.cooldown <= 0) this.shoot();
  }

  shoot() {
    const ship = this.ship;
    const angles = ship.spread > 0 ? [-0.2, 0, 0.2] : [0];
    for (const angle of angles) {
      this.shots.push({
        x: ship.x,
        y: ship.y - 24,
        vx: Math.sin(angle) * SHOT_SPEED,
        vy: -Math.cos(angle) * SHOT_SPEED,
      });
    }
    ship.cooldown = ship.rapid > 0 ? 0.11 : 0.26;
    this.emit("shoot");
  }

  // ==== waves ====

  updateWave(dt) {
    if (this.nextWaveIn === null) {
      if (this.aliens.length || this.boss) return;
      const bonus = this.wave * 250;
      this.score += bonus;
      this.nextWaveIn = 2;
      this.enemyShots = [];
      this.emit("waveCleared", { wave: this.wave, bonus });
      return;
    }
    this.nextWaveIn -= dt;
    if (this.nextWaveIn <= 0) this.startWave();
  }

  startWave() {
    this.wave += 1;
    this.nextWaveIn = null;
    this.formationTime = 0;
    this.diveTimer = 2.5;
    this.fireTimer = 1.5;
    const isBoss = this.wave % BOSS_EVERY === 0;

    if (isBoss) {
      const rank = this.wave / BOSS_EVERY;
      const hp = 45 + rank * 35;
      this.boss = { x: this.w / 2, y: -100, hp, maxHp: hp, rank, sway: 0, age: 0, attackIn: 2, attack: 0, flash: 0 };
    } else {
      this.aliens = makeWave(this.wave, this.cols, this.rng).map((slot) => this.makeAlien(slot));
    }
    this.emit("wave", { wave: this.wave, boss: isBoss });
  }

  makeAlien({ col, row, type }) {
    const fromLeft = row % 2 === 0;
    return {
      col,
      row,
      type,
      hp: ALIENS[type].hp,
      state: "entering",
      // Rows stream in from alternate sides.
      delay: row * 0.45 + (fromLeft ? col : this.cols - col) * 0.09,
      t: 0,
      duration: 1.5,
      from: { x: fromLeft ? -40 : this.w + 40, y: this.h * 0.45 },
      x: fromLeft ? -40 : this.w + 40,
      y: this.h * 0.45,
      flash: 0,
      phase: this.rng() * 6,
    };
  }

  slotPosition(alien) {
    const width = (this.cols - 1) * SPACING_X;
    const room = Math.max(0, (this.w - width) / 2 - 26);
    const sway = Math.sin(this.formationTime * 0.7) * Math.min(room, 110);
    const drop = Math.min(this.formationTime * 2.5, 56);
    return {
      x: this.w / 2 - width / 2 + alien.col * SPACING_X + sway,
      y: FORMATION_TOP + alien.row * SPACING_Y + drop,
    };
  }

  // ==== aliens ====

  updateAliens(dt) {
    if (!this.aliens.length) return;
    this.formationTime += dt;
    const ship = this.ship;

    for (const alien of this.aliens) {
      alien.flash = Math.max(0, alien.flash - dt);
      if (alien.delay > 0) {
        alien.delay -= dt;
        continue;
      }
      const slot = this.slotPosition(alien);

      if (alien.state === "formation") {
        alien.x = slot.x;
        alien.y = slot.y;
        continue;
      }

      alien.t = Math.min(1, alien.t + dt / alien.duration);
      if (alien.state === "diving") {
        Object.assign(alien, bezier(alien.from, alien.c1, alien.c2, alien.to, alien.t));
        if (alien.fireAt && alien.t >= alien.fireAt) {
          alien.fireAt = 0;
          this.enemyShoot(alien, true);
        }
        if (alien.t >= 1) {
          Object.assign(alien, { state: "returning", t: 0, duration: 1.2, from: { x: slot.x, y: -40 } });
          Object.assign(alien, alien.from);
        }
      } else {
        const entering = alien.state === "entering";
        const c1 = entering ? { x: this.w / 2, y: this.h * 0.7 } : alien.from;
        const c2 = { x: slot.x, y: slot.y + (entering ? 130 : -80) };
        Object.assign(alien, bezier(alien.from, c1, c2, slot, alien.t));
        if (alien.t >= 1) alien.state = "formation";
      }
    }

    // No attacks while the ship is down, or until the whole wave has arrived.
    if (ship.down > 0 || this.aliens.some((a) => a.state === "entering")) return;

    const ready = this.aliens.filter((a) => a.state === "formation");
    if (!ready.length) return;

    this.diveTimer -= dt;
    if (this.diveTimer <= 0) {
      const count = this.wave >= 6 && this.rng() < 0.4 ? 2 : 1;
      for (let i = 0; i < count && ready.length; i++) {
        const divers = ready.filter((a) => a.type === "diver");
        const pool = divers.length && this.rng() < 0.6 ? divers : ready;
        const alien = pool[Math.floor(this.rng() * pool.length)];
        ready.splice(ready.indexOf(alien), 1);
        this.dive(alien);
      }
      // The last few come at you much more often.
      const few = this.aliens.length <= 5 ? 0.5 : 1;
      this.diveTimer = Math.max(0.8, 3 - this.wave * 0.18) * few;
    }

    this.fireTimer -= dt;
    if (this.fireTimer <= 0 && ready.length) {
      this.enemyShoot(ready[Math.floor(this.rng() * ready.length)]);
      this.fireTimer = Math.max(0.35, 1.4 - this.wave * 0.08);
    }
  }

  dive(alien) {
    const ship = this.ship;
    const side = alien.x < this.w / 2 ? -1 : 1;
    Object.assign(alien, {
      state: "diving",
      t: 0,
      duration: Math.max(2, 3.4 - this.wave * 0.1),
      from: { x: alien.x, y: alien.y },
      c1: { x: alien.x + side * 150, y: alien.y - 100 },
      c2: { x: ship.x, y: ship.y - 230 },
      to: { x: ship.x - side * 120, y: this.h + 60 },
      fireAt: this.wave >= 2 ? 0.3 : 0,
    });
    this.emit("dive");
  }

  enemyShoot(alien, aimed = alien.type === "gunner") {
    if (alien.y > this.h - 220 || this.enemyShots.length >= 24) return;
    const speed = Math.min(210 + this.wave * 10, 360);
    const angle = aimed ? Math.atan2(this.ship.x - alien.x, this.ship.y - alien.y) : 0;
    this.enemyShots.push({
      x: alien.x,
      y: alien.y + 14,
      vx: Math.sin(angle) * speed,
      vy: Math.cos(angle) * speed,
      kind: "bolt",
    });
    this.emit("enemyShoot");
  }

  // ==== boss ====

  updateBoss(dt) {
    const boss = this.boss;
    if (!boss) return;
    boss.age += dt;
    boss.flash = Math.max(0, boss.flash - dt);
    const angry = boss.hp <= boss.maxHp / 2;

    const restY = 190;
    if (boss.y < restY) {
      boss.y = Math.min(restY, boss.y + 130 * dt);
      return;
    }
    const reach = this.w / 2 - BOSS_RADIUS - 20;
    // Add up the sway, so speeding up doesn't jump the boss somewhere else.
    boss.sway += dt * (angry ? 0.9 : 0.6);
    boss.x = this.w / 2 + Math.sin(boss.sway) * reach;
    boss.y = restY + Math.sin(boss.age * 2) * 12;

    if (this.ship.down > 0) return;
    boss.attackIn -= dt;
    if (boss.attackIn > 0) return;

    const attack = boss.attack++ % (angry ? 4 : 3);
    const aim = Math.atan2(this.ship.x - boss.x, this.ship.y - boss.y);
    const speed = 190 + boss.rank * 20;
    const orb = (angle, pace = speed) =>
      this.enemyShots.push({
        x: boss.x,
        y: boss.y + 40,
        vx: Math.sin(angle) * pace,
        vy: Math.cos(angle) * pace,
        kind: "orb",
      });

    if (attack === 0) {
      const count = 5 + Math.min(boss.rank, 4) * 2;
      for (let i = 0; i < count; i++) orb((i / (count - 1) - 0.5) * 1.8);
    } else if (attack === 1) {
      for (let i = 0; i < 4; i++) orb(aim, speed + i * 45);
    } else if (attack === 2) {
      for (let i = -1; i <= 1; i++) orb(aim + i * 0.25);
    } else {
      for (let i = 0; i < 16; i++) orb((i / 16) * Math.PI * 2, speed * 0.75);
    }
    this.emit("bossShoot");
    boss.attackIn = angry ? 1.2 : 1.8;
  }

  // ==== shots and power-ups ====

  updateShots(dt) {
    for (const list of [this.shots, this.enemyShots]) {
      for (const shot of list) {
        shot.x += shot.vx * dt;
        shot.y += shot.vy * dt;
        if (shot.y < -20 || shot.y > this.h + 20 || shot.x < -20 || shot.x > this.w + 20) shot.gone = true;
      }
    }
  }

  updatePowerups(dt) {
    for (const powerup of this.powerups) {
      powerup.y += 110 * dt;
      powerup.age += dt;
      if (powerup.y > this.h + 30) powerup.gone = true;
    }
  }

  dropPowerup(x, y, kind) {
    if (!kind) {
      const roll = this.rng();
      kind = roll < 0.35 ? "spread" : roll < 0.65 ? "rapid" : roll < 0.93 ? "shield" : "life";
    }
    this.powerups.push({ x: clamp(x, 24, this.w - 24), y, kind, age: 0 });
  }

  collect(kind) {
    const ship = this.ship;
    if (kind === "shield") ship.shield = true;
    else if (kind === "life") this.lives = Math.min(MAX_LIVES, this.lives + 1);
    else ship[kind] = POWERUP_SECONDS;
    this.emit("powerup", { kind, x: ship.x, y: ship.y });
  }

  // ==== collisions ====

  collide() {
    for (const shot of this.shots) {
      if (shot.gone) continue;
      const alien = this.aliens.find(
        (a) => a.delay <= 0 && !a.gone && Math.abs(a.x - shot.x) < 23 && Math.abs(a.y - shot.y) < 19,
      );
      if (alien) {
        shot.gone = true;
        this.damageAlien(alien);
      } else if (this.boss && near(shot, this.boss, BOSS_RADIUS)) {
        shot.gone = true;
        this.damageBoss();
      }
    }

    const ship = this.ship;
    if (ship.down <= 0) {
      for (const powerup of this.powerups) {
        if (!powerup.gone && near(powerup, ship, 34)) {
          powerup.gone = true;
          this.collect(powerup.kind);
        }
      }
      if (ship.invulnerable <= 0) {
        const shot = this.enemyShots.find((s) => !s.gone && near(s, ship, s.kind === "orb" ? 21 : 15));
        const alien = this.aliens.find((a) => a.delay <= 0 && !a.gone && near(a, ship, 29));
        if (shot) shot.gone = true;
        if (alien) this.destroyAlien(alien);
        if (shot || alien) this.hitShip();
      }
    }

    const alive = (item) => !item.gone;
    this.shots = this.shots.filter(alive);
    this.enemyShots = this.enemyShots.filter(alive);
    this.powerups = this.powerups.filter(alive);
    this.aliens = this.aliens.filter(alive);
  }

  damageAlien(alien) {
    alien.hp -= 1;
    if (alien.hp > 0) {
      alien.flash = 0.1;
      this.emit("hit", { x: alien.x, y: alien.y });
      return;
    }
    this.destroyAlien(alien);
  }

  destroyAlien(alien) {
    alien.gone = true;
    this.chain += 1;
    this.chainTimer = CHAIN_SECONDS;
    // Shooting one out of a dive is riskier, so it pays double.
    const value = ALIENS[alien.type].score * this.multiplier * (alien.state === "diving" ? 2 : 1);
    this.score += value;
    this.emit("explode", { x: alien.x, y: alien.y, color: ALIENS[alien.type].color, value });

    if (alien.type === "carrier" || this.rng() < DROP_CHANCE) this.dropPowerup(alien.x, alien.y);
  }

  damageBoss() {
    const boss = this.boss;
    boss.hp -= 1;
    boss.flash = 0.06;
    this.emit("hit", { x: boss.x, y: boss.y + 50 });
    if (boss.hp === Math.ceil(boss.maxHp / 2)) this.dropPowerup(boss.x, boss.y);
    if (boss.hp > 0) return;

    const value = 3000 * boss.rank;
    this.score += value;
    this.emit("bossDown", { x: boss.x, y: boss.y, value });
    this.dropPowerup(boss.x - 40, boss.y, "life");
    this.enemyShots = [];
    this.boss = null;
  }

  hitShip() {
    const ship = this.ship;
    if (ship.shield) {
      ship.shield = false;
      ship.invulnerable = 1.2;
      this.emit("shieldBroken", { x: ship.x, y: ship.y });
      return;
    }
    this.lives -= 1;
    this.chain = 0;
    ship.spread = ship.rapid = 0;
    this.emit("shipDown", { x: ship.x, y: ship.y });
    this.enemyShots = [];
    if (this.lives <= 0) {
      this.over = true;
      this.emit("gameOver");
    } else {
      ship.down = 1.2;
    }
  }
}
