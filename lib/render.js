import { ALIENS, POWERUPS, START_LIVES } from "./config.js";

const FONT = '"Courier New", Courier, monospace';

export function createRenderer(ctx, images) {
  const stars = Array.from({ length: 70 }, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: 0.3 + Math.random() * 0.7,
  }));
  let scroll = 0;

  function background(w, h, dt, boost) {
    scroll += dt * (boost ? 3 : 1);
    const image = images.background;
    const scale = Math.max(w / image.width, h / image.height);
    const tileW = image.width * scale;
    const tileH = image.height * scale;
    const offset = (scroll * 35) % tileH;
    ctx.drawImage(image, (w - tileW) / 2, offset, tileW, tileH + 1);
    ctx.drawImage(image, (w - tileW) / 2, offset - tileH, tileW, tileH + 1);

    ctx.fillStyle = "#fff";
    for (const star of stars) {
      const y = (star.y * h + scroll * 140 * star.depth) % h;
      ctx.globalAlpha = star.depth * 0.7;
      ctx.fillRect(star.x * w, y, 1.5, boost ? 9 * star.depth : 2);
    }
    ctx.globalAlpha = 1;
  }

  // Draws a frame, then adds it over itself to flash it white when it's hit.
  function sprite(image, sx, sy, sw, sh, x, y, w, h, flash) {
    ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    if (!flash) return;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    ctx.globalCompositeOperation = "source-over";
  }

  function aliens(game) {
    for (const alien of game.aliens) {
      if (alien.delay > 0) continue;
      const frame = Math.floor(game.time * 9 + alien.phase) % 6;
      const sheet = images[`alien${ALIENS[alien.type].sheet}`];
      const size = alien.type === "tank" ? 1.2 : 1;
      const w = 42 * size;
      const h = 31.5 * size;
      sprite(sheet, 0, frame * 30, 40, 30, alien.x - w / 2, alien.y - h / 2, w, h, alien.flash > 0);
    }
  }

  function boss(game) {
    const b = game.boss;
    if (!b) return;
    const frame = Math.floor(game.time * 8) % 6;
    sprite(images.boss, 0, frame * 128, 128, 128, b.x - 92, b.y - 92, 184, 184, b.flash > 0);

    const width = Math.min(game.w * 0.5, 360);
    const x = (game.w - width) / 2;
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(x - 2, 70, width + 4, 12);
    ctx.fillStyle = b.hp <= b.maxHp / 2 ? "#ff4d4d" : "#ffb03a";
    ctx.fillRect(x, 72, width * (b.hp / b.maxHp), 8);
  }

  function shots(game) {
    ctx.globalCompositeOperation = "lighter";
    for (const shot of game.shots) {
      ctx.save();
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vx, -shot.vy));
      ctx.fillStyle = "rgba(60, 255, 130, 0.3)";
      ctx.fillRect(-4, -12, 8, 24);
      ctx.fillStyle = "#b8ffcf";
      ctx.fillRect(-1.5, -10, 3, 20);
      ctx.restore();
    }
    ctx.globalCompositeOperation = "source-over";

    for (const shot of game.enemyShots) {
      if (shot.kind === "orb") {
        const frame = Math.floor(game.time * 10) % 4;
        ctx.drawImage(images.orb, 0, frame * 16, 16, 16, shot.x - 12, shot.y - 12, 24, 24);
      } else {
        ctx.save();
        ctx.translate(shot.x, shot.y);
        ctx.rotate(Math.atan2(-shot.vx, shot.vy));
        ctx.fillStyle = "rgba(255, 50, 50, 0.4)";
        ctx.fillRect(-4, -9, 8, 18);
        ctx.fillStyle = "#ffb3a8";
        ctx.fillRect(-1.5, -7, 3, 14);
        ctx.restore();
      }
    }
  }

  function powerupIcon(kind, x, y, radius) {
    const { color } = POWERUPS[kind];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(radius / 14, radius / 14);
    ctx.fillStyle = "rgba(10, 10, 25, 0.85)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === "spread") {
      for (const angle of [-0.6, 0, 0.6]) {
        ctx.moveTo(0, 7);
        ctx.lineTo(Math.sin(angle) * 10, 7 - Math.cos(angle) * 15);
      }
      ctx.stroke();
    } else if (kind === "rapid") {
      ctx.moveTo(2, -9);
      ctx.lineTo(-6, 2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-2, 9);
      ctx.lineTo(6, -2);
      ctx.lineTo(0, -2);
      ctx.fill();
    } else if (kind === "shield") {
      ctx.moveTo(0, -8);
      ctx.lineTo(7, -5);
      ctx.quadraticCurveTo(6, 5, 0, 9);
      ctx.quadraticCurveTo(-6, 5, -7, -5);
      ctx.fill();
    } else {
      ctx.moveTo(0, 8);
      ctx.bezierCurveTo(-14, -2, -5, -12, 0, -4);
      ctx.bezierCurveTo(5, -12, 14, -2, 0, 8);
      ctx.fill();
    }
    ctx.restore();
  }

  function shipAt(game, x, boost) {
    const s = game.ship;
    const frame = boost ? Math.floor(game.time * 14) % 4 : 3;
    const image = boost ? images.shipBoost : images.ship;
    ctx.drawImage(image, frame * 29, 0, 29, 64, x - 16.5, s.y - 24, 33, 73);
    if (s.shield) {
      const size = 66 + Math.sin(game.time * 6) * 4;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(images.ring, x - size / 2, s.y - size / 2, size, size);
      ctx.globalAlpha = 1;
    }
  }

  function ship(game, boost) {
    const s = game.ship;
    if (s.down > 0 || game.over) return;
    if (s.invulnerable > 0 && Math.floor(game.time * 12) % 2 === 0) return;
    shipAt(game, s.x, boost);
    // Near an edge, draw the part that has wrapped to the other side.
    if (s.x < 30) shipAt(game, s.x + game.w, boost);
    if (s.x > game.w - 30) shipAt(game, s.x - game.w, boost);
  }

  function particles(effects) {
    ctx.globalCompositeOperation = "lighter";
    for (const p of effects.particles) {
      ctx.globalAlpha = p.life / p.max;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.globalCompositeOperation = "source-over";
    for (const r of effects.rings) {
      const size = r.size * (1 - (r.life / r.max) ** 2);
      ctx.globalAlpha = r.life / r.max;
      ctx.drawImage(images.ring, r.x - size / 2, r.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  function label(value, x, y, size, color = "#fff", align = "left") {
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillText(value, x + 1.5, y + 1.5);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function hud(game, best) {
    label(`Score: ${game.score}`, 12, 26, 20);
    label(`Best: ${best}`, 12, 46, 14, "#c9c9d6");
    label(`Wave: ${Math.max(game.wave, 1)}`, 12, 64, 14, "#c9c9d6");
    for (let i = 0; i < Math.max(game.lives, START_LIVES); i++) {
      ctx.globalAlpha = i < game.lives ? 1 : 0.2;
      ctx.drawImage(images.ship, 87, 0, 29, 42, 12 + i * 18, 72, 15, 22);
    }
    ctx.globalAlpha = 1;
    if (game.multiplier > 1) label(`x${game.multiplier}`, 12, 118, 18, "#ffe14d");

    let y = game.h - 14;
    for (const kind of ["spread", "rapid"]) {
      const left = game.ship[kind];
      if (left <= 0) continue;
      label(`${POWERUPS[kind].label} ${Math.ceil(left)}s`, 12, y, 13, POWERUPS[kind].color);
      y -= 18;
    }
  }

  return {
    draw(game, effects, { dt, best, boost }) {
      const { w, h } = game;
      // The starfield is mostly see-through, and the nebula behind the canvas is CSS.
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (effects.shake > 0) {
        ctx.translate((Math.random() - 0.5) * effects.shake, (Math.random() - 0.5) * effects.shake);
      }
      background(w, h, dt, boost);
      aliens(game);
      boss(game);
      shots(game);
      for (const p of game.powerups) powerupIcon(p.kind, p.x, p.y, 14 + Math.sin(p.age * 7) * 1.5);
      ship(game, boost);
      particles(effects);
      for (const t of effects.texts) {
        ctx.globalAlpha = Math.min(1, (t.life / t.max) * 2);
        label(t.value, t.x, t.y, t.size, t.color, "center");
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      if (effects.flash > 0) {
        ctx.fillStyle = `rgba(255, 80, 80, ${effects.flash * 0.35})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (game.wave > 0) hud(game, best);
    },
  };
}
