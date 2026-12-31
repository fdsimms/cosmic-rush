// Particles, floating text, shockwaves and screen shake. Only for show: the game never reads them.
export function createEffects() {
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const effects = {
    particles: [],
    texts: [],
    rings: [],
    shake: 0,
    flash: 0,

    reset() {
      this.particles = [];
      this.texts = [];
      this.rings = [];
      this.shake = 0;
      this.flash = 0;
    },

    burst(x, y, color, count = 14, speed = 220) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const pace = speed * (0.25 + Math.random() * 0.75);
        const life = 0.3 + Math.random() * 0.4;
        this.particles.push({ x, y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, life, max: life, color });
      }
    },

    text(x, y, value, color = "#fff", size = 14, life = 0.8) {
      this.texts.push({ x, y, value, color, size, life, max: life });
    },

    ring(x, y, size, life = 0.5) {
      this.rings.push({ x, y, size, life, max: life });
    },

    jolt(amount) {
      if (!calm.matches) this.shake = Math.max(this.shake, amount);
    },

    update(dt) {
      for (const p of this.particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 1 - 2.5 * dt;
        p.vy *= 1 - 2.5 * dt;
        p.life -= dt;
      }
      for (const t of this.texts) {
        t.y -= 30 * dt;
        t.life -= dt;
      }
      for (const r of this.rings) r.life -= dt;
      this.particles = this.particles.filter((p) => p.life > 0);
      this.texts = this.texts.filter((t) => t.life > 0);
      this.rings = this.rings.filter((r) => r.life > 0);
      this.shake = Math.max(0, this.shake - 40 * dt);
      this.flash = Math.max(0, this.flash - 2.5 * dt);
    },
  };
  return effects;
}
